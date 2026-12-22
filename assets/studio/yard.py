"""Scout and Theo for the front yard: Scout's tail on its own so it can wag, and a clump of grass to stand behind.

Run pets.py first.
"""

import math
import random

import numpy as np
from PIL import Image, ImageDraw

from paths import CUTOUTS

scout = Image.open(CUTOUTS / "pet-scout.webp").convert("RGBA")
W, H = scout.size


def shape(points):
    m = Image.new("L", (W * 2, H * 2))
    ImageDraw.Draw(m).polygon([(x * 2, y * 2) for x, y in points], fill=255)
    return np.asarray(m.resize((W, H), Image.BOX), np.float32) / 255


# the tail runs from the rump to the right edge; it gets a little extra to tuck behind the body
outer = [
    (600, 168),
    (655, 232),
    (705, 275),
    (760, 292),
    (760, 350),
    (700, 352),
    (640, 306),
    (612, 293),
    (597, 287),
]
rump = [(595, 262), (592, 232), (583, 200), (572, 176)]
pixels = np.asarray(scout, np.float32)
body, tail = pixels.copy(), pixels.copy()
body[..., 3] *= 1 - shape(outer + rump)
tail[..., 3] *= shape(outer + [(x - 16, y + 2) for x, y in rump])
Image.fromarray(body.astype(np.uint8)).save(CUTOUTS / "pet-scout-body.webp", quality=88, method=6)
tail = Image.fromarray(tail.astype(np.uint8)).crop((556, 168, 760, 356))
tail.save(CUTOUTS / "pet-scout-tail.webp", quality=88, method=6)

# a clump of dry Texas grass: blades from the back to the front, darker at the back
random.seed(8)
S = 4
w, h = 340, 120
tuft = Image.new("RGBA", (w * S, h * S))
pen = ImageDraw.Draw(tuft)
COLORS = ["#4F5A24", "#66702F", "#7F8A3A", "#9A9A45", "#B5AC55", "#CDBF6C"]
blades = 210
for i in range(blades):
    near = i / blades
    x = w * (0.5 + random.triangular(-0.47, 0.47, 0))
    tall = h * random.uniform(0.32, 0.92) * (1 - 0.75 * abs(x / w - 0.5) ** 1.3) * (1.08 - 0.42 * near)
    lean = (x / w - 0.5) * 62 + random.uniform(-17, 17)
    base = h - 3 - random.uniform(0, 5) + 4 * near
    thick = random.uniform(1.0, 2.1)
    left, right = [], []
    for k in range(9):
        t = k / 8
        px, py = x + lean * t**1.7, base - tall * (t - 0.10 * t * t * abs(lean) / 30)
        half = thick * (1 - t) ** 0.7
        left.append(((px - half) * S, py * S))
        right.append(((px + half) * S, py * S))
    color = COLORS[min(5, max(0, int(near * 4.2 + random.uniform(-0.6, 1.8))))]
    pen.polygon(left + right[::-1], fill=color, outline="#3C4320" if random.random() < 0.3 else None)
tuft = tuft.resize((w, h), Image.LANCZOS)
tuft.save(CUTOUTS / "tuft.webp", quality=86, method=6)
print("yard", body.shape, tail.size, tuft.size)
