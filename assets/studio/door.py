"""One leaf of the barn door, seen square on, lit from the upper left like the paintings."""

import sys
import math
import random
from paths import WORK

import bpy
from kit import *

opt = dict(a.split("=") for a in sys.argv[sys.argv.index("--") + 1 :])
W = int(opt.get("w", 300))
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(5)
P = math.pi
R = random.uniform
red = wood("red", "#7A211B", "#B5382A", "#DA6446", 0.82, 0.16, 0.7, 1.0, 0.010)
white = wood("white", "#B9A98E", "#E9DEC6", "#FBF5E4", 0.8, 0.10, 0.5)
iron = paint("iron", "#2B2C3C", 0.45, 0.6, 0.3, 6)
steel = brass("steel", "#8E96A8", 0.4, "#3A4056")
w, h = 2.0, 2.25
b = Boards("b", red)
x = -w / 2
while x < w / 2 - 0.01:
    ww = min(R(0.15, 0.20), w / 2 - x)
    b.box((x + ww / 2, R(-0.003, 0.003), 0), (ww - 0.006, 0.05, h), (0, 0, 0), 0.007)
    x += ww
b.done()
q = Boards("t", white)
T = 0.17
for z in (-h / 2 + T / 2, 0, h / 2 - T / 2):
    q.box((0, -0.045, z), (w, 0.04, T), bev=0.010)
for sx in (-1, 1):
    q.box((sx * (w / 2 - T / 2), -0.045, 0), (T, 0.042, h), bev=0.010)
for z0, z1 in ((-h / 2 + T, -T / 2), (T / 2, h / 2 - T)):
    q.beam((-w / 2 + T * 0.8, -0.040, z0), (w / 2 - T * 0.8, -0.040, z1), 0.03, T * 0.9, 0.008)
    q.beam((-w / 2 + T * 0.8, -0.052, z1), (w / 2 - T * 0.8, -0.052, z0), 0.03, T * 0.9, 0.008)
q.done()
for sx in (-1, 1):
    for z in (-h / 2 + T / 2, 0, h / 2 - T / 2):
        for d in (-0.045, 0.045):
            ball("bolt", iron, (sx * (w / 2 - T / 2) + d, -0.070, z + d), 0.013, (1, 0.6, 1), seg=16)
hx = -w / 2 + T / 2
tube("handle", iron, [(hx, -0.07, -0.33), (hx, -0.15, -0.30), (hx, -0.15, 0.10), (hx, -0.07, 0.13)], 0.018)
for z in (-0.33, 0.13):
    plate = Boards("pl", iron)
    plate.box((hx, -0.069, z), (0.075, 0.012, 0.12), bev=0.01)
    plate.done()
cam = setup(
    (0, -9, 0), W, int(W * h / w), int(opt.get("spp", 32)), f"{WORK}/door.exr", 0, 36 * 9 / w, True, 5
)
bpy.data.cameras[0].sensor_fit = "HORIZONTAL"
light("SUN", (0, 0, 0), 3.2, "#FFF3DC", "warm", 0.05, target=(1.0, 1.5, -1.5))
light("AREA", (1.5, -4, 1), 160, "#BFD6FF", "warm", 4, target=(0, 0, 0))
bpy.ops.render.render(write_still=True)
print("DONE")
