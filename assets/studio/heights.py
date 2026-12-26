"""Everybody and everything on the height page, each one at its true size in metres.

python heights.py -- what=tom|wave|you|you-blue|you-plum|mug|penguin|fridge|door|stop|hoop|giraffe|windmill|saturn w=1000 spp=32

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


# ---- Tom, from the photo on the About page ---------------------------------
def smooth_path(points, n=10):
    """Fills in between rows of numbers with a curve that passes through every row."""
    rows = [points[0], *points, points[-1]]
    out = []
    for i in range(1, len(rows) - 2):
        a, b, c, d = rows[i - 1 : i + 3]
        for k in range(n):
            t = k / n
            out.append([
                0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t**3)
                for p, q, r, s in zip(a, b, c, d)
            ])
    return out + [list(points[-1])]


def loft(name, mat, rows, square=2.0, crease=0.0, wrinkle=0.0, seg=72, upright=False):
    """A tailored tube: rows of x, y, z, half width, half depth. `square` 2 is an ellipse, more is boxier."""
    rows = smooth_path(rows)
    bm = bmesh.new()
    rings = []
    for i, (x, y, z, rx, ry) in enumerate(rows):
        a, b = rows[max(0, i - 1)], rows[min(len(rows) - 1, i + 1)]
        along = Vector((b[0] - a[0], b[1] - a[1], b[2] - a[2])).normalized()
        deep = Vector((0, 1, 0)) if upright else (Vector((0, 1, 0)) - along * along.y).normalized()
        side = Vector((1, 0, 0)) if upright else deep.cross(along)
        ring = []
        for k in range(seg):
            t = k / seg * math.tau
            c, s = math.cos(t), math.sin(t)
            u = math.copysign(abs(c) ** (2 / square), c)
            v = math.copysign(abs(s) ** (2 / square), s)
            if crease and s < 0:
                v -= crease * math.exp(-((c / 0.16) ** 2))
            ring.append(bm.verts.new(Vector((x, y, z)) + side * rx * u + deep * ry * v))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for k in range(seg):
            bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = link(name, bm, mat, True)
    if wrinkle:
        tex = bpy.data.textures.new(name, "CLOUDS")
        tex.noise_scale, tex.noise_depth = 0.085, 1
        m = ob.modifiers.new("wrinkle", "DISPLACE")
        m.texture, m.strength, m.mid_level, m.texture_coords = tex, wrinkle, 0.5, "GLOBAL"
    return ob


def surface(ob):
    """Where the front of something is, at any x and z."""
    from mathutils.bvhtree import BVHTree

    bpy.context.view_layer.update()
    me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    tree = BVHTree.FromPolygons([ob.matrix_world @ v.co for v in me.vertices], [p.vertices for p in me.polygons])

    def at(x, z):
        hit = tree.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))[0]
        return hit.y if hit else 0.0

    return at


def patch(name, mat, points, at, lift=0.002, thick=0.004):
    """A flat piece of cloth, cut to an outline of x and z, and laid on a surface."""
    bm = bmesh.new()
    bm.faces.new([bm.verts.new((x, 0, z)) for x, z in points])
    for axis in (0, 2):  # squares of 1 cm, so it can follow the body underneath
        low, high = min(p[axis // 2] for p in points), max(p[axis // 2] for p in points)
        for k in range(math.floor(low * 100) + 1, math.ceil(high * 100)):
            at_line, across = [0, 0, 0], [0, 0, 0]
            at_line[axis], across[axis] = k / 100, 1
            bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], dist=1e-5, plane_co=at_line, plane_no=across)
    rim = [e for e in bm.edges if e.is_boundary]
    for v in bm.verts:
        v.co.y = at(v.co.x, v.co.z) - lift - thick
    side = bmesh.ops.extrude_edge_only(bm, edges=rim)["geom"]
    for v in side:
        if isinstance(v, bmesh.types.BMVert):
            v.co.y += thick + lift
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = link(name, bm, mat, True)
    edges = {f.index for f in ob.data.polygons if abs(f.normal.y) < 0.2}
    for i in edges:
        ob.data.polygons[i].use_smooth = False
    return ob


def lid(mat, c, r, facing, keep):
    """Part of a shell around an eyeball."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=5, radius=r)
    n = Vector(facing).normalized()
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.normalized().dot(n) < keep], context="VERTS")
    ob = link("lid", bm, mat, True, c, (0, 0, 0), (1.12, 0.9, 0.86))
    ob.modifiers.new("thick", "SOLIDIFY").thickness = -0.0012
    return ob


def bristle(name, mat, on, count, length, fall, thick=0.0008, keep=lambda p: True):
    """Real hairs, rooted all over something and combed downward."""
    bpy.context.view_layer.update()
    me = on.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    spots = [(on.matrix_world @ v.co, v.normal.copy()) for v in me.vertices if keep(on.matrix_world @ v.co)]
    bm = bmesh.new()
    for _ in range(count):
        p, n = random.choice(spots)
        p = p + Vector(random.uniform(-0.002, 0.002) for _ in range(3))
        out = (n + Vector((0, 0, -fall)) + Vector(random.uniform(-0.45, 0.45) for _ in range(3))).normalized()
        size = length * random.uniform(0.5, 1.25)
        curl = Vector(random.uniform(-0.35, 0.35) for _ in range(3)) + Vector((0, 0, -0.3))
        side = out.cross(Vector((0.3, 1, 0.2))).normalized() * thick
        a = [bm.verts.new(p + side), bm.verts.new(p - side)]
        mid = p + out * size * 0.55
        b = [bm.verts.new(mid + side * 0.8), bm.verts.new(mid - side * 0.8)]
        tip = bm.verts.new(p + (out + curl * 0.5).normalized() * size)
        bm.faces.new((a[0], a[1], b[1], b[0]))
        bm.faces.new((b[0], b[1], tip))
    return link(name, bm, mat, False)


def tom(wave=False):
    skin = paint("skin", "#D99A76", 0.52, 0, 0.06, 7, None, 0.06)
    warm = paint("warm", "#CC8465", 0.55, 0, 0.06, 7)
    hair = paint("hair", "#2A1A14", 0.8, 0, 0.3, 40, "#4A2B1C")
    strand = paint("strand", "#38221A", 0.6, 0, 0.45, 60, "#7A4A2E")
    cloth = paint("cloth", "#3A3E4E", 0.88, 0, 0.09, 30)
    lapel = paint("lapel", "#434859", 0.85, 0, 0.07, 30)
    dark = paint("seam", "#1F222D", 0.85, 0, 0.05)
    slack = paint("slack", "#343847", 0.88, 0, 0.09, 30)
    shoe = paint("shoe", "#3E2417", 0.6, 0, 0.2, 9)
    next(n for n in shoe.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Specular IOR Level"].default_value = 0.1
    sole = paint("sole", "#17131A", 0.9)
    cream = paint("cream", "#F3E7CB", 0.75, 0, 0.04)
    navy = paint("tie", "#1D3260", 0.5, 0, 0.08, 20)
    gold = paint("fleck", "#D49A3C", 0.5, 0, 0.05)

    for s in (-1, 1):
        blob("shoe", shoe, [((s * 0.122, 0.07, 0.050), (s * 0.140, -0.13, 0.040), 0.047, 0.047, 1), ((s * 0.140, -0.13, 0.036), (s * 0.147, -0.185, 0.032), 0.046, 0.034, 1)], 0.006, 5)
        blob("sole", sole, [((s * 0.122, 0.07, 0), (s * 0.147, -0.185, 0), 0.050, 0.044, 1)], 0.006, 2).scale = (1, 1, 0.3)
        loft(
            "leg",
            slack,
            [(s * 0.092, 0.0, 1.02, 0.108, 0.125), (s * 0.098, 0.0, 0.86, 0.103, 0.118), (s * 0.106, 0.0, 0.55, 0.077, 0.090), (s * 0.114, 0.012, 0.30, 0.066, 0.082), (s * 0.121, 0.012, 0.075, 0.061, 0.086)],
            2.2,
            0.07,
            0.012,
        )

    body = loft(
        "jacket",
        cloth,
        [
            (0, 0, 0.885, 0.212, 0.150),
            (0, 0, 0.98, 0.214, 0.152),
            (0, 0, 1.10, 0.208, 0.152),
            (0, 0, 1.23, 0.199, 0.150),
            (0, 0, 1.38, 0.221, 0.154),
            (0, 0, 1.50, 0.240, 0.150),
            (0, 0, 1.60, 0.258, 0.130),
            (0, 0.005, 1.658, 0.240, 0.106),
            (0, 0.010, 1.694, 0.168, 0.090),
            (0, 0.012, 1.722, 0.092, 0.078),
        ],
        2.35,
        0,
        0.006,
        96,
        True,
    )
    body = surface(body)
    button = 1.235
    patch("shirt", cream, [(-0.098, 1.700), (0.098, 1.700), (0.088, 1.56), (0.012, button), (-0.012, button), (-0.088, 1.56)], body, 0.001, 0.003)
    tie = [(-0.021, 1.690), (0.021, 1.690), (0.027, 1.60), (0.040, 1.40), (0.022, button), (-0.022, button), (-0.040, 1.40), (-0.027, 1.60)]
    patch("tie", navy, tie, body, 0.006, 0.006)
    for k in range(13):
        for j in (-1, 0, 1):
            x, z = j * 0.024 + (0.012 if k % 2 else 0), 1.645 - k * 0.030
            if abs(x) < 0.029:
                w, h = (0.0048, 0.0022) if (k + j) % 2 else (0.0022, 0.0048)
                patch("fleck", gold, [(x - w, z - h), (x + w, z - h), (x + w, z + h), (x - w, z + h)], body, 0.0125, 0.001)
    for s in (-1, 1):
        # notched lapels, folded back over the chest, with a dark line of shade under them
        edge = [(s * 0.100, 1.712), (s * 0.152, 1.600), (s * 0.116, 1.577), (s * 0.158, 1.556), (s * 0.128, 1.44), (s * 0.010, button - 0.004), (s * 0.052, 1.44), (s * 0.078, 1.58)]
        patch("shade", dark, [(x + s * (0.0045 if i in (1, 2, 3, 4) else 0), z - (0.003 if i in (3, 4, 5) else 0)) for i, (x, z) in enumerate(edge)], body, 0.003, 0.002)
        patch("lapel", lapel, edge, body, 0.012, 0.006)
        patch("flap", lapel, [(s * 0.095, 1.088), (s * 0.182, 1.098), (s * 0.183, 1.056), (s * 0.097, 1.046)], body, 0.002, 0.005)
        patch("seam", dark, [(s * 0.094, 1.092), (s * 0.183, 1.102), (s * 0.183, 1.096), (s * 0.094, 1.086)], body, 0.005, 0.004)
        patch("dart", dark, [(s * 0.128, 1.42), (s * 0.1295, 1.42), (s * 0.1335, 1.11), (s * 0.132, 1.11)], body, 0.002, 0.001)
    patch("breast", lapel, [(0.128, 1.455), (0.196, 1.470), (0.196, 1.450), (0.128, 1.435)], body, 0.002, 0.004)
    patch("closing", dark, [(0.008, button), (0.0125, button), (0.030, 1.02), (0.062, 0.886), (0.056, 0.886), (0.024, 1.02)], body, 0.003, 0.003)
    patch("cutaway", slack, [(-0.030, 0.884), (0.060, 0.884), (0.030, 1.000), (0.018, 1.000)], body, 0.0025, 0.001)
    for z in (button - 0.012, button - 0.115):
        ball("button", dark, (0.006, -0.1555 if z > 1.15 else -0.158, z), 1, (0.0095, 0.005, 0.0095))

    cloth_arm = lambda rows: loft("sleeve", cloth, rows, 2.1, 0, 0.012)
    for s in (-1, 1):
        if wave and s == 1:
            cloth_arm([(0.140, 0.005, 1.606, 0.058, 0.070), (0.245, 0.0, 1.592, 0.064, 0.072), (0.340, -0.01, 1.548, 0.057, 0.064), (0.420, -0.03, 1.524, 0.052, 0.058), (0.486, -0.045, 1.552, 0.049, 0.055), (0.518, -0.060, 1.615, 0.047, 0.052), (0.532, -0.072, 1.680, 0.044, 0.048), (0.540, -0.08, 1.745, 0.041, 0.044)])
            wrist, palm = Vector((0.543, -0.082, 1.76)), Vector((0.550, -0.086, 1.835))
            cyl("cuff", cream, (0.538, -0.080, 1.735), (0.543, -0.082, 1.762), 0.038, 32, 0.037)
            parts = [(wrist, palm + Vector((0, 0, -0.03)), 0.026, 0.034, 0.7), (palm + Vector((-0.016, 0, 0)), palm + Vector((0.018, 0, 0)), 0.027, 0.026, 0.55)]
            for dx, dz, r in ((-0.036, 0.098, 0.0102), (-0.012, 0.112, 0.0106), (0.014, 0.107, 0.0104), (0.040, 0.086, 0.0092)):
                parts.append((palm + Vector((dx * 0.8, 0, 0.012)), palm + Vector((dx * 1.12, -0.004, dz)), r, r * 0.86, 1))
            parts.append((palm + Vector((-0.022, 0, -0.022)), palm + Vector((-0.070, -0.008, 0.030)), 0.0140, 0.0100, 1))
            blob("hand", skin, parts, 0.0036, 3)
            continue
        cloth_arm([(s * 0.150, 0.006, 1.640, 0.026, 0.060), (s * 0.214, 0.005, 1.628, 0.044, 0.074), (s * 0.254, 0.004, 1.560, 0.054, 0.077), (s * 0.268, 0.004, 1.44, 0.055, 0.070), (s * 0.280, 0.006, 1.29, 0.051, 0.062), (s * 0.287, -0.014, 1.18, 0.048, 0.056), (s * 0.290, -0.045, 1.035, 0.040, 0.046)])
        cyl("cuff", cream, (s * 0.290, -0.043, 1.045), (s * 0.290, -0.050, 1.018), 0.036, 32, 0.036)
        root = Vector((s * 0.290, -0.052, 1.015))
        parts = [(root, root + Vector((s * 0.002, -0.012, -0.075)), 0.029, 0.034, 0.75)]
        for k in range(4):  # a loose hand, its back half turned to us, fingers curling in
            knuckle = root + Vector((-s * (0.022 - k * 0.0150), -0.030 + k * 0.012, -0.084 + 0.004 * abs(k - 1)))
            bend = knuckle + Vector((s * 0.001, -0.007, -0.046 + abs(k - 1) * 0.005))
            parts += [(knuckle, bend, 0.0104, 0.0098, 1), (bend, bend + Vector((-s * 0.006, 0.012, -0.036 + 0.005 * abs(k - 1))), 0.0096, 0.0080, 1)]
        thumb = root + Vector((-s * 0.038, -0.030, -0.052))
        parts += [(root + Vector((-s * 0.008, -0.012, -0.018)), thumb, 0.0165, 0.0120, 1), (thumb, thumb + Vector((-s * 0.003, -0.008, -0.044)), 0.0115, 0.0090, 1)]
        blob("hand", skin, parts, 0.0036, 3)

    # neck and collar
    loft("neck", skin, [(0, 0.022, 1.68, 0.074, 0.076), (0, 0.018, 1.75, 0.070, 0.074), (0, 0.012, 1.83, 0.072, 0.078)], upright=True)
    loft("stand", cream, [(0, 0.012, 1.690, 0.096, 0.094), (0, 0.014, 1.720, 0.084, 0.086), (0, 0.018, 1.752, 0.079, 0.082)], upright=True)
    for s in (-1, 1):
        bm = bmesh.new()
        ring = [bm.verts.new(v) for v in ((s * 0.004, -0.076, 1.748), (s * 0.076, -0.030, 1.764), (s * 0.094, -0.060, 1.706), (s * 0.052, -0.122, 1.655))]
        bm.faces.new(ring)
        ob = link("collar", bm, cream, False)
        m = ob.modifiers.new("thick", "SOLIDIFY")
        m.thickness, m.offset = 0.006, 0
        m = ob.modifiers.new("edge", "BEVEL")
        m.width, m.segments = 0.002, 2
    blob("knot", navy, [((-0.010, -0.104, 1.722), (0.010, -0.104, 1.722), 0.016, 0.016, 0.8), ((0, -0.106, 1.722), (0, -0.112, 1.690), 0.019, 0.013, 0.8)], 0.003, 4)

    # the head: 2.032 m is the top of it
    face = blob(
        "head",
        skin,
        [
            ((0, 0.018, 1.932), (0, 0.018, 1.932), 0.100, 0.100, 1.16),
            ((0, -0.030, 1.930), (0, -0.030, 1.930), 0.084, 0.084, 1),
            ((0, -0.012, 1.90), (0, -0.018, 1.835), 0.090, 0.074, 1.1),
            ((-0.050, -0.062, 1.930), (0.050, -0.062, 1.930), 0.034, 0.034, 1),
            ((-0.050, -0.066, 1.872), (-0.028, -0.082, 1.868), 0.030, 0.026, 1),
            ((0.050, -0.066, 1.872), (0.028, -0.082, 1.868), 0.030, 0.026, 1),
            ((0, -0.100, 1.928), (0, -0.126, 1.888), 0.0115, 0.0165, 1),
            ((-0.0145, -0.112, 1.881), (0.0145, -0.112, 1.881), 0.0125, 0.0125, 1),
        ],
        0.0042,
        5,
    )
    white, iris, pupil = paint("white", "#EDE6DA", 0.25), paint("iris", "#465A30", 0.25), paint("pupil", "#120E10", 0.12, 0, 0.02, 5, None, 0.8)
    skin_at = surface(face)
    for s in (-1, 1):
        blob("ear", warm, [((s * 0.099, 0.022, 1.922), (s * 0.095, 0.012, 1.876), 0.019, 0.012, 1.1)], 0.004, 3)
        x, z, r = s * 0.0375, 1.9035, 0.0165
        c = Vector((x, skin_at(x, z) + 0.0055, z))
        ball("eyeball", white, c, r, (1.12, 0.9, 0.86))
        ball("iris", iris, c + Vector((-s * 0.0006, -0.0118, 0)), 0.0094, (1, 0.5, 1))
        ball("pupil", pupil, c + Vector((-s * 0.0006, -0.0143, 0)), 0.0052, (1, 0.5, 1))
        ball("shine", glow("shine", "#FFFFFF", 4, "warm"), c + Vector((-0.0026, -0.0166, 0.0030)), 0.0013, seg=10)
        lid(hair, c, r * 1.05, (s * 0.15, -0.52, 0.85), 0.83)
        lid(skin, c, r * 1.13, (s * 0.15, -0.42, 0.90), 0.785)
        lid(skin, c, r * 1.10, (0, -0.35, -0.94), 0.74)
        spine = [(s * 0.0190, 1.9365, 0.0036), (s * 0.034, 1.9410, 0.0046), (s * 0.050, 1.9400, 0.0042), (s * 0.0660, 1.9320, 0.0022)]
        on = [(Vector((x, skin_at(x, z) - 0.0005, z)), r) for x, z, r in spine]
        brow = blob("brow", hair, [(a, b, ra, rb, 1) for (a, ra), (b, rb) in zip(on, on[1:])], 0.0022, 2)
        bristle("browhair", strand, brow, 420, 0.008, 0.0, 0.0005, lambda p: p.y < skin_at(p.x, p.z) + 0.001)
    beard = [
        ((-0.036, -0.050, 1.800), (0.036, -0.050, 1.800), 0.050, 0.050, 1.0),
        ((0, -0.066, 1.812), (0, -0.066, 1.788), 0.045, 0.045, 1.0),
        ((-0.022, -0.088, 1.836), (0.022, -0.088, 1.836), 0.019, 0.019, 1.0),
    ]
    for s in (-1, 1):
        beard += [
            ((s * 0.091, 0.000, 1.915), (s * 0.087, -0.014, 1.865), 0.0090, 0.019, 1.2),
            ((s * 0.087, -0.014, 1.865), (s * 0.062, -0.040, 1.806), 0.019, 0.038, 1.1),
            ((s * 0.004, -0.1160, 1.8650), (s * 0.034, -0.1020, 1.8530), 0.0092, 0.0095, 1),
            ((s * 0.034, -0.1020, 1.8530), (s * 0.052, -0.080, 1.826), 0.0095, 0.0150, 1),
        ]
    whiskers = blob("beard", hair, beard, 0.0042, 4)
    beard_at = surface(whiskers)
    smile = [(-0.0260, 1.8560), (-0.0140, 1.8522), (0, 1.8510), (0.0140, 1.8522), (0.0260, 1.8560)]
    lips = [(x, min(beard_at(x, z), skin_at(x, z)) - 0.0065, z) for x, z in smile]
    tube("mouth", paint("lip", "#B0614F", 0.6, 0, 0.05), [(x * 0.8, y, z - 0.0016) for x, y, z in lips], 0.0036)
    tube("smile", paint("parting", "#3A1A16", 0.8, 0, 0.05), [(x, y - 0.0022, z + 0.0018) for x, y, z in lips], 0.0014)
    clear = lambda p: p.y < 0.03 and not (abs(p.x) < 0.022 and 1.850 < p.z < 1.858 and p.y < -0.07)
    bristle("whisker", strand, whiskers, 11000, 0.012, 0.55, 0.0006, clear)
    bristle("under", strand, whiskers, 700, 0.008, 0.5, 0.0006, lambda p: p.y < -0.07 and abs(p.x) < 0.032 and 1.834 < p.z < 1.851)
    return 1.6 if wave else 1.2, 2.032


# ---- You: an artist's wooden figure, so it can be anybody ------------------
def you(color):
    grain = paint("birch", "#DBA561", 0.5, 0, 0.13, 7, "#EFC88A", 0.15)
    body = paint("coat", color, 0.42, 0, 0.12, 6, None, 0.3)
    toe = paint("toe", color, 0.8, 0, 0.12, 6)  # seen end on, a glossy foot only shows the sky
    next(n for n in toe.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Specular IOR Level"].default_value = 0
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
        blob("foot", toe, [((s * 0.105, 0.03, 0.045), (s * 0.125, -0.13, 0.034), 0.045, 0.036, 1)], 0.007, 5)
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
    "you": lambda: you("#CC2E1C"),
    "you-blue": lambda: you("#2D66A8"),
    "you-plum": lambda: you("#7A4AA0"),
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
