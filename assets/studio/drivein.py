"""The drive-in where Moon Lander is showing: the frame around the screen, its legs, and who came to watch.

python drivein.py -- what=frame-a|frame-b|legs|truck|wagon|coupe|speaker w=720 spp=32
"""

import math
import random
import sys

import bpy
import kit
import numpy as np
from kit import *
from mathutils import Vector
from paths import WORK
from PIL import Image, ImageDraw, ImageFilter, ImageFont

opt = dict(a.split("=") for a in sys.argv[sys.argv.index("--") + 1 :])
WHAT = opt.get("what", "truck")
W = int(opt.get("w", 720))
SPP = int(opt.get("spp", 32))
P = math.pi
kit.TEX = f"{WORK}/tex/"
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(8)
kit.GROUP = "warm"


def slab(name, mat, outline, depth, bevel, y=0.0):
    """A shape seen from behind, given depth, with soft edges."""
    bm = bmesh.new()
    front = [bm.verts.new((x, y, z)) for x, z in outline]
    back = [bm.verts.new((x, y + depth, z)) for x, z in outline]
    bm.faces.new(front)
    bm.faces.new(back[::-1])
    n = len(outline)
    for k in range(n):
        bm.faces.new((front[k], back[k], back[(k + 1) % n], front[(k + 1) % n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = link(name, bm, mat, smooth=True)
    m = o.modifiers.new("b", "BEVEL")
    m.width, m.segments, m.limit_method, m.angle_limit = bevel, 6, "ANGLE", math.radians(30)
    return o


def rounded(half, steps=7):
    """Mirrors a right-hand outline (bottom to top) and rounds it off."""
    pts = [(x, z) for x, z in half] + [(-x, z) for x, z in half[::-1]]
    out, n = [], len(pts)
    for i in range(n):
        p0, p1, p2, p3 = (pts[(i + k) % n] for k in (-1, 0, 1, 2))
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


def window(name, w, h, heads):
    """What you see through a back window: the picture up ahead, and the backs of some heads."""
    S = 640
    H = int(S * h / w)
    y = np.linspace(0, 1, H)[:, None]
    x = np.linspace(-1, 1, S)[None]
    g = np.exp(-((x * 1.1) ** 2 + (y * 1.25 - 0.35) ** 2 * 2.0))[..., None]
    im = np.array((26, 34, 66)) * (1 - g) + np.array((255, 226, 168)) * g
    im = Image.fromarray(im.astype(np.uint8))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((-20, H * 0.80, S + 20, H + 40), 40, fill=(24, 18, 34))
    for cx, top, r, hat in heads:
        cx, top, r = cx * S, top * H, r * S
        d.ellipse((cx - r, top, cx + r, top + r * 2.3), fill=(28, 20, 38))
        d.rounded_rectangle((cx - r * 1.9, top + r * 2.3, cx + r * 1.9, H + 60), int(r), fill=(28, 20, 38))
        if hat:
            d.ellipse((cx - r * 1.9, top + r * 0.34, cx + r * 1.9, top + r * 0.95), fill=(22, 16, 30))
            d.rounded_rectangle(
                (cx - r * 0.86, top - r * 0.5, cx + r * 0.86, top + r * 0.7), int(r * 0.3), fill=(22, 16, 30)
            )
    im.filter(ImageFilter.GaussianBlur(1.6)).save(f"{WORK}/tex/{name}.png")
    return picture(name, f"{name}.png", emit=0.8)


def plate(text, at):
    im = Image.new("RGB", (400, 200), (246, 240, 222))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((8, 8, 391, 191), 22, outline=(28, 52, 112), width=8)
    f = ImageFont.truetype(f"{WORK}/tex/road.ttf", 104)
    f.set_variation_by_axes([800])
    s = ImageFont.truetype(f"{WORK}/tex/road.ttf", 36)
    d.text((200, 118), text, font=f, fill=(28, 40, 92), anchor="mm")
    d.text((200, 38), "TEXAS", font=s, fill=(176, 44, 40), anchor="mm")
    im.save(f"{WORK}/tex/plate-{text}.png")
    plane("plate", picture("plate", f"plate-{text}.png", 0.5), at, 0.34, 0.17)


def lettering(text, mat, c, size, font="giant.ttf"):
    cu = bpy.data.curves.new("txt", "FONT")
    cu.body, cu.size, cu.extrude, cu.bevel_depth, cu.align_x, cu.align_y = (
        text,
        size,
        0.012,
        0.003,
        "CENTER",
        "CENTER",
    )
    cu.font = bpy.data.fonts.load(f"{WORK}/tex/{font}")
    o = bpy.data.objects.new("txt", cu)
    cu.materials.append(mat)
    o.location, o.rotation_euler = c, (P / 2, 0, 0)
    bpy.context.scene.collection.objects.link(o)


rubber = paint("rubber", "#1E1C26", 0.85, 0, 0.3, 9)
dark = paint("dark", "#17141F", 0.6, 0, 0.1)
chrome = brass("chrome", "#D8DCE6", 0.16, "#596178")
cream = paint("cream", "#F3E6C6", 0.34, 0, 0.14, 4, None, 0.5)
tail_ = glow("tail", "#FF3420", 5.0, "warm")


def wheels(x, y, r=0.38, w=0.24):
    for sx in (-1, 1):
        lathe(
            "tire",
            rubber,
            [(r * 0.55, 0), (r * 0.94, 0), (r, 0.03), (r, w - 0.03), (r * 0.94, w), (r * 0.55, w)],
            48,
            (sx * x - w / 2, y, r),
            (0, P / 2, 0),
        )
        cyl("hub", chrome, (sx * x - w * 0.52, y, r), (sx * x + w * 0.52, y, r), r * 0.56, 40)


def lamp(x, z, y, r):
    for sx in (-1, 1):
        torus("bezel", chrome, (sx * x, y, z), r * 1.12, r * 0.24, (P / 2, 0, 0), 48, 12)
        ball("lamp", tail_, (sx * x, y - 0.005, z), r, (1, 0.5, 1), seg=28)


def bumper(half, z, y, r=0.055):
    tube(
        "bumper",
        chrome,
        [
            (-half, y + 0.30, z),
            (-half * 0.98, y + 0.05, z),
            (-half * 0.6, y, z),
            (half * 0.6, y, z),
            (half * 0.98, y + 0.05, z),
            (half, y + 0.30, z),
        ],
        r,
    )
    for sx in (-1, 1):
        ball("guard", chrome, (sx * half * 0.5, y - 0.03, z + 0.02), 0.07, (0.7, 0.8, 1.35), seg=24)


def fluff(parts, color, name):
    """Melts rounded shapes into one animal, seen from behind."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    m = ob.modifiers.new("r", "REMESH")
    m.mode, m.voxel_size, m.use_smooth_shade = "VOXEL", 0.012, True
    s = ob.modifiers.new("s", "SMOOTH")
    s.factor, s.iterations = 0.5, 7
    t = NT(name)
    co = t.n("TexCoord").outputs["Object"]
    n = t.n(
        "TexNoise",
        {"Vector": t.n("Mapping", {0: co, 3: (1, 1, 0.35)}).outputs[0], "Scale": 26.0, "Detail": 6.0},
    ).outputs[0]
    b = lin(color)[:3]
    c = t.ramp(
        n, [(0.3, tuple(x * 0.55 for x in b) + (1,)), (0.7, tuple(min(1, x * 1.35 + 0.01) for x in b) + (1,))]
    )
    ob.data.materials.clear()
    ob.data.materials.append(
        t.done(
            kit._bsdf(
                t,
                c,
                0.75,
                0,
                t.n("Bump", {"Strength": 0.6, "Distance": 0.02, "Height": n}).outputs[0],
                Sheen_Weight=0.5,
            )
        )
    )
    return ob


def company():
    """Scout and Theo, in the back of the truck."""
    e = lambda c, s, rot=(0, 0, 0): ball("p", dark, c, 1.0, s, rot, 24)
    x, y = -0.24, 0.62
    fluff(
        [
            e((x, y, 1.10), (0.235, 0.20, 0.36)),
            e((x, y + 0.02, 1.42), (0.155, 0.14, 0.24)),
            e((x, y + 0.02, 1.68), (0.165, 0.17, 0.155)),
            e((x - 0.165, y - 0.01, 1.715), (0.085, 0.060, 0.042), (0, 0.62, 0)),
            e((x - 0.225, y - 0.02, 1.655), (0.042, 0.055, 0.075), (0, 0.15, 0)),
            e((x + 0.165, y - 0.01, 1.715), (0.085, 0.060, 0.042), (0, -0.62, 0)),
            e((x + 0.225, y - 0.02, 1.655), (0.042, 0.055, 0.075), (0, -0.15, 0)),
            e((x - 0.15, y + 0.12, 1.02), (0.12, 0.16, 0.20)),
            e((x + 0.15, y + 0.12, 1.02), (0.12, 0.16, 0.20)),
        ],
        "#B9692F",
        "scout",
    )
    torus("collar", paint("collar", "#C4302B", 0.5), (x, y + 0.02, 1.54), 0.145, 0.022, (0.12, 0, 0), 48, 12)
    x = 0.29
    cat = [
        e((x, y, 1.05), (0.165, 0.15, 0.25)),
        e((x, y, 1.24), (0.10, 0.10, 0.14)),
        e((x, y, 1.375), (0.118, 0.115, 0.10)),
    ]
    for sx in (-1, 1):
        cat.append(
            lathe(
                "ear",
                dark,
                [(0.052, 0), (0.03, 0.06), (0.0, 0.115)],
                20,
                (x + sx * 0.072, y, 1.43),
                (0, sx * 0.30, 0),
            )
        )
    fluff(cat, "#1D1A26", "theo")
    tube(
        "cattail",
        paint("fur2", "#1D1A26", 0.8, 0, 0.4, 20),
        [
            (x + 0.08, y - 0.08, 0.98),
            (x + 0.22, 0.20, 1.13),
            (x + 0.24, -0.055, 1.17),
            (x + 0.24, -0.085, 1.00),
            (x + 0.27, -0.075, 0.88),
            (x + 0.33, -0.075, 0.90),
        ],
        0.030,
    )


def truck():
    body = paint("body", "#1F9C98", 0.26, 0, 0.16, 4, None, 0.7)
    wheels(0.80, 0.85)
    b = Boards("bed", body)
    b.box((0, 0.02, 0.86), (1.28, 0.06, 0.50), bev=0.02, seg=3)
    for sx in (-1, 1):
        b.box((sx * 0.63, 0.98, 0.86), (0.05, 1.9, 0.50), bev=0.02, seg=3)
        ball("fender", body, (sx * 0.82, 0.86, 0.70), 1.0, (0.21, 0.66, 0.37))
        tube("rail", chrome, [(sx * 0.63, 0.0, 1.125), (sx * 0.63, 1.9, 1.125)], 0.026, kind="POLY")
    b.box((0, 1.94, 0.90), (1.28, 0.05, 0.60), bev=0.02)
    b.done(True)
    tube("gate", chrome, [(-0.64, -0.01, 1.125), (0.64, -0.01, 1.125)], 0.026, kind="POLY")
    f = Boards("floor", wood("bedwood", "#4A2A1E", "#8A5532", "#C08A52"))
    for k in range(6):
        f.box((-0.52 + k * 0.208, 0.98, 0.66), (0.20, 1.85, 0.04))
    f.done()
    lettering("TOMFOOLERY", cream, (-0.075, -0.025, 0.875), 0.178)
    slab(
        "cab",
        body,
        rounded([(0.60, 0.62), (0.76, 0.70), (0.77, 1.22), (0.70, 1.44), (0.63, 1.70), (0.42, 1.80)]),
        1.25,
        0.09,
        2.02,
    )
    slab("roof", cream, rounded([(0.66, 1.66), (0.67, 1.74), (0.56, 1.87), (0.30, 1.91)]), 1.33, 0.05, 1.98)
    slab(
        "glass",
        window("truckwin", 0.98, 0.36, ((0.36, 0.20, 0.10, 0), (0.62, 0.06, 0.105, 1))),
        rounded([(0.42, 1.27), (0.49, 1.34), (0.49, 1.56), (0.42, 1.62)]),
        0.02,
        0.005,
        2.0,
    )
    g = bpy.data.objects["glass"]
    uv = g.data.uv_layers.new(name="UVMap")
    for lp in g.data.loops:
        v = g.data.vertices[lp.vertex_index].co
        uv.data[lp.index].uv = (v.x / 0.98 + 0.5, (v.z - 1.265) / 0.36)
    torus("seal", chrome, (0, 1.99, 1.445), 0.5, 0.016, (P / 2, 0, 0), 96, 8).scale = (1.0, 0.36, 1)
    bumper(0.86, 0.50, -0.10)
    lamp(0.80, 0.90, 0.12, 0.062)
    plate("SCOUT", (0.0, -0.17, 0.60))
    b = Boards("hay", wood("hay", "#8E6423", "#D2A244", "#F6D98A", 0.95, 0.25, 0.9, 3.2))
    for k in range(4):
        b.box((0.0, 1.45 + k * 0.10, 0.92), (1.0, 0.10, 0.42), bev=0.03)
    b.done()
    company()


def wagon():
    body = paint("body", "#E7B23C", 0.28, 0, 0.14, 4, None, 0.7)
    panel_ = wood("panel", "#6A3A20", "#A9683A", "#D79C5C", 0.42, 0.12)
    trim = wood("trim", "#B98450", "#DDB27A", "#F3D9A4", 0.5, 0.1)
    wheels(0.68, 0.72, 0.34, 0.22)
    slab(
        "body",
        body,
        rounded([(0.62, 0.42), (0.86, 0.50), (0.89, 0.86), (0.84, 1.08), (0.40, 1.12)]),
        3.9,
        0.10,
        0.0,
    )
    slab(
        "cabin",
        body,
        rounded([(0.78, 1.0), (0.80, 1.10), (0.70, 1.50), (0.60, 1.66), (0.30, 1.70)]),
        2.6,
        0.08,
        0.04,
    )
    b = Boards("wood", panel_)
    for k in range(4):
        b.box((0, -0.012, 0.68 + k * 0.096), (1.40, 0.03, 0.09), bev=0.008)
    b.done()
    b = Boards("trim", trim)
    for z in (0.625, 1.06):
        b.box((0, -0.03, z), (1.50, 0.05, 0.055), bev=0.014, seg=3)
    for x in (-0.72, 0, 0.72):
        b.box((x, -0.03, 0.84), (0.055, 0.05, 0.40), bev=0.014, seg=3)
    b.done(True)
    slab(
        "glass",
        window(
            "wagonwin", 1.24, 0.44, ((0.24, 0.30, 0.075, 0), (0.50, 0.16, 0.085, 0), (0.77, 0.36, 0.07, 0))
        ),
        rounded([(0.56, 1.14), (0.62, 1.20), (0.56, 1.50), (0.48, 1.56)]),
        0.02,
        0.005,
        0.015,
    )
    g = bpy.data.objects["glass"]
    uv = g.data.uv_layers.new(name="UVMap")
    for lp in g.data.loops:
        v = g.data.vertices[lp.vertex_index].co
        uv.data[lp.index].uv = (v.x / 1.24 + 0.5, (v.z - 1.13) / 0.44)
    b = Boards("rack", chrome)
    for y in (0.4, 1.2, 2.0):
        b.box((0, y, 1.76), (1.16, 0.035, 0.03))
    b.done()
    quilt = [
        paint(f"q{k}", c, 0.95, 0, 0.12) for k, c in enumerate(("#C4302B", "#F3E6C6", "#2F6F98", "#E9B02E"))
    ]
    b = Boards("quilt", quilt)
    for i in range(7):
        for k in range(3):
            b.box(
                (-0.42 + i * 0.14, 0.42, 1.815 + k * 0.075),
                (0.138, 0.66, 0.074),
                bev=0.026,
                seg=3,
                m=(i + k * 2) % 4,
            )
    b.done(True)
    bumper(0.90, 0.46, -0.10)
    lamp(0.80, 0.80, -0.01, 0.066)
    plate("LATTE", (0.0, -0.17, 0.55))


def coupe():
    red = paint("red", "#D23A2E", 0.24, 0, 0.16, 4, None, 0.8)
    wheels(0.62, 0.66, 0.31, 0.20)
    slab(
        "body",
        red,
        rounded([(0.56, 0.36), (0.80, 0.46), (0.83, 0.72), (0.70, 0.96), (0.36, 1.04)]),
        3.3,
        0.16,
        0.0,
    )
    for sx in (-1, 1):
        ball("fender", red, (sx * 0.70, 0.62, 0.60), 1.0, (0.20, 0.58, 0.34))
    slab(
        "cabin",
        red,
        rounded([(0.62, 0.9), (0.62, 1.08), (0.54, 1.30), (0.38, 1.43), (0.18, 1.46)]),
        1.7,
        0.10,
        0.62,
    )
    slab(
        "glass",
        window("coupewin", 0.86, 0.30, ((0.40, 0.24, 0.115, 0), (0.60, 0.14, 0.115, 0))),
        rounded([(0.38, 1.06), (0.44, 1.12), (0.38, 1.29), (0.28, 1.35)]),
        0.02,
        0.005,
        0.60,
    )
    g = bpy.data.objects["glass"]
    uv = g.data.uv_layers.new(name="UVMap")
    for lp in g.data.loops:
        v = g.data.vertices[lp.vertex_index].co
        uv.data[lp.index].uv = (v.x / 0.86 + 0.5, (v.z - 1.055) / 0.30)
    tube(
        "trunk",
        paint("line", "#7C1C18", 0.6),
        [
            (-0.44, -0.012, 0.58),
            (-0.46, -0.012, 0.86),
            (-0.30, 0.0, 0.94),
            (0.30, 0.0, 0.94),
            (0.46, -0.012, 0.86),
            (0.44, -0.012, 0.58),
        ],
        0.008,
    )
    ball("handle", chrome, (0, -0.03, 0.84), 0.06, (1.5, 0.5, 0.35), seg=20)
    bumper(0.80, 0.44, -0.08, 0.05)
    lamp(0.66, 0.70, -0.015, 0.075)
    plate("BATS", (0.0, -0.05, 0.66))
    tube("aerial", chrome, [(0.60, 2.2, 1.0), (0.64, 2.1, 1.7), (0.70, 1.95, 2.05)], 0.008)
    ball("bobble", paint("bobble", "#F3E6C6", 0.5), (0.70, 1.95, 2.07), 0.045, seg=16)


def speaker():
    pole = brass("pole", "#8E99A8", 0.4, "#4B5168")
    case = paint("case", "#C4302B", 0.35, 0.2, 0.2, 7, None, 0.4)
    cyl("base", paint("base", "#6B6480", 0.9, 0, 0.3, 8), (0, 0, 0), (0, 0, 0.10), 0.16, 32, 0.12)
    cyl("pole", pole, (0, 0, 0.08), (0, 0, 1.30), 0.030, 24)
    b = Boards("arms", pole)
    b.box((0, 0, 1.24), (0.42, 0.05, 0.05), bev=0.012)
    b.done()
    ball("top", glow("lampS", "#FFD28A", 3.0, "warm"), (0, 0, 1.36), 0.055, seg=20)
    for sx in (-1, 1):
        b = Boards("case", case)
        b.box((sx * 0.20, -0.05, 1.10), (0.20, 0.10, 0.27), (0, sx * 0.05, 0), 0.03, 4)
        b.done(True)
        for k in range(5):
            b = Boards("slot", dark)
            b.box((sx * 0.20, -0.102, 1.03 + k * 0.034), (0.13, 0.012, 0.014), (0, sx * 0.05, 0), 0.004)
            b.done()
        ball("knob", chrome, (sx * 0.20, -0.108, 1.215), 0.016, seg=14)
        tube(
            "cord",
            dark,
            [(sx * 0.20, 0.0, 0.97), (sx * 0.24, 0.0, 0.72), (sx * 0.10, 0.0, 0.62), (0.0, 0.0, 0.78)],
            0.010,
        )


def frame(lit):
    """A square the browser stretches around the screen. The bulbs are even, so the sides repeat cleanly."""
    prof = [
        (0, 0),
        (0, 0.10),
        (0.018, 0.12),
        (0.048, 0.12),
        (0.062, 0.085),
        (0.168, 0.085),
        (0.182, 0.12),
        (0.222, 0.12),
        (0.24, 0.09),
        (0.26, 0.085),
        (0.262, 0),
    ]
    red = paint("board", "#9C2A2C", 0.45, 0, 0.18, 4, None, 0.4)
    bm = bmesh.new()
    corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    rings = [[bm.verts.new((sx * (1 - u), -h, sz * (1 - u))) for sx, sz in corners] for u, h in prof]
    for i in range(len(prof) - 1):
        for k in range(4):
            f = bm.faces.new((rings[i][k], rings[i][(k + 1) % 4], rings[i + 1][(k + 1) % 4], rings[i + 1][k]))
            f.material_index = 1 if i in (1, 2, 6, 7) else 2 if i >= 8 else 0
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = link("frame", bm, [red, cream, dark])
    m = ob.modifiers.new("b", "BEVEL")
    m.width, m.segments, m.limit_method = 0.006, 3, "ANGLE"
    on, off = glow("on", "#FFC65A", 9.0, "warm"), paint("off", "#B98A4E", 0.2, 0, 0.1, 5, None, 0.6)
    n, half = 14, 0.73
    step = 2 * half / n
    line = [-half + step * (k + 0.5) for k in range(-2, n + 2)]
    line[0], line[-1] = -0.885, 0.885
    for k, t in enumerate(line):
        for x, z, corner in ((t, 0.885, 0), (t, -0.885, 0), (0.885, t, 1), (-0.885, t, 1)):
            if corner and k in (0, len(line) - 1):
                continue
            mat = on if (k + (1 if lit == "b" else 0)) % 2 == 0 else off
            cyl("sock", dark, (x, -0.08, z), (x, -0.105, z), 0.024, 20)
            ball("bulb", mat, (x, -0.122, z), 0.031, (1, 1.1, 1), seg=20)


def legs():
    """The timber the screen stands on. Repeats every three metres."""
    t = wood("timber", "#2B1D24", "#5A3B34", "#8A5F46", 0.85, 0.2, 0.6, 0.8)
    b = Boards("legs", t)
    for x in np.arange(-4.5, 4.6, 1.5):
        b.box((x, 0, 0.62), (0.16, 0.16, 1.5), bev=0.02)
    for x in np.arange(-4.5, 4.5, 3.0):
        for s in (0, 1):
            a, c = (x + 1.5 * s, x + 1.5 * (s + 1))
            b.beam((a, 0.10, -0.05 if s else 1.2), (c, 0.10, 1.2 if s else -0.05), 0.10, 0.06)
    b.box((0, -0.03, 1.18), (12, 0.12, 0.17), bev=0.02)
    b.box((0, -0.03, 0.66), (12, 0.08, 0.11), bev=0.02)
    b.done()


world = bpy.data.worlds.new("w")
world.use_nodes = True
bg = world.node_tree.nodes["Background"].inputs
bpy.context.scene.world = world
out = f"{WORK}/drivein-{WHAT}.exr"
if WHAT in ("truck", "wagon", "coupe", "speaker"):
    dict(truck=truck, wagon=wagon, coupe=coupe, speaker=speaker)[WHAT]()
    wide, tall = (2.3, 2.15) if WHAT != "speaker" else (0.7, 1.5)
    light("AREA", (0, 15, 7.5), 4000, "#D8E4FF", "warm", 9.0, target=(0, 1, 1.2))  # the picture on the screen
    light(
        "AREA", (-6.5, -7.5, 4.6), 760, "#FFB97C", "warm", 3.0, target=(0, 0, 0.9)
    )  # the snack bar behind us
    light("AREA", (6.0, -6.5, 5.5), 420, "#9AA6FF", "warm", 4.0, target=(0, 0, 0.9))
    cam = setup((0, -16, 2.7), W, int(W * tall / wide), SPP, out, 0, 36 * 16 / wide, True, 6)
    cam.rotation_euler = (
        (Vector((0, 0.0, tall / 2 - 0.02)) - Vector(cam.location)).to_track_quat("-Z", "Y").to_euler()
    )
    bpy.data.cameras[0].sensor_fit = "HORIZONTAL"
    bg[0].default_value, bg[1].default_value = lin("#4A4684"), 0.5
elif WHAT == "legs":
    legs()
    light("AREA", (-7, -8, 5), 700, "#FFB678", "warm", 4.0, target=(0, 0, 0.5))
    light("AREA", (6, -8, 6), 420, "#8E9CFF", "warm", 5.0, target=(0, 0, 0.5))
    setup((0, -40, 0.60), W, int(W * 1.2 / 3), SPP, out, 0, 36 * 40 / 3.0, True, 4)
    bpy.data.cameras[0].sensor_fit = "HORIZONTAL"
    bg[0].default_value, bg[1].default_value = lin("#4A4684"), 0.6
else:
    frame(WHAT[-1])
    light("AREA", (-3.4, -4.4, 4.4), 210, "#FFD9B0", "warm", 1.7, target=(0, 0, 0))
    light("AREA", (0, -8, 0), 120, "#A9B0FF", "warm", 6, target=(0, 0, 0))
    setup((0, -30, 0), W, W, SPP, out, 0, 36 * 30 / 2.0, True, 5)
    bg[0].default_value, bg[1].default_value = lin("#4A4684"), 0.5
bpy.ops.render.render(write_still=True)
print("DONE", WHAT)
