"""Everybody and everything on the height page, each one at its true size in metres.

python heights.py -- what=tom|wave|you|you-blue|you-plum|mug|penguin|fridge|door|stop|hoop|giraffe|windmill|saturn|goliath|cart|letter|watchtower|covenant|boaz|image|ark w=1000 spp=32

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
    """Everything below the beard. The head is Tom's own photo, added by heights_finish.py."""
    skin = paint("skin", "#C67F63", 0.52, 0, 0.06, 7, None, 0.06)
    cloth = paint("cloth", "#3A3E4E", 0.88, 0, 0.09, 30)
    lapel = paint("lapel", "#434859", 0.85, 0, 0.07, 30)
    dark = paint("seam", "#1F222D", 0.85, 0, 0.05)
    slack = paint("slack", "#343847", 0.88, 0, 0.09, 30)
    shoe = paint("shoe", "#3E2417", 0.6, 0, 0.2, 9)
    next(n for n in shoe.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Specular IOR Level"].default_value = 0
    sole = paint("sole", "#17131A", 0.9)
    cream = paint("cream", "#F3E7CB", 0.75, 0, 0.04)
    navy = paint("tie", "#1D3260", 0.5, 0, 0.08, 20)
    gold = paint("fleck", "#D49A3C", 0.5, 0, 0.05)

    for s in (-1, 1):
        blob("shoe", shoe, [((s * 0.165, 0.07, 0.056), (s * 0.186, -0.13, 0.046), 0.056, 0.056, 1), ((s * 0.186, -0.13, 0.042), (s * 0.194, -0.185, 0.038), 0.055, 0.041, 1)], 0.006, 5)
        blob("sole", sole, [((s * 0.165, 0.07, 0), (s * 0.194, -0.185, 0), 0.060, 0.052, 1)], 0.006, 2).scale = (1, 1, 0.3)
        loft(
            "leg",
            slack,
            [(s * 0.140, 0.0, 1.02, 0.150, 0.175), (s * 0.143, 0.0, 0.86, 0.146, 0.168), (s * 0.152, 0.0, 0.55, 0.112, 0.128), (s * 0.160, 0.012, 0.30, 0.092, 0.108), (s * 0.166, 0.012, 0.075, 0.084, 0.108)],
            2.2,
            0.07,
            0.012,
        )

    body = loft(
        "jacket",
        cloth,
        [
            (0, -0.020, 0.870, 0.312, 0.240),
            (0, -0.025, 0.98, 0.324, 0.258),
            (0, -0.030, 1.10, 0.329, 0.266),
            (0, -0.025, 1.22, 0.323, 0.256),
            (0, -0.015, 1.36, 0.314, 0.232),
            (0, -0.005, 1.48, 0.310, 0.204),
            (0, 0, 1.58, 0.306, 0.172),
            (0, 0.005, 1.645, 0.284, 0.136),
            (0, 0.010, 1.690, 0.200, 0.108),
            (0, 0.012, 1.722, 0.118, 0.094),
        ],
        2.35,
        0,
        0.006,
        96,
        True,
    )
    body = surface(body)
    button = 1.190
    patch("shirt", cream, [(-0.128, 1.700), (0.128, 1.700), (0.112, 1.54), (0.014, button), (-0.014, button), (-0.112, 1.54)], body, 0.001, 0.003)
    tie = [(-0.026, 1.660), (0.026, 1.660), (0.034, 1.56), (0.050, 1.37), (0.026, button), (-0.026, button), (-0.050, 1.37), (-0.034, 1.56)]
    patch("tie", navy, tie, body, 0.006, 0.006)
    for k in range(13):
        for j in (-1, 0, 1):
            x, z = j * 0.028 + (0.014 if k % 2 else 0), 1.600 - k * 0.030
            if abs(x) < 0.030:
                w, h = (0.0048, 0.0022) if (k + j) % 2 else (0.0022, 0.0048)
                patch("fleck", gold, [(x - w, z - h), (x + w, z - h), (x + w, z + h), (x - w, z + h)], body, 0.0125, 0.001)
    for s in (-1, 1):
        # notched lapels, folded back over the chest, with a dark line of shade under them
        edge = [(s * 0.128, 1.712), (s * 0.206, 1.590), (s * 0.160, 1.565), (s * 0.214, 1.542), (s * 0.174, 1.41), (s * 0.010, button - 0.004), (s * 0.068, 1.41), (s * 0.100, 1.56)]
        patch("shade", dark, [(x + s * (0.0045 if i in (1, 2, 3, 4) else 0), z - (0.003 if i in (3, 4, 5) else 0)) for i, (x, z) in enumerate(edge)], body, 0.003, 0.002)
        patch("lapel", lapel, edge, body, 0.012, 0.006)
        patch("flap", lapel, [(s * 0.150, 1.052), (s * 0.264, 1.064), (s * 0.265, 1.014), (s * 0.152, 1.002)], body, 0.002, 0.005)
        patch("seam", dark, [(s * 0.149, 1.056), (s * 0.265, 1.068), (s * 0.265, 1.062), (s * 0.149, 1.050)], body, 0.005, 0.004)
        patch("dart", dark, [(s * 0.186, 1.38), (s * 0.1875, 1.38), (s * 0.2025, 1.075), (s * 0.201, 1.075)], body, 0.002, 0.001)
    patch("breast", lapel, [(0.186, 1.440), (0.262, 1.456), (0.262, 1.434), (0.186, 1.418)], body, 0.002, 0.004)
    patch("closing", dark, [(0.008, button), (0.0125, button), (0.032, 1.00), (0.074, 0.872), (0.067, 0.872), (0.026, 1.00)], body, 0.003, 0.003)
    patch("cutaway", slack, [(-0.036, 0.871), (0.071, 0.871), (0.032, 0.985), (0.018, 0.985)], body, 0.0025, 0.001)
    for z in (button - 0.012, button - 0.115):
        ball("button", dark, (0.006, body(0.006, z) - 0.004, z), 1, (0.0095, 0.005, 0.0095))

    cloth_arm = lambda rows: loft("sleeve", cloth, rows, 2.1, 0, 0.012)
    for s in (-1, 1):
        if wave and s == 1:
            cloth_arm([(0.200, 0.005, 1.590, 0.072, 0.086), (0.300, 0.0, 1.578, 0.080, 0.090), (0.405, -0.01, 1.540, 0.073, 0.081), (0.490, -0.03, 1.520, 0.066, 0.073), (0.560, -0.045, 1.553, 0.062, 0.068), (0.594, -0.060, 1.618, 0.058, 0.063), (0.608, -0.072, 1.680, 0.054, 0.058), (0.616, -0.08, 1.745, 0.048, 0.052)])
            wrist, palm = Vector((0.619, -0.082, 1.76)), Vector((0.626, -0.086, 1.835))
            cyl("cuff", cream, (0.614, -0.080, 1.735), (0.619, -0.082, 1.762), 0.044, 32, 0.043)
            parts = [(wrist, palm + Vector((0, 0, -0.03)), 0.026, 0.034, 0.7), (palm + Vector((-0.016, 0, 0)), palm + Vector((0.018, 0, 0)), 0.027, 0.026, 0.55)]
            for dx, dz, r in ((-0.036, 0.098, 0.0102), (-0.012, 0.112, 0.0106), (0.014, 0.107, 0.0104), (0.040, 0.086, 0.0092)):
                parts.append((palm + Vector((dx * 0.8, 0, 0.012)), palm + Vector((dx * 1.12, -0.004, dz)), r, r * 0.86, 1))
            parts.append((palm + Vector((-0.022, 0, -0.022)), palm + Vector((-0.070, -0.008, 0.030)), 0.0140, 0.0100, 1))
            blob("hand", skin, [(a, b, ra * 1.18, rb * 1.18, flat) for a, b, ra, rb, flat in parts], 0.0036, 3)
            continue
        cloth_arm([(s * 0.200, 0.006, 1.630, 0.030, 0.072), (s * 0.282, 0.005, 1.612, 0.054, 0.090), (s * 0.334, 0.004, 1.535, 0.070, 0.094), (s * 0.360, 0.004, 1.42, 0.073, 0.088), (s * 0.384, 0.006, 1.28, 0.068, 0.079), (s * 0.396, -0.014, 1.17, 0.062, 0.071), (s * 0.400, -0.045, 1.035, 0.051, 0.057)])
        cyl("cuff", cream, (s * 0.400, -0.043, 1.045), (s * 0.400, -0.050, 1.018), 0.046, 32, 0.046)
        root = Vector((s * 0.400, -0.052, 1.015))
        parts = [(root, root + Vector((s * 0.002, -0.012, -0.075)), 0.029, 0.034, 0.75)]
        for k in range(4):  # a loose hand, its back half turned to us, fingers curling in
            knuckle = root + Vector((-s * (0.022 - k * 0.0150), -0.030 + k * 0.012, -0.084 + 0.004 * abs(k - 1)))
            bend = knuckle + Vector((s * 0.001, -0.007, -0.046 + abs(k - 1) * 0.005))
            parts += [(knuckle, bend, 0.0104, 0.0098, 1), (bend, bend + Vector((-s * 0.006, 0.012, -0.036 + 0.005 * abs(k - 1))), 0.0096, 0.0080, 1)]
        thumb = root + Vector((-s * 0.038, -0.030, -0.052))
        parts += [(root + Vector((-s * 0.008, -0.012, -0.018)), thumb, 0.0165, 0.0120, 1), (thumb, thumb + Vector((-s * 0.003, -0.008, -0.044)), 0.0115, 0.0090, 1)]
        blob("hand", skin, [(a, b, ra * 1.18, rb * 1.18, flat) for a, b, ra, rb, flat in parts], 0.0036, 3)

    # neck and collar
    loft("neck", skin, [(0, 0.022, 1.68, 0.084, 0.080), (0, 0.018, 1.75, 0.080, 0.078), (0, 0.012, 1.80, 0.076, 0.074)], upright=True)
    loft("stand", cream, [(0, 0.012, 1.690, 0.122, 0.104), (0, 0.014, 1.720, 0.110, 0.098), (0, 0.018, 1.750, 0.102, 0.092)], upright=True)
    for s in (-1, 1):
        bm = bmesh.new()
        ring = [bm.verts.new(v) for v in ((s * 0.004, -0.086, 1.725), (s * 0.098, -0.040, 1.752), (s * 0.122, -0.078, 1.690), (s * 0.072, body(0.072, 1.598) - 0.016, 1.598))]
        bm.faces.new(ring)
        ob = link("collar", bm, cream, False)
        m = ob.modifiers.new("thick", "SOLIDIFY")
        m.thickness, m.offset = 0.006, 0
        m = ob.modifiers.new("edge", "BEVEL")
        m.width, m.segments = 0.002, 2
    blob("knot", navy, [((-0.013, body(0, 1.660) - 0.020, 1.672), (0.013, body(0, 1.660) - 0.020, 1.672), 0.021, 0.021, 0.8), ((0, body(0, 1.660) - 0.022, 1.672), (0, body(0, 1.625) - 0.022, 1.632), 0.024, 0.016, 0.8)], 0.003, 4)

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
    """An emperor standing easy is about 94 cm. The famous 115 cm is its length, beak to tail."""
    k = 0.94
    black = paint("coat", "#23252F", 0.6, 0, 0.16, 16, None, 0.08)
    back = paint("back", "#4C5566", 0.65, 0, 0.16, 18)
    white = paint("bib", "#FAF4E6", 0.75, 0, 0.04, 8)
    cream = paint("cream", "#F8DF9B", 0.75, 0, 0.06, 8)
    gold = paint("gold", "#F3A52A", 0.65, 0, 0.10, 12)
    feet = paint("toes", "#2B262E", 0.7)
    turn = lambda x, y, z: Matrix.Rotation(-0.62, 3, "Z") @ Vector((x, y, z))  # glancing over a wing
    blob("body", back, [((0, 0.035, 0.135), (0, 0.030, 0.36), 0.148, 0.176, 0.95), ((0, 0.030, 0.36), (0, 0.018, 0.60), 0.176, 0.128, 0.95), ((0, 0.018, 0.60), (0, 0.004, 0.755), 0.128, 0.074, 0.98), ((0, 0.13, 0.12), (0, 0.18, 0.02), 0.06, 0.020, 0.7)], 0.007, 10)
    blob("belly", white, [((0, -0.022, 0.120), (0, -0.030, 0.35), 0.132, 0.160, 0.95), ((0, -0.030, 0.35), (0, -0.026, 0.585), 0.160, 0.112, 0.95), ((0, -0.026, 0.585), (0, -0.020, 0.690), 0.112, 0.074, 0.95)], 0.007, 10)
    blob("throat", cream, [((0, -0.034, 0.655), (0, -0.026, 0.722), 0.084, 0.063, 0.95)], 0.006, 10)
    blob("head", black, [((0, 0, 0.740), (0, 0, 0.830), 0.071, 0.080, 1), (tuple(turn(0, 0.004, 0.857)), tuple(turn(0, -0.012, 0.859)), 0.081, 0.076, 1)], 0.005, 8)
    for s in (-1, 1):
        a, b, c = turn(s * 0.064, -0.010, 0.835), turn(s * 0.062, -0.022, 0.785), Vector((s * 0.030, -0.066, 0.715))
        blob("patch", gold, [(tuple(a), tuple(b), 0.020, 0.024, 1), (tuple(b), tuple(c), 0.024, 0.014, 1)], 0.004, 8)
        blob("wing", black, [((s * 0.128, 0.028, 0.625), (s * 0.186, 0.022, 0.480), 0.030, 0.040, 0.62), ((s * 0.186, 0.022, 0.480), (s * 0.200, 0.010, 0.330), 0.040, 0.028, 0.5), ((s * 0.200, 0.010, 0.330), (s * 0.190, 0.000, 0.225), 0.028, 0.010, 0.5)], 0.0045, 10)
        ball("eye", paint("eye", "#0A0A0E", 0.1, 0, 0.02, 5, None, 0.9), turn(s * 0.050, -0.066, 0.872), 0.0100)
        ball("shine", glow("shine", "#FFFFFF", 5, "warm"), turn(s * 0.050 + 0.003, -0.0752, 0.8765), 0.0032, seg=12)
        blob("shank", feet, [((s * 0.066, -0.02, 0.055), (s * 0.072, -0.05, 0.030), 0.040, 0.032, 1)], 0.005, 4)
        for j in (-1, 0, 1):
            blob("toe", feet, [((s * 0.074, -0.05, 0.026), (s * 0.076 + j * 0.036, -0.135, 0.013), 0.026, 0.013, 1)], 0.004, 3)
            cyl("claw", paint("claw", "#111015", 0.4), (s * 0.076 + j * 0.036, -0.143, 0.012), (s * 0.077 + j * 0.040, -0.166, 0.004), 0.0062, 10, 0.002)
    beak = [turn(0, -0.070, 0.862), turn(0, -0.125, 0.856), turn(0, -0.166, 0.838)]
    blob("beak", black, [(tuple(beak[0]), tuple(beak[1]), 0.021, 0.012, 1), (tuple(beak[1]), tuple(beak[2]), 0.012, 0.0055, 1)], 0.0030, 4)
    blob("lip", paint("lip", "#E9805F", 0.5), [(tuple(turn(0, -0.074, 0.849)), tuple(turn(0, -0.142, 0.841)), 0.0135, 0.0050, 1)], 0.0030, 3)
    return 0.72, k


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


# ---- Watchtowers, and things from the Bible ---------------------------------
# One cubit is 44.45 cm (17.5 inches), the length Hezekiah's tunnel in Jerusalem points to.
CUBIT = 0.4445
gilt = lambda: paint("gilt", "#D8952B", 0.34, 0.35, 0.14, 3.0, "#F4C661", 0.3)
bronze = lambda: paint("bronze", "#A8672C", 0.38, 0.35, 0.18, 6.0, "#D79A4E", 0.2)


def goliath():
    """The gear is the text's: helmet, coat of scales, greaves, javelin, and a spear like a weaver's beam. Head at 2.032 m."""
    skin = paint("skin", "#A9683F", 0.6, 0, 0.08, 7)
    warm = paint("warm", "#955633", 0.6, 0, 0.08, 7)
    hair = paint("hair", "#17110F", 0.85, 0, 0.25, 40)
    strand = paint("strand", "#221713", 0.6, 0, 0.4, 60, "#4A3022")
    metal, dull = bronze(), paint("dull", "#6E4220", 0.5, 0.3, 0.15, 6)
    wool = paint("wool", "#7A2A22", 0.9, 0, 0.12, 20)
    hem = paint("hem", "#D8B26A", 0.8, 0, 0.08, 20)
    hide_ = paint("hide", "#4A2C1B", 0.75, 0, 0.15, 12)
    iron = brass("iron", "#7C838C", 0.4, "#3D434C")

    for s in (-1, 1):
        x = s * 0.150
        loft("shin", skin, [(s * 0.125, 0, 0.86, 0.108, 0.120), (s * 0.140, 0, 0.62, 0.086, 0.096), (x, -0.005, 0.52, 0.070, 0.078), (x, 0.012, 0.38, 0.076, 0.088), (x + s * 0.004, 0.018, 0.10, 0.044, 0.052)], 2.1)
        loft("greave", metal, [(x, -0.012, 0.555, 0.068, 0.078), (x, -0.010, 0.50, 0.080, 0.088), (x, 0.006, 0.37, 0.085, 0.098), (x + s * 0.004, 0.012, 0.13, 0.056, 0.066)], 2.1, 0.10)
        for z, r in ((0.505, 0.090), (0.145, 0.064)):
            torus("roll", dull, (x + (s * 0.004 if z < 0.3 else 0), 0, z), r - 0.004, 0.008, (0, 0, 0), 48, 10)
        blob("foot", skin, [((x, 0.05, 0.045), (x + s * 0.02, -0.12, 0.036), 0.046, 0.044, 1)] + [((x + s * (0.02 + d), -0.12, 0.028), (x + s * (0.022 + d), -0.175, 0.022), 0.015, 0.012, 1) for d in (-0.030, -0.012, 0.006, 0.022, 0.036)], 0.005, 4)
        blob("sandal", hide_, [((x, 0.07, 0.008), (x + s * 0.022, -0.17, 0.008), 0.056, 0.054, 1)], 0.005, 2).scale = (1, 1, 0.5)
        for a in (0.055, -0.045, -0.10):
            torus("strap", hide_, (x + s * 0.010, a + 0.01, 0.040), 0.050, 0.008, (P / 2 - 0.3, 0, 0), 32, 8)

    skirt = loft("skirt", wool, [(0, 0, 0.64, 0.262, 0.200), (0, 0, 0.80, 0.246, 0.186), (0, 0, 1.02, 0.222, 0.165)], 2.2, 0, 0.012, 96, True)
    at = surface(skirt)
    patch("hem", hem, [(-0.250, 0.645), (0.250, 0.645), (0.247, 0.690), (-0.247, 0.690)], at, 0.004, 0.004)
    trunk = loft(
        "trunk", dull,
        [(0, 0, 0.80, 0.238, 0.182), (0, 0, 0.98, 0.226, 0.172), (0, 0, 1.12, 0.222, 0.166), (0, 0, 1.30, 0.246, 0.172), (0, 0, 1.47, 0.272, 0.170), (0, 0, 1.58, 0.268, 0.146), (0, 0.005, 1.655, 0.225, 0.110), (0, 0.010, 1.70, 0.130, 0.090)],
        2.3, 0, 0, 96, True,
    )
    at = surface(trunk)
    # a coat of scales, row over row from the hem up
    bm = bmesh.new()
    rows = 25
    for row in range(rows):
        z = 0.800 + row * 0.0345
        for i in range(-10, 11):
            x = (i + (0.5 if row % 2 else 0)) * 0.0290
            if abs(x) > (0.232 if z < 1.2 else 0.255 if z < 1.6 else 0.20):
                continue
            shape = [(-0.0142, 0.034), (0.0142, 0.034), (0.0142, 0.000), (0.0100, -0.013), (0, -0.019), (-0.0100, -0.013), (-0.0142, 0.000)]
            face = []
            for dx, dz in shape:
                y = at(x + dx, z + dz) - (0.004 + 0.010 * (0.034 - dz) / 0.053)
                face.append(bm.verts.new((x + dx, y, z + dz)))
            f = bm.faces.new(face)
            out = bmesh.ops.extrude_face_region(bm, geom=[f])["geom"]
            for v in out:
                if isinstance(v, bmesh.types.BMVert):
                    v.co.y -= 0.0035
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = link("scales", bm, metal)
    m = ob.modifiers.new("edge", "BEVEL")
    m.width, m.segments = 0.0010, 2
    patch("belt", hide_, [(-0.224, 1.055), (0.224, 1.055), (0.224, 1.112), (-0.224, 1.112)], at, 0.012, 0.008)
    lathe("buckle", gilt(), [(0, 0), (0.040, 0), (0.036, 0.010), (0.018, 0.013), (0, 0.016)], 32, (0, at(0, 1.083) - 0.018, 1.083), (P / 2, 0, 0))
    patch("strap", hide_, [(-0.225, 1.600), (-0.185, 1.640), (0.215, 1.150), (0.215, 1.090)], at, 0.013, 0.007)

    # arms: one hand down, one around the spear
    pole = 0.455
    for s in (-1, 1):
        if s < 0:
            loft("arm", skin, [(-0.215, 0.005, 1.610, 0.050, 0.075), (-0.285, 0, 1.560, 0.078, 0.088), (-0.325, 0, 1.44, 0.076, 0.084), (-0.350, 0.004, 1.29, 0.060, 0.066), (-0.362, -0.01, 1.20, 0.062, 0.064), (-0.378, -0.04, 1.00, 0.037, 0.040)], 2.0)
            loft("cuff", metal, [(-0.366, -0.018, 1.165, 0.064, 0.067), (-0.377, -0.040, 1.015, 0.045, 0.048)], 2.0)
            root = Vector((-0.380, -0.045, 0.985))
            parts = [(root, root + Vector((-0.002, -0.012, -0.080)), 0.034, 0.040, 0.75)]
            for k in range(4):
                knuckle = root + Vector((0.026 - k * 0.0175, -0.030 + k * 0.012, -0.090 + 0.004 * abs(k - 1)))
                bend = knuckle + Vector((-0.001, -0.010, -0.048))
                parts += [(knuckle, bend, 0.0122, 0.0115, 1), (bend, bend + Vector((0.007, 0.016, -0.036)), 0.0112, 0.0094, 1)]
            thumb = root + Vector((0.044, -0.030, -0.058))
            parts += [(root + Vector((0.010, -0.012, -0.020)), thumb, 0.019, 0.014, 1), (thumb, thumb + Vector((0.002, -0.010, -0.044)), 0.0135, 0.0105, 1)]
        else:
            loft("arm", skin, [(0.215, 0.005, 1.610, 0.050, 0.075), (0.285, 0, 1.560, 0.078, 0.088), (0.330, 0, 1.44, 0.076, 0.084), (0.368, -0.01, 1.31, 0.062, 0.068), (0.398, -0.06, 1.255, 0.060, 0.062), (0.432, -0.15, 1.285, 0.042, 0.044)], 2.0)
            loft("cuff", metal, [(0.402, -0.075, 1.258, 0.062, 0.064), (0.430, -0.145, 1.282, 0.047, 0.050)], 2.0)
            hand = Vector((pole, -0.185, 1.300))
            parts = [(hand + Vector((-0.024, 0.012, -0.022)), hand + Vector((-0.024, 0.012, 0.026)), 0.030, 0.030, 1)]
            for k in range(4):
                z = -0.036 + k * 0.024
                parts.append((hand + Vector((-0.030, -0.030, z)), hand + Vector((0.034, -0.026, z)), 0.0135, 0.0120, 1))
            parts.append((hand + Vector((-0.030, -0.030, 0.050)), hand + Vector((0.018, -0.040, 0.064)), 0.0145, 0.0110, 1))
        blob("hand", skin, parts, 0.0045, 3)
        blob("pauldron", metal, [((s * 0.225, 0, 1.625), (s * 0.300, 0, 1.560), 0.082, 0.090, 1.0)], 0.008, 8)
        torus("rim", dull, (s * 0.335, 0, 1.530), 0.082, 0.009, (0, s * 0.95, 0), 48, 10)
    cyl("shaft", wood("ash", "#6B4526", "#93683C", "#B98B55"), (pole, -0.185, 0.0), (pole, -0.185, 2.30), 0.024, 24, 0.022)
    lathe("head", iron, [(0, 0), (0.030, 0.0), (0.030, 0.11), (0.062, 0.17), (0.050, 0.28), (0, 0.46)], 4, (pole, -0.185, 2.26), (0, 0, 0), None, (1, 0.35, 1), False)
    torus("collar", gilt(), (pole, -0.185, 2.275), 0.030, 0.008, (0, 0, 0), 32, 10)
    # the javelin of bronze, slung between the shoulders
    cyl("javelin", metal, (-0.10, 0.17, 1.35), (-0.300, 0.17, 1.95), 0.014, 16)
    lathe("tip", metal, [(0, 0), (0.034, 0.03), (0, 0.20)], 4, (-0.298, 0.17, 1.94), (0, -0.322, 0), None, (1, 0.4, 1), False)

    loft("neck", skin, [(0, 0.022, 1.66, 0.100, 0.090), (0, 0.018, 1.75, 0.084, 0.084), (0, 0.012, 1.83, 0.080, 0.080)], upright=True)
    # the head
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
    # an open bronze helmet with a horsehair crest
    prof = [(0.1215 * math.cos(i / 16 * P / 2), 0.120 * math.sin(i / 16 * P / 2)) for i in range(17)]
    lathe("helmet", metal, [(0.124, -0.030), (0.123, -0.012), *prof], 64, (0, 0.012, 1.966), scale=(1, 1.06, 0.92))
    torus("brow", dull, (0, 0.008, 1.944), 0.123, 0.0085, (0, 0, 0), 64, 12).scale = (1, 1.08, 1)
    for s in (-1, 1):
        ball("rivet", gilt(), (s * 0.092, -0.086, 1.966), 0.008)
        blob("cheek", metal, [((s * 0.112, -0.012, 1.935), (s * 0.106, -0.030, 1.850), 0.026, 0.016, 0.9)], 0.005, 5)
    crest = blob("crest", wool, [((0, 0.09, 2.030), (0, 0.0, 2.092), 0.020, 0.028, 1), ((0, 0.0, 2.092), (0, -0.075, 2.055), 0.028, 0.018, 1)], 0.006, 3)
    bristle("plume", paint("plume", "#A5382C", 0.7, 0, 0.3, 30), crest, 2600, 0.040, -1.2, 0.0010)
    return 1.35, 2.72


def cart():
    """The wheeled literature cart: 16 inches wide, and 56.75 to the top of the sign board."""
    k = 1.4415
    shell = paint("shell", "#2B2F38", 0.55, 0, 0.08, 8, None, 0.1)
    dark = paint("rubber", "#17181D", 0.8, 0, 0.1)
    steel = brass("steel", "#B4BCC8", 0.3, "#59626F")
    pocket = paint("pocket", "#D5DEE8", 0.15, 0, 0.03, 4, None, 0.6)
    for s in (-1, 1):
        cyl("tyre", dark, (s * 0.150, 0.06, 0.075), (s * 0.186, 0.06, 0.075), 0.075, 40)
        cyl("hub", steel, (s * 0.1495, 0.06, 0.075), (s * 0.187, 0.06, 0.075), 0.034, 24)
        cyl("rail", steel, (s * 0.120, 0.08, 0.10), (s * 0.120, 0.08, 1.02), 0.010, 16)
    b = Boards("foot", dark)
    b.box((0, -0.05, 0.065), (0.27, 0.22, 0.022), bev=0.006, seg=2)
    b.box((0, -0.14, 0.030), (0.20, 0.025, 0.060), bev=0.006, seg=2)
    b.done(True)
    b = Boards("board", shell)
    b.box((0, 0.02, 0.550), (0.400, 0.045, 0.910), bev=0.022, seg=5)
    b.done(True)
    # three clear pockets of reading, every cover drawn for this cart
    covers = [("#2D6F8E", "#F2C46B", "hills"), ("#C2573A", "#F6E3BD", "house"), ("#4E7A4B", "#F3D98B", "tree"), ("#7A4F8E", "#F4D7C3", "sun"), ("#D2973A", "#3C2A1A", "book"), ("#33557F", "#E8EEF5", "moon")]
    for i in range(3):
        z = 0.845 - i * 0.285
        for j in range(2):
            ground, ink, kind = covers[i * 2 + j]
            im, d = sheet("cover", (300, 420), ground)
            if kind == "hills":
                d.ellipse((90, 90, 210, 210), fill=ink); d.polygon([(0, 300), (110, 190), (210, 280), (300, 210), (300, 420), (0, 420)], fill="#1D4A5E")
            elif kind == "house":
                d.polygon([(60, 220), (150, 130), (240, 220)], fill=ink); d.rectangle((85, 220, 215, 330), fill=ink); d.rectangle((132, 255, 168, 330), fill=ground)
            elif kind == "tree":
                d.rectangle((140, 230, 160, 350), fill="#5B3B22"); d.ellipse((70, 100, 230, 260), fill=ink)
            elif kind == "sun":
                d.pieslice((40, 180, 260, 400), 180, 360, fill=ink); [d.line((150, 290, 150 + 190 * math.cos(a), 290 - 190 * math.sin(a)), fill=ink, width=8) for a in (0.4, 0.9, P / 2, P - 0.9, P - 0.4)]
            elif kind == "book":
                d.polygon([(40, 160), (150, 190), (150, 330), (40, 300)], fill="#FBEFD6"); d.polygon([(260, 160), (150, 190), (150, 330), (260, 300)], fill="#F1DFBB")
            else:
                d.ellipse((80, 120, 220, 260), fill=ink); d.ellipse((125, 105, 255, 235), fill=ground)
            d.rectangle((36, 34, 264, 50), fill=ink); d.rectangle((80, 62, 220, 72), fill=ink)
            im.save(f"{WORK}/tex/cover{i}{j}.png")
            x = -0.094 + j * 0.188
            pages = Boards("pages", paint("paper", "#F4EEDF", 0.8, 0, 0.03))
            pages.box((x, -0.022, z), (0.166, 0.020, 0.228), bev=0.002)
            pages.done()
            plane("cover", picture(f"cover{i}{j}", f"cover{i}{j}.png", 0.35), (x, -0.0335, z), 0.166, 0.228)
        b = Boards("lip", pocket)
        b.box((0, -0.045, z - 0.092), (0.384, 0.012, 0.060), bev=0.005, seg=3)
        b.done(True)
    # the sign board on top
    im, d = sheet("poster", (720, 760), "#17335C")
    for y in range(760):
        t = y / 760
        d.line((0, y, 720, y), fill=tuple(round(a + (c - a) * t) for a, c in zip((36, 86, 142), (250, 196, 120))))
    d.ellipse((270, 330, 450, 510), fill="#FFF1C9")
    d.polygon([(0, 520), (160, 430), (330, 520), (520, 410), (720, 500), (720, 760), (0, 760)], fill="#2F6148")
    d.polygon([(0, 640), (240, 560), (480, 640), (720, 570), (720, 760), (0, 760)], fill="#1F4634")
    f = road_font(104, 780)
    d.text((360, 118), "Got a big", font=f, fill="#FFFFFF", anchor="mm")
    d.text((360, 232), "question?", font=f, fill="#FFFFFF", anchor="mm")
    im.save(f"{WORK}/tex/poster.png")
    b = Boards("sign", dark)
    b.box((0, 0.03, k - 0.2185), (0.406, 0.016, 0.437), bev=0.006, seg=3)
    b.done(True)
    plane("poster", picture("poster", "poster.png", 0.5), (0, 0.0205, k - 0.2185), 0.386, 0.4075)
    return 0.6, k


def letter():
    """The W off the rooftop sign in Brooklyn: 15 feet of red letter."""
    k = 4.572
    red = paint("red", "#C4201C", 0.4, 0, 0.06, 1.0, None, 0.3)
    side = paint("side", "#7E1512", 0.6, 0, 0.12, 1.0)
    steel = paint("steel", "#5E6875", 0.6, 0.2, 0.15, 1.0)
    w, t = 6.1, 1.16
    top = [(-w / 2, k), (-w / 2 + t, k), (-1.62, 1.55), (-t / 2, k), (t / 2, k), (1.62, 1.55), (w / 2 - t, k), (w / 2, k), (2.25, 0), (1.02, 0), (0, 2.75), (-1.02, 0), (-2.25, 0)]
    for y0, y1, grow, mat in ((-0.16, 0.42, 0.0, side), (-0.24, -0.10, -0.0, red)):
        bm = bmesh.new()
        f = bm.faces.new([bm.verts.new((x, y0, z)) for x, z in top])
        out = bmesh.ops.extrude_face_region(bm, geom=[f])["geom"]
        for v in out:
            if isinstance(v, bmesh.types.BMVert):
                v.co.y = y1
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        ob = link("w", bm, mat)
        m = ob.modifiers.new("edge", "BEVEL")
        m.width, m.segments = 0.035, 3
    # a double line of lamps down every stroke
    lamp = paint("lamp", "#FFD9C2", 0.3, 0, 0.02, 3, None, 0.5)
    for a, b in (((-2.47, k - 0.35), (-1.62, 0.35)), ((-1.50, 0.62), (-0.10, k - 0.55)), ((0.10, k - 0.55), (1.50, 0.62)), ((1.62, 0.35), (2.47, k - 0.35))):
        for i in range(13):
            q = i / 12
            ball("lamp", lamp, (a[0] + (b[0] - a[0]) * q, -0.26, a[1] + (b[1] - a[1]) * q), 0.065, (1, 0.6, 1), seg=16)
    for s in (-1, 1):
        cyl("prop", steel, (s * 1.6, 0.35, 0.9), (s * 1.6, 1.9, 0.04), 0.06, 12)
    return 6.4, k


def watchtower():
    """A round field tower of dry stone, two floors high, as they still stand between old vineyards."""
    k = 6.096
    stone = [paint(f"stone{i}", c, 0.92, 0, 0.14, 2.2) for i, c in enumerate(("#B49A74", "#C6AE88", "#A38A66", "#D2BD98", "#94805F"))]
    dark = paint("gap", "#3B3025", 0.95, 0, 0.1)
    beam = wood("beam", "#4E3822", "#76563A", "#9B7650")
    r = lambda z: 2.42 - 0.42 * z / 5.2 + (0.05 if z > 3.0 else 0)
    lathe("core", dark, [(0, 0), (r(0) - 0.16, 0), (r(5.2) - 0.16, 5.1), (0, 5.1)], 64)
    walls = [Boards(f"wall{i}", m) for i, m in enumerate(stone)]
    door = lambda x, z, y: y < 0 and abs(x + 0.35) < 0.46 and z < 1.72
    window = lambda x, z, y: y < 0 and abs(x - 0.75) < 0.24 and 3.55 < z < 4.15
    z = 0.0
    while z < 5.12:
        h = random.uniform(0.21, 0.33) if z < 4.8 else 0.24
        a = random.uniform(0, 0.4)
        end = a + math.tau
        while a < end:
            wide = random.uniform(0.28, 0.62) * (1.15 if z < 1 else 1)
            mid = a + wide / 2 / r(z)
            x, y = r(z) * math.cos(mid), r(z) * math.sin(mid)
            if y < 0.9 and not door(x, z + h / 2, y) and not window(x, z + h / 2, y):
                random.choice(walls).box((x * 0.965, y * 0.965, z + h / 2), (0.34 + random.uniform(-0.03, 0.05), wide - 0.022, h - 0.018), (random.uniform(-0.02, 0.02), random.uniform(-0.03, 0.03), mid), 0.035, 3)
            a += wide / r(z)
        z += h
    lintel = Boards("lintel", stone[3])
    lintel.box((-0.35, -2.36, 1.88), (1.45, 0.42, 0.30), bev=0.04, seg=3)
    lintel.box((0.75, -2.02, 4.26), (0.80, 0.36, 0.20), bev=0.03, seg=3)
    lintel.done(True)
    for w_ in walls:
        w_.done(True)
    # the lookout: four posts and a roof of branches
    for x, y in ((-1.45, -1.05), (1.45, -1.05), (-1.45, 1.05), (1.45, 1.05)):
        cyl("post", beam, (x, y, 5.0), (x, y, 5.92), 0.055, 12)
    b = Boards("poles", beam)
    for i in range(17):
        b.beam((-1.85 + i * 0.231, -1.45 + random.uniform(-0.1, 0.1), 5.93), (-1.85 + i * 0.231, 1.4, 5.96), 0.09, 0.07, 0.02)
    b.beam((-1.85, -1.05, 5.86), (1.85, -1.05, 5.86), 0.09, 0.09, 0.02)
    b.done(True)
    thatch = [paint("reed", "#A08A4C", 0.9, 0, 0.2, 9), paint("reed2", "#7F7A42", 0.9, 0, 0.2, 9)]
    for i in range(170):
        x = random.uniform(-1.95, 1.95)
        leaf("reed", thatch[i % 2], (x, random.uniform(-1.5, -0.6), 6.0 + random.uniform(-0.03, 0.04)), random.uniform(0.35, 0.6), 0.09, random.uniform(-0.6, 0.6) - P / 2, 0.1, 0.5)
    # a ladder, and a vine at the foot of the wall
    for s in (-1, 1):
        cyl("rail", beam, (1.42 + s * 0.20, -2.75, 0), (1.30 + s * 0.17, -2.02, 3.45), 0.036, 10)
    for i in range(10):
        q = 0.07 + i * 0.095
        c = Vector((1.42, -2.75, 0)).lerp(Vector((1.30, -2.02, 3.45)), q)
        cyl("rung", beam, c + Vector((-0.20, 0, 0)), c + Vector((0.20, 0, 0)), 0.024, 8)
    vine = [(-1.95, -2.35, 0), (-1.85, -2.30, 0.5), (-1.75, -2.10, 1.1), (-1.95, -1.75, 1.8), (-1.55, -1.95, 2.4), (-1.15, -2.10, 2.75)]
    tube("vine", beam, vine, 0.055)
    green = [paint("vine1", "#5E7F35", 0.7, 0, 0.2, 4), paint("vine2", "#7D9A45", 0.7, 0, 0.2, 4)]
    grape = paint("grape", "#5A2C5E", 0.35, 0, 0.15, 6, None, 0.4)
    for i in range(110):
        q = random.random() * (len(vine) - 1)
        c = Vector(vine[int(q)]).lerp(Vector(vine[int(q) + 1]), q % 1) + Vector((random.uniform(-0.42, 0.42), -0.16 - random.random() * 0.12, random.uniform(-0.12, 0.25)))
        if c.z > 0.15:
            leaf("leaf", green[i % 2], c, random.uniform(0.22, 0.34), 0.22, random.uniform(-2.6, -0.5), random.uniform(-0.6, 0.5), 0.5)
    for x, y, z0 in ((-1.55, -2.52, 0.95), (-2.05, -2.25, 1.55), (-1.30, -2.45, 2.25), (-1.72, -2.35, 2.05)):
        for i in range(26):
            q = i / 26
            ball("grape", grape, (x + random.uniform(-1, 1) * 0.10 * (1 - q), y + random.uniform(-0.07, 0.04), z0 - q * 0.34), 0.040, seg=12)
    return 5.6, k


def covenant():
    """Two and a half cubits by a cubit and a half. The feet and the cherubs have no height in the text."""
    gold, deep = gilt(), paint("deepgold", "#B87522", 0.4, 0.35, 0.12, 3.0, None, 0.2)
    w, d, h, foot = 2.5 * CUBIT, 1.5 * CUBIT, 1.5 * CUBIT, 0.075
    b = Boards("chest", gold)
    b.box((0, 0, foot + h / 2), (w - 0.03, d - 0.03, h), bev=0.006, seg=2)
    b.done()
    trim = Boards("trim", deep)
    for z, t in ((foot + 0.030, 0.060), (foot + h - 0.028, 0.056)):
        trim.box((0, 0, z), (w, d, t), bev=0.012, seg=3)
    for x in (-w / 2 + 0.03, -0.185, 0.185, w / 2 - 0.03):
        trim.box((x, -d / 2 + 0.006, foot + h / 2), (0.040, 0.024, h - 0.1), bev=0.008, seg=2)
    trim.done(True)
    for i in range(45):  # the border of gold around it
        lathe("bud", gold, [(0, 0), (0.013, 0.004), (0.011, 0.020), (0, 0.036)], 12, (-w / 2 + 0.012 + i * (w - 0.024) / 44, -d / 2 - 0.002, foot + h - 0.002))
    # palms and rosettes pressed into the panels
    for x in (-0.36, 0, 0.36):
        for a in range(-3, 4):
            leaf("palm", deep, (x, -d / 2 + 0.010, foot + 0.33), 0.17 - abs(a) * 0.012, 0.042, -P / 2, 0, 0.1).matrix_world = Matrix.Translation((x, -d / 2 + 0.006, foot + 0.33)) @ Matrix.Rotation(a * 0.42 + P / 2, 4, "Y") @ Matrix.Rotation(P / 2, 4, "Z") @ Matrix.Rotation(-P / 2, 4, "Y") @ Matrix.Rotation(P / 2, 4, "Z")
        b = Boards("stem", deep)
        b.box((x, -d / 2 + 0.010, foot + 0.22), (0.020, 0.016, 0.24), bev=0.005, seg=2)
        b.done(True)
    for x in (-w / 2 + 0.05, w / 2 - 0.05):
        lathe("foot", deep, [(0, 0), (0.050, 0), (0.055, 0.015), (0.036, 0.045), (0.045, foot + 0.01), (0, foot + 0.01)], 32, (x, -d / 2 + 0.05, 0))
        torus("ring", gold, (x * 0.98, -d / 2 - 0.032, foot + 0.115), 0.038, 0.010, (0, P / 2, 0), 48, 12)
    cyl("pole", gold, (-1.18, -d / 2 - 0.034, foot + 0.115), (1.18, -d / 2 - 0.034, foot + 0.115), 0.024, 32)
    for s in (-1, 1):
        ball("knob", deep, (s * 1.18, -d / 2 - 0.034, foot + 0.115), 0.033)
    lid_ = foot + h
    b = Boards("cover", gold)
    b.box((0, 0, lid_ + 0.022), (w - 0.01, d - 0.01, 0.044), bev=0.010, seg=3)
    b.done(True)
    z = lid_ + 0.044
    for s in (-1, 1):  # the cherubs, kneeling face to face, wings over the cover
        x = s * 0.405
        blob("cherub", gold, [((x + s * 0.030, 0, z + 0.050), (x - s * 0.095, 0, z + 0.045), 0.062, 0.050, 1.25), ((x + s * 0.035, 0, z + 0.06), (x + s * 0.010, 0, z + 0.245), 0.074, 0.056, 1.15), ((x + s * 0.005, 0, z + 0.270), (x - s * 0.018, 0, z + 0.300), 0.026, 0.026, 1), ((x - s * 0.034, 0, z + 0.338), (x - s * 0.044, 0, z + 0.326), 0.043, 0.036, 1.0), ((x - s * 0.006, -0.050, z + 0.235), (x - s * 0.085, -0.045, z + 0.165), 0.021, 0.017, 1), ((x - s * 0.085, -0.045, z + 0.165), (x - s * 0.150, -0.012, z + 0.215), 0.017, 0.013, 1)], 0.006, 5)
        torus("band", deep, (x - s * 0.030, 0, z + 0.352), 0.043, 0.0055, (0, s * 0.35, 0), 40, 10)
        # the wings go up from the shoulders and over the cover, until they nearly touch
        for y, low, high in ((0.110, 0.80, 1.36), (0.075, 0.30, 0.98)):
            for row, (n, reach) in enumerate(((8, 0.43), (7, 0.30), (6, 0.18))):
                for i in range(n):
                    a = low + (high - low) * i / (n - 1)
                    size = reach * (1.0 - 0.30 * i / (n - 1))
                    root = Vector((x + s * 0.052, y - row * 0.010, z + 0.215 + 0.02 * i / n))
                    v = Vector((-s * math.cos(a), 0, math.sin(a)))
                    lathe("feather", deep if row == 1 else gold, [(0, 0), (0.016, size * 0.12), (0.031, size * 0.62), (0.027, size * 0.88), (0.012, size * 0.98), (0, size)], 16, root, v.to_track_quat("Z", "Y").to_euler(), None, (0.30, 1, 1))
    return 2.5, 1.45


def boaz():
    """Hollow cast copper: 18 cubits of pillar, 12 around, and 5 of capital with nets, pomegranates and lilies."""
    copper = paint("copper", "#A9622F", 0.36, 0.3, 0.13, 0.7, "#D08A4C", 0.25)
    deep = paint("deepcopper", "#7E4420", 0.45, 0.3, 0.13, 0.9)
    bright = paint("brightcopper", "#CB8442", 0.32, 0.3, 0.10, 0.9, "#E8AF6B", 0.3)
    shaft, cap = 18 * CUBIT, 5 * CUBIT
    r = 12 * CUBIT / math.tau
    lathe("shaft", copper, [(0, 0), (r + 0.16, 0), (r + 0.16, 0.20), (r + 0.10, 0.30), (r + 0.13, 0.40), (r + 0.03, 0.50), (r, 0.62), (r, shaft - 0.45), (r + 0.05, shaft - 0.40), (r + 0.05, shaft - 0.28), (r, shaft - 0.22), (r, shaft), (0, shaft)], 128, flute=lambda a, t: 1 - 0.018 * abs(math.sin(a * 14)) if 0.5 < t < 0.6 else 1)
    for z in (2.6, 5.0):
        torus("seam", deep, (0, 0, z), r + 0.002, 0.022, (0, 0, 0), 128, 12)
    z = shaft
    bowl = [(r - 0.02, 0), (r + 0.10, 0.10), (r + 0.24, 0.36), (r + 0.27, 0.62), (r + 0.18, 0.86), (r + 0.04, 0.98)]
    lathe("bowl", deep, [(0, 0), *bowl, (0, 0.98)], 128, (0, 0, z))
    at = lambda h: next(a[0] + (b[0] - a[0]) * (h - a[1]) / (b[1] - a[1]) for a, b in zip(bowl, bowl[1:]) if a[1] <= h <= b[1])
    for way in (-1, 1):  # the net over it
        for i in range(36):
            pts = []
            for j in range(12):
                h = 0.10 + j / 11 * 0.78
                a = i / 36 * math.tau + way * j / 11 * 0.55
                pts.append(((at(h) + 0.018) * math.cos(a), (at(h) + 0.018) * math.sin(a), z + h))
            if min(p[1] for p in pts) < 0.3:
                tube("net", bright, pts, 0.020)
    for h in (0.07, 0.93):  # two rows of a hundred
        torus("cord", bright, (0, 0, z + h + (0.05 if h > 0.5 else -0.03)), at(h) + 0.03, 0.026, (0, 0, 0), 128, 12)
        for i in range(100):
            a = i / 100 * math.tau
            if math.sin(a) < 0.1:
                R = at(h) + 0.055
                lathe("pomegranate", bright, [(0, 0), (0.030, 0.008), (0.040, 0.040), (0.028, 0.070), (0.012, 0.080), (0.020, 0.100), (0, 0.092)], 12, (R * math.cos(a), R * math.sin(a), z + h - 0.07), (P, 0, 0))
    lily = z + 0.98
    tall = cap - 0.98
    lathe("throat", deep, [(0, 0), (r - 0.10, 0), (r - 0.18, 0.25), (r - 0.08, 0.75), (r + 0.08, tall - 0.10), (0, tall - 0.12)], 96, (0, 0, lily))
    for ring, (n, size, lean, wide) in enumerate(((10, tall * 0.98, 0.42, 0.62), (10, tall * 0.80, 0.56, 0.60))):
        for i in range(n):
            a = (i + (0.5 if ring else 0)) / n * math.tau + 0.157
            bm = bmesh.new()
            g = []
            for u in range(17):
                q = u / 16
                half = wide / 2 * math.sin(P * min(1, 0.18 + q * 0.82)) ** 0.75
                out = r - 0.14 + ring * 0.07 + lean * q**2.2 + 0.10 * math.sin(q * P)
                height = size * (q - 0.10 * max(0, q - 0.8) / 0.2 * q)
                g.append([bm.verts.new((out - 0.10 * abs(c) ** 2 * (1 - q * 0.4), c * half, height)) for c in (-1, -0.66, -0.33, 0, 0.33, 0.66, 1)])
            for A, B in zip(g, g[1:]):
                for c in range(6):
                    bm.faces.new((A[c], A[c + 1], B[c + 1], B[c]))
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            ob = link("petal", bm, bright if ring else copper, True, (0, 0, lily), (0, 0, a))
            m = ob.modifiers.new("thick", "SOLIDIFY")
            m.thickness = 0.03
    return 3.4, shaft + cap


def image():
    """Sixty cubits by six. Daniel doesn't say what it showed, so this is a king on a tall base."""
    k, w = 60 * CUBIT, 6 * CUBIT
    gold = paint("gilt", "#DB9A2C", 0.34, 0.35, 0.12, 0.35, "#F6CC6C", 0.3)
    deep = paint("deepgold", "#B06E1E", 0.42, 0.35, 0.12, 0.35, None, 0.2)
    base = 11.9
    b = Boards("base", gold)
    b.box((0, 0, 0.35), (w, w, 0.70), bev=0.06, seg=3)
    b.box((0, 0, 0.95), (w - 0.24, w - 0.24, 0.50), bev=0.06, seg=3)
    b.box((0, 0, base / 2 + 0.2), (w - 0.56, w - 0.56, base - 1.8), bev=0.05, seg=3)
    b.box((0, 0, base - 0.62), (w - 0.24, w - 0.24, 0.42), bev=0.08, seg=3)
    b.box((0, 0, base - 0.22), (w, w, 0.44), bev=0.06, seg=3)
    b.done(True)
    d = Boards("panels", deep)
    front_ = -(w - 0.56) / 2
    for i in range(6):  # stepped panels, as on Babylon's walls
        z = 1.95 + i * 1.60
        d.box((0, front_, z + 0.10), (1.50, 0.06, 1.24), bev=0.02)
    d.done()
    for i in range(6):
        z = 2.05 + i * 1.60
        ball("rosette", gold, (0, front_ - 0.04, z), 0.17, (1, 0.4, 1))
        for a in range(12):
            t = a / 12 * math.tau
            ball("petal", gold, (0.36 * math.cos(t), front_ - 0.03, z + 0.36 * math.sin(t)), 0.125, (1, 0.4, 1), seg=16)
    # the figure, about 16 m of it
    y0 = base
    lathe("robe", gold, [(0, 0), (1.12, 0), (1.14, 0.35), (1.02, 1.6), (0.92, 4.2), (0.90, 6.2), (0.98, 7.6), (1.08, 8.9), (1.12, 9.8), (1.02, 10.5), (0.62, 10.95), (0.36, 11.2), (0, 11.25)], 128, (0, 0, y0), flute=lambda a, t: 1 + 0.020 * math.sin(a * 26) if t < 0.45 else 1, scale=(1, 0.80, 1))
    for z, r in ((0.55, 1.150), (0.95, 1.125), (6.25, 0.93), (6.55, 0.945)):
        torus("band", deep, (0, 0, y0 + z), r, 0.075, (0, 0, 0), 96, 12).scale = (1, 0.80, 1)
    for i in range(34):  # the fringe
        a = -P * (i + 0.5) / 34
        ball("fringe", gold, (1.15 * math.cos(a), 0.92 * math.sin(a), y0 + 0.24), 0.085, (1, 1, 2.0), seg=14)
    sash = [(-0.86, -0.62, 9.9), (-0.45, -0.88, 8.6), (0.15, -0.86, 7.2), (0.75, -0.55, 5.9)]
    for o in (0, 0.26, 0.52):
        tube("sash", deep, [(x + o * 0.5, y - 0.02, y0 + z + o * 0.6) for x, y, z in sash], 0.075)
    for s in (-1, 1):
        blob("arm", gold, [((s * 0.92, 0, y0 + 10.1), (s * 1.02, -0.10, y0 + 8.1), 0.36, 0.30, 1), ((s * 1.02, -0.10, y0 + 8.1), (s * 0.20, -0.98, y0 + 7.75), 0.29, 0.20, 1)], 0.05, 5)
        torus("bracelet", deep, (s * 0.42, -0.85, y0 + 7.80), 0.24, 0.05, (0, P / 2, s * 0.85), 40, 10)
    blob("hands", gold, [((-0.22, -1.02, y0 + 7.80), (0.22, -1.04, y0 + 7.72), 0.21, 0.21, 0.8)], 0.04, 4)
    h = y0 + 11.9
    blob("head", gold, [((0, 0, h + 0.30), (0, 0, h + 0.30), 0.62, 0.62, 1), ((0, -0.10, h + 0.05), (0, -0.16, h - 0.30), 0.54, 0.44, 1), ((0, -0.62, h + 0.32), (0, -0.76, h + 0.06), 0.07, 0.115, 1), ((-0.24, -0.50, h + 0.44), (0.24, -0.50, h + 0.44), 0.13, 0.13, 1)], 0.03, 5)
    for s in (-1, 1):
        ball("eye", deep, (s * 0.235, -0.585, h + 0.24), 0.085, (1.35, 0.5, 0.75))
        ball("ear", gold, (s * 0.62, -0.02, h + 0.14), 0.17, (0.5, 0.8, 1.2))
        for i in range(6):
            ball("curl", deep, (s * (0.62 - 0.02 * i), 0.10, h - 0.10 - i * 0.24), 0.19, seg=18)
    blob("lip", deep, [((-0.13, -0.625, h - 0.10), (0.13, -0.625, h - 0.10), 0.05, 0.05, 0.8)], 0.02, 2)
    for row in range(9):  # the beard, in rows of curls
        n = 7 - (row > 6)
        for i in range(n):
            x = (i - (n - 1) / 2) * 0.150
            ball("curl", deep if (row + i) % 2 else gold, (x, -0.56 - 0.20 * math.cos(x * 1.8) - row * 0.012, h - 0.24 - row * 0.20), 0.105, seg=14)
    z = h + 0.52
    lathe("crown", gold, [(0, 0), (0.70, 0), (0.72, 0.30), (0.66, 0.36), (0.60, 0.95), (0.46, 1.40), (0.24, 1.72), (0.15, 1.86), (0.13, k - z - 0.16), (0, k - z)], 96, (0, 0, z))
    for i in range(22):
        a = -P * (i + 0.5) / 22
        ball("stud", deep, (0.715 * math.cos(a), 0.715 * math.sin(a), z + 0.16), 0.065, seg=14)
    return w * 1.2, k


def ark():
    """Three hundred cubits by fifty by thirty: a chest, not a ship, seen nearly end on. It runs back out of the picture's reach."""
    L, W_, H_ = 300 * CUBIT, 50 * CUBIT, 30 * CUBIT
    turn = Matrix.Rotation(0.105, 4, "Z")
    planks = wood("planks", "#8A5C34", "#BC8650", "#DDAE74", 0.85, 0.30, 0.2, 0.10)
    ribs = wood("ribs", "#5E3C20", "#865A34", "#A97A4C", 0.85, 0.25, 0.2, 0.10)
    dark = paint("dark", "#1C120B", 0.95, 0, 0.1, 0.2)
    lamp = paint("inside", "#C98A3C", 0.8, 0, 0.2, 0.3)
    eave = H_ - 1.75
    place = lambda c: turn @ Vector(c) + Vector((7, 0, 0))  # both visible sides in the middle

    def put(b, c, size, bev=0.03, rot=None):
        b.box(place(c), size, turn @ rot if rot else turn, bev)

    core = Boards("core", dark)
    put(core, (0, L / 2, eave / 2 + 0.3), (W_ - 0.5, L - 0.5, eave - 0.6))
    core.done()
    wall, frame = Boards("wall", planks), Boards("frame", ribs)
    rows = 22
    h = (eave - 0.45) / rows
    for r in range(rows):
        z = 0.45 + (r + 0.5) * h
        if abs(z - (eave - CUBIT * 1.5)) < CUBIT * 0.9:
            continue  # the light opening, a cubit from the top
        x = -W_ / 2 - random.uniform(0, 4)
        while x < W_ / 2:
            n = random.uniform(4.5, 8)
            a, b = max(x, -W_ / 2), min(x + n, W_ / 2)
            if b - a > 0.3:
                put(wall, ((a + b) / 2, 0, z), (b - a - 0.04, 0.3, h - 0.035))
            x += n
        y = -random.uniform(0, 5)
        while y < L:
            n = random.uniform(7, 13)
            a, b = max(y, 0), min(y + n, L)
            hole = 58 < (a + b) / 2 < 76 and 4.3 < z < 8.3
            if b - a > 0.3 and not hole:
                put(wall, (-W_ / 2, (a + b) / 2, z), (0.3, b - a - 0.06, h - 0.035))
            y += n
    for z in (0.45, eave * 0.345, eave * 0.67, eave):  # three decks
        put(frame, (0, -0.16, z), (W_ + 0.7, 0.45, 0.42), 0.05)
        put(frame, (-W_ / 2 - 0.16, L / 2, z), (0.45, L + 0.4, 0.42), 0.05)
    for i in range(9):
        x = -W_ / 2 + i * W_ / 8
        put(frame, (x, -0.12, eave / 2 + 0.2), (0.46, 0.46, eave), 0.05)
    for i in range(1, 25):
        if 58 < i * L / 24 < 76:
            continue
        put(frame, (-W_ / 2 - 0.12, i * L / 24, eave / 2 + 0.2), (0.46, 0.46, eave), 0.05)
    for y in (57.4, 76.6):  # the door in its side
        put(frame, (-W_ / 2 - 0.14, y, 6.4), (0.6, 1.5, 4.6), 0.05)
    put(frame, (-W_ / 2 - 0.14, 67, 8.75), (0.6, 21, 0.7), 0.05)
    frame.done()
    wall.done()
    glow_ = Boards("lit", lamp)
    put(glow_, (0, 0.35, eave - CUBIT * 1.5), (W_ - 1, 0.2, CUBIT * 1.6), 0.01)
    glow_.done()
    # a low roof, so the whole of it is thirty cubits high
    roof = Boards("roof", ribs)
    slope = math.atan2(H_ - eave - 0.35, W_ / 2)
    long = (W_ / 2 + 0.9) / math.cos(slope)
    for s in (-1, 1):
        for i in range(26):
            y = -0.9 + (i + 0.5) * (L + 1.8) / 26 if i else -0.6
            put(roof, (s * (W_ / 4 + 0.40), y, (H_ + eave) / 2 - 0.12), (long, (L + 1.8) / 26 - 0.10, 0.32), 0.04, Matrix.Rotation(s * slope, 4, "Y"))
    roof.done()
    gable = Boards("gable", planks)
    for i in range(24):
        x = -W_ / 2 + (i + 0.5) * W_ / 24
        top = (H_ - eave - 0.45) * (1 - abs(x) / (W_ / 2))
        if top > 0.12:
            put(gable, (x, 0, eave + top / 2), (W_ / 24 - 0.05, 0.3, top))
    gable.done()
    # it rests on trestles of logs, with a ramp to the door in its side
    logs = Boards("logs", ribs)
    for i in range(12):
        put(logs, (-W_ / 2 + 1 + i * (W_ - 2) / 11, 1.0, 0.24), (0.55, 3.2, 0.48), 0.12)
    logs.done()
    ramp = Boards("ramp", planks)
    for i in range(12):
        a, b = place((-W_ / 2, 59 + i * 1.35, 4.35)), place((-W_ / 2 - 9.5, 59 + i * 1.35, 0.15))
        ramp.beam(a, b, 1.25, 0.3, 0.05)
    ramp.done()
    return 41.6, H_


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
