"""The sun and the moon, painted for the O's in the titles and for the sky."""

import numpy as np
import cv2
from PIL import Image

from paths import REPO

OUT = REPO / "public/images/rounds"
OUT.mkdir(parents=True, exist_ok=True)
N = 960
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
x, y = (xx + 0.5) / N * 2 - 1, (yy + 0.5) / N * 2 - 1
r = np.hypot(x, y) / 0.985
inside = np.clip((1 - r) * N * 0.5, 0, 1)
z = np.sqrt(np.clip(1 - r * r, 0, 1))
rng = np.random.default_rng(11)


def noise(scale, seed):
    g = np.random.default_rng(seed).normal(size=(N, N)).astype(np.float32)
    g = cv2.GaussianBlur(g, (0, 0), scale)
    return g / g.std()


def wash(im, k=7):
    """Flat dabs with firm edges: the look of the painted landscapes."""
    lum = im.mean(2)
    m = cv2.blur(im, (k, k))
    v = np.maximum(cv2.blur(lum * lum, (k, k)) - cv2.blur(lum, (k, k)) ** 2, 0)
    num = den = 0
    for q in range(8):
        dy, dx = int(round(5 * np.sin(q * np.pi / 4))), int(round(5 * np.cos(q * np.pi / 4)))
        w = 1 / (1 + np.roll(v, (dy, dx), (0, 1))) ** 2.2
        num = num + np.roll(m, (dy, dx), (0, 1)) * w[..., None]
        den = den + w
    return num / den[..., None] * 0.72 + im * 0.28


def strokes(angle, length=26, seed=3):
    """Brush marks that follow a field of directions."""
    n = np.random.default_rng(seed).normal(size=(N, N)).astype(np.float32)
    n = cv2.GaussianBlur(n, (0, 0), 1.6)
    out = np.zeros_like(n)
    for s in (1, -1):
        px, py = xx.copy(), yy.copy()
        for _ in range(length):
            a = cv2.remap(angle, px, py, cv2.INTER_NEAREST, borderMode=cv2.BORDER_REPLICATE)
            px += np.cos(a) * s * 1.4
            py += np.sin(a) * s * 1.4
            out += cv2.remap(n, px, py, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return out / out.std()


def save(im, name, size):
    a = (inside * 255)[..., None]
    p = Image.fromarray(np.dstack([np.clip(im, 0, 255), a]).round().astype(np.uint8), "RGBA")
    p.resize((size, size), Image.LANCZOS).save(OUT / f"{name}.webp", quality=86, method=6)


def moon():
    h = noise(3, 1) * 0.0016 + noise(12, 2) * 0.004
    ray = np.zeros((N, N), np.float32)
    P = np.stack([x, y, z], -1)
    for k in range(330):
        size = 0.014 * (1 - rng.random()) ** -0.72
        size = min(size, 0.23)
        t, u = rng.random() * 2 * np.pi, np.sqrt(rng.random()) * 0.97
        c = np.array([u * np.cos(t), u * np.sin(t), np.sqrt(1 - u * u)], np.float32)
        d = np.linalg.norm(P - c, axis=-1) / size
        bowl = np.where(d < 1, (d * d - 1) * 0.30, 0) + 0.13 * np.exp(-(((d - 1.03) / 0.20) ** 2))
        if size > 0.09:
            bowl += 0.10 * np.exp(-((d / 0.18) ** 2))
        h += bowl * size * 0.62
        if 0.05 < size < 0.12 and k % 3 == 0:
            a = np.arctan2(y - c[1], x - c[0])
            ray += np.clip(np.cos(a * 9 + k) * 0.5 + 0.5, 0, 1) ** 5 * np.exp(-d / 2.6) * (d > 0.9)
    gx, gy = np.gradient(h, axis=1) * N / 2, np.gradient(h, axis=0) * N / 2
    n = np.stack([x - gx, y - gy, z], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-6
    light = np.array([-0.52, -0.50, 0.69])
    lit = np.clip((n * light).sum(-1), 0, 1)
    sea = np.clip((noise(70, 5) * 0.6 + noise(26, 6) * 0.35 + 0.15), 0, 1) * np.clip(1.25 - r, 0, 1)
    albedo = 1 - 0.36 * sea + 0.22 * np.clip(ray, 0, 1) + 0.03 * noise(5, 8)
    v = np.clip((0.13 + 1.02 * lit**0.82) * albedo, 0, 1.15)
    lo, mid, hi = np.array((66, 74, 118.0)), np.array((196, 190, 186.0)), np.array((255, 250, 230.0))
    t = v[..., None]
    im = np.where(t < 0.6, lo + (mid - lo) * t / 0.6, mid + (hi - mid) * (t - 0.6) / 0.4).astype(np.float32)
    ang = np.arctan2(y, x) + np.pi / 2
    im = wash(im * (1 + 0.022 * strokes(ang.astype(np.float32))[..., None]))
    save(im, "moon", 720)


def sun():
    ang = (np.arctan2(y, x) + np.pi / 2 + 0.55 * np.sin(r * 9)).astype(np.float32)
    s = strokes(ang, 34, 4)
    v = np.clip(1.02 - 0.62 * r**1.7 + 0.10 * s + 0.10 * np.sin(r * 21 + noise(40, 3) * 0.7), 0, 1)[..., None]
    a, b, c = np.array((240, 116, 34.0)), np.array((255, 190, 58.0)), np.array((255, 246, 196.0))
    im = np.where(v < 0.55, a + (b - a) * v / 0.55, b + (c - b) * (v - 0.55) / 0.45).astype(np.float32)
    save(wash(im, 5), "sun", 480)


moon()
sun()
