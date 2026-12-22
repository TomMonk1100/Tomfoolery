"""The little red car that drives along the road on the tweets page. Wheels are separate so they can turn."""

import math
import random
import sys

import bpy
import bmesh

from kit import *
from paths import WORK

opt = dict(a.split("=") for a in sys.argv[sys.argv.index("--") + 1 :])
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(2)
red = paint("red", "#D23A2E", 0.28, mottle=0.16, coat=0.6)
dark = paint("dark", "#1D1A26", 0.5, mottle=0.1)
glassy = paint("window", "#5E7C9C", 0.12, mottle=0.5, scale=1.4)
chrome = brass("chrome", "#D8DCE6", 0.2, "#596178")
line = paint("line", "#7C1C18", 0.6)


def slab(name, mat, outline, depth, bevel, y=0.0):
    """A side-on outline given thickness, with soft edges."""
    bm = bmesh.new()
    front = [bm.verts.new((x, y - depth / 2, z)) for x, z in outline]
    back = [bm.verts.new((x, y + depth / 2, z)) for x, z in outline]
    bm.faces.new(front)
    bm.faces.new(back[::-1])
    n = len(outline)
    for k in range(n):
        bm.faces.new((front[k], back[k], back[(k + 1) % n], front[(k + 1) % n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = link(name, bm, mat, smooth=True)
    m = o.modifiers.new("b", "BEVEL")
    m.width, m.segments, m.limit_method, m.angle_limit = bevel, 6, "ANGLE", math.radians(25)
    return o


def curve(points, steps=8):
    """Catmull-Rom through the points, so the outline has no corners."""
    out = []
    n = len(points)
    for i in range(n):
        p0, p1, p2, p3 = (points[(i + k) % n] for k in (-1, 0, 1, 2))
        for s in range(steps):
            t = s / steps
            out.append(
                tuple(
                    0.5
                    * (
                        2 * b
                        + (c - a) * t
                        + (2 * a - 5 * b + 4 * c - d) * t * t
                        + (3 * b - a - 3 * c + d) * t**3
                    )
                    for a, b, c, d in zip(p0, p1, p2, p3)
                )
            )
    return out


body = [
    (-2.05, 0.40),
    (-2.20, 0.62),
    (-2.18, 0.92),
    (-1.98, 1.10),
    (-1.2, 1.13),
    (0.0, 1.10),
    (1.1, 1.05),
    (1.75, 0.95),
    (2.12, 0.78),
    (2.20, 0.56),
    (2.08, 0.38),
    (1.0, 0.33),
    (-1.0, 0.33),
]
cabin = [
    (-1.95, 1.04),
    (-1.62, 1.36),
    (-1.0, 1.63),
    (-0.2, 1.71),
    (0.45, 1.60),
    (1.05, 1.24),
    (1.36, 1.02),
    (0.0, 0.98),
]
glass_ = [
    (-1.62, 1.12),
    (-1.40, 1.33),
    (-0.92, 1.53),
    (-0.2, 1.60),
    (0.38, 1.50),
    (0.86, 1.22),
    (1.06, 1.08),
    (0.0, 1.07),
]
slab("body", red, curve(body), 1.75, 0.16)
slab("cabin", red, curve(cabin), 1.42, 0.14)
slab("glass", glassy, curve(glass_), 1.46, 0.03)
for x, lean, top in ((-0.95, 0.16, 1.52), (0.02, 0.03, 1.585)):
    b = Boards("pillar", red)
    b.beam((x, -0.74, 1.05), (x + lean, -0.725, top), 0.055, 0.075, 0.01)
    b.done()
for x0, z0, x1, z1 in ((-0.93, 0.44, -0.95, 1.08), (0.03, 0.42, 0.02, 1.08), (0.98, 0.52, 0.94, 1.03)):
    tube("seam", line, [(x0, -0.878, z0), (x1 - 0.02, -0.879, (z0 + z1) / 2), (x1, -0.872, z1)], 0.009)
for x in (-0.76, 0.2):
    ball("handle", chrome, (x, -0.885, 0.965), 0.075, (1, 0.25, 0.28), seg=20)
tube("sill", dark, [(-1.0, -0.86, 0.36), (1.0, -0.86, 0.36)], 0.035)
for x in (-1.36, 1.36):
    disc("arch", dark, (x, -0.882, 0.42), 0.475)
ball("lamp", glow("lamp", "#FFF3C4", 5.0, "warm"), (2.02, -0.70, 0.80), 0.14, (0.9, 0.9, 0.55), seg=24)
ball("tail", glow("tail", "#FF3A28", 3.0, "warm"), (-2.10, -0.72, 0.96), 0.12, (0.7, 0.8, 0.75), seg=24)
ball("mirror", red, (0.84, -0.95, 1.12), 0.085, (0.8, 1, 0.7), seg=20)
w = int(opt.get("w", 720))
cam = setup(
    (0, -12, 0.98),
    w,
    int(w * 0.36),
    int(opt.get("spp", 48)),
    f"{WORK}/round-car.exr",
    0,
    36 * 12 / 4.7,
    True,
    5,
)
bpy.data.cameras[0].sensor_fit = "HORIZONTAL"
light("SUN", (0, 0, 0), 3.0, "#FFF0D2", "warm", 0.12, target=(0.7, 1.5, -1.9))
light("AREA", (0, -5, 4), 260, "#CFE0FF", "warm", 5, target=(0, 0, 0.8))
light("AREA", (-3, -4, 0.2), 60, "#B9D0FF", "warm", 3, target=(0, 0, 0.6))
bpy.ops.render.render(write_still=True)
print("DONE car")
