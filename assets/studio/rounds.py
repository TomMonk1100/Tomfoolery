"""Round things for the O's in the page titles: a tire, a lizard on a warm stone, a backwards clock."""

import math
import random
import sys

import bpy
import bmesh
from mathutils import Matrix, Vector
from PIL import Image, ImageDraw, ImageFont

import kit
from kit import *
from paths import WORK

opt = dict(a.split("=") for a in sys.argv[sys.argv.index("--") + 1 :])
WHAT = opt.get("what", "tire")
kit.TEX = f"{WORK}/tex/"
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(4)
P = math.pi
ink = paint("ink", "#241A20", 0.6)


def sweep(name, mat, points, radius, flat=1.0, seg=20):
    """A tube through `points` whose thickness follows `radius(t)`."""
    bm = bmesh.new()
    rings = []
    n = len(points)
    for i, p in enumerate(points):
        p = Vector(p)
        ahead = Vector(points[min(n - 1, i + 1)]) - Vector(points[max(0, i - 1)])
        side = ahead.cross(Vector((0, 1, 0))).normalized()
        up = Vector((0, -1, 0))
        r = max(0.004, radius(i / (n - 1)))
        rings.append(
            [
                bm.verts.new(p + side * r * math.cos(a) + up * r * flat * math.sin(a))
                for a in (2 * P * k / seg for k in range(seg))
            ]
        )
    for a, b in zip(rings, rings[1:]):
        for k in range(seg):
            bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return link(name, bm, mat, smooth=True)


def tire():
    rubber = paint("rubber", "#2B2A33", 0.82, mottle=0.3)
    wall = paint("wall", "#EDE3CB", 0.7, mottle=0.12)
    steel = brass("steel", "#C9CEDA", 0.3, "#4C5468")
    red = paint("red", "#C4302B", 0.45, mottle=0.2)
    torus("carcass", rubber, (0, 0, 0), 0.74, 0.235, squash=1.0)
    for k in range(38):
        a = 2 * P * k / 38
        lug = Boards(f"lug{k}", rubber)
        lug.box(
            (0.955 * math.cos(a), -0.06 * (-1) ** k, 0.955 * math.sin(a)),
            (0.05, 0.2, 0.11),
            (0, -a, 0),
            0.012,
        )
        lug.done()
    torus("whitewall", wall, (0, -0.215, 0), 0.735, 0.062, squash=0.6)
    lathe(
        "rim",
        steel,
        [(0.02, -0.10), (0.30, -0.12), (0.44, -0.02), (0.52, -0.10), (0.565, -0.12), (0.57, 0.1)],
        72,
        rot=(P / 2, 0, 0),
        scale=(1, 1, -1),
    )
    lathe(
        "cap",
        steel,
        [(0.0, 0.30), (0.14, 0.285), (0.26, 0.22), (0.31, 0.12), (0.31, 0.0)],
        72,
        rot=(P / 2, 0, 0),
    )
    bm = bmesh.new()
    star = [
        bm.verts.new((r * math.sin(a), -0.335, r * math.cos(a)))
        for r, a in ((0.20 if k % 2 == 0 else 0.082, 2 * P * k / 10) for k in range(10))
    ]
    tip = bm.verts.new((0, -0.385, 0))
    for k in range(10):
        bm.faces.new((star[k], star[(k + 1) % 10], tip))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    link("star", bm, red)
    for k in range(10):
        a = 2 * P * k / 10
        ball(f"nut{k}", ink, (0.385 * math.cos(a), -0.08, 0.385 * math.sin(a)), 0.026, seg=14)


def stone():
    rock = paint("rock", "#C98F5E", 0.85, mottle=0.5, scale=3.2)
    skin = paint("skin", "#6FA83C", 0.55, mottle=0.45, scale=9)
    belly = paint("spot", "#3F7430", 0.6, mottle=0.2)
    gold = paint("gold", "#FFD24A", 0.25)
    o = ball("stone", rock, (0, 0.42, 0), 1.0, (0.97, 0.45, 0.95), seg=72)
    tex = bpy.data.textures.new("n", "CLOUDS")
    tex.noise_scale = 0.55
    m = o.modifiers.new("d", "DISPLACE")
    m.texture, m.strength = tex, 0.09

    # The lizard sleeps in a ring, nose to tail.
    n = 90
    start, turn = math.radians(62), math.radians(318)
    ring = [
        (
            0.56 * (1 - 0.10 * k / n) * math.cos(start - turn * k / n),
            -0.10,
            0.56 * (1 - 0.10 * k / n) * math.sin(start - turn * k / n),
        )
        for k in range(n + 1)
    ]
    body = lambda t: (
        0.105 + 0.085 * math.exp(-(((t - 0.26) / 0.15) ** 2))
        if t < 0.42
        else 0.118 * max(0.0, 1 - (t - 0.42) / 0.58) ** 0.8 + 0.012
    )
    sweep("body", skin, ring, body, 0.8)
    hx, _, hz = ring[0]
    d = Vector((-math.sin(start), 0, math.cos(start)))
    head = Vector((hx, -0.12, hz)) + d * 0.10
    turnY = math.atan2(d.x, d.z)
    ball("head", skin, head, 0.155, (0.86, 0.72, 1.18), (0, turnY, 0), 40)
    ball("snout", skin, head + d * 0.14, 0.098, (0.92, 0.66, 1.0), (0, turnY, 0), 32)
    side = d.cross(Vector((0, 1, 0))).normalized()
    for s in (-1, 1):
        e = head + side * 0.098 * s + d * 0.035 + Vector((0, -0.085, 0))
        ball("eye", gold, e, 0.043, seg=24)
        ball(
            "pupil",
            ink,
            e + Vector((0, -0.034, 0)) + side * 0.006 * s,
            0.021,
            (0.42, 0.7, 1.15),
            (0, turnY, 0),
            16,
        )
        ball("nose", ink, head + d * 0.222 + side * 0.03 * s + Vector((0, -0.045, 0)), 0.009, seg=10)
    for t, reach in ((0.13, 0.27), (0.40, 0.30)):
        i = int(t * n)
        c = Vector(ring[i])
        ahead = (Vector(ring[i + 1]) - c).normalized()
        out = ahead.cross(Vector((0, 1, 0))).normalized()
        for s in (-1, 1):
            knee = c + out * s * reach * 0.62 - ahead * 0.07 + Vector((0, -0.02, 0))
            foot = c + out * s * reach + ahead * (-0.02 if s > 0 else -0.05) + Vector((0, 0.03, 0))
            sweep(
                "leg",
                skin,
                [c, c + out * s * 0.1, knee, knee.lerp(foot, 0.6), foot],
                lambda q: 0.06 - 0.026 * q,
                0.9,
                14,
            )
            for toe in (-0.6, -0.2, 0.2, 0.6):
                tip = (
                    foot
                    + (out * s * math.cos(toe) - ahead * math.sin(toe) * 1.0) * 0.085
                    + Vector((0, 0.01, 0))
                )
                sweep("toe", skin, [foot, foot.lerp(tip, 0.5), tip], lambda q: 0.017 - 0.004 * q, 1, 8)
    for k in range(4, int(n * 0.8), 5):
        c = Vector(ring[k])
        r = body(k / n)
        ball("spot", belly, c + Vector((0, -r * 0.78, 0)), r * 0.34, (1, 0.25, 1), seg=16)


def clock():
    size = 900
    im = Image.new("RGB", (size, size), (255, 246, 222))
    d = ImageDraw.Draw(im)
    c = size / 2
    for k in range(60):
        a = 2 * P * k / 60
        r0, w = (0.80, 13) if k % 5 == 0 else (0.86, 5)
        d.line(
            [
                c + c * r0 * math.sin(a),
                c - c * r0 * math.cos(a),
                c + c * 0.93 * math.sin(a),
                c - c * 0.93 * math.cos(a),
            ],
            fill=(43, 32, 40),
            width=w,
        )
    font = ImageFont.truetype(f"{WORK}/tex/giant.ttf", 118)
    for hour in range(1, 13):  # the numbers run the wrong way round
        a = -2 * P * hour / 12
        d.text(
            (c + c * 0.62 * math.sin(a), c - c * 0.62 * math.cos(a)),
            str(hour),
            font=font,
            fill=(178, 40, 34) if hour == 12 else (43, 32, 40),
            anchor="mm",
        )
    im.save(f"{WORK}/tex/clock.png")
    disc("face", picture("face", "clock.png", 0.75), (0, 0, 0), 0.86)
    torus("rim", paint("rim", "#C4302B", 0.35, mottle=0.25), (0, -0.02, 0), 0.90, 0.095)
    torus("lip", brass(), (0, -0.07, 0), 0.80, 0.02)


dict(tire=tire, stone=stone, clock=clock)[WHAT]()
cam = setup(
    (0, -9, 0),
    int(opt.get("w", 480)),
    int(opt.get("w", 480)),
    int(opt.get("spp", 48)),
    f"{WORK}/round-{WHAT}.exr",
    0,
    36 * 9 / 2.0,
    True,
    5,
)
bpy.data.cameras[0].sensor_fit = "HORIZONTAL"
light("SUN", (0, 0, 0), 3.0, "#FFF0D2", "warm", 0.12, target=(1.0, 1.7, -1.6))
light("AREA", (2.2, -4, -0.5), 190, "#B9D0FF", "warm", 4, target=(0, 0, 0))
if WHAT == "stone":
    light("AREA", (0.4, -1.2, -2.4), 130, "#FF8A3C", "warm", 1.6, target=(0, 0, 0))
bpy.ops.render.render(write_still=True)
print("DONE", WHAT)
