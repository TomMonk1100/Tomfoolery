"""Cuts the page's clouds out of the site's own sky paintings, and draws the
night's stars and haze. Writes public/images/weather/. Run from the repo root:
    python3 -I scripts/make-sky-weather.py
"""
import random
from PIL import Image, ImageFilter
import numpy as np

SRC, OUT = 'public/images/places/', 'public/images/weather/'
rng = np.random.default_rng(1100)

def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

def noise(w, h, cell):
    n = rng.random((max(2, h // cell), max(2, w // cell)))
    return np.asarray(Image.fromarray((n * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC), float) / 255

def envelope(w, h):
    """Falls to nothing well inside the edges, raggedly, so no cut ever shows."""
    y, x = np.mgrid[0:h, 0:w]
    r = np.hypot((x / (w - 1) - .5) * 2, (y / (h - 1) - .5) * 2)
    r = r + (noise(w, h, 90) - .5) * .5 + (noise(w, h, 34) - .5) * .2
    e = 1 - smooth(.35, .98, r)
    edge = smooth(0, .1, np.minimum(x, w - 1 - x) / w) * smooth(0, .12, np.minimum(y, h - 1 - y) / h)
    return e * edge

def cloudiness(name, warm):
    """How much cloud each pixel holds: how far it is from the clear sky of its row."""
    im = np.asarray(Image.open(SRC + name).convert('RGB'), float)[:900]
    v = im[..., 0] - (.55 * im[..., 2] if warm else 0)
    lo = np.percentile(v, 6, axis=1)
    lo = np.convolve(np.pad(lo, 60, 'edge'), np.ones(121) / 121, 'valid')
    hi = np.percentile(v, 98, axis=1)
    hi = np.convolve(np.pad(hi, 60, 'edge'), np.ones(121) / 121, 'valid')
    return np.clip((v - lo[:, None]) / np.maximum(hi - lo, 38)[:, None], 0, 1)

def save(rgb, a, name, width, q, aq=None, stretch=1):
    im = Image.fromarray(np.dstack([rgb, a * 255]).clip(0, 255).astype(np.uint8), 'RGBA')
    im = im.resize((width, round(im.height * width / im.width / stretch)), Image.LANCZOS)
    im.save(OUT + name, 'WEBP', quality=q, alpha_quality=aq or q, method=6)

def cloud(src, box, name, width, warm=False, flip=False):
    a = cloudiness(src, warm)[box[1]:box[3], box[0]:box[2]]
    if flip:
        a = a[:, ::-1]
    h, w = a.shape
    a = smooth(.04, .92, a) ** (.7 if warm else 1) * envelope(w, h)
    a = np.clip(a / max(np.percentile(a, 99.3), .01), 0, 1)
    soft = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(14)), float) / 255
    # Lit from above: where the cloud thins upwards is bright, its underside is shaded.
    above = np.roll(soft, 26, axis=0)
    above[:26] = 0
    under = np.clip((above - soft) * 2.6 + .35, 0, 1)[..., None]
    if warm:
        top, base = np.array([255, 240, 202]), np.array([230, 164, 180])
        under = 1 - under  # the low sun lights them from below
        rgb = base + (top - base) * np.clip(under * 1.25 - .1, 0, 1)
    else:
        top, base = np.array([255, 255, 255]), np.array([174, 201, 231])
        rgb = top + (base - top) * smooth(.3, .95, under)
    save(rgb, a, name, width, 58, stretch=1.5 if warm else 1)

cloud('town-day-sky.webp', (330, 60, 1570, 720), 'cumulus-1.webp', 800)
cloud('ranch-day-sky.webp', (0, 0, 960, 620), 'cumulus-2.webp', 640)
cloud('ranch-day-sky.webp', (940, 0, 1500, 330), 'cumulus-3.webp', 480)
cloud('lake-day-sky.webp', (60, 0, 1400, 600), 'wisp.webp', 720)
cloud('ranch-dusk-sky.webp', (0, 250, 1150, 900), 'streak-1.webp', 800, warm=True)
cloud('ranch-dusk-sky.webp', (720, 280, 1672, 760), 'streak-2.webp', 640, warm=True)
cloud('ranch-dusk-sky.webp', (840, 0, 1650, 380), 'streak-3.webp', 560, warm=True)

# The faint milky band: a ragged slant of haze, mottled by darker lanes.
W, H = 420, 420
y, x = np.mgrid[0:H, 0:W]
u, v = (x + y) / 2 / W - .5, (x - y) / W
u, v = (x - W / 2) * .5 / W + (y - H / 2) * .87 / H, (x - W / 2) * .87 / W - (y - H / 2) * .5 / H
fbm = noise(W, H, 130) * .55 + noise(W, H, 64) * .3 + noise(W, H, 32) * .15
band = np.exp(-((u + (fbm - .5) * .2) / .12) ** 2)
a = np.clip(band * (.25 + smooth(.25, .85, fbm)), 0, 1) * (1 - smooth(.15, .49, np.hypot(x / W - .5, y / H - .5)))
dust = (rng.random((H, W)) > .997) * band * (1 - smooth(.2, .45, np.hypot(x / W - .5, y / H - .5)))
a = np.clip(a * .55 + dust * .7, 0, 1)
rgb = np.array([120, 134, 214]) + (np.array([232, 226, 255]) - [120, 134, 214]) * np.clip(dust + (fbm - .5), 0, 1)[..., None]
save(rgb, a, 'milky.webp', 420, 50, aq=92)

# Two star tiles of different sizes, laid over each other so no repeat can be seen.
def stars(name, size, faint, bright, seed):
    r = random.Random(seed)
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 {size} {size}">']
    tints = ['#fff', '#f8efdd', '#cdd8ff', '#ffdfb8']
    for _ in range(faint):
        out.append(f'<circle cx="{r.uniform(3, size - 3):.0f}" cy="{r.uniform(3, size - 3):.0f}" r="{r.uniform(.5, .95):.2f}" fill="{r.choice(tints)}" opacity="{r.uniform(.25, .7):.2f}"/>')
    for _ in range(bright):
        cx, cy, c = r.uniform(14, size - 14), r.uniform(14, size - 14), r.choice(tints)
        out.append(f'<circle cx="{cx:.0f}" cy="{cy:.0f}" r="6" fill="{c}" opacity=".08"/><circle cx="{cx:.0f}" cy="{cy:.0f}" r="{r.uniform(1.1, 1.6):.1f}" fill="{c}" opacity=".9"/>')
    open(OUT + name, 'w').write(''.join(out) + '</svg>\n')

stars('stars-a.svg', 620, 62, 4, 7)
stars('stars-b.svg', 940, 100, 5, 21)
