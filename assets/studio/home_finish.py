"""Painted finish for the homepage: the giant mug (mug.py), the Moon and its ship (moon.py)."""

import cv2
import numpy as np
import scipy.ndimage as nd
from PIL import Image

from look import load, rgb, tone, wash
from paths import REPO, WORK

OUT = REPO / "public/images/home"
OUT.mkdir(parents=True, exist_ok=True)


def straight(name, gain):
    """Colour without its edges mixed into black, and the alpha on its own."""
    c = rgb(load(f"{WORK}/{name}.exr"), "Combined")
    a = np.clip(c[..., 3], 0, 1)
    q = np.where(a[..., None] > 1e-3, c[..., :3] / np.maximum(a[..., None], 1e-3), 0)
    near = nd.distance_transform_edt(a < 0.5, return_distances=False, return_indices=True)
    s = tone(q * gain)
    return np.where((a < 0.5)[..., None], s[near[0], near[1]], s), a


def rgba(s, a):
    return Image.fromarray((np.dstack([s, a]) * 255).round().clip(0, 255).astype(np.uint8), "RGBA")


# The mug, and a mask of the part of the coffee you can see. Both are cut to the same box.
s, a = straight("mug-mug", 1.22)
mug = rgba(s, a)
box = mug.getbbox()
drink = np.clip(rgb(load(f"{WORK}/mug-coffee.exr"), "Combined")[..., 0], 0, 1)
W, H = box[2] - box[0], box[3] - box[1]
mug.crop(box).save(OUT / "mug.webp", quality=88, method=6)
rgba(np.zeros((*drink.shape, 3)), drink).crop(box).resize((W // 2, H // 2), Image.LANCZOS).save(OUT / "mug-coffee.webp", quality=90, method=6)
n = mug.width
cx, cy, rx, ry = 0.4480 * n - box[0], 0.2643 * n - box[1], 0.2600 * n, 0.1325 * n
print("mug", (W, H), "coffee: left %.2f%% top %.2f%% width %.2f%%, squashed to %.4f" % ((cx - rx) / W * 100, (cy - ry) / H * 100, 2 * rx / W * 100, ry / rx))

s, a = straight("moon-ship", 1.12)
ship = rgba(s, a)
ship = ship.crop(ship.getbbox())
ship.save(OUT / "ship.webp", quality=90, method=6)
print("ship", ship.size)

# The Moon: cream where the sun reaches, indigo where it does not.
s, a = straight("moon-ground", 1.22)
v = s @ np.array((0.3, 0.55, 0.15))
stops = ((0.0, (18, 18, 48)), (0.16, (46, 47, 98)), (0.34, (104, 99, 142)), (0.55, (178, 166, 172)), (0.78, (233, 218, 194)), (1.0, (255, 248, 226)))
grade = np.stack([np.interp(v, [p for p, _ in stops], [c[k] for _, c in stops]) for k in range(3)], -1)
paint = s * 255
h, w = v.shape
colour = np.zeros((h, w), np.float32)  # the flag keeps its own colours
colour[round(0.655 * h) : round(0.785 * h), round(0.267 * w) : round(0.364 * w)] = 1
colour *= np.clip((np.abs(paint[..., 0] - paint[..., 2]) - 26) / 16, 0, 1) + (v > 0.52) * (np.abs(paint[..., 0] - paint[..., 2]) < 20)
colour = cv2.GaussianBlur(np.clip(colour, 0, 1), (0, 0), 1.2)[..., None]
im = wash((grade * (1 - colour) + np.clip(paint * 1.25 + 8, 0, 255) * colour).astype(np.float32))
moon = rgba(im / 255, a)
moon.save(OUT / "moon.webp", quality=84, method=6)
w, h = moon.size
moon.crop((round(w * 0.20), 0, round(w * 0.86), h)).resize((900, round(900 * h / (w * 0.66)))).save(OUT / "moon-m.webp", quality=82, method=6)
print("moon", moon.size)
