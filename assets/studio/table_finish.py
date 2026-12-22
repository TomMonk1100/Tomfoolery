"""Painted finish for the table top and the pencil. Marbled notebook paper is drawn here too, as a mask any color can use."""

import math

import cv2
import numpy as np
from PIL import Image

from look import load, rgb, tone, wash
from paths import REPO, WORK

OUT = REPO / "public/images/desk"
OUT.mkdir(parents=True, exist_ok=True)


def save(im, name, quality, **kw):
    im.save(OUT / f"{name}.webp", quality=quality, method=6, **kw)
    print(name, im.size, (OUT / f"{name}.webp").stat().st_size // 1024, "KB")


c = rgb(load(f"{WORK}/table.exr"), "Combined")[..., :3]
s = (tone(c) * 255).astype(np.float32)
pad = 40  # the wash looks at its neighbors, so let it look across the seam
p = wash(np.pad(s, ((pad, pad), (0, 0), (0, 0)), "wrap"), 5)[pad:-pad]
im = Image.fromarray(p.round().astype(np.uint8))
save(im, "table", 72)
save(im.resize((900, round(900 * im.height / im.width)), Image.LANCZOS), "table-m", 66)

c = rgb(load(f"{WORK}/pencil.exr"), "Combined")
a = np.clip(c[..., 3], 0, 1)
q = np.where(a[..., None] > 1e-3, c[..., :3] / np.maximum(a[..., None], 1e-3), 0)
im = Image.fromarray((np.dstack([tone(q), a]) * 255).round().astype(np.uint8), "RGBA")
box = im.getbbox()
im = im.crop((box[0] - 4, 0, box[2] + 4, im.height))
save(im.resize((900, round(900 * im.height / im.width)), Image.LANCZOS), "pencil", 86)

# The left edge of a page torn out along the spine: 50 wide, repeating downwards.
rng = np.random.default_rng(4)
tall, wide = 2400, 100
t = np.arange(tall) / tall * math.tau
edge = sum(rng.normal() * np.cos(k * t) + rng.normal() * np.sin(k * t) for k in range(3, 26)) * 2.2
edge += sum(rng.normal() * np.cos(k * t) + rng.normal() * np.sin(k * t) for k in range(60, 420)) * 0.32
edge = np.clip(44 + edge, 4, 92)
alpha = np.clip(np.arange(wide)[None, :] - edge[:, None] + 0.5, 0, 1)
alpha = cv2.resize((alpha * 255).astype(np.uint8), (50, 1200), interpolation=cv2.INTER_AREA)
save(Image.fromarray(np.dstack([np.full((1200, 50, 3), 255, np.uint8), alpha]), "RGBA"), "torn", 40, alpha_quality=80)

# The marbled cover of a composition book: torn, rounded blots, close together, repeating both ways.
n = 1024
rng = np.random.default_rng(12)
f = np.hypot(*np.meshgrid(np.fft.fftfreq(n), np.fft.fftfreq(n))) * n


def band(low, high):
    x = np.fft.fft2(rng.normal(size=(n, n))) * (np.exp(-((f / high) ** 2)) - np.exp(-((f / low) ** 2)))
    x = np.fft.ifft2(x).real
    return x / x.std()


blots = band(9, 34) + 0.36 * band(40, 120) - 0.02
mask = np.clip(blots * 5.5 + 0.5, 0, 1)
mask = cv2.resize((mask * 255).astype(np.uint8), (640, 640), interpolation=cv2.INTER_AREA)
white = np.full((640, 640, 3), 255, np.uint8)
save(Image.fromarray(np.dstack([white, mask]), "RGBA"), "marble", 60, alpha_quality=60)
