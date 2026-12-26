# door, window views, light shaft, pets for the sill
import numpy as np
import os
import cv2
from paths import OUT_DIR, REPO, WORK
from PIL import Image
from look import load, rgb, tone
import scipy.ndimage as nd

O = f"{OUT_DIR}/"
R = f"{REPO}/"


def paintish(o, seed=3, k=0.9):
    """small brush drag and wash on a finished colour picture"""
    H, W = o.shape[:2]
    l = o.mean(2).astype(np.float32)
    r = 2
    m = cv2.blur(o, (5, 5))
    v = np.maximum(cv2.blur(l * l, (5, 5)) - cv2.blur(l, (5, 5)) ** 2, 0)
    num = 0
    den = 0
    for q in range(8):
        dy, dx = int(round(3 * np.sin(q * np.pi / 4))), int(round(3 * np.cos(q * np.pi / 4)))
        w = 1 / (1 + np.roll(v, (dy, dx), (0, 1))) ** 2.2
        num = num + np.roll(m, (dy, dx), (0, 1)) * w[..., None]
        den = den + w
    p = (num / den[..., None]) * 0.7 + o * 0.3
    g = nd.gaussian_filter(np.random.default_rng(seed).normal(size=(H, W)), 9)
    g /= g.std()
    e = np.clip((cv2.blur(l, (7, 7)) - l - 3) / 26, 0, 1)[..., None]
    return np.clip(p * (1 + 0.02 * k * g[..., None]) * (1 - 0.24 * e), 0, 255)


c = rgb(load(f"{WORK}/door.exr"), "Combined")
d = paintish((tone(c[..., :3] * 1.0) * 255).astype(np.float32))
Image.fromarray(d.astype(np.uint8)).save(O + "barn-door.webp", quality=80, method=6)
print("door", d.shape, os.path.getsize(O + "barn-door.webp") // 1024)
for t in ("day", "dusk", "night"):
    s = (
        Image.open(R + f"public/images/places/ranch-{t}-sky.webp")
        .convert("RGBA")
        .resize((1672, 940), Image.LANCZOS)
    )
    s.alpha_composite(
        Image.open(R + f"public/images/places/ranch-{t}.webp")
        .convert("RGBA")
        .resize((1672, 940), Image.LANCZOS)
    )
    # windmill country: the barn itself stays out of its own window
    v = s.convert("RGB").crop((250, 215, 810, 215 + 414))
    v.resize((980, 724), Image.LANCZOS).save(O + f"window-{t}.webp", quality=78, method=6)
    print(t, os.path.getsize(O + f"window-{t}.webp") // 1024)
# light shaft: each pane carried down to the floor along the sun's direction
W, H = 960, 540
at = lambda x, y, z: (
    int((0.5 + 0.9 * x / (y + 6)) * W * 16),
    int((0.42 + 1.6 * (1.57 - z) / (y + 6)) * H * 16),
)
dv = np.array((-3.55, -4.15, -3.45))
acc = np.zeros((H, W), np.float32)


def floor(p):
    t = p[2] / -dv[2]
    q = np.array(p) + dv * t
    return q


xs = (1.86, 2.98, 3.04, 4.16)
zs = (3.42, 2.70, 2.64, 1.72)
for i in (0, 2):
    for j in (0, 2):
        cs = [
            (x, 3.0, z)
            for x, z in ((xs[i], zs[j]), (xs[i + 1], zs[j]), (xs[i + 1], zs[j + 1]), (xs[i], zs[j + 1]))
        ]
        f = [floor(p) for p in cs]
        for s in range(28):
            u = s / 27
            poly = np.array([at(*(np.array(p) * (1 - u) + q * u)) for p, q in zip(cs, f)], np.int32)
            m = np.zeros((H, W), np.uint8)
            cv2.fillPoly(m, [poly], 255, cv2.LINE_AA, 4)
            acc += m.astype(np.float32) / 255 * (1 - u * 0.55) / 28
acc = cv2.GaussianBlur(acc, (0, 0), 3.2)
acc /= acc.max()
Image.fromarray((acc * 255).astype(np.uint8)).convert("RGB").save(O + "room-beam.webp", quality=70, method=6)
print("beam", os.path.getsize(O + "room-beam.webp") // 1024)
Image.fromarray((acc * 255).astype(np.uint8)).save(f"{WORK}/beam.jpg")
