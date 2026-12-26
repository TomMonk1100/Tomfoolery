"""Trims and finishes the pictures from heights.py for /height, and prints their sizes."""

import sys

import numpy as np
import scipy.ndimage as nd
from look import load, rgb, tone
from paths import REPO, WORK
from PIL import Image, ImageDraw, ImageFilter

OUT = REPO / "public/images/heights"
OUT.mkdir(parents=True, exist_ok=True)
NAMES = "tom wave you you-blue you-plum mug penguin fridge door stop hoop giraffe windmill saturn goliath cart letter watchtower covenant boaz image ark".split()


def grade(x):
    """Deeper shadows and a little more colour, so everything has the same weight."""
    x = np.clip(x, 0, 1)
    x = x * 0.45 + (x * x * (3 - 2 * x)) * 0.55
    grey = x.mean(-1, keepdims=True)
    return np.clip(grey + (x - grey) * 1.12, 0, 1)


def finish(name, gain=1.4):
    c = rgb(load(f"{WORK}/heights-{name}.exr"), "Combined")
    a = np.clip(c[..., 3], 0, 1)
    q = np.where(a[..., None] > 1e-3, c[..., :3] / np.maximum(a[..., None], 1e-3), 0)
    near = nd.distance_transform_edt(a < 0.5, return_distances=False, return_indices=True)
    s = grade(tone(q * gain))
    s = np.where((a < 0.5)[..., None], s[near[0], near[1]], s)
    return Image.fromarray((np.dstack([s, a]) * 255).round().astype(np.uint8), "RGBA")


def crown(im):
    """Puts Tom's own head, cut out of the About photo, on the shoulders. The crown is at 2.032 m."""
    metre = im.height / (2.032 * 1.02)
    head = Image.open("tom-head.webp")
    tall = round(0.36 * metre)
    head = head.resize((round(head.width * tall / head.height), tall), Image.LANCZOS)
    at = round((im.width - head.width) / 2), round(im.height / 2 - 1.016 * metre)
    under = Image.new("L", im.size)  # the shade of the beard on the collar
    under.paste(head.getchannel("A"), (at[0] - 4, at[1] + 9))
    dim = 1 - 0.5 * np.asarray(under.filter(ImageFilter.GaussianBlur(6))) / 255
    px = np.asarray(im).astype(float)
    px[..., :3] *= dim[..., None]
    im = Image.fromarray(px.round().astype(np.uint8), "RGBA")
    im.alpha_composite(head, at)
    return im


names = sys.argv[1:] or NAMES
done = {n: finish(n) for n in names}
done = {n: crown(im) if n in ("tom", "wave") else im for n, im in done.items()}
for n, im in done.items():
    box = im.getchannel("A").point(lambda v: 255 * (v > 40)).getbbox()
    if n in ("tom", "wave"):  # both poses keep one frame, so Tom's feet don't move
        half = 0
        for k in ("tom", "wave"):
            b = done[k].getchannel("A").point(lambda v: 255 * (v > 40)).getbbox()
            half = max(half, done[k].width / 2 - b[0], b[2] - done[k].width / 2)
        box = (round(im.width / 2 - half), box[1], round(im.width / 2 + half), box[3])
    im = im.crop(box)
    im.save(OUT / f"{n}.webp", quality=88, method=6)
    print(n, im.size)
    if n in ("tom", "wave", "you"):
        continue
    im.thumbnail((400, 260))
    im.save(OUT / f"{n}-s.webp", quality=84, method=6)

# A card out of Tom's hand: the photo squared up, with its round corners back.
if len(sys.argv) < 2:
    photo = Image.open(REPO / "public/images/cutouts/card-slowpoke-psyduck.webp").convert("RGB")
    w, h = 460, 642
    card = photo.transform((w, h), Image.QUAD, (82, 12, 61, 681, 559, 681, 543, 12), Image.BICUBIC)
    mask = Image.new("L", (w * 4, h * 4))
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, w * 4 - 1, h * 4 - 1), 88, fill=255)
    card.putalpha(mask.resize((w, h), Image.LANCZOS))
    card.save(OUT / "card.webp", quality=86, method=6)
    pencil = Image.open(REPO / "public/images/desk/pencil.webp").convert("RGBA").rotate(-90, expand=True)
    pencil.save(OUT / "pencil.webp", quality=88, method=6)
    for name, im in (("card", card), ("pencil", pencil)):
        im.thumbnail((400, 260))
        im.save(OUT / f"{name}-s.webp", quality=84, method=6)
