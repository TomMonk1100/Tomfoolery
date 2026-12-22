"""Barn wall behind each experiment: painted wash and ink, then a top picture and a tile that repeats without a seam."""

import os
import numpy as np
import cv2
from paths import OUT_DIR, WORK
from PIL import Image
from look import load, rgb, tone

OUT = OUT_DIR
ch = load(f"{WORK}/final/wall.exr")
c = rgb(ch, "Combined")[..., :3]
c = np.nan_to_num(np.clip(c, 0, 60)).astype(np.float32)
H, W = c.shape[:2]
hot = np.minimum(np.maximum(c - 1.0, 0), 6)
q = cv2.resize(hot, (W // 4, H // 4), interpolation=cv2.INTER_AREA)
b = 0
for s, w in ((5, 0.12), (16, 0.08), (44, 0.05)):
    b = b + cv2.GaussianBlur(q, (0, 0), s) * w
b = b.mean(2, keepdims=True) * np.array((1.25, 0.80, 0.42), np.float32)
c = c + cv2.resize(b, (W, H), interpolation=cv2.INTER_LINEAR) * 1.5
hotm = np.clip((c.min(2) - 1.2) / 3, 0, 1)[..., None]
c = c * (1 - hotm * 0.0)
s = (tone(c) * 255).astype(np.float32)
l = s.mean(2)
a = 5
m = cv2.blur(s, (a, a))
v = np.maximum(cv2.blur(l * l, (a, a)) - cv2.blur(l, (a, a)) ** 2, 0)
num = 0
den = 0
for k in range(8):
    dy, dx = int(round(4 * np.sin(k * np.pi / 4))), int(round(4 * np.cos(k * np.pi / 4)))
    w = 1 / (1 + np.roll(v, (dy, dx), (0, 1))) ** 2.2
    num = num + np.roll(m, (dy, dx), (0, 1)) * w[..., None]
    den = den + w
p = (num / den[..., None]) * 0.62 + s * 0.38
rng = np.random.default_rng(5)
g = cv2.GaussianBlur(rng.normal(size=(H, W)).astype(np.float32), (0, 0), 11)
g /= g.std()
e = np.clip((cv2.blur(l, (7, 7)) - l - 3) / 26, 0, 1)[..., None]
p = np.clip(p * (1 + 0.022 * g[..., None]) * (1 - 0.30 * e), 0, 255)
# lamps read as warm light, not white paper: tint the hottest parts and add a wide amber halo
lum = p.mean(2)
up = p[: int(H * 0.2)]
mk = np.clip((lum - 196) / 46, 0, 1)
mk[int(H * 0.42) :] = 0
mk = cv2.GaussianBlur(mk, (0, 0), 1.1)[..., None]
core = np.clip((lum - 236) / 16, 0, 1)[..., None]
p = (
    p * (1 - mk)
    + (np.array((255, 214, 132), np.float32) * (1 - core) + np.array((255, 244, 206), np.float32) * core) * mk
)
q = cv2.resize(mk[..., 0], (W // 4, H // 4), interpolation=cv2.INTER_AREA)
halo = sum(cv2.GaussianBlur(q, (0, 0), s_) * w_ for s_, w_ in ((4, 0.55), (12, 1.0), (34, 1.5)))
halo = cv2.resize(halo, (W, H), interpolation=cv2.INTER_LINEAR)[..., None]
p = 255 - (255 - p) * (1 - np.clip(halo * np.array((0.86, 0.52, 0.16), np.float32), 0, 0.9))
# the sides must meet: nothing repeats sideways, but very wide screens stretch, so only top to bottom needs a seam
top = int(W * 0.46875)
print("size", W, H, "cut", top)
T = p[:top]
B = p[top : H - 14]
# match the tile's brightness to the row where the top picture ends, then mirror it
B = np.concatenate([B, B[::-1]], 0)
for im, n, q in ((T, "wall-top", 80), (B, "wall", 74)):
    im = Image.fromarray(im.round().astype(np.uint8))
    f = f"{OUT}/{n}.webp"
    im.save(f, quality=q, method=6)
    print(f, im.size, os.path.getsize(f) // 1024, "KB")
    h = im.resize((960, round(960 * im.height / im.width)), Image.LANCZOS)
    f = f"{OUT}/{n}-m.webp"
    h.save(f, quality=q - 4, method=6)
    print(f, h.size, os.path.getsize(f) // 1024, "KB")
Image.fromarray(np.concatenate([T, B], 0).round().astype(np.uint8)).resize(
    (960, round(960 * (len(T) + len(B)) / W))
).save(f"{WORK}/wall-check.jpg", quality=88)
