"""Pip's laboratory, built inside the ranch barn. Metres; x right, y away from the camera, z up. Back wall at y=3."""

import sys, os, math, random, json
from paths import WORK

import bpy, kit
from kit import *

A = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
opt = dict(a.split("=") for a in A)
G = opt.get("group", "warm")
kit.GROUP = G
W = int(opt.get("w", 960))
H = W * 9 // 16
SPP = int(opt.get("spp", 48))
OUT = opt.get("out", f"{WORK}/r/{G}.exr")
kit.TEX = f"{WORK}/tex/"
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(11)
P = math.pi
R = random.uniform

floor_w = wood("floor", "#4A2A1E", "#8A5532", "#C08A52", 0.62, 0.30)
wall_w = wood("wall", "#4B2B24", "#7E4A34", "#B07A4E", 0.85, 0.38, 0.5)
post_w = wood("post", "#43261C", "#7C4A2C", "#B98450", 0.8, 0.16, 0.6, 0.7)
bench_w = wood("bench", "#6A3A20", "#B3713A", "#E3AB68", 0.55, 0.20)
dark_w = wood("dark", "#2E1A1C", "#553028", "#84523A", 0.6, 0.22)
red_w = wood("red", "#5E1A18", "#A8352A", "#D9664A", 0.8, 0.22, 0.5)
cream = paint("cream", "#EBDCB8", 0.6)
iron = paint("iron", "#2B2C3C", 0.42, 0.55, 0.3, 6)
steel = brass("steel", "#A9B2C6", 0.3, "#4B5168")
br = brass()
cop = brass("copper", "#D9713F", 0.24, "#5E2418")
rope = paint("rope", "#C49A5C", 0.9, 0, 0.4, 40)
gl = glass()
clay = paint("clay", "#C4603A", 0.75, 0, 0.25, 9)
soil = paint("soil", "#3A2420", 0.95, 0, 0.4, 30)
green = paint("leaf", "#6E9A2E", 0.45, 0, 0.3, 7, "#B9D85A")
hay = wood("hay", "#8E6423", "#D2A244", "#F6D98A", 0.95, 0.25, 0.9, 3.2)
paper = paint("paper", "#F1E4C4", 0.85, 0, 0.08)
blk = paint("blk", "#1C1822", 0.5)
rubber = paint("rubber", "#231F2E", 0.55)
velvet = paint("velvet", "#7C2336", 0.9)

# ---------------------------------------------------------------- the barn
b = Boards("floor", floor_w)
x = -6.0
while x < 6:
    w = R(0.22, 0.31)
    y = -7.0
    while y < 3.05:
        L = R(1.8, 3.4)
        y2 = min(3.05, y + L)
        b.box(
            (x + w / 2, (y + y2) / 2, -0.03 + R(-0.004, 0.004)),
            (w - 0.009, y2 - y - 0.008, 0.06),
            (R(-0.004, 0.004), R(-0.006, 0.006), 0),
            0.007,
        )
        y = y2
    x += w
b.done()
WX0, WX1, WZ0, WZ1 = 1.86, 4.16, 1.72, 3.42  # the open window
b = Boards("back", wall_w)
x = -4.6
while x < 4.6:
    w = R(0.19, 0.27)
    xa, xb = x + 0.003, x + w - 0.003
    yy = 3.06 + R(-0.008, 0.008)
    if xb > WX0 and xa < WX1:
        for z0, z1 in ((0, WZ0 - 0.02), (WZ1 + 0.02, 4.6)):
            b.box(
                ((xa + xb) / 2, yy, (z0 + z1) / 2), (xb - xa, 0.05, z1 - z0), (0, R(-0.004, 0.004), 0), 0.006
            )
    else:
        b.box(((xa + xb) / 2, yy, 2.3), (xb - xa, 0.05, 4.6), (0, R(-0.004, 0.004), 0), 0.006)
    x += w
b.done()
b = Boards("sides", wall_w)
for sx in (-1, 1):
    y = -6.0
    while y < 3.1:
        w = R(0.19, 0.27)
        b.box((sx * (4.47 + R(-0.008, 0.008)), y + w / 2, 2.3), (0.05, w - 0.006, 4.6), (0, 0, 0), 0.006)
        y += w
b.done()
b = Boards("frame", post_w)
for sx in (-1, 1):
    b.box((sx * 3.86, 0.92, 2.2), (0.24, 0.24, 4.4), bev=0.018)
    b.box((sx * 4.34, 2.92, 2.2), (0.2, 0.2, 4.4), bev=0.016)
    b.beam((sx * 3.80, 0.92, 2.55), (sx * 2.85, 0.92, 3.50), 0.15, 0.15)
b.box((0, 0.92, 3.55), (9, 0.24, 0.26), bev=0.018)
b.box((0, 2.93, 3.74), (9, 0.18, 0.2), bev=0.014)
b.box((0, 2.98, 1.02), (9, 0.10, 0.16), bev=0.012)
b.beam((-4.34, 2.98, 3.7), (-3.5, 2.98, 4.6), 0.12, 0.12)
b.done()
# window: frame, cross bars, sill, two shutters swung in on their hinges
b = Boards("win", bench_w)
cx, cz = (WX0 + WX1) / 2, (WZ0 + WZ1) / 2
ww, wh = WX1 - WX0, WZ1 - WZ0
b.box((cx, 2.99, WZ1 + 0.07), (ww + 0.36, 0.13, 0.15), bev=0.014)
b.box((cx, 2.93, WZ0 - 0.06), (ww + 0.46, 0.34, 0.08), bev=0.016)
for sx in (WX0 - 0.07, WX1 + 0.07):
    b.box((sx, 2.99, cz), (0.15, 0.13, wh), bev=0.014)
b.box((cx, 3.03, cz), (0.055, 0.05, wh), bev=0.01)
b.box((cx, 3.03, cz + 0.10), (ww, 0.05, 0.05), bev=0.01)
b.done()
for side, hx, phi in ((1, WX0 - 0.05, -2.42), (-1, WX1 + 0.05, math.pi + 2.12)):
    q = Boards("shutter", red_w)
    n = 5
    sw = 0.84
    for k in range(n):
        q.box((sw * (k + 0.5) / n, 0, 0), (sw / n - 0.006, 0.035, wh))
    for z in (-wh * 0.38, wh * 0.38):
        q.box((sw / 2, side * 0.032, z), (sw * 0.94, 0.03, 0.12))
    q.beam((0.07, side * 0.032, -wh * 0.31), (sw - 0.07, side * 0.032, wh * 0.31), 0.11, 0.03)
    o = q.done()
    o.matrix_world = Matrix.Translation((hx, 2.90, cz)) @ Matrix.Rotation(phi, 4, "Z")
# ---------------------------------------------------------------- hay, rug, little things on the floor
b = Boards("hay", hay)
for c, r in (
    ((-3.95, 2.3, 0.24), 0.05),
    ((-3.05, 2.42, 0.24), -0.04),
    ((-3.6, 2.4, 0.72), 0.12),
    ((3.75, 2.36, 0.24), -0.06),
    ((3.98, 2.42, 0.72), 0.16),
    ((2.85, 2.5, 0.24), 0.03),
):
    for k in range(5):
        b.box(
            (c[0], c[1] + (k - 2) * 0.092, c[2] + R(-0.008, 0.008)),
            (0.86 + R(-0.03, 0.03), 0.095, 0.47 + R(-0.015, 0.015)),
            (0, 0, r),
            0.03,
        )
o = b.done()
b = Boards("straw", hay)
for k in range(420):
    sx = random.choice((-1, 1))
    px = sx * abs(random.gauss(3.2, 0.8))
    py = random.gauss(1.4, 0.9)
    if abs(px) > 4.3 or py > 2.9:
        continue
    b.box(
        (px, py, 0.008 + R(0, 0.02)),
        (R(0.10, 0.26), 0.007, 0.005),
        (R(-0.1, 0.1), R(-0.12, 0.12), R(0, 6.3)),
        0,
    )
for bx, by, bz in (
    (-3.95, 2.0, 0.5),
    (-3.0, 2.1, 0.48),
    (-3.6, 2.1, 0.95),
    (3.75, 2.05, 0.5),
    (3.98, 2.15, 0.95),
    (2.85, 2.2, 0.5),
):
    for k in range(40):
        b.box(
            (bx + R(-0.45, 0.45), by + R(-0.05, 0.3), bz + R(-0.45, 0.02)),
            (R(0.08, 0.2), 0.006, 0.005),
            (R(-1, 1), R(-1, 1), R(0, 6.3)),
            0,
        )
b.done()
disc("rug", picture("rug", "rug.png", 0.95), (-0.02, -0.32, 0.012), 1.62, (0, 0, 0), 96, 0.74)
torus("rugrim", velvet, (-0.02, -0.32, 0.010), 1.0, 0.012, (0, 0, 0), 96, 8).scale = (1.62, 0.74, 1)

# ---------------------------------------------------------------- chalkboard and its lamp (Number & Pattern)
CB = dict(x0=-4.02, x1=-2.12, z0=1.80, z1=3.10, y=2.90)
bx, bz, bw, bh = (
    (CB["x0"] + CB["x1"]) / 2,
    (CB["z0"] + CB["z1"]) / 2,
    CB["x1"] - CB["x0"],
    CB["z1"] - CB["z0"],
)
plane("chalk", picture("chalk", "chalk.png", 0.9), (bx, CB["y"], bz), bw, bh)
b = Boards("cbf", bench_w)
for z in (CB["z0"] - 0.05, CB["z1"] + 0.05):
    b.box((bx, 2.90, z), (bw + 0.24, 0.09, 0.12), bev=0.014)
for sx in (CB["x0"] - 0.06, CB["x1"] + 0.06):
    b.box((sx, 2.90, bz), (0.12, 0.09, bh), bev=0.014)
b.box((bx, 2.80, CB["z0"] - 0.09), (bw * 0.92, 0.14, 0.035))
b.done()
for k, c in enumerate(("#F4EFE0", "#F2B8C6", "#F7DC7A")):
    cyl(
        "ck",
        paint("ck%d" % k, c, 0.9),
        (bx - 0.6 + k * 0.16, 2.79, CB["z0"] - 0.055),
        (bx - 0.5 + k * 0.16, 2.77 + 0.01 * k, CB["z0"] - 0.055),
        0.012,
        12,
    )
b = Boards("eraser", dark_w)
b.box((bx + 0.55, 2.79, CB["z0"] - 0.045), (0.17, 0.06, 0.05))
b.done()
tube("goose", iron, [(bx, 2.96, 3.42), (bx, 2.55, 3.50), (bx, 2.30, 3.52), (bx, 2.18, 3.40)], 0.016)
lathe(
    "shade",
    paint("enamel", "#1E6B57", 0.3, 0, 0.15, 5, None, 0.6),
    [(0.03, 0.10), (0.045, 0.06), (0.10, 0.03), (0.19, -0.05), (0.185, -0.052), (0.09, 0.02), (0.02, 0.05)],
    40,
    (bx, 2.18, 3.36),
    (-0.35, 0, 0),
)
ball("bulbA", glow("bulb", "#FFD9A0", 28, "warm", "#FFE8C0"), (bx, 2.18, 3.36), 0.045)
light(
    "SPOT",
    (bx, 2.10, 3.40),
    60,
    "#FFD39A",
    "warm",
    0.06,
    target=(bx, 2.95, 2.3),
    spot_size=2.3,
    spot_blend=0.8,
)

# ---------------------------------------------------------------- jars on the shelf (Swarms & Simple Rules)
SH = dict(x0=-1.80, x1=-0.52, z=(1.90, 2.62), y=2.72)
b = Boards("shelf", bench_w)
for z in SH["z"]:
    b.box(
        ((SH["x0"] + SH["x1"]) / 2, SH["y"], z - 0.022), (SH["x1"] - SH["x0"] + 0.10, 0.34, 0.044), bev=0.008
    )
for sx in (SH["x0"] + 0.10, SH["x1"] - 0.10):
    for z in SH["z"]:
        b.beam((sx, 2.98, z - 0.30), (sx, 2.62, z - 0.04), 0.035, 0.05)
        b.box((sx, 2.98, z - 0.18), (0.05, 0.04, 0.34))
b.done()
JARS = {}


def jar(name, x, z, r, h, lid=br, y=None):
    y = SH["y"] - 0.02 if y is None else y
    lathe(
        "jar_" + name,
        gl,
        [(0, 0.004), (r * 0.92, 0.004), (r, 0.03), (r, h * 0.80), (r * 0.80, h * 0.90), (r * 0.78, h)],
        40,
        (x, y, z),
    )
    lathe(
        "lid_" + name,
        lid,
        [
            (0, h + 0.055),
            (r * 0.80, h + 0.055),
            (r * 0.85, h + 0.045),
            (r * 0.85, h - 0.01),
            (r * 0.80, h - 0.012),
        ],
        40,
        (x, y, z),
    )
    JARS[name] = (x, y, z, r, h)


jar("fireflies", -1.60, SH["z"][1], 0.145, 0.36)
jar("flock", -1.15, SH["z"][1], 0.165, 0.42, cop)
jar("ants", -0.71, SH["z"][1], 0.135, 0.34)
jar("sand", -1.60, SH["z"][0], 0.150, 0.36, cop)
jar("eca", -1.16, SH["z"][0], 0.150, 0.40)
jar("pulse", -0.71, SH["z"][0], 0.140, 0.36, cop)
gold = glow("gold", "#FFC44E", 9, "jars", "#8A6A3A")
lime = glow("lime", "#C8F06A", 5, "jars", "#6A8A3A")
sky = glow("sky", "#79B8FF", 5, "jars", "#4A6A9A")
rose = glow("rose", "#FF6F9C", 6, "jars", "#8A4A60")
for n, col, pw in (
    ("fireflies", "#FFC95A", 9),
    ("flock", "#C6F07A", 5),
    ("eca", "#8FC4FF", 6),
    ("pulse", "#FF9A6A", 7),
):
    jx, jy, jz, r, h = JARS[n]
    light("POINT", (jx, jy, jz + h * 0.45), pw, col, "jars", 0.05)
jx, jy, jz, r, h = JARS["ants"]
lathe(
    "ants",
    paint("sandstone", "#D9A864", 0.95, 0, 0.3, 18),
    [(0, 0.006), (r * 0.95, 0.006), (r * 0.95, h * 0.70), (0, h * 0.74)],
    36,
    (jx, jy, jz),
)
for k in range(5):
    a0 = -1.9 + k * 0.35
    tube(
        "tun",
        paint("tunnel", "#5A3420", 0.95),
        [
            (jx + math.cos(a0 - 0.6) * r * 0.955, jy + math.sin(a0 - 0.6) * r * 0.955, jz + h * 0.70),
            (
                jx + math.cos(a0 - 0.45) * r * 0.965,
                jy + math.sin(a0 - 0.45) * r * 0.965,
                jz + h * (0.50 - 0.03 * k),
            ),
            (
                jx + math.cos(a0 - 0.2) * r * 0.965,
                jy + math.sin(a0 - 0.2) * r * 0.965,
                jz + h * (0.42 - 0.05 * (k % 3)),
            ),
            (jx + math.cos(a0 - 0.35) * r * 0.96, jy + math.sin(a0 - 0.35) * r * 0.96, jz + h * 0.16),
        ],
        0.007,
    )
jx, jy, jz, r, h = JARS["sand"]
lathe(
    "dune",
    paint("dune", "#F0A24A", 0.95, 0, 0.2, 30),
    [(0, h * 0.62), (r * 0.30, h * 0.40), (r * 0.62, h * 0.17), (r * 0.93, 0.012), (0, 0.008)],
    36,
    (jx, jy, jz),
)
jx, jy, jz, r, h = JARS["eca"]
for i in range(8):
    for j in range(i + 1):
        if (i & j) == j:
            ball("t", sky, (jx + (j - i / 2) * 0.027, jy - 0.02, jz + h * 0.70 - i * 0.028), 0.0105, seg=10)
jx, jy, jz, r, h = JARS["pulse"]
torus("pr", rose, (jx, jy, jz + h * 0.42), 0.072, 0.006)
torus("pr2", gold, (jx, jy, jz + h * 0.42), 0.042, 0.005)
ball("pc", gold, (jx, jy, jz + h * 0.42), 0.018)
plane(
    "shake",
    picture("shake", "shake.png"),
    ((SH["x0"] + SH["x1"]) / 2, 2.545, SH["z"][0] - 0.055),
    0.40,
    0.085,
)
# Pip's portrait
plane("port", picture("port", "portrait.png"), (-1.16, 2.985, 1.36), 0.30, 0.405)
b = Boards("pf", brass("gilt", "#D9A040", 0.35))
for z in (1.36 - 0.225, 1.36 + 0.225):
    b.box((-1.16, 2.97, z), (0.39, 0.05, 0.05))
for sx in (-1.16 - 0.175, -1.16 + 0.175):
    b.box((sx, 2.97, 1.36), (0.05, 0.05, 0.44))
b.done()

# ---------------------------------------------------------------- card catalogue (The Cabinet)
CA = dict(x0=-1.86, x1=-1.26, y0=1.15, y1=1.62, h=1.22)
b = Boards("cab", dark_w)
mx = (CA["x0"] + CA["x1"]) / 2
my = (CA["y0"] + CA["y1"]) / 2
cw = CA["x1"] - CA["x0"]
b.box((mx, my, CA["h"] / 2 + 0.03), (cw, CA["y1"] - CA["y0"], CA["h"] - 0.06), bev=0.012)
b.box((mx, my, CA["h"] + 0.02), (cw + 0.07, CA["y1"] - CA["y0"] + 0.07, 0.05))
b.box((mx, my, 0.04), (cw + 0.05, CA["y1"] - CA["y0"] + 0.05, 0.08))
b.done()
b = Boards("draw", bench_w)
for i in range(3):
    for j in range(6):
        ox = CA["x0"] + cw * (i + 0.5) / 3
        oz = 0.16 + j * 0.175 + 0.02
        pull = 0.10 if (i, j) == (1, 4) else 0
        b.box((ox, CA["y0"] - 0.012 - pull / 2, oz), (cw / 3 - 0.022, 0.03 + pull, 0.155), bev=0.007)
        plane("lab", paper, (ox, CA["y0"] - 0.0285 - pull, oz + 0.03), 0.085, 0.04)
        ball("kn", br, (ox, CA["y0"] - 0.045 - pull, oz - 0.030), 0.017, seg=16)
b.done()


def sprout(c, s=1.0, pot=clay, yaw=0.0):
    x, y, z = c
    lathe(
        "pot",
        pot,
        [
            (0, 0),
            (0.062 * s, 0),
            (0.082 * s, 0.12 * s),
            (0.094 * s, 0.12 * s),
            (0.094 * s, 0.15 * s),
            (0.080 * s, 0.15 * s),
            (0.076 * s, 0.125 * s),
            (0, 0.125 * s),
        ],
        32,
        c,
    )
    lathe("soil", soil, [(0, 0.134 * s), (0.05 * s, 0.130 * s), (0.077 * s, 0.124 * s)], 24, c)
    tube(
        "stem",
        green,
        [(x, y, z + 0.12 * s), (x + 0.006 * s, y, z + 0.19 * s), (x - 0.004 * s, y, z + 0.25 * s)],
        0.008 * s,
    )
    leaf("l1", green, (x - 0.004 * s, y, z + 0.245 * s), 0.17 * s, 0.050 * s, yaw + 0.25, 0.85, 0.9)
    leaf("l2", green, (x - 0.004 * s, y, z + 0.245 * s), 0.15 * s, 0.046 * s, yaw + P - 0.3, 0.7, 0.8)


sprout((mx - 0.12, my, CA["h"] + 0.045), 1.15)
lathe(
    "globe",
    paint("seaglobe", "#3E7FA8", 0.35, 0, 0.5, 9, "#8CC77A", 0.5),
    [(0.115 * math.sin(i / 16 * P), -0.115 * math.cos(i / 16 * P)) for i in range(17)],
    32,
    (mx + 0.15, my, CA["h"] + 0.21),
)
torus("gm", br, (mx + 0.15, my, CA["h"] + 0.21), 0.132, 0.008, (P / 2, 0, 0.4), 48, 8)
cyl("gs", br, (mx + 0.15, my, CA["h"] + 0.045), (mx + 0.15, my, CA["h"] + 0.085), 0.055, 24, 0.02)

# ---------------------------------------------------------------- the tank with a flip in it (Critical Points)
TK = dict(x0=-1.06, x1=-0.10, y0=0.92, y1=1.34, z0=0.70, z1=1.36, surf=1.22)
tx, ty = (TK["x0"] + TK["x1"]) / 2, (TK["y0"] + TK["y1"]) / 2
tw, td = TK["x1"] - TK["x0"], TK["y1"] - TK["y0"]
b = Boards("tstand", dark_w)
b.box((tx, ty, TK["z0"] - 0.04), (tw + 0.12, td + 0.10, 0.07))
for sx in (-1, 1):
    for sy in (-1, 1):
        b.box(
            (tx + sx * (tw / 2 - 0.02), ty + sy * (td / 2 - 0.02), TK["z0"] / 2 - 0.03),
            (0.075, 0.075, TK["z0"] - 0.06),
        )
b.box((tx, ty, 0.20), (tw, td - 0.04, 0.04))
b.done()


def panel(n, m, c, s):
    q = Boards(n, m)
    q.box(c, s, bev=0.002)
    return q.done()


for sy in (TK["y0"], TK["y1"]):
    panel("g", gl, (tx, sy, (TK["z0"] + TK["z1"]) / 2), (tw, 0.006, TK["z1"] - TK["z0"]))
for sx in (TK["x0"], TK["x1"]):
    panel("g", gl, (sx, ty, (TK["z0"] + TK["z1"]) / 2), (0.006, td, TK["z1"] - TK["z0"]))
fr = Boards("tf", br)
for z in (TK["z0"], TK["z1"]):
    for sy in (TK["y0"], TK["y1"]):
        fr.box((tx, sy, z), (tw + 0.03, 0.028, 0.028), bev=0.005)
    for sx in (TK["x0"], TK["x1"]):
        fr.box((sx, ty, z), (0.028, td + 0.03, 0.028), bev=0.005)
for sx in (TK["x0"], TK["x1"]):
    for sy in (TK["y0"], TK["y1"]):
        fr.box((sx, sy, (TK["z0"] + TK["z1"]) / 2), (0.024, 0.024, TK["z1"] - TK["z0"]), bev=0.005)
fr.done()


def liquid(name, cols, z0, z1, st):
    t = NT(name)
    gz = t.n("SeparateXYZ", {0: t.n("NewGeometry").outputs["Position"]}).outputs[2]
    f = t.n("MapRange", {0: gz, 1: z0, 2: z1, 3: 0.0, 4: 1.0}).outputs[0]
    nz = t.n(
        "TexNoise",
        {"Vector": t.n("TexCoord").outputs["Object"], "Scale": 4.0, "Detail": 4.0, "Distortion": 1.4},
    ).outputs[0]
    c = t.ramp(
        t.math("ADD", f, t.math("MULTIPLY", t.math("SUBTRACT", nz, 0.5), 0.7)),
        [(i / (len(cols) - 1), lin(h)) for i, h in enumerate(cols)],
    )
    if G == "jars":
        return t.done(t.n("Emission", {0: c, 1: st}).outputs[0])
    return t.done(kit._bsdf(t, t.mix(1.0, c, (0.5, 0.5, 0.5, 1), "MULTIPLY"), 0.15))


MID = 0.99
panel(
    "wlow",
    liquid("wl", ["#5A1F6E", "#C23E86", "#FF7FA6"], TK["z0"], MID, 1.25),
    (tx, ty, (TK["z0"] + 0.012 + MID) / 2),
    (tw - 0.016, td - 0.016, MID - TK["z0"] - 0.012),
)
panel(
    "whigh",
    liquid("wh", ["#1E7E96", "#2FB7A6", "#8CF0CF"], MID, TK["surf"], 1.15),
    (tx, ty, (MID + TK["surf"]) / 2),
    (tw - 0.016, td - 0.016, TK["surf"] - MID),
)
light("AREA", (tx, TK["y0"] - 0.03, 1.02), 5, "#F27BB0", "jars", 0.7, target=(tx, -3, 0.2))
light("POINT", (tx, ty - 0.45, 1.75), 2.5, "#7DE8D0", "jars", 0.2)
plane("flip", picture("flipl", "flip.png"), (tx, TK["y0"] - 0.075, TK["z0"] - 0.045), 0.33, 0.072)
cyl("thg", gl, (TK["x1"] + 0.07, 0.95, 0.80), (TK["x1"] + 0.07, 0.95, 1.42), 0.016, 16)
cyl(
    "thr",
    glow("merc", "#FF4E5E", 3, "jars", "#B03040"),
    (TK["x1"] + 0.07, 0.95, 0.80),
    (TK["x1"] + 0.07, 0.95, 1.12),
    0.008,
    12,
)
ball("thb", glow("merc", "#FF4E5E", 3, "jars", "#B03040"), (TK["x1"] + 0.07, 0.95, 0.79), 0.026)
tube(
    "pipe1",
    cop,
    [
        (tx - 0.2, ty, TK["z1"]),
        (tx - 0.2, ty, 1.62),
        (tx - 0.18, ty, 1.72),
        (tx, ty + 0.3, 1.72),
        (0.0, 1.9, 1.72),
        (0.0, 2.2, 1.70),
        (0.05, 2.3, 1.5),
    ],
    0.022,
)
torus("fl", br, (tx - 0.2, ty, TK["z1"] + 0.02), 0.03, 0.012, (0, 0, 0), 32, 10)

# ---------------------------------------------------------------- the Grand Unified machine
MX, MY, MZ, MR = 0.62, 2.06, 2.23, 0.90
b = Boards("mbase", dark_w)
b.box((MX, MY + 0.12, 0.52), (2.02, 0.60, 1.04), bev=0.02)
b.box((MX, MY + 0.12, 0.05), (2.16, 0.72, 0.10), bev=0.02)
b.box((MX, MY + 0.12, 1.07), (2.14, 0.70, 0.06), bev=0.016)
b.done()
b = Boards("mpan", bench_w)
for k in range(4):
    b.box((MX - 0.735 + k * 0.49, MY - 0.185, 0.52), (0.43, 0.03, 0.76), bev=0.014)
b.done()
cons = Boards("console", iron)
cons.box((MX, MY - 0.17, 1.17), (1.50, 0.30, 0.05), (0.62, 0, 0), 0.01)
cons.box((MX, MY + 0.02, 1.17), (1.50, 0.30, 0.16), bev=0.01)
cons.done()
SL = dict(c=(MX, MY - 0.215, 1.205))
b = Boards("slot", blk)
b.box(SL["c"], (1.10, 0.05, 0.02), (0.62, 0, 0), 0.006)
b.done()
b = Boards("tick", br)
for k in range(13):
    b.box(
        (MX - 0.54 + k * 0.09, MY - 0.262, 1.170),
        (0.007, 0.036 if k % 6 else 0.06, 0.008),
        (0.62, 0, 0),
        0.001,
    )
b.done()
ball("knob", br, (MX + 0.02, MY - 0.235, 1.245), 0.052)
torus("ring", br, (MX, MY, MZ), MR, 0.085, squash=1.35)
torus("ringi", iron, (MX, MY + 0.02, MZ), MR - 0.095, 0.035)
torus("ringo", iron, (MX, MY + 0.05, MZ), MR + 0.10, 0.045, squash=1.6)
disc("back", blk, (MX, MY + 0.06, MZ), MR + 0.09)
LENS = picture("lens", "lens.png", 0.3, 2.4, "machine")
disc("lens", LENS, (MX, MY + 0.01, MZ), MR - 0.10)
light("AREA", (MX, MY - 0.05, MZ), 34, "#C77BFF", "machine", 1.5, target=(MX, -6, MZ - 1.3), shape="DISK")
light("POINT", (MX, MY - 0.25, MZ), 16, "#FFB05A", "machine", 0.2)
for k in range(24):
    a = k / 24 * math.tau
    ball(
        "riv", br, (MX + math.cos(a) * (MR + 0.10), MY - 0.025, MZ + math.sin(a) * (MR + 0.10)), 0.017, seg=12
    )
face = paint("face", "#F4E6C2", 0.5, 0, 0.08)
for k in range(6):
    a = P / 2 + k * P / 3
    dx, dz = MX + math.cos(a) * (MR + 0.12), MZ + math.sin(a) * (MR + 0.12)
    if k == 3:
        continue
    lathe(
        "dial",
        br,
        [(0, 0), (0.125, 0), (0.125, 0.07), (0.118, 0.085), (0.104, 0.085), (0.102, 0.07), (0, 0.07)],
        40,
        (dx, MY - 0.03, dz),
        (P / 2, 0, 0),
    )
    disc("dface", face, (dx, MY - 0.105, dz), 0.102)
    for t_ in range(9):
        q = P * 1.25 - t_ * P * 1.5 / 8
        ball("dt", blk, (dx + math.cos(q) * 0.083, MY - 0.107, dz + math.sin(q) * 0.083), 0.005, seg=8)
    n = P * 0.5 + [0.5, -0.9, 0.2, 0, 1.1, -0.4][k]
    cyl(
        "ned",
        paint("needle", "#C22F2A", 0.5),
        (dx - math.cos(n) * 0.02, MY - 0.112, dz - math.sin(n) * 0.02),
        (dx + math.cos(n) * 0.075, MY - 0.112, dz + math.sin(n) * 0.075),
        0.0055,
        8,
        0.002,
    )
    ball("ndc", br, (dx, MY - 0.112, dz), 0.012, seg=12)
b = Boards("legs", iron)
for sx in (-1, 1):
    b.beam((MX + sx * 0.92, MY + 0.18, 1.08), (MX + sx * 0.70, MY + 0.18, 1.72), 0.12, 0.12)
    b.beam((MX + sx * 1.06, MY + 0.22, 1.08), (MX + sx * 1.06, MY + 0.22, 2.3), 0.09, 0.09)
b.done()
gear("g1", br, (MX - 1.10, MY + 0.10, 1.78), 0.27, 18, 0.05)
gear("g2", cop, (MX - 1.36, MY + 0.14, 1.46), 0.17, 12, 0.05)
cyl("ga", iron, (MX - 1.10, MY + 0.02, 1.78), (MX - 1.10, MY + 0.25, 1.78), 0.035)
cyl("gb", iron, (MX - 1.36, MY + 0.02, 1.46), (MX - 1.36, MY + 0.25, 1.46), 0.025)
for q in range(5):
    a = q / 5 * math.tau
    cyl(
        "gsp",
        br,
        (MX - 1.10, MY + 0.10, 1.78),
        (MX - 1.10 + math.cos(a) * 0.19, MY + 0.10, 1.78 + math.sin(a) * 0.19),
        0.014,
        10,
    )
fil = glow("fil", "#FF9A4A", 26, "machine", "#6A4A3A")
fil2 = glow("fil2", "#B48CFF", 16, "machine", "#54487A")
for k, sx in enumerate((-0.86, -0.68, 0.68, 0.86)):
    vx, vz = MX + sx * 1.0, 1.10
    vy = MY - 0.12
    lathe(
        "valve",
        gl,
        [(0.0, 0.30), (0.03, 0.295), (0.052, 0.25), (0.055, 0.12), (0.045, 0.05), (0.045, 0.0)],
        28,
        (vx, vy, vz + 0.03),
    )
    cyl("vb", br, (vx, vy, vz), (vx, vy, vz + 0.05), 0.052, 24)
    tube(
        "vf",
        fil if k in (0, 3) else fil2,
        [
            (vx - 0.018, vy, vz + 0.07),
            (vx - 0.014, vy, vz + 0.18),
            (vx, vy, vz + 0.23),
            (vx + 0.014, vy, vz + 0.18),
            (vx + 0.018, vy, vz + 0.07),
        ],
        0.0045,
    )
hel = [
    (MX + 1.20 + 0.085 * math.cos(t * 0.5), MY + 0.10 + 0.085 * math.sin(t * 0.5), 1.12 + t * 0.0062)
    for t in range(150)
]
tube("coil", cop, hel, 0.015, res=2)
cyl("core", iron, (MX + 1.20, MY + 0.10, 1.04), (MX + 1.20, MY + 0.10, 2.16), 0.045)
ball("corb", br, (MX + 1.20, MY + 0.10, 2.24), 0.10)
tube(
    "p2",
    cop,
    [
        (MX + 0.95, MY + 0.2, 2.75),
        (MX + 1.18, MY + 0.25, 3.0),
        (MX + 1.12, MY + 0.35, 3.5),
        (MX + 1.1, MY + 0.4, 4.4),
    ],
    0.035,
)
tube(
    "p3",
    br,
    [
        (MX - 0.95, MY + 0.2, 2.75),
        (MX - 1.12, MY + 0.3, 2.95),
        (MX - 1.05, MY + 0.5, 3.4),
        (MX - 1.05, MY + 0.5, 4.4),
    ],
    0.03,
)
tube("antenna", br, [(MX, MY + 0.05, MZ + MR + 0.22), (MX, MY + 0.05, 3.48)], 0.02, kind="POLY")
tube(
    "cable",
    rubber,
    [
        (MX - 1.0, MY - 0.15, 0.12),
        (MX - 1.2, MY - 0.5, 0.03),
        (-0.9, 0.9, 0.03),
        (-1.2, 0.3, 0.03),
        (-1.9, 0.15, 0.03),
        (-2.3, 0.5, 0.03),
        (-2.3, 0.9, 0.3),
    ],
    0.022,
)
tube(
    "cable2",
    rubber,
    [(MX + 0.9, MY - 0.2, 0.10), (1.9, 1.2, 0.025), (2.2, 0.7, 0.025), (2.6, 0.75, 0.03), (2.7, 1.0, 0.3)],
    0.018,
)

# ---------------------------------------------------------------- newest pieces, still on the bench
BN = dict(x0=-0.02, x1=1.36, y0=0.42, y1=0.82, z=0.52)
b = Boards("nb", bench_w)
mx, my = (BN["x0"] + BN["x1"]) / 2, (BN["y0"] + BN["y1"]) / 2
b.box((mx, my - 0.10, BN["z"] - 0.025), (BN["x1"] - BN["x0"], 0.19, 0.05))
b.box((mx, my + 0.10, BN["z"] - 0.025), (BN["x1"] - BN["x0"], 0.19, 0.05))
for sx in (BN["x0"] + 0.10, BN["x1"] - 0.10):
    b.beam((sx - 0.05, my - 0.16, 0), (sx, my - 0.10, BN["z"] - 0.05), 0.06, 0.06)
    b.beam((sx - 0.05, my + 0.16, 0), (sx, my + 0.10, BN["z"] - 0.05), 0.06, 0.06)
    b.box((sx, my, BN["z"] - 0.09), (0.07, 0.36, 0.07))
b.box((mx, my, 0.22), (BN["x1"] - BN["x0"] - 0.2, 0.05, 0.07))
b.done()
SCREENS = []
for k, sx in enumerate((0.20, 0.67, 1.14)):
    yaw = (-0.10, 0, 0.10)[k]
    M = (
        Matrix.Translation((sx, my - 0.01, BN["z"] + 0.19))
        @ Matrix.Rotation(yaw, 4, "Z")
        @ Matrix.Rotation(-0.07, 4, "X")
    )
    q = Boards("mon", [cream, clay, paint("teal", "#2F7F86", 0.5)][k])
    hw, hh = 0.43, 0.33
    q.box((0, 0.10, 0), (hw, 0.20, hh), bev=0.035, seg=3)
    q.box((0, 0.0, -0.02), (hw * 0.94, 0.03, hh * 0.86), bev=0.015, seg=2)
    o = q.done(True)
    o.matrix_world = M
    sc_ = plane(
        "scr", glow("scr", "#5A62C8", 1.3, "machine", "#14142A"), (0, -0.0165, 0.018), 0.375, 0.1786 + 0.02
    )
    sc_.matrix_world = M @ Matrix.Translation((0, -0.0165, 0.018)) @ Matrix.Rotation(P / 2, 4, "X")
    SCREENS.append(
        [
            tuple(M @ Vector((x * 0.1875, -0.018, 0.018 + z * 0.0993)))
            for x, z in ((-1, 1), (1, 1), (1, -1), (-1, -1))
        ]
    )
    for j in range(2):
        e = ball("kb", br, (0, 0, 0), 0.013, seg=14)
        e.matrix_world = M @ Matrix.Translation((0.12 + j * 0.045, -0.02, -0.125))
plane("fresh", picture("fresh", "fresh.png"), (mx, my - 0.198, BN["z"] - 0.026), 0.24, 0.0475)
sprout((BN["x0"] - 0.17, 0.55, 0), 1.7, paint("teal", "#2F7F86", 0.5), 0.4)

# ---------------------------------------------------------------- telescope at the window (Earth & Sky)
TX, TY = 2.36, 1.62
hub = Vector((TX, TY, 1.30))
for a in (0.5, 2.6, 4.6):
    cyl(
        "leg",
        bench_w,
        hub + Vector((0, 0, -0.05)),
        (TX + math.cos(a) * 0.46, TY + math.sin(a) * 0.40, 0),
        0.024,
        14,
        0.018,
    )
    ball("ft", br, (TX + math.cos(a) * 0.46, TY + math.sin(a) * 0.40, 0.02), 0.024, seg=12)
ball("hub", br, hub, 0.055)
d = Vector((0.80, 0.72, 0.72)).normalized()


def along(t):
    return hub + Vector((0, 0, 0.09)) + d * t


cyl("tub", paint("scopeb", "#22335E", 0.35, 0.2, 0.2, 5, None, 0.5), along(-0.38), along(0.62), 0.072, 40)
cyl("tub1", br, along(0.60), along(0.74), 0.092, 40)
cyl("tub2", br, along(-0.42), along(-0.36), 0.08, 40)
cyl("tub3", br, along(-0.56), along(-0.40), 0.034, 24)
cyl("tub4", blk, along(-0.62), along(-0.55), 0.045, 24)
cyl("mid", br, along(0.08), along(0.14), 0.080, 40)
u = d.cross(Vector((1, 0, 0))).normalized() * 0.105
cyl("find", br, along(-0.20) + u, along(0.12) + u, 0.02, 16)
disc("obj", glass("gl2", "#BFD8FF", 0.15), along(0.742), 0.085, d.to_track_quat("Z", "Y").to_euler())
sprout((2.06, 2.86, WZ0 - 0.02), 1.35, clay, 1.2)
sprout((3.98, 2.86, WZ0 - 0.02), 1.1, paint("teal", "#2F7F86", 0.5), 0.2)

# ---------------------------------------------------------------- gramophone, prism and eye chart (Sound, Sight & Mind)
SN = dict(x0=2.32, x1=3.42, y0=0.36, y1=0.86, z=0.72)
b = Boards("snt", bench_w)
mx, my = (SN["x0"] + SN["x1"]) / 2, (SN["y0"] + SN["y1"]) / 2
b.box((mx, my, SN["z"] - 0.025), (SN["x1"] - SN["x0"], SN["y1"] - SN["y0"], 0.05), bev=0.012)
b.box((mx, my, SN["z"] - 0.10), (SN["x1"] - SN["x0"] - 0.14, SN["y1"] - SN["y0"] - 0.10, 0.10))
for sx in (SN["x0"] + 0.08, SN["x1"] - 0.08):
    for sy in (SN["y0"] + 0.07, SN["y1"] - 0.07):
        b.box((sx, sy, SN["z"] / 2 - 0.03), (0.06, 0.06, SN["z"] - 0.05), bev=0.01)
b.done()
gx, gy, gz = 2.62, 0.62, SN["z"]
b = Boards("gbox", dark_w)
b.box((gx, gy, gz + 0.10), (0.40, 0.36, 0.18), bev=0.018)
b.box((gx, gy, gz + 0.015), (0.45, 0.41, 0.03))
b.box((gx, gy, gz + 0.195), (0.43, 0.39, 0.025))
b.done()
lathe(
    "disk",
    paint("vinyl", "#17141E", 0.22),
    [(0, 0.012), (0.165, 0.012), (0.168, 0.006), (0.165, 0)],
    64,
    (gx, gy, gz + 0.21),
)
lathe("dl", paint("label", "#D84A3A", 0.6), [(0, 0.016), (0.05, 0.015)], 32, (gx, gy, gz + 0.21))
hv = Vector((-0.42, -0.80, 0.36)).normalized()
hb = Vector((gx + 0.13, gy + 0.14, gz + 0.52))
Rq = hv.to_track_quat("Z", "Y").to_euler()
prof = [(0.018 + 0.27 * (i / 22) ** 2.5 + 0.03 * (i / 22), 0.56 * (i / 22)) for i in range(23)]
prof += [(prof[-1][0] + 0.012, 0.565), (prof[-1][0] + 0.014, 0.553)]
lathe(
    "horn",
    brass("horn", "#E2A03E", 0.22, "#7A4218"),
    prof,
    96,
    hb,
    Rq,
    lambda a, t: 1 + 0.055 * (t**3) * (abs(math.cos(4.5 * a)) * 2 - 1),
)
tube(
    "neck",
    br,
    [
        (gx + 0.16, gy + 0.16, gz + 0.20),
        (gx + 0.18, gy + 0.18, gz + 0.36),
        (gx + 0.17, gy + 0.17, gz + 0.46),
        tuple(hb),
    ],
    0.020,
)
tube(
    "arm",
    br,
    [(gx + 0.16, gy + 0.15, gz + 0.27), (gx + 0.10, gy + 0.05, gz + 0.29), (gx + 0.05, gy - 0.05, gz + 0.24)],
    0.009,
)
cyl("crank", iron, (gx - 0.22, gy, gz + 0.10), (gx - 0.29, gy, gz + 0.10), 0.010, 10)
cyl("crank2", iron, (gx - 0.29, gy, gz + 0.10), (gx - 0.29, gy - 0.02, gz + 0.02), 0.009, 10)
bm = bmesh.new()
vs = [
    bm.verts.new(q)
    for q in (
        (-0.10, -0.08, 0),
        (0.10, -0.08, 0),
        (0, -0.08, 0.175),
        (-0.10, 0.08, 0),
        (0.10, 0.08, 0),
        (0, 0.08, 0.175),
    )
]
for f in ((0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)):
    bm.faces.new([vs[i] for i in f])
link("prism", bm, glass("prism", "#D9E4FF", 0.16), False, (3.00, 0.56, SN["z"]), (0, 0, 0.30))
for k, c in enumerate(("#FF5A4E", "#FF9A3E", "#FFD84A", "#7EE07A", "#5AB8FF", "#A77BFF")):
    m = glow("spec%d" % k, c, 2.6, "jars", c)
    q = Boards("sp", m)
    q.beam((3.06, 0.52, SN["z"] + 0.055), (3.40, 0.40 - 0.034 * k + 0.05, SN["z"] + 0.004), 0.016, 0.003, 0)
    q.done()
cyl(
    "beamw",
    glow("beamw", "#FFFFFF", 3, "jars", "#DDDDEE"),
    (2.86, 0.50, SN["z"] + 0.15),
    (2.96, 0.53, SN["z"] + 0.09),
    0.004,
    8,
)
eM = (
    Matrix.Translation((3.26, 0.79, SN["z"] + 0.27))
    @ Matrix.Rotation(-0.10, 4, "Z")
    @ Matrix.Rotation(-0.10, 4, "X")
)
o = plane("eyes", picture("eyes", "eyes.png", 0.85), (0, 0, 0), 0.36, 0.49)
o.matrix_world = eM @ Matrix.Translation((0, -0.012, 0)) @ Matrix.Rotation(P / 2, 4, "X")
b = Boards("eyb", dark_w)
b.box((0, 0, 0), (0.39, 0.018, 0.52))
b.box((0, -0.03, -0.25), (0.39, 0.06, 0.02))
o = b.done()
o.matrix_world = eM

# ---------------------------------------------------------------- the workbench
WB = dict(x0=-3.52, x1=-1.92, y0=0.14, y1=0.80, z=0.90)
b = Boards("wb", bench_w)
mx = (WB["x0"] + WB["x1"]) / 2
for k in range(3):
    b.box((mx, WB["y0"] + 0.11 + k * 0.22, WB["z"] - 0.03), (WB["x1"] - WB["x0"], 0.215, 0.06), bev=0.012)
b.box((mx, WB["y0"] + 0.03, WB["z"] - 0.13), (WB["x1"] - WB["x0"] - 0.06, 0.04, 0.14))
for sx in (WB["x0"] + 0.08, WB["x1"] - 0.08):
    for sy in (WB["y0"] + 0.08, WB["y1"] - 0.08):
        b.box((sx, sy, WB["z"] / 2 - 0.03), (0.10, 0.10, WB["z"] - 0.06), bev=0.014)
b.box((mx, 0.47, 0.22), (WB["x1"] - WB["x0"] - 0.1, 0.56, 0.04))
b.done()
peg = Boards("peg", paint("pegb", "#B0793F", 0.85, 0, 0.2, 6))
peg.box((mx, WB["y1"] + 0.02, 1.27), (WB["x1"] - WB["x0"], 0.025, 0.72), bev=0.004)
peg.done()
b = Boards("pegf", dark_w)
for z in (0.92, 1.64):
    b.box((mx, WB["y1"] + 0.01, z), (WB["x1"] - WB["x0"] + 0.06, 0.05, 0.05))
for sx in (WB["x0"], WB["x1"]):
    b.box((sx, WB["y1"] + 0.01, 1.28), (0.05, 0.05, 0.74))
b.done()
bm = bmesh.new()
for i in range(30):
    for j in range(13):
        c = Vector((WB["x0"] + 0.075 + i * 0.05, WB["y1"] + 0.0065, 0.97 + j * 0.05))
        vs = [
            bm.verts.new(c + Vector((math.cos(a) * 0.0065, 0, math.sin(a) * 0.0065)))
            for a in (k / 8 * math.tau for k in range(8))
        ]
        bm.faces.new(vs)
link("holes", bm, blk)
py = WB["y1"] - 0.02


def hammer(x, z):
    cyl("hh", bench_w, (x, py, z - 0.17), (x, py, z + 0.12), 0.014, 12)
    cyl("hd", steel, (x - 0.06, py, z + 0.12), (x + 0.055, py, z + 0.12), 0.022, 16)


def wrench(x, z, L=0.26, tilt=0.0):
    cyl("wr", steel, (x, py, z - L / 2), (x + tilt, py, z + L / 2), 0.011, 10)
    torus("wt", steel, (x + tilt, py, z + L / 2 + 0.022), 0.024, 0.010, (P / 2, 0, 0), 20, 8)
    torus("wb", steel, (x, py, z - L / 2 - 0.018), 0.019, 0.009, (P / 2, 0, 0), 20, 8)


hammer(-3.38, 1.40)
wrench(-3.24, 1.40)
wrench(-3.15, 1.42, 0.20)
wrench(-3.07, 1.44, 0.15)
for k in range(4):
    cyl(
        "sd",
        paint("hdl%d" % k, ("#D9442E", "#F0A92E", "#2F7F86", "#5A4A9A")[k], 0.4, 0, 0.1, 5, None, 0.4),
        (-2.12 - k * 0.065, py, 1.50),
        (-2.12 - k * 0.065, py, 1.40),
        0.016,
        14,
    )
    cyl("ss", steel, (-2.12 - k * 0.065, py, 1.40), (-2.12 - k * 0.065, py, 1.24), 0.005, 8)
mzb = Boards("mz", dark_w)
mzb.box((-2.70, py + 0.005, 1.40), (0.37, 0.025, 0.37), bev=0.006)
mzb.done()
plane("mzf", picture("mzf", "maze.png", 0.6), (-2.70, py - 0.0095, 1.40), 0.33, 0.33)
# lute leaning against the board
Lb = (
    Matrix.Translation((-3.02, 0.60, WB["z"] + 0.17))
    @ Matrix.Rotation(-0.20, 4, "Y")
    @ Matrix.Rotation(-0.16, 4, "X")
)
lu = ball("lute", bench_w, (0, 0, 0), 0.145, (1, 0.52, 1.18))
lu.matrix_world = Lb @ Matrix.Diagonal((1, 0.52, 1.18, 1))
f = disc("ltop", cream, (0, 0, 0), 0.142, ry=0.168)
f.matrix_world = Lb @ Matrix.Translation((0, -0.075, 0)) @ Matrix.Rotation(P / 2, 4, "X")
f = lathe("lrim", dark_w, [(0.144, -0.012), (0.150, 0), (0.144, 0.012)], 48)
f.matrix_world = (
    Lb
    @ Matrix.Translation((0, -0.072, 0))
    @ Matrix.Rotation(P / 2, 4, "X")
    @ Matrix.Diagonal((1, 1.18, 1, 1))
)
f = disc("lh", blk, (0, 0, 0), 0.036)
f.matrix_world = Lb @ Matrix.Translation((0, -0.0765, 0.02)) @ Matrix.Rotation(P / 2, 4, "X")
q = Boards("ln", dark_w)
q.box((0, -0.05, 0.30), (0.045, 0.03, 0.30))
q.box((0, -0.02, 0.47), (0.05, 0.03, 0.11), (0.7, 0, 0))
o = q.done()
o.matrix_world = Lb
for k in range(4):
    s = cyl("str", br, (-0.013 + k * 0.0087, -0.082, -0.09), (-0.013 + k * 0.0087, -0.070, 0.42), 0.0012, 6)
    s.matrix_world = Lb @ s.matrix_world
# scope, tin robot, desk lamp, toolbox
sx = -2.42
b = Boards("scp", paint("scopeg", "#7E8C86", 0.5))
b.box((sx, 0.50, WB["z"] + 0.13), (0.34, 0.30, 0.25), bev=0.02, seg=2)
b.done()
plane(
    "scf", picture("scf", "scope.png", 0.3, 2.2, "jars"), (sx - 0.055, 0.348, WB["z"] + 0.145), 0.19, 0.1425
)
for k in range(3):
    cyl(
        "sk",
        blk,
        (sx + 0.10, 0.355, WB["z"] + 0.20 - k * 0.055),
        (sx + 0.10, 0.325, WB["z"] + 0.20 - k * 0.055),
        0.017,
        14,
    )
rx = -2.10
tin = brass("tin", "#D9483A", 0.34, "#6A1A1A")
b = Boards("rob", tin)
b.box((rx, 0.36, WB["z"] + 0.135), (0.13, 0.09, 0.13), bev=0.014, seg=2)
b.box((rx, 0.36, WB["z"] + 0.255), (0.10, 0.08, 0.08), bev=0.014, seg=2)
for s in (-1, 1):
    b.box((rx + s * 0.034, 0.36, WB["z"] + 0.036), (0.042, 0.06, 0.072), bev=0.008)
    b.box((rx + s * 0.083, 0.35, WB["z"] + 0.14), (0.026, 0.04, 0.11), (0.5, 0, 0), 0.008)
b.done()
for s in (-1, 1):
    ball(
        "re",
        glow("reye", "#FFE28A", 9, "jars", "#FFF0C0"),
        (rx + s * 0.022, 0.318, WB["z"] + 0.262),
        0.012,
        seg=12,
    )
cyl("ra", br, (rx, 0.36, WB["z"] + 0.295), (rx, 0.36, WB["z"] + 0.34), 0.004, 8)
ball("rb", br, (rx, 0.36, WB["z"] + 0.345), 0.010, seg=12)
lx = -3.38
lathe("lbase", iron, [(0, 0.03), (0.075, 0.025), (0.085, 0)], 32, (lx, 0.34, WB["z"]))
tube(
    "la",
    iron,
    [
        (lx, 0.34, WB["z"] + 0.02),
        (lx - 0.05, 0.36, WB["z"] + 0.25),
        (lx - 0.03, 0.36, WB["z"] + 0.38),
        (lx + 0.10, 0.30, WB["z"] + 0.46),
    ],
    0.010,
)
lathe(
    "ls",
    paint("lshade", "#C9862B", 0.35, 0.3, 0.15, 5, None, 0.5),
    [(0.02, 0.09), (0.05, 0.075), (0.105, -0.02), (0.10, -0.02), (0.045, 0.065)],
    36,
    (lx + 0.14, 0.28, WB["z"] + 0.43),
    (-0.25, 0.55, 0),
)
ball("lbl", glow("bulb", "#FFD9A0", 28, "warm", "#FFE8C0"), (lx + 0.15, 0.28, WB["z"] + 0.425), 0.032)
light("POINT", (lx + 0.16, 0.24, WB["z"] + 0.36), 9, "#FFC98A", "warm", 0.04)
b = Boards("tbx", red_w)
b.box((-2.75, 0.30, WB["z"] + 0.06), (0.30, 0.15, 0.12), bev=0.012)
b.done()
tube(
    "tbh",
    steel,
    [
        (-2.86, 0.30, WB["z"] + 0.12),
        (-2.85, 0.30, WB["z"] + 0.20),
        (-2.65, 0.30, WB["z"] + 0.20),
        (-2.64, 0.30, WB["z"] + 0.12),
    ],
    0.008,
)
b = Boards("under", wood("crate", "#7A4A24", "#C08A4A", "#E8BE7C", 0.8, 0.2))
b.box((-3.05, 0.47, 0.40), (0.52, 0.42, 0.30), bev=0.01)
b.done()
lathe(
    "buck",
    steel,
    [(0, 0), (0.12, 0), (0.155, 0.26), (0.165, 0.27), (0.150, 0.27), (0.115, 0.01)],
    36,
    (-2.30, 0.45, 0.245),
)

# ---------------------------------------------------------------- crate with a jar, stool, lantern
cr = wood("crate", "#7A4A24", "#C08A4A", "#E8BE7C", 0.8, 0.2)
b = Boards("crate", cr)
kx, ky, s = 1.98, -0.38, 0.42
for z in (0.07, 0.21, 0.35):
    b.box((kx, ky - s / 2, z), (s, 0.022, 0.125))
    b.box((kx, ky + s / 2, z), (s, 0.022, 0.125))
    b.box((kx - s / 2, ky, z), (0.022, s, 0.125))
    b.box((kx + s / 2, ky, z), (0.022, s, 0.125))
for k in range(4):
    b.box((kx - s / 2 + 0.055 + k * 0.105, ky, 0.425), (0.098, s + 0.03, 0.022))
for ax in (-1, 1):
    b.box((kx + ax * (s / 2 - 0.03), ky - s / 2 - 0.018, 0.21), (0.06, 0.016, 0.42))
o = b.done()
plane("cl", picture("cl", "crate.png"), (kx, ky - s / 2 - 0.0125, 0.21), 0.20, 0.168)
jar("lone", kx - 0.03, 0.436, 0.105, 0.27, br, ky)
light("POINT", (kx - 0.03, ky, 0.56), 3.2, "#FFC95A", "jars", 0.05)
for k in range(7):
    ball("ff", gold, (kx - 0.03 + R(-0.07, 0.07), ky + R(-0.06, 0.06), 0.47 + R(0.02, 0.20)), 0.0065, seg=10)
st = Boards("stool", bench_w)
lathe(
    "seat", bench_w, [(0, 0.045), (0.16, 0.045), (0.17, 0.03), (0.165, 0), (0, 0)], 48, (-1.52, -0.42, 0.40)
)
for k in range(4):
    a = P / 4 + k * P / 2
    st.beam(
        (-1.52 + math.cos(a) * 0.10, -0.42 + math.sin(a) * 0.10, 0.40),
        (-1.52 + math.cos(a) * 0.165, -0.42 + math.sin(a) * 0.165, 0),
        0.036,
        0.036,
    )
st.done()
# barn things: rope on the post, a lantern, a horseshoe for luck, a pitchfork in the corner
for k in range(5):
    torus(
        "coil",
        rope,
        (-3.72 + k * 0.004, 0.775 - k * 0.012, 2.02 + R(-0.012, 0.012)),
        0.125 + R(-0.006, 0.008),
        0.011,
        (P / 2, R(-0.05, 0.05), R(-0.06, 0.06)),
        48,
        8,
    )
cyl("nail", iron, (-3.72, 0.80, 2.13), (-3.72, 0.70, 2.15), 0.008, 8)
lnx, lny, lnz = 3.62, 0.70, 2.22
lathe("lnb", iron, [(0, 0), (0.075, 0), (0.082, 0.03), (0.05, 0.06), (0.05, 0.07)], 32, (lnx, lny, lnz))
lathe("lng", gl, [(0.048, 0.07), (0.066, 0.11), (0.066, 0.17), (0.045, 0.22)], 32, (lnx, lny, lnz))
lathe("lnt", iron, [(0.05, 0.22), (0.07, 0.225), (0.04, 0.27), (0.03, 0.30), (0, 0.30)], 32, (lnx, lny, lnz))
ball("lnf", glow("bulb", "#FFD9A0", 28, "warm", "#FFE8C0"), (lnx, lny, lnz + 0.125), 0.016, (1, 1, 1.9))
light("POINT", (lnx, lny, lnz + 0.13), 7, "#FFB060", "warm", 0.02)
torus("lnh", iron, (lnx, lny, lnz + 0.29), 0.075, 0.004, (P / 2, 0, 0), 40, 6)
tube(
    "hs",
    steel,
    [
        (MX + 0.30 + 0.075 * math.cos(a), 2.80, 3.56 + 0.09 * math.sin(a))
        for a in [P * (-0.36) + i / 20 * P * 1.72 for i in range(21)]
    ],
    0.014,
)
cyl("fork", bench_w, (-4.22, 2.55, 0.02), (-4.10, 2.80, 1.62), 0.016, 12)
# string lights
bulb = glow("bulb", "#FFD9A0", 28, "warm", "#FFE8C0")


def swag(a, b_, sag, n):
    a, b_ = Vector(a), Vector(b_)
    pts = [a.lerp(b_, t / 24) - Vector((0, 0, sag * 4 * (t / 24) * (1 - t / 24))) for t in range(25)]
    tube("wire", blk, [tuple(p) for p in pts], 0.006, res=2)
    for k in range(n):
        t = (k + 0.5) / n
        p = a.lerp(b_, t) - Vector((0, 0, sag * 4 * t * (1 - t)))
        cyl("sock", blk, p, p - Vector((0, 0, 0.05)), 0.016, 12)
        lathe(
            "blb",
            bulb,
            [(0, -0.135), (0.022, -0.125), (0.032, -0.10), (0.026, -0.07), (0.012, -0.045)],
            20,
            p,
        )
        light("POINT", p - Vector((0, -0.0, 0.16)), 5.2, "#FFBE78", "warm", 0.035)


swag((-3.74, 0.78, 3.36), (-0.35, 0.78, 3.40), 0.40, 6)
swag((-0.35, 0.78, 3.40), (3.74, 0.78, 3.36), 0.44, 7)
light("AREA", (0, -5.2, 3.4), 95, "#FFC490", "warm", 3.2, target=(0, 2, 1.0))
light("AREA", (0, 1.2, 4.6), 26, "#FFB878", "warm", 4.0, target=(0, 1.2, 0))
# window: sky fill plus one hard beam; coloured by the page to suit the hour
light("AREA", (cx + 0.5, 4.0, cz + 0.4), 210, "#FFFFFF", "window", 2.0, target=(cx - 0.6, 1.0, 0.6))
light("SUN", (6, 9, 9), 9.0, "#FFFFFF", "window", 0.012, target=(6 - 3.55, 9 - 4.15, 9 - 3.45))

# ---------------------------------------------------------------- camera, and where things land in the picture
CAM = (0, -6, 1.57)
cam = setup(
    CAM, W, H, SPP, OUT, -0.045, crop=[float(v) for v in opt["crop"].split(",")] if "crop" in opt else None
)
wd = bpy.data.worlds.new("w")
bpy.context.scene.world = wd
try:
    wd.use_nodes = True
except Exception:
    pass
bg = next((n for n in wd.node_tree.nodes if n.type == "BACKGROUND"), None) or wd.node_tree.nodes.new(
    "ShaderNodeBackground"
)
bg.inputs[0].default_value = lin("#5A5CA8")
bg.inputs[1].default_value = 0.10 if G == "warm" else 0


def at(p):
    d_ = p[1] - CAM[1]
    return [round(0.5 + 0.9 * p[0] / d_, 5), round(0.42 + 1.6 * (CAM[2] - p[2]) / d_, 5), round(d_, 3)]


def rect(x0, x1, z0, z1, y):
    a, b_ = at((x0, y, z1)), at((x1, y, z0))
    return [a[0], a[1], round(b_[0] - a[0], 5), round(b_[1] - a[1], 5), a[2]]


if G == "warm":
    json.dump(
        dict(
            jars={k: rect(x - r, x + r, z, z + h, y) for k, (x, y, z, r, h) in JARS.items()},
            screens=[[at(p) for p in s] for s in SCREENS],
            chalk=rect(CB["x0"], CB["x1"], CB["z0"], CB["z1"], CB["y"]),
            window=rect(WX0, WX1, WZ0, WZ1, 3.0),
            lens=[*at((MX, MY, MZ))[:2], round((MR - 0.10) * 0.9 / (MY + 6), 5), round(MY + 6, 3)],
            tank=rect(TK["x0"], TK["x1"], TK["z0"], TK["surf"], TK["y0"]),
            tank_mid=at((0, TK["y0"], MID))[1],
            stations=dict(
                number=rect(-4.12, -2.0, 1.72, 3.2, 2.9),
                swarms=rect(-1.88, -0.46, 1.80, 3.10, 2.6),
                keystone=rect(MX - 1.12, MX + 1.12, 0.98, MZ + 1.12, MY),
                earth=rect(WX0 - 0.1, WX1 + 0.1, WZ0 - 0.35, WZ1 + 0.1, 2.9),
                senses=rect(2.34, 3.55, 0, 1.75, 0.5),
                workbench=rect(-3.55, -1.9, 0, 1.66, 0.4),
                critical=rect(-1.12, -0.02, 0, 1.46, 0.92),
                cabinet=rect(-1.90, -1.24, 0, 1.62, 1.15),
                bench=rect(-0.05, 1.40, 0, 0.92, 0.45),
            ),
            spots=dict(
                home=at((-0.05, -0.45, 0)),
                number=at((-2.6, -0.05, 0)),
                swarms=at((-1.30, 0.30, 0)),
                keystone=at((-0.30, 0.20, 0)),
                earth=at((1.95, 0.80, 0)),
                senses=at((2.10, 0.20, 0)),
                workbench=at((-1.62, 0.05, 0)),
                critical=at((-0.60, 0.30, 0)),
                cabinet=at((-1.55, 0.55, 0)),
                bench=at((0.60, -0.10, 0)),
            ),
        ),
        open(f"{WORK}/anchors.json", "w"),
        indent=1,
    )
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.render.render(write_still=True)
print("DONE", G, OUT)
