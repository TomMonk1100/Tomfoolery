"""The barn wall behind a single experiment: planks, a beam with a string of bulbs, two posts. Seen square on from far off."""

import sys
import math
import random
from paths import WORK

import bpy, kit
from kit import *

opt = dict(a.split("=") for a in sys.argv[sys.argv.index("--") + 1 :])
W = int(opt.get("w", 640))
SPP = int(opt.get("spp", 12))
OUT = opt.get("out", f"{WORK}/wall.exr")
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(23)
P = math.pi
R = random.uniform
kit.GROUP = "warm"
wall_w = wood("wall", "#4B2B24", "#7E4A34", "#B07A4E", 0.85, 0.38, 0.5)
post_w = wood("post", "#43261C", "#7C4A2C", "#B98450", 0.8, 0.16, 0.6, 0.7)
blk = paint("blk", "#1C1822", 0.5)
iron = paint("iron", "#2B2C3C", 0.42, 0.55, 0.3, 6)
rope = paint("rope", "#C49A5C", 0.9, 0, 0.4, 40)
br = brass()
WIDE = 6.4
HIGH = WIDE * 1400 / 1920
TOP = 2.0
BOT = TOP - HIGH
cz = (TOP + BOT) / 2
D = 12.0
b = Boards("back", wall_w)
x = -3.6
while x < 3.6:
    w = R(0.19, 0.27)
    b.box((x + w / 2, R(-0.008, 0.008), cz), (w - 0.006, 0.05, HIGH + 1.6), (0, R(-0.002, 0.002), 0), 0.006)
    x += w
b.done()
b = Boards("frame", post_w)
b.box((0, -0.20, TOP - 0.24), (7.6, 0.26, 0.30), bev=0.018)
for s in (-1, 1):
    b.box((s * 3.02, -0.17, cz), (0.27, 0.24, HIGH + 1.6), bev=0.018)
    b.beam((s * 2.95, -0.19, TOP - 1.30), (s * 2.14, -0.19, TOP - 0.40), 0.15, 0.15)
b.done()
for s in (-1, 1):
    for z in (TOP - 0.24,):
        for d in (-0.06, 0.06):
            ball("bolt", iron, (s * 3.02 + d, -0.34, z + d), 0.018, (1, 0.6, 1), seg=16)
# a coil of rope on one post, a lantern on the other
hx = -3.02
for k in range(7):
    torus(
        "coil",
        rope,
        (hx + R(-0.012, 0.012), -0.33 - 0.004 * k, 0.32 + R(-0.02, 0.02)),
        0.19 + R(-0.012, 0.012),
        0.013,
        (P / 2, R(-0.05, 0.05), 0),
        60,
        8,
        1.0,
    )
cyl("peg", iron, (hx, -0.28, 0.52), (hx, -0.46, 0.54), 0.014, 12)
lx, ly, lz = 3.02, -0.44, 0.30
lathe("lb", iron, [(0, 0), (0.075, 0), (0.08, 0.03), (0.05, 0.05), (0, 0.05)], 32, (lx, ly, lz))
lathe("lg", glass(), [(0.045, 0.05), (0.066, 0.11), (0.062, 0.17), (0.04, 0.22)], 32, (lx, ly, lz))
lathe("lt", iron, [(0.045, 0.215), (0.06, 0.225), (0.032, 0.27), (0.02, 0.29), (0, 0.29)], 32, (lx, ly, lz))
torus("lh", iron, (lx, ly, lz + 0.31), 0.075, 0.005, (P / 2, 0, 0), 40, 6)
ball("fl", glow("bulb", "#FFD9A0", 28, "warm", "#FFE8C0"), (lx, ly, lz + 0.125), 0.017, (1, 1, 1.9))
light("POINT", (lx, ly, lz + 0.13), 9, "#FFB060", "warm", 0.02)
cyl("lhook", iron, (lx, -0.28, lz + 0.40), (lx, -0.46, lz + 0.385), 0.008, 10)
# the string of bulbs
bulb = glow("bulb", "#FFD9A0", 28, "warm", "#FFE8C0")
pts = [
    (-3.5, -0.40, TOP - 0.36),
    (-1.22, -0.40, TOP - 0.30),
    (1.10, -0.40, TOP - 0.32),
    (3.5, -0.40, TOP - 0.36),
]
sag = 0.26
for a, c in zip(pts, pts[1:]):
    a, c = Vector(a), Vector(c)
    n = 4
    path = [a.lerp(c, t / 16) - Vector((0, 0, sag * 4 * (t / 16) * (1 - t / 16))) for t in range(17)]
    tube("wire", blk, path, 0.009)
    for k in range(n):
        t = (k + 0.5) / n
        p = a.lerp(c, t) - Vector((0, 0, sag * 4 * t * (1 - t)))
        cyl("sock", blk, p, p - Vector((0, 0, 0.06)), 0.020, 12)
        lathe(
            "blb",
            bulb,
            [(0, -0.165), (0.028, -0.152), (0.040, -0.122), (0.033, -0.085), (0.015, -0.055)],
            20,
            p,
        )
        light("POINT", p - Vector((0, 0, 0.19)), 8.5, "#FFBE78", "warm", 0.04)
light("AREA", (0, -7, cz - 0.4), 330, "#FFC48E", "warm", 7, target=(0, 0, cz - 0.4))
light("AREA", (0, -2.2, cz - 0.5), 34, "#8E5CFF", "warm", 3.4, target=(0, 0, cz - 0.5))
setup((0, -D, cz), W, int(W * 1400 / 1920), SPP, OUT, 0, 36 * D / WIDE, True, 5)
bpy.data.cameras[0].sensor_fit = "HORIZONTAL"
bpy.ops.render.render(write_still=True)
print("DONE")
