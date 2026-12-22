"""The Moon, for the last stop on the homepage: the ground, the flag, and the ship that lands there.

python moon.py -- what=ground w=1920 spp=48
python moon.py -- what=ship w=760 spp=64
"""

import math
import random
import sys

import bpy
import cv2
import kit
import numpy as np
from kit import *
from paths import WORK
from PIL import Image, ImageDraw, ImageFilter

opt = dict(a.split("=") for a in sys.argv[sys.argv.index("--") + 1 :])
WHAT = opt.get("what", "ground")
W = int(opt.get("w", 1920))
SPP = int(opt.get("spp", 48))
P = math.pi
kit.TEX = f"{WORK}/tex/"
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(7)
rng = np.random.default_rng(21)
kit.GROUP = "warm"


def world(color, strength):
    w = bpy.data.worlds.new("w")
    bpy.context.scene.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = lin(color)
    w.node_tree.nodes["Background"].inputs[1].default_value = strength


def dust():
    t = NT("dust")
    co = t.n("NewGeometry").outputs["Position"]
    a = t.n("TexNoise", {"Vector": co, "Scale": 0.55, "Detail": 7.0, "Roughness": 0.62}).outputs[0]
    b = t.n("TexNoise", {"Vector": co, "Scale": 14.0, "Detail": 6.0, "Roughness": 0.7}).outputs[0]
    c = t.ramp(a, [(0.3, lin("#8F877F")), (0.52, lin("#B9B0A2")), (0.72, lin("#D5CBB8"))])
    bump = t.n("Bump", {"Strength": 0.34, "Distance": 0.05, "Height": b}).outputs[0]
    return t.done(kit._bsdf(t, c, 0.96, 0, bump))


def ground():
    """A grid that gets coarser with distance, pushed up and down by a few hundred craters."""
    nx, ny = 900, 1000
    v = np.linspace(0, 1, ny)
    dist = 0.9 * (150 / 0.9) ** v
    spread = np.linspace(-1, 1, nx)
    Y = np.repeat(dist[:, None], nx, 1)
    X = spread[None] * (3.2 + Y * 1.02)
    h = np.zeros_like(X)

    def noise(x, y, scale, seed):
        g = np.random.default_rng(seed).normal(size=(256, 256)).astype(np.float32)
        g = cv2.GaussianBlur(np.tile(g, (3, 3)), (0, 0), 2.2)[256:512, 256:512]
        g /= g.std()
        u, w = (x / scale * 12) % 256, (y / scale * 12) % 256
        return cv2.remap(g, u.astype(np.float32), w.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)

    h += 0.16 * noise(X, Y, 26, 1) + 0.055 * noise(X, Y, 9, 2) + 0.016 * noise(X, Y, 2.8, 3)
    keep = np.exp(-(((X - 2.5) / 2.3) ** 2 + ((Y - 9.4) / 2.6) ** 2))  # a flat place to land
    h *= 1 - 0.8 * keep

    def crater(cx, cy, r, deep=1.0):
        d = np.hypot(X - cx, Y - cy) / r
        near = d < 3
        dd = d[near]
        bowl = np.where(dd < 1, (dd * dd - 1) * 0.30, 0) + 0.10 * np.exp(-(((dd - 1.05) / 0.22) ** 2))
        h[near] += bowl * r * deep

    for cx, cy, r in ((-2.3, 5.2, 1.15), (0.35, 3.6, 0.42), (5.4, 7.2, 1.0), (-6.5, 12, 2.2), (7.6, 17, 2.6), (-1.6, 20, 2.6),
                      (3.4, 4.4, 0.30), (-4.4, 4.4, 0.36), (1.4, 14.8, 0.8), (-12, 27, 4.2), (13, 34, 5.4)):  # fmt: skip
        crater(cx, cy, r)
    for _ in range(620):
        cy = 1.6 + 70 * rng.random() ** 1.9
        cx = (rng.random() * 2 - 1) * (2.6 + cy * 0.95)
        r = min(0.05 * (1 - rng.random()) ** -0.75, 0.8) * (0.55 + cy * 0.05)
        if ((cx - 2.5) / 1.9) ** 2 + ((cy - 9.4) / 1.6) ** 2 < 1:
            continue
        crater(cx, cy, r, 0.85)
    # Old soft mountains along the edge of the world.
    hills = (  # where on the horizon (-1 to 1), how far away, how wide, how high
        (-0.60, 104, 26, 12.5), (-0.44, 88, 15, 6.5), (-0.22, 122, 22, 5.0), (0.36, 118, 17, 9.5),
        (0.52, 96, 20, 13.0), (0.66, 82, 13, 6.0), (0.08, 128, 24, 3.6),
    )  # fmt: skip
    far = np.zeros_like(h)
    lumps = 1 + 0.16 * noise(X, Y, 46, 5) + 0.07 * noise(X, Y, 17, 6)
    for at, away, wide, high in hills:
        d = np.hypot(X - at * away * 1.02, (Y - away) * 1.25) / wide
        far = np.maximum(far, high * np.exp(-(d**2.1)) * lumps)
    h += far
    for k in range(46):
        at, away, wide, high = hills[k % len(hills)]
        a, u = rng.random() * 2 * P, rng.random() ** 0.5
        crater(at * away * 1.02 + math.cos(a) * u * wide * 1.3, away - abs(math.sin(a)) * u * wide, 0.8 + 2.6 * rng.random() ** 2.5, 0.7)

    me = bpy.data.meshes.new("ground")
    co = np.stack([X, Y, h], -1).reshape(-1, 3).astype(np.float32)
    i = (np.arange(ny - 1)[:, None] * nx + np.arange(nx - 1)[None]).reshape(-1)
    quads = np.stack([i, i + 1, i + nx + 1, i + nx], -1).astype(np.int32)
    me.vertices.add(len(co))
    me.vertices.foreach_set("co", co.reshape(-1))
    me.loops.add(quads.size)
    me.loops.foreach_set("vertex_index", quads.reshape(-1))
    me.polygons.add(len(quads))
    me.polygons.foreach_set("loop_start", np.arange(0, quads.size, 4, dtype=np.int32))
    me.polygons.foreach_set("use_smooth", np.ones(len(quads), bool))
    me.update()
    me.validate()
    ob = bpy.data.objects.new("ground", me)
    me.materials.append(dust())
    bpy.context.scene.collection.objects.link(ob)

    def height(x, y):
        r = int(np.searchsorted(dist, y))
        k = int(np.argmin(np.abs(X[r] - x)))
        return float(h[r, k])

    return height


def rock(mat, x, y, z, r):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=4, radius=r)
    k = [Vector((random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(-0.2, 1))).normalized() for _ in range(9)]
    for v in bm.verts:
        n = v.co.normalized()
        for q in k:
            cut = 0.80
            if n.dot(q) > cut:
                v.co -= q * (n.dot(q) - cut) * r * 1.6
        v.co.z *= 0.72
    link("rock", bm, mat, True, (x, y, z + r * 0.18), (0, 0, random.uniform(0, 6)))


def flag(x, y, z):
    """The Lone Star flag, held out by a rod because there is no wind."""
    S = 720
    H = S * 2 // 3
    im = Image.new("RGB", (S, H), (249, 243, 230))
    d = ImageDraw.Draw(im)
    d.rectangle((S // 3, H // 2, S, H), fill=(191, 38, 48))
    d.rectangle((0, 0, S // 3, H), fill=(20, 45, 108))
    c, r = (S / 6, H / 2), S * 0.105
    star = [
        (c[0] + math.sin(k * P / 5) * (r if k % 2 == 0 else r * 0.382), c[1] - math.cos(k * P / 5) * (r if k % 2 == 0 else r * 0.382))
        for k in range(10)
    ]
    d.polygon(star, fill=(249, 243, 230))
    im.save(f"{WORK}/tex/lonestar.png")
    metal = brass("pole", "#E4E6EE", 0.25, "#8890A6")
    top = 1.62
    cyl("pole", metal, (x, y, z - 0.1), (x + 0.02, y, z + top), 0.016)
    ball("cap", metal, (x + 0.02, y, z + top + 0.02), 0.032)
    cyl("rod", metal, (x + 0.02, y, z + top - 0.03), (x + 0.94, y + 0.04, z + top - 0.035), 0.009)
    n, m = 60, 40
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("uv")
    rows = []
    for j in range(m + 1):
        row = []
        for i in range(n + 1):
            u, v = i / n, j / m
            sag = 0.016 * v * math.sin(u * 17) + 0.03 * v * math.sin(u * 6 + 1.2)
            row.append(bm.verts.new((x + 0.03 + u * 0.88, y + sag * 1.6, z + top - 0.04 - v * 0.585 + 0.012 * math.sin(u * 9) * v)))
        rows.append(row)
    for j in range(m):
        for i in range(n):
            f = bm.faces.new((rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]))
            for lp, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                lp[uv].uv = (a / n, 1 - b / m)
    link("flag", bm, picture("lonestar", "lonestar.png", 0.85), True)


def ship():
    """The lander from the game's poster, built for real, with a cat at the window."""
    cream = paint("hull", "#F7EAD2", 0.34, 0, 0.12, 3.5, None, 0.35)
    red = paint("stripe", "#FF623D", 0.4, 0, 0.12, 4)
    foil = NT("foil")
    co = foil.n("TexCoord").outputs["Object"]
    crinkle = foil.n("TexVoronoi", {"Vector": co, "Scale": 9.0}, feature="F1").outputs[0]
    foil = foil.done(
        kit._bsdf(foil, lin("#F6AE3C"), 0.26, 0.9, foil.n("Bump", {"Strength": 0.55, "Distance": 0.05, "Height": crinkle}).outputs[0])
    )
    ink = paint("ink", "#1A2230", 0.5, 0, 0.15)
    steel = brass("steel", "#C9D2DE", 0.3, "#6B7488")

    lathe("cabin", cream, [(0, 0.60), (0.60, 0.60), (0.655, 0.64), (0.66, 0.72), (0.60, 1.14), (0.555, 1.27), (0.36, 1.50), (0.27, 1.55), (0.0, 1.57)], 96)
    lathe("belt", red, [(0.645, 0.645), (0.682, 0.65), (0.684, 0.705), (0.645, 0.712)], 96)
    lathe("base", foil, [(0, 0.24), (0.62, 0.24), (0.74, 0.30), (0.76, 0.36), (0.76, 0.56), (0.73, 0.62), (0, 0.62)], 8)
    lathe("trim", ink, [(0.755, 0.575), (0.785, 0.58), (0.785, 0.625), (0.70, 0.635)], 8)
    lathe("bell", steel, [(0.10, 0.26), (0.13, 0.20), (0.22, 0.05), (0.27, -0.04), (0.255, -0.04), (0.2, 0.05), (0.11, 0.2)], 64)
    # The window faces us.
    y, z, lean = -0.640, 1.045, P / 2 - 0.17
    out = Vector((0, -math.sin(lean), math.cos(lean)))
    cyl("housing", ink, Vector((0, y, z)) - out * 0.34, Vector((0, y, z)) - out * 0.04, 0.335, 96)
    torus("frame", ink, (0, y, z), 0.312, 0.052, (lean, 0, 0), 96, 20)
    torus("bright", steel, (0, y - 0.035, z), 0.268, 0.022, (lean, 0, 0), 96, 14)
    S = 640
    yy, xx = np.mgrid[0:S, 0:S] / S
    glowing = np.exp(-(((xx - 0.5) * 1.6) ** 2 + ((yy - 0.62) * 1.7) ** 2) * 3)[..., None]
    im = np.array((38, 66, 104)) * (1 - glowing) + np.array((255, 208, 128)) * glowing
    im = Image.fromarray(im.astype(np.uint8))
    d = ImageDraw.Draw(im)
    cat = (24, 18, 36)
    d.ellipse((190, 270, 450, 510), fill=cat)
    d.rounded_rectangle((170, 460, 470, 720), 110, fill=cat)
    d.polygon(((204, 350), (196, 186), (318, 292)), fill=cat)
    d.polygon(((436, 350), (444, 186), (322, 292)), fill=cat)
    d.polygon(((222, 300), (216, 226), (280, 292)), fill=(92, 52, 70))
    d.polygon(((418, 300), (424, 226), (360, 292)), fill=(92, 52, 70))
    for cx in (264, 376):
        d.ellipse((cx - 33, 350, cx + 33, 416), fill=(196, 226, 92))
        d.ellipse((cx - 11, 352, cx + 11, 414), fill=(20, 16, 30))
        d.ellipse((cx + 4, 360, cx + 16, 372), fill=(255, 255, 240))
    d.polygon(((306, 428), (334, 428), (320, 444)), fill=(214, 128, 128))
    shine = Image.new("L", (S, S), 0)
    d = ImageDraw.Draw(shine)
    d.pieslice((56, 56, 584, 584), 196, 262, fill=120)
    d.ellipse((120, 120, 640, 640), fill=0)
    im.paste((255, 255, 250), mask=shine.filter(ImageFilter.GaussianBlur(5)))
    im.save(f"{WORK}/tex/porthole.png")
    disc("pane", picture("pane", "porthole.png", emit=0.95), (0, y - 0.03, z), 0.29, (lean, 0, 0))
    for sx in (-1, 1):
        lathe("jet", steel, [(0.03, 0), (0.05, 0.05), (0.085, 0.13), (0.075, 0.13), (0.04, 0.05)], 32, (sx * 0.72, -0.12, 0.86), (0, sx * P / 2, 0))
        cyl("arm", ink, (sx * 0.58, -0.1, 0.86), (sx * 0.74, -0.12, 0.86), 0.05)
    cyl("mast", steel, (-0.22, 0, 1.52), (-0.36, 0, 1.98), 0.018)
    ball("tip", red, (-0.37, 0, 2.02), 0.062)
    lathe("dish", cream, [(0.0, 0.0), (0.09, 0.012), (0.17, 0.055), (0.215, 0.12), (0.205, 0.125), (0.16, 0.07), (0.0, 0.02)], 48, (0.27, 0, 1.60), (0.5, 0.55, 0))
    cyl("post", steel, (0.2, 0, 1.45), (0.27, 0, 1.63), 0.018)
    for a in (-P / 2 - 0.62, -P / 2 + 0.62, P / 2 - 0.62, P / 2 + 0.62):
        c, s = math.cos(a), math.sin(a)
        at = lambda r, z, k=0.0: (c * r - s * k, s * r + c * k, z)
        foot = at(1.18, -0.23)
        cyl("leg", steel, at(0.66, 0.50), foot, 0.040)
        for k in (-0.20, 0.20):
            cyl("strut", steel, at(0.66, 0.30, k), at(0.98, 0.02), 0.022)
        lathe("pad", foil, [(0, 0), (0.17, 0.0), (0.20, 0.03), (0.16, 0.065), (0.04, 0.10), (0, 0.10)], 40, (foot[0], foot[1], -0.29))
    ladder = kit.Boards("ladder", steel)
    for k in range(5):
        ladder.box((0, -0.80 - k * 0.035, 0.44 - k * 0.15), (0.24, 0.022, 0.022), bev=0.006)
    for sx in (-1, 1):
        ladder.beam((sx * 0.12, -0.78, 0.54), (sx * 0.12, -0.96, -0.24), 0.024, 0.024, 0.006)
    ladder.done()


if WHAT == "ground":
    height = ground()
    stone = dust()
    for _ in range(70):
        y = 2.2 + 26 * random.random() ** 1.6
        x = (random.random() * 2 - 1) * (1.6 + y * 0.75)
        if (x - 2.5) ** 2 / 4 + (y - 9.4) ** 2 / 3 < 1:
            continue
        rock(stone, x, y, height(x, y), random.uniform(0.03, 0.10) * (1 + y * 0.05))
    flag(-2.25, 7.2, height(-2.25, 7.2))
    light("SUN", (-9, 5.2, 2.9), 7.0, "#FFF0D2", "warm", 0.012, target=(0, 0, 0))
    light("SUN", (3, -6, 5), 0.42, "#8E9BFF", "warm", 0.5, target=(0, 0, 0))
    world("#5C5FB4", 0.10)
    cam = setup((0, 0, 1.75), W, W * 9 // 16, SPP, f"{WORK}/moon-ground.exr", lens=27, bounces=4)
    cam.data.shift_y = 0.085  # the horizon sits below the middle, level
    cam.data.clip_end = 400
else:
    ship()
    light("SUN", (-6, 1.0, 4.2), 7.5, "#FFF0D2", "warm", 0.03, target=(0, 0, 0.6))
    light("AREA", (2.8, -6, 3.0), 320, "#AEB6FF", "warm", 4.0, target=(0, 0, 0.7))
    light("AREA", (-2.0, -5, 1.0), 150, "#FFE2BE", "warm", 3.0, target=(0, 0, 0.8))
    light("AREA", (0, -2, -3), 60, "#CFC5B4", "warm", 4.0, target=(0, 0, 0.4))
    world("#4A4E96", 0.35)
    cam = setup((0, -9.5, 1.15), W, int(W * 1.02), SPP, f"{WORK}/moon-ship.exr", lens=112, bounces=6)
    cam.data.shift_y = -0.118
bpy.ops.render.render(write_still=True)
