"""The table top the notebooks lie on, seen from straight above, and the pencil next to them.

python table.py -- what=table|pencil w=1920 spp=16
"""

import math
import random
import sys

import bpy
import kit
from kit import *
from paths import WORK

opt = dict(a.split("=") for a in sys.argv[sys.argv.index("--") + 1 :])
WHAT = opt.get("what", "table")
W = int(opt.get("w", 1920))
SPP = int(opt.get("spp", 16))
OUT = opt.get("out", f"{WORK}/{WHAT}.exr")
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(11)
kit.GROUP = "warm"
R = random.uniform
D = 40.0


def table():
    """Wide boards that run off both sides. One extra set above and below lets the picture repeat downwards."""
    wide, rows = 6.4, [1.02, 0.88, 1.10, 0.94, 1.06]
    high = sum(rows)
    boards = Boards("boards", wood("table", "#7C4722", "#BE7D3B", "#EBB96F", 0.58, 0.13, 0.34, 0.62, 0.014))
    for turn in (1, 0, -1):
        random.seed(29)
        z = high / 2 + turn * high
        for h in rows:
            boards.box((R(-0.4, 0.4), R(-0.007, 0.007), z - h / 2), (9.4, 0.08, h - 0.012), bev=0.016, seg=2)
            z -= h
    boards.done()
    plane("under", paint("under", "#1C0F0B", 0.9), (0, 0.06, 0), 12, 14)
    light("SUN", (-3, -6, 5), 3.7, "#FFE3BE", "warm", 0.16, target=(0, 0, 0))
    light("SUN", (4, -7, -2), 1.1, "#B9C8FF", "warm", 0.9, target=(0, 0, 0))
    setup((0, -D, 0), W, round(W * high / wide), SPP, OUT, 0, 36 * D / wide, False, 5)


def pencil():
    wide = 4.2
    body = paint("body", "#FFB81F", 0.34, 0, 0.07, 9, coat=0.5)
    raw = wood("raw", "#C08A55", "#E0B27E", "#F2D2A4", 0.8, 0.05, 0.3, 3.0)
    lead = paint("lead", "#2A2A33", 0.42, 0.2)
    tin = brass("tin", "#B9C3B4", 0.3, "#4B5A50")
    rubber = paint("rubber", "#E2766E", 0.85, 0, 0.16, 14)
    r = 0.115
    x0, x1 = -1.35, 1.42
    six = lambda x, rr, turn=math.pi / 6: [(x, rr * math.cos(a), rr * math.sin(a)) for a in (turn + k * math.pi / 3 for k in range(6))]
    bm = bmesh.new()
    bm.loops.layers.uv.new("uv")
    a = [bm.verts.new(p) for p in six(x0, r)]
    b = [bm.verts.new(p) for p in six(x1, r)]
    for k in range(6):
        bm.faces.new((a[k], a[(k + 1) % 6], b[(k + 1) % 6], b[k]))
    bmesh.ops.bevel(bm, geom=[e for e in bm.edges if abs(e.verts[0].co.x - e.verts[1].co.x) > 1], offset=0.016, segments=2, affect="EDGES")
    link("body", bm, body, True)
    # the sharpened end: the paint stops in six scallops where the cone cuts the hexagon
    cone = 0.46
    bm = bmesh.new()
    bm.loops.layers.uv.new("uv")
    n = 72
    rings = []
    for t in (0.0, 0.25, 0.5, 0.74):
        ring = []
        for k in range(n):
            an = k / n * math.tau
            off = (an - math.pi / 6) % (math.pi / 3)
            edge = r * math.cos(math.pi / 6) / math.cos(off - math.pi / 6)
            start = x0 + (r - edge) * 5
            x = start + (x0 - cone - start) * t
            rr = edge * (1 - t)
            ring.append(bm.verts.new((x, rr * math.cos(an), rr * math.sin(an))))
        rings.append(ring)
    for p, q in zip(rings, rings[1:]):
        for k in range(n):
            bm.faces.new((p[k], q[k], q[(k + 1) % n], p[(k + 1) % n]))
    link("cone", bm, raw, True)
    cyl("point", lead, (x0 - cone * 0.73, 0, 0), (x0 - cone, 0, 0), r * 0.275, 32, 0.004)
    cyl("ferrule", tin, (x1 - 0.005, 0, 0), (x1 + 0.30, 0, 0), r * 1.03, 48)
    for x in (0.04, 0.075, 0.11, 0.19, 0.225, 0.26):
        torus("rib", tin, (x1 + x, 0, 0), r * 1.035, 0.0085, (0, math.pi / 2, 0), 48, 8)
    ball("eraser", rubber, (x1 + 0.42, 0, 0), r * 0.98, (0.55, 1, 1))
    cyl("eraser", rubber, (x1 + 0.28, 0, 0), (x1 + 0.42, 0, 0), r * 0.98, 40)
    light("AREA", (-1.6, -4.0, 2.6), 430, "#FFE8CC", "warm", 1.6, target=(0, 0, 0))
    light("AREA", (2.6, -3.0, -2.2), 90, "#A9B8FF", "warm", 2.4, target=(0, 0, 0))
    setup((0, -D, 0), W, round(W * 0.085), SPP, OUT, 0, 36 * D / wide, True, 5)


{"table": table, "pencil": pencil}[WHAT]()
bpy.data.cameras[0].sensor_fit = "HORIZONTAL"
bpy.context.scene.world = bpy.data.worlds.new("w")
bpy.context.scene.world.use_nodes = True
bpy.context.scene.world.node_tree.nodes["Background"].inputs[0].default_value = lin("#8D86B8")
bpy.context.scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.42
bpy.ops.render.render(write_still=True)
print("DONE", WHAT)
