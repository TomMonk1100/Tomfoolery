"""Picture frames for the wall on the About page. Each is a square the browser stretches: corners stay, sides repeat.

python frames.py -- what=gold|walnut|black w=720 spp=24
"""

import math
import random
import sys

import bpy
import kit
from kit import *
from paths import WORK

opt = dict(a.split("=") for a in sys.argv[sys.argv.index("--") + 1 :])
WHAT = opt.get("what", "gold")
W = int(opt.get("w", 720))
SPP = int(opt.get("spp", 24))
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(5)
kit.GROUP = "warm"
S = 1.0  # half the size of the square
D = 30.0

# across the moulding, from the outside in: how far in, how far off the wall
PROFILES = {
    "gold": [
        (0, 0),
        (0, 0.09),
        (0.015, 0.105),
        (0.035, 0.105),
        (0.05, 0.085),
        (0.075, 0.075),
        (0.11, 0.085),
        (0.15, 0.125),
        (0.185, 0.145),
        (0.215, 0.135),
        (0.235, 0.10),
        (0.25, 0.09),
        (0.295, 0.082),
        (0.305, 0.05),
        (0.32, 0.045),
        (0.332, 0.02),
        (0.332, 0),
    ],
    "walnut": [
        (0, 0),
        (0, 0.10),
        (0.012, 0.115),
        (0.03, 0.12),
        (0.12, 0.112),
        (0.19, 0.085),
        (0.232, 0.055),
        (0.246, 0.06),
        (0.26, 0.055),
        (0.272, 0.03),
        (0.272, 0),
    ],
    "black": [(0, 0), (0, 0.085), (0.01, 0.096), (0.13, 0.096), (0.14, 0.086), (0.14, 0)],
}
MATS = {
    "gold": lambda: paint("gold", "#D99A34", 0.32, 1.0, 0.07, 3),
    "walnut": lambda: wood("walnut", "#3A1D12", "#74412A", "#A56A40", 0.42, 0.06, 0.24, 1.5),
    "black": lambda: paint("black", "#23222E", 0.32, 0, 0.12, 5, coat=0.6),
}


def moulding(profile, mat):
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("uv")
    corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    rings = [[bm.verts.new((sx * (S - u), -h, sz * (S - u))) for sx, sz in corners] for u, h in profile]
    for i in range(len(profile) - 1):
        for k in range(4):
            a, b = rings[i][k], rings[i][(k + 1) % 4]
            c, d = rings[i + 1][(k + 1) % 4], rings[i + 1][k]
            f = bm.faces.new((a, b, c, d))
            along = 0 if k % 2 == 0 else 2
            for lp in f.loops:
                row = i if lp.vert in (a, b) else i + 1
                lp[uv].uv = (lp.vert.co[along] + k * 3.1, profile[row][0] * 1.6 + k * 1.7)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = link("moulding", bm, mat)
    m = ob.modifiers.new("b", "BEVEL")
    m.width, m.segments, m.limit_method = 0.006, 3, "ANGLE"
    return ob


mat = MATS[WHAT]()
moulding(PROFILES[WHAT], mat)
if WHAT == "gold":  # a string of beads; the count divides the side so the pattern repeats
    n = 26
    for k in range(n):
        t = -0.725 + 1.45 * (k + 0.5) / n
        for x, z in ((t, 0.725), (t, -0.725), (0.725, t), (-0.725, t)):
            ball("bead", mat, (x, -0.098, z), 0.0225, seg=14)
if WHAT == "black":  # a thin gold line inside
    tube(
        "line",
        brass("line", "#E3A93F", 0.3),
        [(-0.85, -0.05, -0.85), (0.85, -0.05, -0.85), (0.85, -0.05, 0.85), (-0.85, -0.05, 0.85)],
        0.012,
        True,
        "POLY",
        1,
    )
light("AREA", (-3.4, -4.4, 4.4), 520, "#FFEBD2", "warm", 1.7, target=(0, 0, 0))
light("AREA", (3.6, -5.0, -2.8), 120, "#B9C2FF", "warm", 3.5, target=(0, 0, 0))
light("AREA", (0, -7, 0.5), 90, "#FFE9D0", "warm", 5, target=(0, 0, 0))
setup((0, -D, 0), W, W, SPP, f"{WORK}/frame-{WHAT}.exr", 0, 36 * D / (2 * S), True, 5)
world = bpy.data.worlds.new("w")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = lin("#A79CC4")
world.node_tree.nodes["Background"].inputs[1].default_value = 0.35
bpy.context.scene.world = world
bpy.ops.render.render(write_still=True)
print("DONE", WHAT)
