"""The barn from outside. The front stays square to the picture so the page's own doors line up with it."""

import sys, os, math, random, json
from paths import WORK

import bpy, kit
from kit import *

opt = dict(a.split("=") for a in sys.argv[sys.argv.index("--") + 1 :])
W = int(opt.get("w", 500))
SPP = int(opt.get("spp", 16))
T = opt.get("time", "day")
OUT = opt.get("out", f"{WORK}/barn/{T}.exr")
kit.GROUP = "warm"
kit.TEX = f"{WORK}/tex/"
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(8)
P = math.pi
R = random.uniform
NIGHT = T != "day"
red = wood("red", "#6E1D19", "#AE3527", "#D96143", 0.84, 0.20, 0.7, 0.8, 0.012)
white = wood("white", "#B9A98E", "#E9DEC6", "#FBF5E4", 0.8, 0.10, 0.5)
tin = brass("tin", "#8C99AE", 0.46, "#6A4A48")
iron = paint("iron", "#2B2C3C", 0.45, 0.6, 0.3, 6)
dark_w = wood("dark", "#3A2422", "#6B4232", "#94664A", 0.8, 0.25)
hay = wood("hay", "#8E6423", "#D2A244", "#F6D98A", 0.95, 0.25, 0.9, 3.2)
HW, EZ, KX, KZ, TZ, DEP = 4.5, 3.6, 3.05, 5.75, 7.05, 11.0


def roof(x):
    x = abs(x)
    return KZ + (TZ - KZ) * (1 - x / KX) if x < KX else EZ + (KZ - EZ) * (HW - x) / (HW - KX)


b = Boards("front", red)
x = -HW
while x < HW - 0.01:
    w = min(R(0.19, 0.27), HW - x)
    c = x + w / 2
    top = min(roof(x), roof(x + w)) + 0.12
    spans = [(0, top)] if abs(c) > 2.02 else [(2.30, top)]
    if abs(c) < 0.66:
        spans = [(2.30, 3.35), (4.85, top)]
    for z0, z1 in spans:
        b.box((c, R(-0.006, 0.006), (z0 + z1) / 2), (w - 0.007, 0.05, z1 - z0), bev=0.007)
    x += w
b.done()
b = Boards("side", red)
y = 0
while y < DEP:
    w = R(0.19, 0.27)
    c = y + w / 2
    spans = [(0, EZ)]
    if any(abs(c - q) < 0.55 for q in (2.6, 5.6, 8.6)):
        spans = [(0, 1.35), (2.45, EZ)]
    for z0, z1 in spans:
        b.box((HW, c, (z0 + z1) / 2), (0.05, w - 0.007, z1 - z0), bev=0.007)
    y += w
b.done()
t = Boards("trim", white)
for sx in (-1, 1):
    t.box((sx * (HW - 0.02), -0.045, EZ / 2), (0.20, 0.05, EZ), bev=0.01)
t.box((HW + 0.03, 0.06, EZ / 2), (0.05, 0.20, EZ), bev=0.01)
t.box((HW + 0.03, DEP, EZ / 2), (0.05, 0.20, EZ), bev=0.01)
t.box((HW + 0.03, DEP / 2, 0.12), (0.05, DEP, 0.24), bev=0.01)
for sx in (-1, 1):
    t.beam((sx * (HW + 0.42), -0.42, EZ - 0.62), (sx * KX, -0.42, KZ + 0.03), 0.05, 0.26)
    t.beam((sx * (KX + 0.02), -0.42, KZ + 0.05), (0, -0.42, TZ + 0.08), 0.05, 0.26)
for sx in (-1, 1):
    t.box((sx * 2.10, -0.05, 1.15), (0.18, 0.05, 2.30), bev=0.01)
t.box((0, -0.06, 2.40), (4.7, 0.08, 0.22), bev=0.012)
t.box((0, -0.05, 3.27), (1.62, 0.05, 0.14), bev=0.01)
t.box((0, -0.05, 4.92), (1.62, 0.05, 0.14), bev=0.01)
for sx in (-1, 1):
    t.box((sx * 0.735, -0.05, 4.1), (0.14, 0.05, 1.52), bev=0.01)
for q in (2.6, 5.6, 8.6):
    for z in (1.33, 2.47):
        t.box((HW + 0.04, q, z), (0.05, 1.24, 0.12), bev=0.008)
    for s in (-1, 1):
        t.box((HW + 0.04, q + s * 0.56, 1.9), (0.05, 0.12, 1.1), bev=0.008)
    t.box((HW + 0.04, q, 1.9), (0.03, 0.05, 1.1), bev=0.004)
    t.box((HW + 0.04, q, 1.9), (0.03, 1.1, 0.05), bev=0.004)
t.done()
inn = glow("inn", "#FFB65C", {"day": 0.25, "dusk": 3.2, "night": 4.2}[T], "warm")
vio = glow("vio", "#B98CFF", {"day": 0.5, "dusk": 5, "night": 7}[T], "warm")
for q in (2.6, 5.6, 8.6):
    plane("wi", inn, (HW - 0.10, q, 1.9), 1.12, 1.12, (P / 2, 0, P / 2))
plane("loft", inn if NIGHT else paint("loftd", "#3A2018", 0.9), (0, 0.9, 4.1), 1.5, 1.6)
b = Boards("hy", hay)
for c, r in (((-0.36, 0.35, 3.55), 0.05), ((0.32, 0.42, 3.56), -0.08), ((-0.05, 0.5, 3.98), 0.1)):
    for k in range(5):
        b.box((c[0], c[1] + (k - 2) * 0.092, c[2]), (0.62 + R(-0.03, 0.03), 0.095, 0.42), (0, 0, r), 0.03)
b.done()
# the doors, closed, on their rail; each leaf is 2.0 by 2.25
for s in (-1, 1):
    q = Boards("d", red)
    x = -1.0
    while x < 0.99:
        w = min(R(0.15, 0.20), 1 - x)
        q.box((s + x + w / 2, -0.13, 1.125), (w - 0.006, 0.05, 2.25), bev=0.007)
        x += w
    q.done()
    q = Boards("dt", white)
    TT = 0.17
    for z in (TT / 2, 1.125, 2.25 - TT / 2):
        q.box((s, -0.175, z), (2.0, 0.04, TT), bev=0.01)
    for e in (-1, 1):
        q.box((s + e * (1 - TT / 2), -0.175, 1.125), (TT, 0.042, 2.25), bev=0.01)
    for z0, z1 in ((TT, 1.125 - TT / 2), (1.125 + TT / 2, 2.25 - TT)):
        q.beam((s - 1 + TT * 0.8, -0.17, z0), (s + 1 - TT * 0.8, -0.17, z1), 0.03, TT * 0.9, 0.008)
        q.beam((s - 1 + TT * 0.8, -0.182, z1), (s + 1 - TT * 0.8, -0.182, z0), 0.03, TT * 0.9, 0.008)
    q.done()
    tube(
        "hd",
        iron,
        [
            (s * 0.085, -0.20, 0.80),
            (s * 0.085, -0.28, 0.83),
            (s * 0.085, -0.28, 1.22),
            (s * 0.085, -0.20, 1.25),
        ],
        0.018,
    )
    for e in (-0.6, 0.6):
        cyl("roller", iron, (s + e, -0.22, 2.44), (s + e, -0.14, 2.44), 0.07, 20)
cyl("rail", iron, (-4.1, -0.18, 2.40), (4.1, -0.18, 2.40), 0.035, 12)
if NIGHT:
    plane("gap", glow("gap", "#FFC46A", 14 if T == "night" else 9, "warm"), (0, -0.09, 1.12), 0.035, 2.2)
    plane("gap2", glow("gap", "#FFC46A", 14, "warm"), (0, -0.10, 0.012), 3.9, 0.03)
    light(
        "AREA",
        (0, -0.30, 0.10),
        60 if T == "night" else 34,
        "#FFB45A",
        "warm",
        3.4,
        target=(0, -2, -0.2),
        shape="RECTANGLE",
        size_y=0.1,
    )
# loft door swung out, hook and rope
q = Boards("ld", red)
q.box((0.35, 0, 0), (0.68, 0.04, 1.44), bev=0.008)
o = q.done()
o.matrix_world = Matrix.Translation((0.72, -0.10, 4.1)) @ Matrix.Rotation(-1.05, 4, "Z")
q = Boards("ldt", white)
q.box((0.35, -0.03, 0.66), (0.70, 0.03, 0.11))
q.box((0.35, -0.03, -0.66), (0.70, 0.03, 0.11))
q.beam((0.05, -0.03, -0.58), (0.66, -0.03, 0.58), 0.03, 0.10)
o = q.done()
o.matrix_world = Matrix.Translation((0.72, -0.10, 4.1)) @ Matrix.Rotation(-1.05, 4, "Z")
q = Boards("hb", dark_w)
q.box((0, -0.65, 6.42), (0.14, 1.5, 0.16), bev=0.012)
q.done()
rope = paint("rope", "#C49A5C", 0.9, 0, 0.4, 40)
tube("rp", rope, [(0, -1.25, 6.34), (0, -1.25, 5.3), (0.02, -1.25, 4.95)], 0.018)
torus("pul", iron, (0, -1.25, 6.28), 0.06, 0.02, (P / 2, 0, P / 2), 24, 8)
torus("hk", iron, (0.02, -1.25, 4.88), 0.055, 0.015, (P / 2, 0, 0), 24, 8)
# the round window: Pip's machine shines through it
torus("rw", white.copy() if False else white, (0, -0.06, 5.62), 0.43, 0.065, (P / 2, 0, 0), 64, 14, 0.6)
disc(
    "rwl",
    picture("rwl", "lens.png", 0.3, {"day": 0.55, "dusk": 1.6, "night": 2.0}[T], "warm"),
    (0, -0.035, 5.62),
    0.42,
)
if NIGHT:
    light("POINT", (0, -0.6, 5.62), 26, "#C79AFF", "warm", 0.25)
# roof
rf = Boards("roof", tin)
y = -0.62


def facet(a, b_, y0, w):
    ax, az = a
    bx, bz = b_
    L = math.hypot(bx - ax, bz - az)
    an = math.atan2(bz - az, bx - ax)
    M = Matrix.Rotation(-an, 4, "Y")
    rf.box(((ax + bx) / 2, y0 + w / 2, (az + bz) / 2), (L, w - 0.012, 0.035), M, 0.004)
    rf.box(
        ((ax + bx) / 2 - math.sin(an) * 0.035, y0, (az + bz) / 2 + math.cos(an) * 0.035),
        (L, 0.035, 0.05),
        M,
        0.008,
    )


while y < DEP + 0.5:
    w = 0.46
    for s in (-1, 1):
        (
            facet((s * (HW + 0.50), EZ - 0.68), (s * (KX - 0.02), KZ + 0.12), y, w)
            if s < 0
            else facet((s * (KX - 0.02), KZ + 0.12), (s * (HW + 0.50), EZ - 0.68), y, w)
        )
        (
            facet((s * (KX + 0.06), KZ + 0.10), (0, TZ + 0.16), y, w)
            if s < 0
            else facet((0, TZ + 0.16), (s * (KX + 0.06), KZ + 0.10), y, w)
        )
    y += w
rf.done()
cyl("ridge", tin, (0, -0.66, TZ + 0.17), (0, DEP + 0.5, TZ + 0.17), 0.07, 12)
# cupola and a weathervane with a sprout on it
cx, cy = 0, 5.2
q = Boards("cu", white)
q.box((cx, cy, TZ + 0.62), (1.05, 1.05, 0.95), bev=0.02)
q.done()
q = Boards("cv", red)
for k in range(5):
    q.box((cx, cy - 0.54, TZ + 0.42 + k * 0.13), (0.66, 0.03, 0.09), (0.5, 0, 0))
    q.box((cx + 0.54, cy, TZ + 0.42 + k * 0.13), (0.03, 0.66, 0.09), (0, 0.5, 0))
q.done()
lathe("cr", tin, [(0.86, 0), (0.84, 0.05), (0.0, 0.66)], 4, (cx, cy, TZ + 1.08), (0, 0, P / 4), smooth=False)
cyl("vn", iron, (cx, cy, TZ + 1.65), (cx, cy, TZ + 2.55), 0.022, 10)
cyl("va", iron, (cx - 0.42, cy, TZ + 2.12), (cx + 0.42, cy, TZ + 2.12), 0.016, 8)
green = paint("leaf", "#6E9A2E", 0.45, 0, 0.3, 7, "#B9D85A")
leaf("v1", green, (cx, cy, TZ + 2.50), 0.46, 0.13, 0.1, 0.7, 0.9, 0.2, 14, 0.9)
leaf("v2", green, (cx, cy, TZ + 2.50), 0.42, 0.12, P - 0.1, 0.7, 0.9, 0.2, 14, -0.9)
cyl("vh", iron, (cx + 0.42, cy, TZ + 2.12), (cx + 0.60, cy, TZ + 2.12), 0.07, 12, 0.0)
# lanterns, barrels, bales, a ladder, and a sign Pip painted
for sx in (-1, 1):
    lx, lz = sx * 2.62, 1.92
    tube("br", iron, [(lx, -0.04, lz + 0.28), (lx, -0.26, lz + 0.34), (lx, -0.30, lz + 0.22)], 0.014)
    lathe("ln", iron, [(0.0, 0.22), (0.10, 0.16), (0.11, 0.14), (0.0, 0.14)], 24, (lx, -0.30, lz))
    lathe("lb", iron, [(0, 0), (0.09, 0), (0.09, 0.03), (0, 0.03)], 24, (lx, -0.30, lz - 0.12))
    lathe("lg", glass(), [(0.07, -0.09), (0.08, 0.02), (0.07, 0.14)], 24, (lx, -0.30, lz))
    ball("lf", glow("lf", "#FFD08A", 3 if T == "day" else 40, "warm"), (lx, -0.30, lz + 0.01), 0.035)
    if NIGHT:
        light("POINT", (lx, -0.46, lz), 42, "#FFB25A", "warm", 0.06)
b = Boards("hy2", hay)
for c, r in (((-3.35, -0.85, 0.30), 0.10), ((-3.9, -0.55, 0.30), -0.2), ((-3.6, -0.72, 0.88), 0.25)):
    for k in range(5):
        b.box((c[0], c[1] + (k - 2) * 0.115, c[2]), (1.06, 0.118, 0.58), (0, 0, r), 0.035)
b.done()
brl = wood("brl", "#5A3420", "#96602F", "#C48E52", 0.7, 0.2, 0.5, 1.0, 0.02)
for bx, by, s in ((3.25, -0.62, 1), (3.86, -0.40, 0.92)):
    lathe(
        "barrel",
        brl,
        [
            (0, 0),
            (0.27 * s, 0),
            (0.33 * s, 0.25 * s),
            (0.345 * s, 0.45 * s),
            (0.33 * s, 0.65 * s),
            (0.27 * s, 0.90 * s),
            (0.25 * s, 0.90 * s),
            (0.25 * s, 0.86 * s),
            (0, 0.86 * s),
        ],
        40,
        (bx, by, 0),
    )
    for z in (0.14, 0.30, 0.62, 0.78):
        torus(
            "hoop",
            iron,
            (bx, by, z * s),
            (0.315 + 0.03 * (1 - abs(z - 0.45) / 0.45)) * s,
            0.014,
            (0, 0, 0),
            48,
            6,
        )
q = Boards("lad", dark_w)
for s in (-0.17, 0.17):
    q.beam((3.75 + s, -1.0, 0), (3.60 + s, -0.10, 3.3), 0.05, 0.07)
for k in range(10):
    f = (k + 0.6) / 10
    q.box((3.75 - 0.15 * f, -1.0 + 0.9 * f, 3.3 * f), (0.36, 0.035, 0.05))
o = q.done()
from PIL import Image, ImageDraw, ImageFont

im = Image.new("RGB", (900, 250), (244, 232, 202))
f = ImageFont.truetype(kit.TEX + "hand.ttf", 170)
f.set_variation_by_axes([800])
ImageDraw.Draw(im).text((450, 122), "Pip's lab", font=f, fill=(60, 34, 44), anchor="mm")
im.save(f"{WORK}/tex/piplab.png")
plane("sg", picture("sg", "piplab.png"), (0, -0.115, 2.82), 1.62, 0.45)
q = Boards("sgf", dark_w)
q.box((0, -0.09, 2.82), (1.74, 0.04, 0.56), bev=0.012)
q.done()
g = plane("ground", paint("gnd", "#9A8A52", 0.95), (0, 4, 0), 60, 60, (0, 0, 0))
g.is_shadow_catcher = True
CAM = (10.2, -24.0, 2.6)
f_mm = 60
halfw = 18 / f_mm * 24.0
SX0, SX1 = -6.4, 8.6  # what the picture spans, measured on the front wall
cw = SX1 - SX0
hh = 11.6
Hh = int(W * hh / cw)
cam = setup(CAM, W, Hh, SPP, OUT, 0, 36 * 24.0 / cw, True, 6)
cd = bpy.data.cameras[0]
cd.sensor_fit = "HORIZONTAL"
cd.shift_x = ((SX0 + SX1) / 2 - CAM[0]) / cw
cd.shift_y = (-1.0 + hh / 2 - CAM[2]) / cw
wd = bpy.data.worlds.new("w")
bpy.context.scene.world = wd
bg = next((n for n in wd.node_tree.nodes if n.type == "BACKGROUND"), None) or wd.node_tree.nodes.new(
    "ShaderNodeBackground"
)
S = dict(
    day=("#9FC4F2", 1.05, "#FFF0D2", 4.6, (0.62, 0.72, -0.95)),
    dusk=("#8A6AB0", 0.55, "#FF9A52", 3.0, (0.95, 0.62, -0.30)),
    night=("#3A4C9A", 0.16, "#8FA8F0", 0.55, (0.45, 0.75, -0.8)),
)[T]
bg.inputs[0].default_value = lin(S[0])
bg.inputs[1].default_value = S[1]
light("SUN", (0, 0, 0), S[3], S[2], "warm", 0.03, target=S[4])
if T == "day":
    json.dump(
        dict(
            door=[(-2 - SX0) / cw, 1 - (2.25 + 1.0) / hh, 4 / cw, 2.25 / hh],
            base=1 - 1.0 / hh,
            aspect=cw / hh,
        ),
        open(f"{WORK}/barn.json", "w"),
    )
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.render.render(write_still=True)
print("DONE", T)
