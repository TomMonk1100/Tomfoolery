"""Small modelling kit on top of bpy: boards, lathes, tubes, leaves and painterly materials."""

import bpy, bmesh, math, random
from mathutils import Vector, Matrix, Euler
from paths import WORK

GROUP = "warm"  # which light group is burning in this render
TEX = f"{WORK}/tex/"
_mats = {}


def lin(h, k=1.0):
    h = h.lstrip("#")
    c = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) * k for x in c) + (1,)


class NT:
    def __init__(s, name):
        s.m = bpy.data.materials.new(name)
        try:
            s.m.use_nodes = True
        except Exception:
            pass
        s.t = s.m.node_tree
        s.t.nodes.clear()
        s.out = s.t.nodes.new("ShaderNodeOutputMaterial")

    def n(s, kind, inputs=None, **props):
        q = s.t.nodes.new("ShaderNode" + kind)
        for k, v in props.items():
            setattr(q, k, v)
        for k, v in (inputs or {}).items():
            sock = q.inputs[k]
            if hasattr(v, "is_output"):
                s.t.links.new(v, sock)
            else:
                sock.default_value = v
        return q

    def ramp(s, fac, stops):
        q = s.n("ValToRGB", {0: fac})
        e = q.color_ramp.elements
        while len(e) < len(stops):
            e.new(0.5)
        for el, (p, c) in zip(e, stops):
            el.position = p
            el.color = c if len(c) == 4 else (*c, 1)
        return q.outputs[0]

    def mix(s, fac, a, b, blend="MIX"):
        q = s.n("Mix", data_type="RGBA", blend_type=blend, clamp_factor=True)
        for i, v in ((0, fac), (6, a), (7, b)):
            if hasattr(v, "is_output"):
                s.t.links.new(v, q.inputs[i])
            else:
                q.inputs[i].default_value = v
        return q.outputs[2]

    def math(s, op, a, b=0.0, clamp=False):
        return s.n("Math", {0: a, 1: b}, operation=op, use_clamp=clamp).outputs[0]

    def done(s, shader):
        s.t.links.new(shader, s.out.inputs[0])
        return s.m


def _bsdf(t, color, rough=0.7, metal=0.0, normal=None, **kw):
    q = t.n("BsdfPrincipled")
    q.inputs["Base Color"].default_value = (0, 0, 0, 1)
    if hasattr(color, "is_output"):
        t.t.links.new(color, q.inputs["Base Color"])
    else:
        q.inputs["Base Color"].default_value = color
    if hasattr(rough, "is_output"):
        t.t.links.new(rough, q.inputs["Roughness"])
    else:
        q.inputs["Roughness"].default_value = rough
    q.inputs["Metallic"].default_value = metal
    if normal is not None:
        t.t.links.new(normal, q.inputs["Normal"])
    for k, v in kw.items():
        q.inputs[k.replace("_", " ")].default_value = v
    return q.outputs[0]


def wood(name, dark, mid, light, rough=0.78, vary=0.34, bump=0.35, coarse=1.0, hue=0.035):
    if name in _mats:
        return _mats[name]
    t = NT(name)
    uv = t.n("UVMap").outputs[0]
    rnd = t.n("NewGeometry").outputs["Random Per Island"]
    a = t.n("Mapping", {0: uv, 3: (1.0 * coarse, 11 * coarse, 1)}).outputs[0]
    b = t.n("Mapping", {0: uv, 3: (1.6 * coarse, 60 * coarse, 1)}).outputs[0]
    n1 = t.n(
        "TexNoise", {"Vector": a, "Scale": 1.7, "Detail": 6.0, "Roughness": 0.62, "Distortion": 1.1}
    ).outputs[0]
    n2 = t.n("TexNoise", {"Vector": b, "Scale": 2.4, "Detail": 4.0, "Roughness": 0.7}).outputs[0]
    c = t.ramp(n1, [(0.30, lin(dark)), (0.50, lin(mid)), (0.72, lin(light))])
    f = t.ramp(n2, [(0.34, (0.42, 0.40, 0.44, 1)), (0.60, (1, 1, 1, 1))])
    c = t.mix(0.72, c, f, "MULTIPLY")
    v = t.math("ADD", t.math("MULTIPLY", rnd, 2 * vary), 1 - vary)
    h = t.math("ADD", t.math("MULTIPLY", t.math("FRACT", t.math("MULTIPLY", rnd, 7.3)), hue), 0.5 - hue / 2)
    c = t.n("HueSaturation", {"Hue": h, "Saturation": 1.0, "Value": v, "Color": c}).outputs[0]
    bm = t.n("Bump", {"Strength": bump, "Distance": 0.01, "Height": t.mix(0.5, n1, n2)}).outputs[0]
    _mats[name] = t.done(_bsdf(t, c, rough, 0, bm))
    return _mats[name]


def paint(name, color, rough=0.62, metal=0.0, mottle=0.22, scale=5.0, light=None, coat=0.0):
    if name in _mats:
        return _mats[name]
    t = NT(name)
    co = t.n("TexCoord").outputs["Object"]
    n1 = t.n(
        "TexNoise", {"Vector": co, "Scale": scale, "Detail": 5.0, "Roughness": 0.6, "Distortion": 0.5}
    ).outputs[0]
    base = lin(color)
    hi = lin(light) if light else tuple(min(1, x * (1 + mottle * 1.6)) for x in base[:3]) + (1,)
    c = t.ramp(n1, [(0.33, tuple(x * (1 - mottle * 1.5) for x in base[:3]) + (1,)), (0.5, base), (0.70, hi)])
    r = t.math("ADD", rough - 0.1, t.math("MULTIPLY", n1, 0.2))
    kw = {"Coat_Weight": coat} if coat else {}
    _mats[name] = t.done(_bsdf(t, c, r, metal, None, **kw))
    return _mats[name]


def brass(name="brass", color="#D99A3A", rough=0.26, dark="#5A3518"):
    if name in _mats:
        return _mats[name]
    t = NT(name)
    co = t.n("TexCoord").outputs["Object"]
    n1 = t.n("TexNoise", {"Vector": co, "Scale": 7.0, "Detail": 6.0, "Roughness": 0.65}).outputs[0]
    c = t.ramp(
        n1, [(0.34, lin(dark)), (0.50, lin(color)), (0.75, lin("#FFD68A" if name == "brass" else color))]
    )
    r = t.math("ADD", rough - 0.08, t.math("MULTIPLY", n1, 0.28))
    _mats[name] = t.done(_bsdf(t, c, r, 1.0))
    return _mats[name]


def picture(name, file, rough=0.8, emit=0.0, group=None, gain=1.0):
    t = NT(name)
    uv = t.n("UVMap").outputs[0]
    im = bpy.data.images.load(
        bpy.path.abspath(TEX + file) if not file.startswith("/") else file, check_existing=True
    )
    tx = t.n("TexImage", {0: uv}, image=im, extension="EXTEND").outputs[0]
    if emit:
        on = group is None or group == GROUP
        if on:
            return t.done(t.n("Emission", {0: tx, 1: emit}).outputs[0])
        return t.done(_bsdf(t, t.mix(1.0, tx, (0.25, 0.25, 0.25, 1), "MULTIPLY"), 0.35))
    return t.done(_bsdf(t, tx, rough))


def glow(name, color, strength, group, off="#3A3038"):
    if name in _mats:
        return _mats[name]
    t = NT(name)
    if group == GROUP:
        m = t.done(t.n("Emission", {0: lin(color), 1: strength}).outputs[0])
    else:
        m = t.done(_bsdf(t, lin(off), 0.35))
    _mats[name] = m
    return m


def glass(name="glass", tint="#E8F6FF", opacity=0.05):
    if name in _mats:
        return _mats[name]
    t = NT(name)
    f = t.n("Fresnel", {0: 1.42}).outputs[0]
    f = t.math("ADD", t.math("MULTIPLY", f, 0.85), opacity)
    gl = t.n("BsdfGlossy", {0: (1, 1, 1, 1), 1: 0.04}).outputs[0]
    tr = t.n("BsdfTransparent", {0: lin(tint)}).outputs[0]
    m = t.n("MixShader", {0: f, 1: tr, 2: gl}).outputs[0]
    _mats[name] = t.done(m)
    return _mats[name]


def link(name, bm, mat, smooth=False, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    ob.location = loc
    ob.rotation_euler = rot
    ob.scale = scale
    for mm in (mat if isinstance(mat, (list, tuple)) else [mat]):
        me.materials.append(mm)
    bpy.context.scene.collection.objects.link(ob)
    return ob


class Boards:
    """Many boxes in one mesh; every box is its own island with grain along its longest side."""

    def __init__(s, name, mat):
        s.name, s.mat = name, mat
        s.bm = bmesh.new()
        s.uv = s.bm.loops.layers.uv.new("uv")

    def box(s, c, size, rot=(0, 0, 0), bev=0.008, seg=1, m=None):
        q = bmesh.new()
        uv = q.loops.layers.uv.new("uv")
        bmesh.ops.create_cube(q, size=1)
        bmesh.ops.scale(q, vec=size, verts=q.verts)
        bev = min(bev, min(size) * 0.45)
        if bev > 0:
            bmesh.ops.bevel(q, geom=list(q.edges), offset=bev, segments=seg, affect="EDGES", profile=0.6)
        L = max(range(3), key=lambda i: size[i])
        ru, rv = random.uniform(0, 50), random.uniform(0, 50)
        for f in q.faces:
            n = max(range(3), key=lambda i: abs(f.normal[i]))
            ax = [i for i in range(3) if i != n]
            if L in ax:
                u, v = L, [i for i in ax if i != L][0]
            else:
                u, v = ax
            for lp in f.loops:
                lp[uv].uv = (lp.vert.co[u] * (1 if n != L else 0.12) + ru, lp.vert.co[v] + rv + n * 0.37)
        M = Matrix.Translation(Vector(c)) @ (
            rot if isinstance(rot, Matrix) else Euler(rot).to_matrix().to_4x4()
        )
        bmesh.ops.transform(q, matrix=M, verts=q.verts)
        if m is not None:
            for f in q.faces:
                f.material_index = m
        me = bpy.data.meshes.new("t")
        q.to_mesh(me)
        q.free()
        s.bm.from_mesh(me)
        bpy.data.meshes.remove(me)
        return s

    def beam(s, a, b, w, d, bev=0.012):
        a, b = Vector(a), Vector(b)
        v = b - a
        R = v.to_track_quat("Z", "Y").to_matrix().to_4x4()
        return s.box((a + b) / 2, (w, d, v.length), R, bev)

    def done(s, smooth=False):
        return link(s.name, s.bm, s.mat, smooth)


def lathe(name, mat, prof, seg=48, loc=(0, 0, 0), rot=(0, 0, 0), flute=None, scale=(1, 1, 1), smooth=True):
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("uv")
    rings = []
    for k, (r, z) in enumerate(prof):
        t = k / (len(prof) - 1)
        ring = []
        for i in range(seg):
            a = i / seg * math.tau
            rr = r * (flute(a, t) if flute else 1)
            ring.append(bm.verts.new((rr * math.cos(a), rr * math.sin(a), z)))
        rings.append(ring)
    for k in range(len(rings) - 1):
        for i in range(seg):
            j = (i + 1) % seg
            f = bm.faces.new((rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]))
            for lp, (u, v) in zip(
                f.loops, ((i / seg, k), (i / seg + 1 / seg, k), (i / seg + 1 / seg, k + 1), (i / seg, k + 1))
            ):
                lp[uv].uv = (u * 3, v / len(prof))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return link(name, bm, mat, smooth, loc, rot, scale)


def cyl(name, mat, a, b, r, seg=32, r2=None):
    a, b = Vector(a), Vector(b)
    v = b - a
    r2 = r if r2 is None else r2
    e = min(r, 0.008)
    p = [(0, 0), (r - e, 0), (r, e), (r2, v.length - e), (max(r2 - e, 0), v.length), (0, v.length)]
    return lathe(name, mat, p, seg, a, v.to_track_quat("Z", "Y").to_euler())


def ball(name, mat, c, r, scale=(1, 1, 1), rot=(0, 0, 0), seg=32):
    p = [
        (r * math.sin(i / seg * 2 * math.pi / 1), -r * math.cos(i / seg * 2 * math.pi / 1))
        for i in range(seg // 2 + 1)
    ]
    return lathe(name, mat, [(max(0, x), z) for x, z in p], seg, c, rot, None, scale)


def torus(name, mat, c, R, r, rot=(math.pi / 2, 0, 0), seg=96, sides=20, squash=1.0):
    bm = bmesh.new()
    bm.loops.layers.uv.new("uv")
    g = []
    for i in range(seg):
        a = i / seg * math.tau
        g.append(
            [
                bm.verts.new(
                    (
                        (R + r * math.cos(b)) * math.cos(a),
                        (R + r * math.cos(b)) * math.sin(a),
                        r * squash * math.sin(b),
                    )
                )
                for b in (j / sides * math.tau for j in range(sides))
            ]
        )
    for i in range(seg):
        for j in range(sides):
            bm.faces.new(
                (g[i][j], g[(i + 1) % seg][j], g[(i + 1) % seg][(j + 1) % sides], g[i][(j + 1) % sides])
            )
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return link(name, bm, mat, True, c, rot)


def tube(name, mat, pts, r, closed=False, kind="NURBS", res=6):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = r
    cu.bevel_resolution = 5
    cu.resolution_u = res
    cu.use_fill_caps = True
    sp = cu.splines.new(kind)
    sp.points.add(len(pts) - 1)
    for p, q in zip(sp.points, pts):
        p.co = (*q, 1)
    if kind == "NURBS":
        sp.order_u = 3
        sp.use_endpoint_u = True
    sp.use_cyclic_u = closed
    ob = bpy.data.objects.new(name, cu)
    cu.materials.append(mat)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def plane(name, mat, c, w, h, rot=(math.pi / 2, 0, 0)):
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("uv")
    vs = [bm.verts.new((x * w / 2, y * h / 2, 0)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    f = bm.faces.new(vs)
    for lp, q in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        lp[uv].uv = q
    return link(name, bm, mat, False, c, rot)


def disc(name, mat, c, r, rot=(math.pi / 2, 0, 0), seg=64, ry=None):
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("uv")
    ry = ry or r
    vs = [
        bm.verts.new((r * math.cos(a), ry * math.sin(a), 0)) for a in (i / seg * math.tau for i in range(seg))
    ]
    f = bm.faces.new(vs)
    for lp in f.loops:
        lp[uv].uv = (lp.vert.co.x / r * 0.5 + 0.5, lp.vert.co.y / ry * 0.5 + 0.5)
    return link(name, bm, mat, False, c, rot)


def leaf(name, mat, base, L, W, yaw=0.0, pitch=0.6, curl=0.5, fold=0.25, n=14, roll=0.0):
    """A pointed leaf growing from `base`; pitch is how steeply it leaves the stem, curl how far it droops."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("uv")
    rows = []
    for i in range(n + 1):
        t = i / n
        wd = W * math.sin(math.pi * min(1, t**0.72)) * (1 - 0.12 * t)
        a = pitch - curl * t
        row = []
        x = L * sum(math.cos(pitch - curl * k / n) for k in range(i)) / n
        z = L * sum(math.sin(pitch - curl * k / n) for k in range(i)) / n
        for j in range(9):
            s = j / 4 - 1
            y = wd * s
            up = fold * wd * abs(s) ** 1.4
            row.append(bm.verts.new((x - math.sin(a) * up, y, z + math.cos(a) * up)))
        rows.append(row)
    for i in range(n):
        for j in range(8):
            f = bm.faces.new((rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]))
            for lp, (u, v) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                lp[uv].uv = (u / n, v / 8)
    ob = link(name, bm, mat, True, base, (roll, 0, yaw))
    md = ob.modifiers.new("s", "SOLIDIFY")
    md.thickness = 0.06 * W
    return ob


def light(kind, c, power, color, group, size=0.05, rot=None, target=None, **kw):
    if group != GROUP:
        return None
    l = bpy.data.lights.new("l", kind)
    l.energy = power
    l.color = lin(color)[:3]
    if kind == "AREA":
        l.size = size
    elif kind == "SUN":
        l.angle = size
    else:
        l.shadow_soft_size = size
    for k, v in kw.items():
        setattr(l, k, v)
    o = bpy.data.objects.new("l", l)
    o.location = c
    if target is not None:
        o.rotation_euler = (Vector(target) - Vector(c)).to_track_quat("-Z", "Y").to_euler()
    elif rot:
        o.rotation_euler = rot
    o.visible_camera = False
    o.visible_glossy = kind == "AREA" and size > 1
    bpy.context.scene.collection.objects.link(o)
    return o


def gear(name, mat, c, r, teeth, th, rot=(math.pi / 2, 0, 0)):
    bm = bmesh.new()
    bm.loops.layers.uv.new("uv")
    pts = []
    for i in range(teeth):
        for k, rr in ((0, 0.88), (0.18, 1), (0.5, 1), (0.68, 0.88)):
            a = (i + k) / teeth * math.tau
            pts.append((r * rr * math.cos(a), r * rr * math.sin(a)))
    top = [bm.verts.new((x, y, th / 2)) for x, y in pts]
    bot = [bm.verts.new((x, y, -th / 2)) for x, y in pts]
    it = [
        bm.verts.new(
            (
                r * 0.66 * math.cos(i / len(pts) * math.tau),
                r * 0.66 * math.sin(i / len(pts) * math.tau),
                th / 2,
            )
        )
        for i in range(len(pts))
    ]
    ib = [bm.verts.new((v.co.x, v.co.y, -th / 2)) for v in it]
    N = len(pts)
    for i in range(N):
        j = (i + 1) % N
        bm.faces.new((top[i], top[j], bot[j], bot[i]))
        bm.faces.new((top[j], top[i], it[i], it[j]))
        bm.faces.new((bot[i], bot[j], ib[j], ib[i]))
        bm.faces.new((it[i], ib[i], ib[j], it[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = link(name, bm, mat, False, c, rot)
    return ob


def setup(cam, w, h, spp, out, shift=0.0, lens=32.4, transparent=True, bounces=6, crop=None):
    sc = bpy.context.scene
    r = sc.render
    r.engine = "CYCLES"
    r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, 100
    c = sc.cycles
    c.device = "CPU"
    c.samples = spp
    c.use_adaptive_sampling = True
    c.adaptive_threshold = 0.02
    c.use_denoising = True
    c.denoiser = "OPENIMAGEDENOISE"
    c.max_bounces = bounces
    c.diffuse_bounces = 4
    c.glossy_bounces = 3
    c.transmission_bounces = 4
    c.transparent_max_bounces = 24
    c.caustics_reflective = False
    c.caustics_refractive = False
    c.sample_clamp_indirect = 6
    c.sample_clamp_direct = 40
    r.film_transparent = transparent
    r.threads_mode = "AUTO"
    r.use_persistent_data = False
    cd = bpy.data.cameras.new("cam")
    cd.lens = lens
    cd.sensor_width = 36
    cd.shift_y = shift
    co = bpy.data.objects.new("cam", cd)
    co.location = cam
    co.rotation_euler = (math.pi / 2, 0, 0)
    sc.collection.objects.link(co)
    sc.camera = co
    vl = bpy.context.view_layer
    vl.use_pass_z = True
    vl.use_pass_normal = True
    vl.use_pass_diffuse_color = True
    sc.view_settings.view_transform = "Standard"
    im = r.image_settings
    try:
        im.media_type = "MULTI_LAYER_IMAGE"
    except Exception:
        pass
    im.file_format = "OPEN_EXR_MULTILAYER"
    im.color_depth = "16"
    try:
        im.exr_codec = "ZIP"
    except Exception:
        pass
    if crop:
        r.use_border = r.use_crop_to_border = True
        r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = (
            crop[0],
            crop[2],
            1 - crop[3],
            1 - crop[1],
        )
    r.filepath = out
    return co
