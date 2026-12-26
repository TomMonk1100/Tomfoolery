"""Everybody and everything on the height page, each one at its true size in metres.

python heights.py -- what=tom|wave|you|you-red|you-blue|mug|penguin|fridge|door|stop|hoop|giraffe|windmill|saturn w=1000 spp=32

The camera has no perspective, so a picture's height is the thing's height.
`w` is the picture's longest side.
"""

import math
import os
import random
import sys

import bpy
import bmesh  # only there once bpy is
import kit
from kit import *
from mathutils import Vector
from paths import REPO, WORK
from PIL import Image, ImageDraw, ImageFont

opt = dict(a.split("=") for a in sys.argv[sys.argv.index("--") + 1 :])
WHAT = opt.get("what", "tom")
LONG = int(opt.get("w", 1000))
SPP = int(opt.get("spp", 32))
P = math.pi
os.makedirs(f"{WORK}/tex", exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(6)
kit.GROUP = "warm"


def blob(name, mat, parts, voxel=0.012, smooth=10):
    """One soft shape out of many. A part is (from, to, radius, radius, depth), a limb that can be flattened."""
    bm = bmesh.new()
    for a, b, ra, rb, deep in parts:
        a, b = Vector(a), Vector(b)
        steps = max(2, int((b - a).length / (min(ra, rb) * 0.22)) + 1)
        for i in range(steps):
            t = i / (steps - 1)
            r = ra + (rb - ra) * t
            q = bmesh.ops.create_icosphere(bm, subdivisions=3, radius=r)
            at = a.lerp(b, t)
            for v in q["verts"]:
                v.co.y *= deep
                v.co += at
    ob = link(name, bm, mat, True)
    m = ob.modifiers.new("one", "REMESH")
    m.mode, m.voxel_size, m.use_smooth_shade = "VOXEL", voxel, True
    if smooth:
        m = ob.modifiers.new("soft", "SMOOTH")
        m.factor, m.iterations = 0.5, smooth
    return ob


def front(name, im, box, rough=0.75):
    """A picture laid on whatever faces the camera. `box` is left, bottom, right, top in metres."""
    im.save(f"{WORK}/tex/{name}.png")
    t = NT(name)
    sep = t.n("SeparateXYZ", {0: t.n("NewGeometry").outputs["Position"]})
    u = t.math("DIVIDE", t.math("SUBTRACT", sep.outputs[0], box[0]), box[2] - box[0])
    v = t.math("DIVIDE", t.math("SUBTRACT", sep.outputs[2], box[1]), box[3] - box[1])
    uv = t.n("CombineXYZ", {0: u, 1: v}).outputs[0]
    tx = t.n(
        "TexImage", {0: uv}, image=bpy.data.images.load(f"{WORK}/tex/{name}.png"), extension="EXTEND"
    ).outputs[0]
    return t.done(kit._bsdf(t, tx, rough))


# ---- Tom, drawn from the photo on the About page ---------------------------
SUIT = "#454754"


def suit():
    x0, z0, x1, z1 = -0.5, 0.8, 0.5, 1.7
    S = 2000
    im = Image.new("RGB", (S, int(S * (z1 - z0) / (x1 - x0))), SUIT)
    d = ImageDraw.Draw(im)
    at = lambda x, z: ((x - x0) / (x1 - x0) * S, (z1 - z) / (x1 - x0) * S)
    shape = lambda pts, fill: d.polygon([at(*p) for p in pts], fill=fill)
    button = 1.17
    shape([(-0.15, 1.70), (0.15, 1.70), (0.012, button), (-0.012, button)], "#F4E6C6")
    shape([(-0.034, 1.60), (0.034, 1.60), (0.048, 1.29), (0.004, button), (-0.004, button), (-0.048, 1.29)], "#1F2C50")
    for k in range(7):  # small gold flecks, like the tie in the photo
        for j in (-1, 0, 1):
            x, z = j * 0.022 + (0.011 if k % 2 else 0), 1.52 - k * 0.042
            if abs(x) < 0.036:
                cx, cy = at(x, z)
                d.ellipse((cx - 7, cy - 7, cx + 7, cy + 7), fill="#C9A24A")
    for s in (-1, 1):
        shape([(s * 0.145, 1.70), (s * 0.235, 1.50), (s * 0.18, 1.475), (s * 0.205, 1.44), (s * 0.012, button)], "#2B2D38")
        shape([(s * 0.15, 1.70), (s * 0.222, 1.505), (s * 0.165, 1.475), (s * 0.19, 1.445), (s * 0.014, button + 0.012)], "#545766")
        d.line([at(s * 0.13, 1.02), at(s * 0.245, 1.035)], fill="#2B2D38", width=12)
    d.line([at(0.0, button), at(0.03, 0.80)], fill="#25272F", width=9)
    for z in (button - 0.015, button - 0.12):
        cx, cy = at(0.014, z)
        d.ellipse((cx - 17, cy - 17, cx + 17, cy + 17), fill="#1C1D25")
    return front("suit", im, (x0, z0, x1, z1), 0.82)


def tom(wave=False):
    skin = paint("skin", "#E0A27E", 0.5, 0, 0.07, 6, None, 0.12)
    pink = paint("pink", "#D88468", 0.55, 0, 0.06, 6)
    hair = paint("hair", "#33201A", 0.85, 0, 0.35, 34, "#6B3B22")
    cloth = paint("cloth", SUIT, 0.85, 0, 0.1, 9)
    legs = paint("legs", "#3B3D49", 0.85, 0, 0.1, 9)
    shoe = paint("shoe", "#4A2A1A", 0.62, 0, 0.2, 9)
    cream = paint("cream", "#F4E6C6", 0.7, 0, 0.05)
    black = paint("black", "#1B1418", 0.15, 0, 0.05, 5, None, 0.7)

    for s in (-1, 1):
        blob("shoe", shoe, [((s * 0.135, 0.05, 0.058), (s * 0.165, -0.15, 0.048), 0.062, 0.056, 1)], 0.008, 6)
        blob("sole", paint("sole", "#1E1A1E", 0.9), [((s * 0.135, 0.05, 0.012), (s * 0.165, -0.15, 0.012), 0.062, 0.058, 1)], 0.006, 2).scale = (1, 1, 0.22)
    blob(
        "trousers",
        legs,
        [((s * 0.115, 0, 0.98), (s * 0.128, 0, 0.55), 0.128, 0.104, 0.9) for s in (-1, 1)]
        + [((s * 0.128, 0, 0.55), (s * 0.138, 0.01, 0.12), 0.104, 0.086, 0.95) for s in (-1, 1)],
        0.012,
        6,
    )
    blob(
        "jacket",
        suit(),
        [
            *(((s * 0.085, 0, 0.90), (s * 0.095, -0.015, 1.12), 0.176, 0.186, 0.92) for s in (-1, 1)),
            *(((s * 0.095, -0.015, 1.12), (s * 0.115, -0.005, 1.38), 0.186, 0.180, 0.92) for s in (-1, 1)),
            ((-0.205, 0, 1.485), (0.205, 0, 1.485), 0.112, 0.112, 1.0),
            ((-0.09, 0, 1.55), (0.09, 0, 1.55), 0.095, 0.095, 1.0),
        ],
        0.011,
        16,
    )
    bpy.data.objects["jacket"].modifiers.new("hem", "BOOLEAN")
    cutter = Boards("cutter", cloth)
    cutter.box((0, 0, 0.60), (2, 2, 0.50), bev=0)
    cutter = cutter.done()
    cutter.hide_render = True
    hem = bpy.data.objects["jacket"].modifiers["hem"]
    hem.object, hem.operation, hem.solver = cutter, "DIFFERENCE", "EXACT"
    ball("flap", cream, (0, -0.02, 1.625), 1, (0.125, 0.115, 0.05))

    def arm(s, elbow, wrist, tip):
        shoulder = (s * 0.275, 0, 1.485)
        blob("sleeve", cloth, [(shoulder, elbow, 0.098, 0.076, 1), (elbow, wrist, 0.076, 0.060, 1)], 0.010, 6)
        e, w, t = Vector(elbow), Vector(wrist), Vector(tip)
        way = (w - e).normalized()
        cyl("cuff", cream, w + way * 0.02, w + way * 0.075, 0.054, 32, 0.052)
        return w + way * 0.075, t

    hang = lambda s: ((s * 0.385, 0.02, 1.20), (s * 0.375, -0.05, 0.965), (s * 0.36, -0.07, 0.80))
    for s in (-1, 1):
        if wave and s == 1:
            root, _ = arm(s, (0.52, -0.03, 1.37), (0.60, -0.08, 1.62), (0, 0, 0))
            palm = root + Vector((0.018, -0.005, 0.055))
            parts = [(root, palm, 0.042, 0.050, 0.6)]
            for k, (dx, dz) in enumerate(((-0.040, 0.112), (-0.006, 0.128), (0.030, 0.120), (0.062, 0.098))):
                parts.append((palm + Vector((dx * 0.6, 0, 0.02)), palm + Vector((dx, 0, dz)), 0.0175, 0.0155, 1))
            parts.append((palm + Vector((-0.02, 0, -0.02)), palm + Vector((-0.088, -0.01, 0.045)), 0.020, 0.0165, 1))
            blob("hand", skin, parts, 0.0055, 5)
        else:
            root, tip = arm(s, *hang(s))
            blob(
                "hand",
                skin,
                [
                    (root, tip + Vector((0, 0, 0.06)), 0.044, 0.050, 0.72),
                    (tip + Vector((0, 0, 0.06)), tip, 0.047, 0.036, 0.72),
                    (root + Vector((-s * 0.03, -0.02, -0.02)), tip + Vector((-s * 0.052, -0.03, 0.055)), 0.022, 0.018, 1),
                ],
                0.007,
                5,
            )

    # the head: 2.032 m is the top of it
    top, c = 2.032, 1.862
    blob("head", skin, [((0, 0, c), (0, 0, c), 0.170, 0.170, 1), ((0, -0.01, 1.79), (0, -0.01, 1.76), 0.142, 0.125, 1)], 0.009, 5).scale = (0.93, 0.98, 1)
    for s in (-1, 1):
        ball("ear", pink, (s * 0.163, 0.015, 1.825), 1, (0.024, 0.038, 0.050), (0, 0, s * 0.3))
        ball("cheek", pink, (s * 0.088, -0.128, 1.806), 1, (0.040, 0.022, 0.027), (0, 0, s * 0.5))
        ball("white", cream, (s * 0.057, -0.143, 1.858), 1, (0.023, 0.017, 0.0165), (0, 0, s * 0.3))
        ball("eye", black, (s * 0.053, -0.156, 1.858), 0.0150, (1, 0.6, 1.1))
        ball("shine", glow("shine", "#FFFFFF", 5, "warm"), (s * 0.055 - 0.005, -0.1655, 1.863), 0.0038, seg=12)
        tube("lid", skin, [(s * 0.030, -0.158, 1.868), (s * 0.057, -0.163, 1.8785), (s * 0.085, -0.147, 1.866)], 0.0065)
        tube("brow", hair, [(s * 0.026, -0.166, 1.893), (s * 0.060, -0.163, 1.907), (s * 0.098, -0.137, 1.894)], 0.0098)
    blob("nose", skin, [((0, -0.165, 1.855), (0, -0.186, 1.812), 0.017, 0.026, 1), ((-0.018, -0.172, 1.807), (0.018, -0.172, 1.807), 0.0165, 0.0165, 1)], 0.005, 5)
    beard = [
        ((0, -0.075, 1.695), (0, -0.085, 1.610), 0.122, 0.082, 0.95),
        ((-0.080, -0.065, 1.72), (0.080, -0.065, 1.72), 0.085, 0.085, 1.05),
        ((0, -0.085, 1.60), (0, -0.09, 1.565), 0.075, 0.045, 0.9),
    ]
    for s in (-1, 1):
        beard += [((s * 0.115, -0.045, 1.735), (s * 0.152, -0.012, 1.845), 0.056, 0.019, 1.3)]
        beard += [((s * 0.012, -0.170, 1.779), (s * 0.078, -0.140, 1.748), 0.021, 0.018, 1)]
    ob = blob("beard", hair, beard, 0.0075, 4)
    tex = bpy.data.textures.new("curl", "CLOUDS")
    tex.noise_scale, tex.noise_depth = 0.022, 2
    m = ob.modifiers.new("curls", "DISPLACE")
    m.texture, m.strength, m.mid_level = tex, 0.022, 0.5
    tube("smile", paint("lip", "#B4604E", 0.6, 0, 0.05), [(-0.044, -0.186, 1.759), (-0.022, -0.196, 1.742), (0.022, -0.196, 1.742), (0.044, -0.186, 1.759)], 0.0080)
    return 1.6 if wave else 1.2, top


# ---- You: an artist's wooden figure, so it can be anybody ------------------
def you(color=None):
    grain = paint("birch", "#DBA561", 0.5, 0, 0.13, 7, "#EFC88A", 0.15)
    body = paint("coat", color, 0.42, 0, 0.12, 6, None, 0.3) if color else grain
    joint = paint("joint", "#A9682F", 0.5, 0, 0.15, 9, None, 0.15)

    def limb(a, b, ra, rb, mat=None, belly=0.10):
        a, b = Vector(a), Vector(b)
        v = b - a
        n = 24
        prof = [(0, 0)]
        for i in range(n + 1):
            t = i / n
            r = (ra + (rb - ra) * t) * (1 + belly * math.sin(P * t)) * min(1, (math.sin(P * min(max(t, 0.012), 0.988)) * 7) ** 0.5)
            prof.append((r, v.length * t))
        prof.append((0, v.length))
        lathe("limb", mat or body, prof, 40, a, v.to_track_quat("Z", "Y").to_euler())

    for s in (-1, 1):
        blob("foot", body, [((s * 0.105, 0.03, 0.045), (s * 0.125, -0.13, 0.034), 0.045, 0.036, 1)], 0.007, 5)
        ball("j", joint, (s * 0.105, 0.01, 0.098), 0.034)
        limb((s * 0.103, 0, 0.115), (s * 0.098, 0, 0.475), 0.040, 0.054)
        ball("j", joint, (s * 0.097, 0, 0.495), 0.046)
        limb((s * 0.097, 0, 0.515), (s * 0.088, 0, 0.88), 0.054, 0.074)
        ball("j", joint, (s * 0.198, 0, 1.392), 0.050)
        limb((s * 0.222, 0, 1.372), (s * 0.262, 0.01, 1.128), 0.044, 0.037)
        ball("j", joint, (s * 0.265, 0.01, 1.108), 0.036)
        limb((s * 0.267, 0.005, 1.090), (s * 0.268, -0.03, 0.862), 0.037, 0.028)
        ball("j", joint, (s * 0.268, -0.032, 0.846), 0.024)
        blob("hand", body, [((s * 0.268, -0.036, 0.815), (s * 0.262, -0.045, 0.735), 0.030, 0.022, 0.7), ((s * 0.255, -0.045, 0.805), (s * 0.236, -0.055, 0.765), 0.013, 0.011, 1)], 0.006, 4)
    blob("hips", body, [((-0.066, 0, 0.925), (0.066, 0, 0.925), 0.084, 0.084, 0.9), ((-0.058, 0, 1.0), (0.058, 0, 1.0), 0.078, 0.078, 0.9)], 0.009, 8)
    ball("waist", joint, (0, 0, 1.085), 0.088, (1.12, 0.85, 1))
    blob("chest", body, [((-0.058, 0, 1.185), (0.058, 0, 1.185), 0.082, 0.082, 0.95), *(((s * 0.058, 0, 1.185), (s * 0.098, 0, 1.36), 0.082, 0.090, 0.95) for s in (-1, 1)), ((-0.098, 0, 1.36), (0.098, 0, 1.36), 0.090, 0.090, 0.95), ((-0.03, 0, 1.24), (0.03, 0, 1.30), 0.095, 0.095, 0.9)], 0.009, 10)
    cyl("neck", joint, (0, 0, 1.43), (0, 0, 1.535), 0.040, 32, 0.036)
    prof = []
    for i in range(41):
        a = i / 40 * P
        z = -math.cos(a)
        prof.append((max(0, math.sin(a) * 0.092 * (1 + 0.12 * z)), 1.632 + z * 0.118))
    lathe("face", grain, prof, 56)
    return 1.0, 1.75


# ---- Things ----------------------------------------------------------------
def mug():
    white = paint("china", "#F7F1E2", 0.22, 0, 0.04, 3, None, 0.6)
    k = 0.1016
    im = Image.new("RGB", (1200, 1200), "#F7F1E2")
    pts = []
    for i in range(120):
        a = i / 120 * math.tau
        x, z = 16 * math.sin(a) ** 3, 13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a)
        pts.append((600 + x * 17, 560 - z * 17))
    ImageDraw.Draw(im).polygon(pts, fill="#C4302B")
    lathe("cup", front("heart", im, (-k / 2, 0, k / 2, k), 0.25), [(0, 0), (0.30 * k, 0), (0.335 * k, 0.02 * k), (0.40 * k, 0.35 * k), (0.425 * k, 0.985 * k), (0.412 * k, k), (0.395 * k, 0.985 * k), (0.38 * k, 0.5 * k), (0, 0.45 * k)], 96)
    tube("ear", white, [(0.395 * k, 0, 0.82 * k), (0.60 * k, 0, 0.86 * k), (0.74 * k, 0, 0.62 * k), (0.66 * k, 0, 0.32 * k), (0.385 * k, 0, 0.24 * k)], 0.052 * k)
    return 0.17, k


def penguin():
    k = 1.143
    black = paint("coat", "#2A2C3C", 0.55, 0, 0.18, 14, None, 0.1)
    white = paint("bib", "#FBF3E0", 0.7, 0, 0.05, 6)
    gold = paint("gold", "#F5B32B", 0.6, 0, 0.12, 9)
    look = lambda x, y, z: Matrix.Rotation(-0.62, 3, "Z") @ Vector((x, y + 0.015, z)) - Vector((0, 0.015, 0))  # glancing over a wing
    feet = paint("toes", "#3A3340", 0.6)
    blob("body", black, [((0, 0.01, 0.30), (0, 0, 0.62), 0.225, 0.205, 0.92), ((0, 0, 0.62), (0, -0.01, 0.88), 0.205, 0.115, 0.95), ((0, -0.015, 1.015), (0, -0.015, 1.02), 0.121, 0.121, 1.05), ((0, 0.13, 0.14), (0, 0.20, 0.03), 0.10, 0.035, 0.8)], 0.010, 8)
    blob("belly", white, [((0, -0.055, 0.27), (0, -0.062, 0.62), 0.192, 0.172, 0.92), ((0, -0.062, 0.62), (0, -0.052, 0.80), 0.172, 0.108, 0.92)], 0.010, 8)
    for s in (-1, 1):
        blob("patch", gold, [((s * 0.092, -0.052, 0.985), (s * 0.075, -0.082, 0.865), 0.036, 0.024, 0.9)], 0.007, 4)
        blob("wing", black, [((s * 0.190, 0, 0.79), (s * 0.290, 0.0, 0.52), 0.052, 0.048, 0.5), ((s * 0.290, 0, 0.52), (s * 0.318, 0.0, 0.34), 0.048, 0.022, 0.5)], 0.0055, 10)
        ball("eye", paint("eye", "#0D0C12", 0.1, 0, 0.02, 5, None, 0.9), look(s * 0.064, -0.121, 1.045), 0.014)
        ball("shine", glow("shine", "#FFFFFF", 5, "warm"), look(s * 0.064 + 0.004, -0.134, 1.051), 0.005, seg=12)
        for j in (-1, 0, 1):
            blob("toe", feet, [((s * 0.095, -0.05, 0.035), (s * 0.095 + j * 0.052, -0.21, 0.020), 0.036, 0.020, 1)], 0.007, 3)
    blob("beak", black, [(look(0, -0.10, 1.010), look(0, -0.255, 0.985), 0.034, 0.011, 1)], 0.005, 3)
    blob("lip", paint("lip", "#F0826A", 0.5), [(look(0, -0.11, 0.990), look(0, -0.225, 0.974), 0.026, 0.008, 1)], 0.005, 3)
    return 0.9, k


def fridge():
    k = 1.676
    mint = paint("mint", "#8CC9B8", 0.3, 0, 0.05, 3, None, 0.6)
    steel = brass("steel", "#C9D2DC", 0.25, "#6A7488")
    b = Boards("box", mint)
    b.box((0, 0.03, k / 2 + 0.02), (0.76, 0.62, k - 0.04), bev=0.06, seg=8)
    b.box((0, -0.31, 1.40), (0.74, 0.09, 0.50), bev=0.04, seg=8)
    b.box((0, -0.31, 0.62), (0.74, 0.09, 1.02), bev=0.04, seg=8)
    b.done(True)
    d = Boards("feet", paint("dark", "#2C2F3A", 0.7))
    d.box((0, 0.02, 0.04), (0.66, 0.54, 0.08))
    d.done()
    for z0, z1 in ((1.24, 1.46), (0.74, 1.02)):
        tube("pull", steel, [(-0.29, -0.35, z0), (-0.29, -0.405, z0 + 0.02), (-0.29, -0.405, z1 - 0.02), (-0.29, -0.35, z1)], 0.016)
    paper = Boards("note", paint("paper", "#FFF6D8", 0.8))
    paper.box((0.10, -0.358, 0.90), (0.17, 0.003, 0.21), (0, 0.06, 0), 0.001)
    paper.done()
    b = Boards("note2", paint("yellow", "#FFD24A", 0.8))
    b.box((0.20, -0.358, 1.42), (0.11, 0.003, 0.11), (0, -0.09, 0), 0.001)
    b.done()
    for x, z, c in ((0.10, 0.985, "#C4302B"), (0.20, 1.46, "#1F5FA8"), (-0.08, 1.50, "#F1B12B"), (0.0, 0.62, "#2D8A5F")):
        ball("magnet", paint("m" + c, c, 0.35, 0, 0.05), (x, -0.362, z), 1, (0.021, 0.011, 0.021), seg=20)
    return 0.95, k


def door():
    k = 2.032
    white = paint("trim", "#F3EBDA", 0.5, 0, 0.05, 4)
    red = paint("leaf", "#1F6E78", 0.42, 0, 0.09, 4, None, 0.25)
    deep = paint("panel", "#19606A", 0.45, 0, 0.09, 4, None, 0.2)
    # the leaf itself is the 80 inches, so nothing frames it from above
    b = Boards("leaf", red)
    b.box((0, 0, k / 2), (0.8128, 0.045, k), bev=0.006, seg=2)
    b.done()
    for x in (-0.185, 0.185):
        for z, h in ((0.46, 0.60), (1.10, 0.50), (1.70, 0.44)):
            b = Boards("panel", deep)
            b.box((x, -0.020, z), (0.29, 0.02, h), bev=0.004)
            b.done()
            b = Boards("raise", red)
            b.box((x, -0.028, z), (0.225, 0.026, h - 0.065), bev=0.012, seg=3)
            b.done(True)
    gold = brass()
    lathe("rose", gold, [(0, 0), (0.034, 0), (0.030, 0.010), (0.013, 0.014), (0.012, 0.036), (0.030, 0.048), (0.033, 0.066), (0.022, 0.080), (0, 0.084)], 40, (0.345, -0.022, 0.92), (P / 2, 0, 0))
    plate = Boards("number", gold)
    plate.box((0, -0.043, 1.40), (0.03, 0.006, 0.10), bev=0.003)
    return 0.95, k


def sheet(name, size, color):
    im = Image.new("RGB", size, color)
    return im, ImageDraw.Draw(im)


def road_font(size, weight=800):
    f = ImageFont.truetype(f"{WORK}/tex/road.ttf", size)
    f.set_variation_by_axes([weight])
    return f


def stop():
    k = 2.8956
    steel = brass("steel", "#AEB9C6", 0.35, "#4A5468")
    b = Boards("post", steel)
    b.box((0, 0.03, k / 2 - 0.06), (0.055, 0.04, k - 0.12), bev=0.006)
    b.done()
    im, d = sheet("stop", (1200, 1200), "#B3261E")
    oct_ = lambda r: [(600 + r / math.cos(P / 8) * math.cos(P / 8 + i * P / 4), 600 + r / math.cos(P / 8) * math.sin(P / 8 + i * P / 4)) for i in range(8)]
    d.polygon(oct_(600), fill="#FFFFFF")
    d.polygon(oct_(568), fill="#B3261E")
    d.text((600, 612), "STOP", font=road_font(430, 760), fill="#FFFFFF", anchor="mm")
    im.save(f"{WORK}/tex/stop.png")
    r = 0.381
    zc = k - r
    for y, mat in ((0.004, steel), (-0.006, picture("stop", "stop.png", 0.4))):
        bm = bmesh.new()
        uv = bm.loops.layers.uv.new("uv")
        R = r / math.cos(P / 8)
        vs = [bm.verts.new((R * math.cos(P / 8 + i * P / 4), y, zc + R * math.sin(P / 8 + i * P / 4))) for i in range(8)]
        f = bm.faces.new(vs)
        for lp in f.loops:
            lp[uv].uv = (0.5 + lp.vert.co.x / r / 2, 0.5 + (lp.vert.co.z - zc) / r / 2)
        link("sign", bm, mat)
    return 1.0, k


def hoop():
    k = 3.9624  # the board tops out at 13 feet; the rim is at 10
    steel = paint("pole", "#3C4664", 0.4, 0, 0.12, 6, None, 0.2)
    white = paint("board", "#F7F3E8", 0.4, 0, 0.04, 4)
    orange = paint("rim", "#F0641C", 0.35, 0, 0.08, 6, None, 0.4)
    red = paint("line", "#C4302B", 0.5, 0, 0.05)
    cyl("pole", steel, (0, 0.62, 0), (0, 0.62, 3.2), 0.06, 32)
    tube("arm", steel, [(0, 0.62, 3.05), (0, 0.5, 3.35), (0, 0.06, 3.42)], 0.045)
    b = Boards("board", white)
    b.box((0, 0, k - 0.5334), (1.8288, 0.05, 1.0668), bev=0.02, seg=3)
    b.done()
    b = Boards("lines", red)
    z = 3.048
    for x, zz, w, h in ((0, k - 0.045, 1.76, 0.045), (0, k - 1.02, 1.76, 0.045), (-0.8615, k - 0.5334, 0.045, 1.0), (0.8615, k - 0.5334, 0.045, 1.0), (0, z + 0.06, 0.61, 0.045), (0, z + 0.50, 0.61, 0.045), (-0.2825, z + 0.28, 0.045, 0.48), (0.2825, z + 0.28, 0.045, 0.48)):
        b.box((x, -0.027, zz), (w, 0.006, h), bev=0)
    b.done()
    torus("rim", orange, (0, -0.40, z), 0.2286, 0.016, (0, 0, 0), 72, 14)
    b = Boards("bracket", orange)
    b.box((0, -0.09, z - 0.01), (0.14, 0.16, 0.05))
    b.done()
    net = paint("net", "#FFFDF4", 0.8, 0, 0.02)
    n = 14
    ring = lambda i, t, tw: ((0.2286 - 0.085 * t**0.7) * math.cos((i + tw) / n * math.tau), -0.40 + (0.2286 - 0.085 * t**0.7) * math.sin((i + tw) / n * math.tau), z - 0.02 - 0.42 * t)
    for i in range(n):
        for way in (-1, 1):
            tube("cord", net, [ring(i, t / 8, way * t / 8 * 2) for t in range(9)], 0.0065)
    return 2.0, k


def hide(name, a, b, scale):
    t = NT(name)
    co = t.n("TexCoord").outputs["Object"]
    wob = t.n("TexNoise", {"Vector": co, "Scale": scale * 1.2, "Detail": 2.0}).outputs["Color"]
    v = t.n("VectorMath", {0: co, 1: t.n("VectorMath", {0: wob, 3: 0.10}, operation="SCALE").outputs[0]}, operation="ADD").outputs[0]
    e = t.n("TexVoronoi", {"Vector": v, "Scale": scale}, feature="DISTANCE_TO_EDGE").outputs[0]
    c = t.ramp(e, [(0.045, lin(a)), (0.075, lin(b))])
    return t.done(kit._bsdf(t, c, 0.75))


def giraffe():
    k = 5.4864
    coat = hide("coat", "#F6DFA8", "#B4692A", 2.6)
    plain = paint("plain", "#F3DBA4", 0.75, 0, 0.1, 4)
    brown = paint("brown", "#6B3D1E", 0.7, 0, 0.2, 7)
    # side on, looking left
    blob("body", coat, [((-0.62, 0, 2.75), (0.60, 0, 2.45), 0.50, 0.43, 0.75), ((-0.72, 0, 2.95), (-1.02, 0, 3.75), 0.40, 0.25, 0.7), ((-1.02, 0, 3.75), (-1.32, 0, 4.85), 0.25, 0.165, 0.8), ((-0.55, 0, 2.5), (-0.60, 0, 2.2), 0.36, 0.22, 0.9), ((0.62, 0, 2.45), (0.66, 0, 2.1), 0.38, 0.24, 0.9)], 0.028, 8)
    for x, dx, y in ((-0.66, -0.03, -0.20), (-0.44, 0.10, 0.20), (0.62, 0.02, -0.20), (0.84, 0.10, 0.20)):
        knee = (x + dx * 0.4 + (0.03 if x > 0 else 0), y, 1.12)
        blob("leg", coat, [((x, y * 0.8, 2.2), knee, 0.185, 0.098, 1), (knee, knee, 0.112, 0.112, 1)], 0.02, 4)
        blob("shin", plain, [(knee, (x + dx, y, 0.16), 0.088, 0.066, 1)], 0.016, 4)
        lathe("hoof", brown, [(0, 0), (0.125, 0), (0.118, 0.06), (0.085, 0.17), (0, 0.18)], 32, (x + dx, y, 0))
    blob("head", plain, [((-1.38, 0, 4.98), (-1.40, 0, 5.02), 0.19, 0.18, 0.85), ((-1.45, 0, 5.0), (-1.93, 0, 4.78), 0.155, 0.108, 0.9), ((-1.93, 0, 4.78), (-1.98, 0, 4.74), 0.118, 0.105, 0.95)], 0.014, 6)
    for y in (-0.09, 0.09):
        cyl("horn", plain, (-1.33, y, 5.12), (-1.27, y * 1.15, 5.41), 0.036, 20, 0.030)
        ball("knob", brown, (-1.265, y * 1.15, k - 0.058), 0.058)
        ball("eye", paint("eye", "#120D10", 0.1, 0, 0.02, 5, None, 0.9), (-1.49, y * 1.62, 5.05), 0.042)
        ball("shine", glow("shine", "#FFFFFF", 5, "warm"), (-1.505, y * 1.62 - 0.040, 5.067), 0.012, seg=12)
        ball("nose", brown, (-2.045, y * 0.8, 4.80), 0.020, (0.8, 1, 0.7))
        ball("ear", plain, (-1.17, y * 2.4, 5.06), 1, (0.16, 0.045, 0.070), (0, -0.25, 0))
    tube("mouth", brown, [(-2.07, -0.04, 4.71), (-1.93, -0.10, 4.69), (-1.82, -0.108, 4.73)], 0.010)
    tube("mane", brown, [(-1.17, 0, 5.05), (-1.13, 0, 4.7), (-0.93, 0, 4.0), (-0.70, 0, 3.62), (-0.42, 0, 3.32)], 0.055)
    tube("tail", plain, [(0.98, 0, 2.62), (1.14, 0, 2.35), (1.13, 0, 1.75)], 0.028)
    blob("tuft", brown, [((1.13, 0, 1.75), (1.14, 0, 1.45), 0.050, 0.022, 1)], 0.012, 3)
    return 4.7, k


def windmill():
    k = 11.2776
    steel = paint("steel", "#93A0AE", 0.5, 0.3, 0.22, 1.2)
    tail = paint("tail", "#B3392C", 0.5, 0, 0.15, 1.2)
    hub = k - 1.2192
    top, foot = 0.14, 1.35
    at = lambda s, t, z: ((foot + (top - foot) * z / (hub - 0.2)) * s, (foot + (top - foot) * z / (hub - 0.2)) * t, z)
    corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    for s, t in corners:
        cyl("leg", steel, at(s, t, 0), at(s, t, hub - 0.2), 0.055, 12, 0.045)
    levels = [0.5, 2.2, 3.8, 5.3, 6.7, 7.9, 8.9]
    for i, z in enumerate(levels):
        for j in range(4):
            a, b = corners[j], corners[(j + 1) % 4]
            cyl("rung", steel, at(*a, z), at(*b, z), 0.030, 8)
            if i + 1 < len(levels):
                cyl("brace", steel, at(*a, z), at(*b, levels[i + 1]), 0.016, 6)
                cyl("brace", steel, at(*b, z), at(*a, levels[i + 1]), 0.016, 6)
    b = Boards("deck", wood("deck", "#5B4632", "#8A6B49", "#B08D62"))
    b.box((0, 0, 8.92), (1.15, 1.15, 0.07))
    b.done()
    ball("gear", steel, (0, 0, hub), 0.22, (0.8, 1.2, 1))
    yaw = Matrix.Rotation(0.42, 4, "Z")
    M = Matrix.Translation((0, 0, hub)) @ yaw
    blades = Boards("blades", steel)
    for i in range(18):
        a = i / 18 * math.tau
        spin = Matrix.Rotation(a, 4, "Y")
        blades.box((0, 0, 0), (0.30, 0.012, 0.74), Matrix.Translation(M @ spin @ Vector((0, -0.45, 0.84))) @ yaw @ spin @ Matrix.Rotation(0.5, 4, "Z"), 0.004)
        cyl("spoke", steel, M @ Vector((0, -0.45, 0)), M @ spin @ Vector((0, -0.45, 1.15)), 0.012, 6)
    blades.done()
    for R in (0.62, 1.08):
        torus("ring", steel, M @ Vector((0, -0.45, 0)), R, 0.016, (P / 2, 0, 0.42), 72, 8)
    cyl("shaft", steel, M @ Vector((0, -0.5, 0)), M @ Vector((0, 0.4, 0)), 0.06, 16)
    cyl("boom", steel, (0, 0, hub), (1.75, 0.3, hub), 0.04, 12)
    b = Boards("vane", tail)
    b.box((1.80, 0.31, hub), (1.10, 0.02, 0.78), (0, 0, 0.17), 0.004)
    b.done()
    return 5.0, k


def saturn():
    k = 110.6424
    white = paint("white", "#F5F1E6", 0.5, 0, 0.05, 0.1)
    black = paint("black", "#23242E", 0.5, 0, 0.1, 0.2)
    silver = brass("silver", "#C4CCD6", 0.3, "#5C667A")
    r1, r3 = 5.05, 3.3
    ring = lambda mat, z0, z1, a, b=None: lathe("ring", mat, [(a, z0), (b if b is not None else a, z1)], 96)
    ring(white, 5.5, 42, r1)
    ring(white, 42, 67, r1)
    ring(white, 67, 73, r1, r3)
    ring(white, 73, 85, r3)
    ring(silver, 85, 94, r3, 1.96)
    ring(silver, 94, 101, 1.96)
    ring(white, 101, 104.2, 1.96, 0.45)
    cyl("tower", white, (0, 0, 104.2), (0, 0, 108.4), 0.45, 24, 0.40)
    lathe("tip", white, [(0.40, 108.4), (0.22, 109.8), (0, k)], 24)
    fat = 0.05
    for z0, z1, r in ((42.2, 45.5, r1), (73.2, 75.4, r3), (84.0, 85.0, r3), (30.5, 33.0, r1), (65.2, 66.8, r1)):
        ring(black, z0, z1, r + fat)
    for q in range(4):  # the roll pattern: every other quarter is black
        for z0, z1 in ((8, 19), (33, 42)):
            bm = bmesh.new()
            n = 14
            cols = []
            for i in range(n + 1):
                a = q * P / 2 + 0.38 + i / n * P / 4
                cols.append([bm.verts.new(((r1 + fat) * math.cos(a), (r1 + fat) * math.sin(a), z)) for z in (z0, z1)])
            for i in range(n):
                bm.faces.new((cols[i][0], cols[i + 1][0], cols[i + 1][1], cols[i][1]))
            link("quarter", bm, black, True)
        a = q * P / 2 + P / 4 + 0.18
        c, s = math.cos(a), math.sin(a)
        lathe("fairing", white, [(2.5, 4.0), (0.3, 13.5), (0, 13.6)], 32, (c * 4.3, s * 4.3, 0))
        b = Boards("fin", white)
        b.box((c * 7.4, s * 7.4, 6.0), (2.6, 0.3, 4.2), (0, 0, a), 0.1)
        b.done()
        lathe("engine", black, [(0.7, 5.5), (1.0, 3.6), (1.85, 0)], 40, (c * 3.6, s * 3.6, 0))
    lathe("engine", black, [(0.7, 5.5), (1.0, 3.6), (1.85, 0)], 40)
    im = Image.new("RGB", (600, 2400), "#F5F1E6")
    ImageDraw.Draw(im).text((300, 1200), "U\nS\nA", font=road_font(620, 800), fill="#C4302B", anchor="mm", align="center", spacing=60)
    im.save(f"{WORK}/tex/usa.png")
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("uv")
    n = 16
    cols = []
    for i in range(n + 1):
        x = -1.9 + 3.8 * i / n
        cols.append([bm.verts.new((x, -math.sqrt((r1 + 0.03) ** 2 - x * x), z)) for z in (47.5, 62.7)])
    for i in range(n):
        f = bm.faces.new((cols[i][0], cols[i + 1][0], cols[i + 1][1], cols[i][1]))
        for lp, q in zip(f.loops, ((i / n, 0), ((i + 1) / n, 0), ((i + 1) / n, 1), (i / n, 1))):
            lp[uv].uv = q
    link("usa", bm, picture("usa", "usa.png", 0.6), True)
    return 20, k


from fontTools.ttLib import TTFont  # noqa: E402

if not os.path.exists(f"{WORK}/tex/road.ttf"):
    f = TTFont(REPO / "node_modules/@fontsource-variable/overpass/files/overpass-latin-wght-normal.woff2")
    f.flavor = None
    f.save(f"{WORK}/tex/road.ttf")

MAKE = {
    "tom": tom,
    "wave": lambda: tom(True),
    "you": you,
    "you-red": lambda: you("#C23B2E"),
    "you-blue": lambda: you("#2D66A8"),
}
wide, tall = (MAKE.get(WHAT) or globals()[WHAT])()

world = bpy.data.worlds.new("w")
world.use_nodes = True
bpy.context.scene.world = world
bg = world.node_tree.nodes["Background"].inputs
bg[0].default_value, bg[1].default_value = lin("#B4CCEA"), 0.85
# the same late-morning sun as the drive-in, at any size
light("SUN", (0, 0, 0), 3.4, "#FFEFD0", "warm", 0.12, target=(0.62, 0.85, -0.85))
light("SUN", (0, 0, 0), 0.7, "#C6D6FF", "warm", 0.6, target=(-0.7, 0.7, -0.2))

pad = 1.02  # a sliver of air above and below; heights_finish.py trims it
W, H = wide, tall * pad
s = LONG / max(W, H)
cam = setup((0, -max(20, tall * 3), tall / 2), round(W * s), round(H * s), SPP, f"{WORK}/heights-{WHAT}.exr", 0, 50, True, 5)
cam.data.type = "ORTHO"
cam.data.ortho_scale = max(W, H)
cam.data.clip_end = 2000
bpy.ops.render.render(write_still=True)
print("DONE", WHAT)
