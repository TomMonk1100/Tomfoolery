"""Turns the raw light layers into painted ones: shared brush strokes, soft ink, bloom. Then the depth and window maps and the still pictures."""

import sys
import os
import json
import numpy as np
import cv2
from paths import REPO, WORK
from PIL import Image
from look import load, rgb

SRC = sys.argv[1]
OUT = sys.argv[2]
os.makedirs(OUT, exist_ok=True)
SITE = f"{REPO}/public/images/places/"
G = ("warm", "window", "machine", "jars")
SC = dict(warm=2.0, window=1.6, machine=1.5, jars=1.1)
EXP = 1.7
srgb = lambda x: np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(np.maximum(x, 1e-9), 1 / 2.4) - 0.055)
lin = lambda x: np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)
ch = {g: load(f"{SRC}/{g}.exr") for g in G}
raw = {g: np.nan_to_num(np.clip(rgb(ch[g], "Combined")[..., :3], 0, 60)).astype(np.float32) for g in G}
A = np.clip(rgb(ch["warm"], "Combined")[..., 3], 0, 1).astype(np.float32)
H, W = A.shape
K = W / 2304
Z = next(v for k, v in ch["warm"].items() if k.endswith("Depth.Z")).astype(np.float32)
Z = np.where((A < 0.5) | (Z > 1e4), 30, Z)
N = rgb(ch["warm"], "Normal").astype(np.float32)
D = np.clip(rgb(ch["warm"], "Diffuse Color")[..., :3], 0, 1).astype(np.float32)


def g_(a, s):
    return cv2.GaussianBlur(a, (0, 0), max(0.3, s * K))


def bloom(x):
    b = np.maximum(x - 1.0, 0)
    b = np.minimum(b, 6)
    q = cv2.resize(b, (W // 4, H // 4), interpolation=cv2.INTER_AREA)
    o = 0
    for s, w in ((5, 0.10), (16, 0.065), (48, 0.035)):
        o = o + cv2.GaussianBlur(q, (0, 0), s * K) * w
    return x + cv2.resize(o, (W, H), interpolation=cv2.INTER_LINEAR)


raw = {g: bloom(x) for g, x in raw.items()}
enc = {g: srgb(np.clip(x / SC[g], 0, 1)).astype(np.float32) * 255 for g, x in raw.items()}
guide = (
    srgb(1 - np.exp(-(raw["warm"] + raw["machine"] * 0.9 + raw["jars"] + raw["window"] * 0.6) * EXP)).astype(
        np.float32
    )
    * 255
)
gl = guide.mean(2)


# ink where depth jumps, surfaces turn or colours change
def sob(a):
    gx = cv2.Sobel(a, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(a, cv2.CV_32F, 0, 1, ksize=3)
    return np.hypot(gx, gy)


ld = g_(np.log(Z), 0.6)
e = np.clip((sob(ld) - 0.035) / 0.16, 0, 1)
e = np.maximum(e, 0.62 * np.clip((np.max([sob(g_(N[..., k], 0.7)) for k in range(3)], 0) - 0.75) / 2.2, 0, 1))
e = np.maximum(e, 0.55 * np.clip((np.max([sob(g_(D[..., k], 0.7)) for k in range(3)], 0) - 0.35) / 1.4, 0, 1))
rng = np.random.default_rng(3)
brk = g_(rng.normal(size=(H, W)).astype(np.float32), 7)
brk /= brk.std()
e = np.clip(g_(e, 0.75) * (1.05 + 0.22 * brk), 0, 1)
e *= np.clip(1 - g_(np.clip((gl - 205) / 40, 0, 1), 3), 0, 1)
# weights for a wash that keeps its edges
r = max(1, round(2.2 * K))
box = lambda a, q: cv2.blur(a, (2 * q + 1, 2 * q + 1))
v = np.maximum(box(gl * gl, r) - box(gl, r) ** 2, 0)
rad = max(2, round(3 * K))
wts = []
M = lambda dy, dx: np.float32([[1, 0, dx], [0, 1, dy]])
sh = lambda a, dy, dx: cv2.warpAffine(a, M(dy, dx), (W, H), borderMode=cv2.BORDER_REPLICATE)
offs = [(int(round(rad * np.sin(k * np.pi / 4))), int(round(rad * np.cos(k * np.pi / 4)))) for k in range(8)]
wts = [1 / (1 + sh(v, *o)) ** 2.2 for o in offs]
den = sum(wts)
kk = np.ones((5, 5), np.uint8)
li = np.clip(gl, 0, 255).astype(np.uint8)
dk = np.clip(
    (cv2.morphologyEx(li, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8)).astype(np.float32) - gl - 7) / 42, 0, 1
)
lt = np.clip((gl - cv2.morphologyEx(li, cv2.MORPH_OPEN, kk).astype(np.float32) - 8) / 40, 0, 1)
keep = np.maximum(dk * 0.7, lt * 0.75)[..., None]
# strokes follow the forms
gy, gx = np.gradient(g_(gl, 1.2))
J = [g_(q, 5) for q in (gx * gx, gy * gy, gx * gy)]
th = 0.5 * np.arctan2(2 * J[2], J[0] - J[1]) + np.pi / 2
tx, ty = np.cos(th).astype(np.float32), np.sin(th).astype(np.float32)
nz = cv2.blur(rng.normal(size=(H, W)).astype(np.float32), (3, 3))
nz /= nz.std()
acc = np.zeros((H, W), np.float32)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
for sg in (1, -1):
    x, y = xx.copy(), yy.copy()
    px, py = tx * sg, ty * sg
    for k in range(10):
        acc += cv2.remap(nz, x, y, cv2.INTER_NEAREST, borderMode=cv2.BORDER_REPLICATE)
        ax = cv2.remap(tx, x, y, cv2.INTER_NEAREST, borderMode=cv2.BORDER_REPLICATE)
        ay = cv2.remap(ty, x, y, cv2.INTER_NEAREST, borderMode=cv2.BORDER_REPLICATE)
        s = np.where(ax * px + ay * py < 0, -1, 1).astype(np.float32)
        px, py = ax * s, ay * s
        x += px
        y += py
acc /= acc.std()
big = g_(rng.normal(size=(H, W)).astype(np.float32), 22)
big /= big.std()
mid = g_(rng.normal(size=(H, W)).astype(np.float32), 8)
mid /= mid.std()
grain = (1 + 0.026 * acc + 0.030 * big + 0.018 * mid)[..., None]
info = dict(scale=SC, exposure=EXP, size=[W, H])
done = {}
for g in G:
    o = enc[g]
    m = cv2.blur(o, (2 * r + 1, 2 * r + 1))
    q = sum(sh(m, *of) * w[..., None] for of, w in zip(offs, wts)) / den[..., None]
    q = q * (1 - keep) + o * keep
    q = q * 0.74 + o * 0.26
    q = q * grain
    q = q * (1 - 0.52 * e[..., None]) + np.array((26, 16, 30), np.float32) * (
        0.10 * e[..., None] * np.clip(q.mean(2, keepdims=True) / 70, 0, 1)
    )
    done[g] = np.clip(q, 0, 255)
    for w_, tag, ql in ((W, "", 76), (W // 2, "-m", 74)):
        im = Image.fromarray(
            np.round(
                cv2.resize(done[g], (w_, w_ * 9 // 16), interpolation=cv2.INTER_AREA) if w_ != W else done[g]
            ).astype(np.uint8)
        )
        p = f"{OUT}/room-{g}{tag}.webp"
        im.save(p, quality=ql, method=6)
        print(p, os.path.getsize(p) // 1024, "KB")
# where the outside shows, and how near everything is
hole = np.clip(1 - A, 0, 1)
hole[int(H * 0.42) :] = 0
hole[:, : int(W * 0.60)] = 0
for w_, tag in ((W, ""), (W // 2, "-m")):
    im = Image.fromarray(
        (cv2.resize(hole, (w_, w_ * 9 // 16), interpolation=cv2.INTER_AREA) * 255).astype(np.uint8)
    )
    p = f"{OUT}/room-hole{tag}.webp"
    im.convert("RGB").save(p, lossless=True, method=6)
    print(p, os.path.getsize(p) // 1024, "KB")
NEAR, FAR = 4.2, 14.0
disp = np.clip((1 / Z - 1 / FAR) / (1 / NEAR - 1 / FAR), 0, 1).astype(np.float32)
d = cv2.resize(disp, (W // 3, H // 3), interpolation=cv2.INTER_AREA)
d = cv2.dilate(d, np.ones((5, 5), np.uint8))
d = cv2.GaussianBlur(d, (0, 0), 1.6)
p = f"{OUT}/room-depth.webp"
Image.fromarray((d * 255).astype(np.uint8)).convert("RGB").save(p, quality=82, method=6)
print(p, os.path.getsize(p) // 1024, "KB")
info.update(near=NEAR, far=FAR)
json.dump(info, open(f"{OUT}/room.json", "w"))
# stills
an = json.load(open(f"{WORK}/anchors.json"))
wx, wy, ww, wh = an["window"][:4]
MIX = dict(
    day=((0.88, 0.88, 0.88), (1.5, 1.42, 1.26), 0.85, 0.95),
    dusk=((1.12, 1.12, 1.12), (1.45, 0.70, 0.34), 0.95, 1.0),
    night=((1.24, 1.24, 1.24), (0.14, 0.20, 0.36), 1.05, 1.1),
)
for t, (a, b, c, j) in MIX.items():
    L = {g: lin(done[g] / 255) * SC[g] for g in G}
    s = L["warm"] * np.array(a) + L["window"] * np.array(b) + L["machine"] * c + L["jars"] * j
    s = srgb(1 - np.exp(-s * EXP * 1.12)) * 255
    sky = Image.open(SITE + f"ranch-{t}-sky.webp").convert("RGBA").resize((1672, 940))
    land = Image.open(SITE + f"ranch-{t}.webp").convert("RGBA").resize((1672, 940))
    sky.alpha_composite(land)
    v_ = (
        sky.convert("RGB")
        .crop((250, 215, 810, 629))
        .resize((int(ww * W) + 40, int(wh * H) + 40), Image.LANCZOS)
    )
    back = np.zeros_like(s)
    x0, y0 = int(wx * W) - 20, int(wy * H) - 20
    vv = np.asarray(v_, np.float32)
    back[y0 : y0 + vv.shape[0], x0 : x0 + vv.shape[1]] = vv
    s = s * (1 - hole[..., None]) + back * hole[..., None]
    for w_, tag, ql in ((1920, "", 78), (1100, "-m", 76)):
        w_ = min(w_, W)
        im = Image.fromarray(
            np.clip(
                cv2.resize(s.astype(np.float32), (w_, w_ * 9 // 16), interpolation=cv2.INTER_AREA), 0, 255
            ).astype(np.uint8)
        )
        p = f"{OUT}/lab-{t}{tag}.webp"
        im.save(p, quality=ql, method=6)
        print(p, os.path.getsize(p) // 1024, "KB")
