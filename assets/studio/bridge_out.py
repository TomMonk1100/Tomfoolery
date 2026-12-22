"""Takes one span out of the painted lake bridge, for the page that isn't there.

Writes a small patch for each light that lies over the lake painting. The CSS
in src/pages/404.astro places it, so keep BOX in step with it.
"""

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from paths import REPO

PLACES = REPO / "public/images/places"
BOX = (636, 500, 852, 640)  # the patch, on the 1672 x 940 painting
K = 4  # drawn at four times the size, then brought down


def poly(points, blur=1.2):
    """A soft mask from points measured on a 4x enlargement that starts at (520, 470)."""
    im = Image.new("L", (1672 * K, 940 * K))
    ImageDraw.Draw(im).polygon([(520 * K + x, 470 * K + y) for x, y in points], fill=255)
    im = im.filter(ImageFilter.GaussianBlur(blur)).resize((1672, 940), Image.LANCZOS)
    return np.asarray(im, np.float32)[..., None] / 255


deck = [
    (300, 268),
    (640, 236),
    (1420, 166),
    (1420, 318),
    (1235, 330),
    (1100, 345),
    (860, 378),
    (575, 412),
    (300, 452),
]
left = [
    (200, 200),
    (596, 240),
    (606, 262),
    (590, 284),
    (612, 300),
    (594, 322),
    (604, 344),
    (584, 372),
    (590, 420),
    (200, 480),
]
right = [
    (1212, 180),
    (1222, 214),
    (1206, 232),
    (1226, 252),
    (1212, 274),
    (1230, 300),
    (1216, 330),
    (1500, 330),
    (1500, 160),
]
# two piers stay standing in the water with nothing on top of them
piers = [
    [
        (738, 398),
        (742, 380),
        (776, 376),
        (788, 366),
        (836, 362),
        (862, 366),
        (862, 402),
        (853, 404),
        (855, 470),
        (738, 470),
    ],
    [
        (982, 366),
        (1010, 352),
        (1040, 340),
        (1072, 334),
        (1096, 338),
        (1096, 368),
        (1088, 372),
        (1088, 440),
        (982, 440),
    ],
]
gone = [(560, 225), (1250, 160), (1250, 345), (560, 425)]

for light in ("day", "dusk", "night"):
    land = np.asarray(Image.open(PLACES / f"lake-{light}.webp").convert("RGB"), np.float32)
    # open water from the right of the painting, matched row by row to the water around the bridge
    x0, y0, x1, y1 = BOX
    water = land.copy()
    src = land[y0 + 46 : y1 + 46, x0 + 470 : x1 + 470]
    top = land[508:516, 640:900].mean((0, 1))
    low = land[600:612, 860:1000].mean((0, 1))
    t = np.clip((np.arange(y0, y1) - 512) / 94, 0, 1)[:, None, None]
    water[y0:y1, x0:x1] = src - cv2.GaussianBlur(src, (0, 0), 22) + top * (1 - t) + low * t
    out = land * (1 - poly(gone)) + water * poly(gone)
    for p in piers:
        m = poly(p, 0.8)
        out = out * (1 - m) + land * m
    # the span that fell: still hanging from the left side by its steel
    m = cv2.getRotationMatrix2D((520 + 596 / K, 470 + 330 / K), -27, 1)
    slab = [(590, 262), (742, 246), (752, 268), (738, 292), (756, 318), (742, 352), (596, 372)]
    fell = cv2.warpAffine(land, m, (1672, 940), flags=cv2.INTER_CUBIC) * 0.9
    fm = cv2.warpAffine(poly(slab, 0.8)[..., 0], m, (1672, 940))[..., None]
    sink = np.clip((575 - np.arange(940, dtype=np.float32)) / 9, 0, 1)[:, None, None]
    out = out * (1 - fm * sink) + fell * fm * sink
    ends = np.maximum(poly(left, 0.8), poly(right, 0.8)) * poly(deck, 0.8)
    out = out * (1 - ends) + land * ends

    im = (
        Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))
        .crop(BOX)
        .resize(((x1 - x0) * K, (y1 - y0) * K), Image.LANCZOS)
    )
    d = ImageDraw.Draw(im)
    dark = {"day": (74, 62, 54), "dusk": (52, 34, 40), "night": (12, 12, 26)}[light]
    rust = {"day": (124, 72, 44), "dusk": (92, 46, 44), "night": (30, 24, 38)}[light]
    at = lambda x, y: ((520 - x0) * K + x, (470 - y0) * K + y)
    for pts in (
        [(598, 316), (606, 344), (586, 374), (580, 372), (596, 344), (588, 318)],
        [
            (1222, 252),
            (1212, 274),
            (1230, 300),
            (1218, 326),
            (1226, 327),
            (1240, 300),
            (1222, 274),
            (1232, 252),
        ],
    ):
        d.polygon([at(*p) for p in pts], fill=dark)
    for x, y, dx, dy in (
        (600, 300, 30, 14),
        (602, 322, 26, 24),
        (598, 340, 34, 10),
        (1216, 262, -30, 10),
        (1220, 282, -24, 18),
        (1218, 304, -34, 8),
    ):
        d.line([at(x, y), at(x + dx * 0.6, y + dy * 0.2), at(x + dx, y + dy)], fill=rust, width=3)
    im = im.resize((x1 - x0, y1 - y0), Image.LANCZOS)
    a = np.zeros((y1 - y0, x1 - x0), np.float32)
    a[4:-4, 4:-4] = 1
    a = cv2.GaussianBlur(a, (0, 0), 2)
    Image.fromarray(np.dstack([np.asarray(im), (a * 255).astype(np.uint8)]), "RGBA").save(
        PLACES / f"lake-{light}-out.webp", quality=90, method=6
    )
    print(light)
