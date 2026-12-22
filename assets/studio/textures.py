# Flat pictures used inside the lab scene: chalkboard, lens, eye chart, maze, scope, labels.
import numpy as np
from paths import REPO, WORK
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont, ImageFilter

R = f"{REPO}/"


def ttf(src, dst):
    f = TTFont(src)
    f.flavor = None
    f.save(dst)
    return dst


HAND = ttf(
    R + "node_modules/@fontsource-variable/shantell-sans/files/shantell-sans-latin-wght-normal.woff2",
    f"{WORK}/tex/hand.ttf",
)
GIANT = ttf(
    R + "node_modules/@fontsource/gasoek-one/files/gasoek-one-latin-400-normal.woff2", f"{WORK}/tex/giant.ttf"
)
ttf(
    R + "node_modules/@fontsource-variable/overpass/files/overpass-latin-wght-normal.woff2",
    f"{WORK}/tex/road.ttf",
)


def hand(px, w=500):
    f = ImageFont.truetype(HAND, px)
    try:
        f.set_variation_by_axes([w])
    except Exception as e:
        print(e)
    return f


rng = np.random.default_rng(4)
STOPS = [
    (0, (27, 22, 64)),
    (0.2, (78, 46, 132)),
    (0.42, (196, 74, 130)),
    (0.62, (244, 134, 74)),
    (0.82, (255, 206, 106)),
    (1, (255, 246, 214)),
]


def ramp(t):
    t = np.clip(t, 0, 1)
    xs = [s[0] for s in STOPS]
    return np.stack([np.interp(t, xs, [s[1][k] for s in STOPS]) for k in range(3)], -1)


# --- lens: a slow whirl of the lab's colours
N = 1024
y, x = np.mgrid[0:N, 0:N] / N * 2 - 1
r = np.hypot(x, y)
a = np.arctan2(y, x)
import scipy.ndimage as nd


def fbm(s, seed):
    o = 0
    g = np.random.default_rng(seed)
    for k, (sc, w) in enumerate(((s, 1), (s * 2, 0.5), (s * 4, 0.25))):
        q = g.normal(size=(sc, sc))
        q = nd.zoom(np.pad(q, 1, mode="wrap"), N / sc, order=3)[:N, :N]
        o = o + q * w
    return o


n1, n2 = fbm(5, 1), fbm(6, 2)
sw = a + 3.4 * np.log(r + 0.06) + 0.5 * n1 * 0.5
arms = 0.5 + 0.5 * np.sin(3 * sw + n2 * 0.5)
fil = (0.5 + 0.5 * np.sin(9 * sw + n1 * 1.4)) ** 3
v = (
    0.10
    + 0.55 * np.exp(-((r / 0.33) ** 2))
    + 0.38 * arms * np.exp(-(((r - 0.46) / 0.34) ** 2))
    + 0.16 * fil * np.exp(-(((r - 0.55) / 0.3) ** 2))
)
v += 0.55 * np.exp(-((r / 0.10) ** 2))
v *= np.clip((1.02 - r) / 0.12, 0, 1) * 0.9 + 0.1
Image.fromarray(ramp(v).astype(np.uint8)).save(f"{WORK}/tex/lens.png")
# --- chalkboard
W, H = 1600, 1100
im = Image.new("L", (W, H), 0)
d = ImageDraw.Draw(im)


def t(xy, s, px, w=500, f=230, **k):
    d.text(xy, s, font=hand(px, w), fill=f, **k)


t((95, 40), "6174", 300, 760, 250)
t((985, 70), "495", 170, 700, 205)
t((990, 250), "(3 digits)", 50, 420, 160)
t((100, 385), "biggest first, smallest first,", 56, 450, 195)
t((100, 452), "subtract, do it again.", 56, 450, 195)
t((985, 385), "8532", 72, 560, 215)
t((985, 455), "− 2358", 72, 560, 215, anchor="la")
d.line((960, 552, 1240, 556), fill=215, width=7)
t((985, 560), "6174", 72, 740, 240)
d.arc((1230, 400, 1470, 600), -80, 120, fill=205, width=8)
d.polygon([(1292, 585), (1318, 560), (1330, 606)], fill=205)
t((100, 570), "3n + 1", 128, 700, 225)
t((100, 725), "always ends at 1 ?", 54, 450, 180)
pts = [27]
while pts[-1] != 1:
    pts.append(pts[-1] * 3 + 1 if pts[-1] % 2 else pts[-1] // 2)
L = np.log(np.array(pts))
X = np.linspace(600, 1500, len(L))
Y = 850 - (L / L.max()) * 170
d.line(list(zip(X.tolist(), Y.tolist())), fill=200, width=6, joint="curve")
A = np.asarray(im.filter(ImageFilter.GaussianBlur(1.1))).astype(np.float32) / 255
g = nd.gaussian_filter(rng.normal(size=(H, W)), 1.0)
g /= g.std()
A = A * np.clip(0.82 + 0.22 * g, 0, 1.1)
smear = (
    nd.gaussian_filter(A, (6, 26)) * 0.35
    + nd.gaussian_filter(np.abs(nd.gaussian_filter(rng.normal(size=(H, W)), (10, 60))), 4) * 2.2
)
base = np.array((30, 52, 46), np.float32)
dust = np.array((206, 214, 200), np.float32)
sm = np.clip(smear, 0, 0.3)[..., None]
o = base * (1 - sm) + dust * sm
A = np.clip(A, 0, 1)[..., None]
o = o * (1 - A) + np.array((246, 241, 224), np.float32) * A
Image.fromarray(np.clip(o, 0, 255).astype(np.uint8)).save(f"{WORK}/tex/chalk.png")
# --- eye chart
im = Image.new("RGB", (500, 680), (244, 236, 214))
d = ImageDraw.Draw(im)
f = lambda px: ImageFont.truetype(f"{WORK}/tex/road.ttf", px)
for y0, s, px in (
    (28, "E", 210),
    (236, "F P", 124),
    (366, "T O Z", 84),
    (464, "L P E D", 58),
    (538, "P I P I P", 42),
    (596, "S P R O U T", 28),
):
    ft = f(px)
    ft.set_variation_by_axes([800])
    d.text((250, y0), s, font=ft, fill=(44, 30, 40), anchor="ma")
im.save(f"{WORK}/tex/eyes.png")
# --- maze (really solvable, carved by depth-first search)
n = 15
import random

random.seed(7)
cell = np.ones((2 * n + 1, 2 * n + 1), bool)
st = [(0, 0)]
cell[1, 1] = 0
seen = {(0, 0)}
while st:
    cx, cy = st[-1]
    o = [
        (dx, dy)
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
        if 0 <= cx + dx < n and 0 <= cy + dy < n and (cx + dx, cy + dy) not in seen
    ]
    if not o:
        st.pop()
        continue
    dx, dy = random.choice(o)
    cell[2 * cy + 1 + dy, 2 * cx + 1 + dx] = 0
    nx = (cx + dx, cy + dy)
    seen.add(nx)
    cell[2 * nx[1] + 1, 2 * nx[0] + 1] = 0
    st.append(nx)
m = np.where(cell[..., None], np.array((236, 178, 92)), np.array((52, 32, 44))).astype(np.uint8)
Image.fromarray(m).resize((620, 620), Image.NEAREST).save(f"{WORK}/tex/maze.png")
# --- scope trace
im = Image.new("RGB", (512, 384), (10, 30, 28))
d = ImageDraw.Draw(im)
for k in range(1, 8):
    d.line((k * 64, 0, k * 64, 384), fill=(24, 64, 58), width=2)
for k in range(1, 6):
    d.line((0, k * 64, 512, k * 64), fill=(24, 64, 58), width=2)
X = np.arange(0, 512)
Y = 192 - 110 * np.sin(X / 512 * 2 * np.pi * 3) * np.exp(-(((X - 256) / 190) ** 2)) - 22 * np.sin(X / 9)
g = Image.new("L", (512, 384), 0)
ImageDraw.Draw(g).line(list(zip(X.tolist(), Y.tolist())), fill=255, width=9)
G = np.asarray(g).astype(np.float32) / 255
B = nd.gaussian_filter(G, 9) * 1.6
o = np.asarray(im).astype(np.float32) + np.clip(G + B, 0, 1)[..., None] * np.array((130, 240, 170))
Image.fromarray(np.clip(o, 0, 255).astype(np.uint8)).save(f"{WORK}/tex/scope.png")
# --- Pip's portrait, from Pip's own piece
p = Image.open(R + "public/images/projects/pip-3d.png").convert("RGB").crop((560, 60, 990, 640))
p.save(f"{WORK}/tex/portrait.png")
# --- rug
N2 = 1400
y, x = np.mgrid[0 : N2 // 2, 0:N2]
u = x / N2 * 2 - 1
v = y / (N2 // 2) * 2 - 1
r = np.hypot(u, v)
bands = np.zeros(r.shape + (3,), np.float32)
col = [
    (94, 28, 44),
    (214, 150, 70),
    (38, 34, 84),
    (226, 186, 120),
    (122, 38, 52),
    (206, 128, 64),
    (58, 40, 92),
]
ed = [0, 0.30, 0.34, 0.52, 0.56, 0.80, 0.86, 1.01]
for k in range(7):
    bands[(r >= ed[k]) & (r < ed[k + 1])] = col[k]
th = np.arctan2(v, u)
pet = (np.sin(th * 12) > 0.2) & (r > 0.38) & (r < 0.49)
bands[pet] = (196, 84, 76)
di = np.abs(((th * 24 / np.pi) % 2) - 1) + np.abs((r - 0.68) / 0.09) < 0.8
bands[di] = (236, 200, 134)
star = r < 0.24 * (0.72 + 0.28 * np.cos(th * 8))
bands[star] = (226, 170, 84)
w = nd.gaussian_filter(rng.normal(size=r.shape), (0, 0.7))
bands *= (1 + 0.10 * w / w.std() * 0.6)[..., None]
Image.fromarray(np.clip(bands, 0, 255).astype(np.uint8)).save(f"{WORK}/tex/rug.png")


def cap(name, s, px, w, h, bg=(240, 228, 198), fg=(52, 34, 44), wt=600):
    im = Image.new("RGB", (w, h), bg)
    ImageDraw.Draw(im).text((w / 2, h / 2), s, font=hand(px, wt), fill=fg, anchor="mm", align="center")
    im.save(f"{WORK}/tex/{name}.png")


cap("shake", "do not shake", 120, 900, 190)
cap("crate", "LIVE\nPRIMES", 150, 620, 520, (150, 98, 58), (58, 34, 34), 800)
cap("flip", "mind the flip", 110, 820, 180)
cap("fresh", "fresh! still warm", 110, 960, 190)
