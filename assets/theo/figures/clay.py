"""
Digital clay for the figures on Theo's shelves.

Everything is a signed distance field: soft shapes melted together, carved into
and cut apart, the way a sculptor blocks a toy out in clay. Each colour of plastic
is its own piece, so where hair meets skin there is a real edge, like the parts
of a moulded figure. A piece is turned into triangles, thinned out, pushed back
onto the true surface, and shaded with how much light reaches into its corners.
"""
import json, math, struct
import numpy as np
import numba as nb
from skimage.measure import marching_cubes
import fast_simplification

F = np.float32
v3 = lambda *a: np.array(a, dtype=float)
unit = lambda a: np.asarray(a, float) / (np.linalg.norm(a) or 1)


def rot(rx=0, ry=0, rz=0):
    """Degrees, applied z then x then y."""
    x, y, z = np.radians([rx, ry, rz])
    c, s = math.cos, math.sin
    X = np.array([[1, 0, 0], [0, c(x), -s(x)], [0, s(x), c(x)]])
    Y = np.array([[c(y), 0, s(y)], [0, 1, 0], [-s(y), 0, c(y)]])
    Z = np.array([[c(z), -s(z), 0], [s(z), c(z), 0], [0, 0, 1]])
    return Y @ X @ Z


class S:
    """A shape: how far a point is from it, and a box it fits in."""
    def __init__(s, f, lo, hi):
        s.f, s.lo, s.hi = f, np.asarray(lo, float), np.asarray(hi, float)

    def __call__(s, p): return s.f(p)

    def at(s, x=0, y=0, z=0, r=None, k=1.0):
        """Scaled, turned, then moved."""
        R = np.eye(3) if r is None else (rot(*r) if not isinstance(r, np.ndarray) else r)
        t = v3(x, y, z)
        A, B = (R.T / k).astype(F), t.astype(F)
        c = np.array([[(s.lo, s.hi)[i >> q & 1][q] for q in range(3)] for i in range(8)]) * k @ R.T + t
        return S(lambda p: s.f((p - B) @ A.T) * k, c.min(0), c.max(0))

    def fat(s, r): return S(lambda p: s.f(p) - r, s.lo - r, s.hi + r)
    def flip(s): return S(lambda p: s.f(p * np.array([-1, 1, 1], F)), v3(-s.hi[0], *s.lo[1:]), v3(-s.lo[0], *s.hi[1:]))
    def bump(s, g, r=0.01): return S(lambda p: s.f(p) - g(p).astype(F), s.lo - r, s.hi + r)


def smin(a, b, k):
    if k <= 0: return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def join(*ss, k=0.0):
    def f(p):
        d = ss[0].f(p)
        for s in ss[1:]: d = smin(d, s.f(p), k)
        return d
    return S(f, np.min([s.lo for s in ss], 0) - k * .3, np.max([s.hi for s in ss], 0) + k * .3)


def cut(a, *bs, k=0.0):
    def f(p):
        d = a.f(p)
        for b in bs: d = -smin(-d, b.f(p), k)
        return d
    return S(f, a.lo, a.hi)


def both(a, b, *more, k=0.0):
    if more: b = both(b, *more, k=k)
    return S(lambda p: -smin(-a.f(p), -b.f(p), k), np.maximum(a.lo, b.lo), np.minimum(a.hi, b.hi))
def half(n, d):
    """Everything on the side away from n."""
    n = unit(n).astype(F); return S(lambda p: p @ n - F(d), [-9] * 3, [9] * 3)


# ---- shapes
def ball(r=1.0, x=0, y=0, z=0, s=(1, 1, 1)):
    c, R = np.array([x, y, z], F), np.array(s, F) * r
    def f(p):
        q = (p - c) / R; k = np.sqrt((q * q).sum(1)); g = np.sqrt(((q / R) ** 2).sum(1))
        return np.where(g < 1e-5, -R.min(), k * (k - 1) / np.maximum(g, 1e-6))
    return S(f, c - R, c + R)


def block(w, h, d, r=0.01, x=0, y=0, z=0):
    c, H = np.array([x, y, z], F), np.array([w / 2 - r, h / 2 - r, d / 2 - r], F)
    def f(p):
        q = np.abs(p - c) - H
        return np.sqrt((np.maximum(q, 0) ** 2).sum(1)) + np.minimum(q.max(1), 0) - r
    return S(f, c - H - r, c + H + r)


def can(ra, rb, h, r=0.005, y=0):
    """A cylinder or cone from y up to y + h, wider or narrower at the top."""
    def f(p):
        t = np.clip((p[:, 1] - y) / h, 0, 1); R = ra + (rb - ra) * t; q = np.sqrt(p[:, 0] ** 2 + p[:, 2] ** 2) - R + r; e = np.abs(p[:, 1] - y - h / 2) - h / 2 + r
        c = h / math.hypot(h, rb - ra); q = q * c
        return np.minimum(np.maximum(q, e), 0) + np.sqrt(np.maximum(q, 0) ** 2 + np.maximum(e, 0) ** 2) - r
    m = max(ra, rb); return S(f, [-m, y, -m], [m, y + h, m])


def lathe(pts, r=0.0):
    """A profile of (radius, height) points spun round, solid down the middle."""
    P = np.array(pts, F); A, B = P[:-1], P[1:]
    poly = np.vstack([[[0, P[0][1]]], P, [[0, P[-1][1]]]]).astype(F)
    def f(p):
        x, y = np.sqrt(p[:, 0] ** 2 + p[:, 2] ** 2), p[:, 1]; d = np.full(len(p), 9, F); inside = np.zeros(len(p), bool)
        for a, b in zip(poly[:-1], poly[1:]):
            e = b - a; w = np.stack([x - a[0], y - a[1]], 1); L = max(float(e @ e), 1e-12); t = np.clip((w @ e) / L, 0, 1); q = w - t[:, None] * e
            if not (a[0] == 0 and b[0] == 0): d = np.minimum(d, (q * q).sum(1))
        a, b = poly, np.roll(poly, -1, 0)
        for u, v in zip(a, b):
            if u[1] == v[1]: continue
            hit = (u[1] > y) != (v[1] > y); inside ^= hit & (x < (v[0] - u[0]) * (y - u[1]) / (v[1] - u[1]) + u[0])
        return np.where(inside, -1, 1) * np.sqrt(d) - r
    m = P[:, 0].max() + r; return S(f, [-m, P[:, 1].min() - r, -m], [m, P[:, 1].max() + r, m])


def ring(R, r, s=(1, 1, 1)):
    """Lying flat, round the y axis."""
    q = np.array(s, F)
    def f(p):
        p = p / q; return np.sqrt((np.sqrt(p[:, 0] ** 2 + p[:, 2] ** 2) - R) ** 2 + p[:, 1] ** 2) - r
    return S(f, [-(R + r) * s[0], -r * s[1], -(R + r) * s[2]], [(R + r) * s[0], r * s[1], (R + r) * s[2]])


def plate(outline, d, r=0.008):
    """A flat shape cut from a sheet, d thick, with rounded edges. Outline is (x, y) points."""
    P = np.array(outline, F)
    def f(p):
        x, y = p[:, 0], p[:, 1]; m = np.full(len(p), 9, F); inside = np.zeros(len(p), bool)
        for a, b in zip(P, np.roll(P, -1, 0)):
            e = b - a; w = np.stack([x - a[0], y - a[1]], 1); t = np.clip((w @ e) / max(float(e @ e), 1e-12), 0, 1); q = w - t[:, None] * e; m = np.minimum(m, (q * q).sum(1))
            if a[1] != b[1]: hit = (a[1] > y) != (b[1] > y); inside ^= hit & (x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0])
        a = np.where(inside, -1, 1) * np.sqrt(m) + r; b = np.abs(p[:, 2]) - d / 2 + r
        return np.minimum(np.maximum(a, b), 0) + np.sqrt(np.maximum(a, 0) ** 2 + np.maximum(b, 0) ** 2) - r
    return S(f, [*P.min(0), -d / 2], [*P.max(0), d / 2])


def curve(pts, n=14):
    """A smooth line through the points."""
    P = np.array(pts, float)
    if len(P) == 2: return P[0] + (P[1] - P[0]) * np.linspace(0, 1, 2)[:, None]
    Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []
    for i in range(len(P) - 1):
        a, b, c, d = Q[i:i + 4]; m = max(2, round(n / (len(P) - 1)))
        for t in np.arange(m) / m: out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.vstack([out, P[-1]])


@nb.njit(parallel=True, fastmath=True, cache=True)
def _tubes(P, A, B, ra, rb, ids, n, k):
    out = np.empty(len(P), np.float32)
    for i in nb.prange(len(P)):
        x, y, z = P[i]; d = 9.0; m = 9.0; cur = 0
        for j in range(len(A)):
            if ids[j] != cur:
                h = max(k - abs(d - m), 0) / k if k > 0 else 0.0; d = min(d, m) - h * h * k * .25; m = 9.0; cur = ids[j]
            bx, by, bz = B[j, 0] - A[j, 0], B[j, 1] - A[j, 1], B[j, 2] - A[j, 2]; px, py, pz = x - A[j, 0], y - A[j, 1], z - A[j, 2]
            t = (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz + 1e-12); t = min(1.0, max(0.0, t))
            e = math.sqrt((px - bx * t) ** 2 + (py - by * t) ** 2 + (pz - bz * t) ** 2) - (ra[j] + (rb[j] - ra[j]) * t)
            if e < m: m = e
        h = max(k - abs(d - m), 0) / k if k > 0 else 0.0; out[i] = min(d, m) - h * h * k * .25
    return out


def tubes(lines, k=0.0):
    """Many tapering tubes at once: [(points, radii), ...]. Each keeps its own crease unless k is large."""
    A, B, ra, rb, ids = [], [], [], [], []
    for i, (p, r) in enumerate(lines):
        p = np.asarray(p, float); r = np.interp(np.linspace(0, 1, len(p)), np.linspace(0, 1, len(np.atleast_1d(r))), np.atleast_1d(r))
        A += list(p[:-1]); B += list(p[1:]); ra += list(r[:-1]); rb += list(r[1:]); ids += [i] * (len(p) - 1)
    A, B, ra, rb, ids = np.array(A, F), np.array(B, F), np.array(ra, F), np.array(rb, F), np.array(ids, np.int32); m = max(ra.max(), rb.max()); al = np.vstack([A, B])
    return S(lambda p: _tubes(p.astype(F), A, B, ra, rb, ids, len(lines), float(k)), al.min(0) - m, al.max(0) + m)


def tube(pts, r, n=14): return tubes([(curve(pts, n), r)])


def lock(pts, r, n=12, strands=3, twist=1.2, spread=.5, seed=0):
    """A lock of hair: a few strands wound loosely round one curve, coming to one tip."""
    c = curve(pts, n * 2); m = len(c); t = np.gradient(c, axis=0); t /= np.linalg.norm(t, axis=1)[:, None] + 1e-9; u = np.cross(t, [0.13, 0.2, 1.0]); u /= np.linalg.norm(u, axis=1)[:, None] + 1e-9; w = np.cross(t, u)
    R = np.interp(np.linspace(0, 1, m), np.linspace(0, 1, len(r)), r); out = []
    for i in range(strands):
        a = i / strands * 2 * math.pi + seed + np.linspace(0, twist, m); out.append((c + (u * np.cos(a)[:, None] + w * np.sin(a)[:, None]) * (R * spread)[:, None], R * (1 - spread * .55)))
    return out


# ---- turning a shape into triangles
def field(s, lo, hi, h):
    n = np.ceil((hi - lo) / h).astype(int) + 1; q = 4; nc = np.ceil((n - 1) / q).astype(int) + 1
    ax = [lo[i] + np.arange(nc[i]) * h * q for i in range(3)]; g = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3).astype(F)
    c = np.concatenate([s.f(x) for x in np.array_split(g, max(1, len(g) // 400000))]).reshape(nc)
    from scipy.ndimage import zoom, minimum_filter
    near = np.abs(c) < h * q * 2.4; near = near | (minimum_filter(np.abs(c), 2) < h * q * 1.2)
    idx = [np.minimum(np.rint(np.arange(n[i]) / q).astype(int), nc[i] - 1) for i in range(3)]
    V = c[np.ix_(*idx)].copy(); M = near[np.ix_(*idx)]; I = np.argwhere(M); P = (lo + I * h).astype(F)
    V[M] = np.concatenate([s.f(x) for x in np.array_split(P, max(1, len(P) // 400000))]) if len(P) else 0
    return V


def grad(s, p, e=0.0016):
    g = np.stack([s.f(p + np.array(d, F) * e) - s.f(p - np.array(d, F) * e) for d in np.eye(3)], 1)
    return g / np.maximum(np.linalg.norm(g, axis=1), 1e-9)[:, None]


def split(p, f, L):
    """Halve every edge longer than L, so shading has points to land on. Neighbours share the new points, so nothing cracks."""
    for _ in range(4):
        e = np.sort(np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); u, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.ravel(); long = np.linalg.norm(p[u[:, 0]] - p[u[:, 1]], axis=1) > L
        if not long.any(): break
        ids = np.full(len(u), -1); ids[long] = len(p) + np.arange(long.sum()); p = np.vstack([p, (p[u[long, 0]] + p[u[long, 1]]) / 2]); m = ids[inv].reshape(3, -1).T; out = [f[(m < 0).all(1)]]
        for r in range(3):
            g, w = np.roll(f, -r, 1), np.roll(m, -r, 1); a, b, c = g.T; x, y, z = w.T
            k = (x >= 0) & (y < 0) & (z < 0); out += [np.stack([a, x, c], 1)[k], np.stack([x, b, c], 1)[k]]
            k = (x >= 0) & (y >= 0) & (z < 0); out += [np.stack([x, b, y], 1)[k], np.stack([a, x, y], 1)[k], np.stack([a, y, c], 1)[k]]
        k = (m >= 0).all(1); a, b, c = f[k].T; x, y, z = m[k].T; out += [np.stack(t, 1) for t in ((a, x, z), (x, b, y), (z, y, c), (x, y, z))]; f = np.vstack(out)
    return p, f


def mesh(s, h, tris, L):
    """Fine skin first, then thinned to `tris`, then laid back on the true surface."""
    pad = h * 3; V = field(s, s.lo - pad, s.hi + pad, h)
    if V.min() >= 0: return None
    p, f, _, _ = marching_cubes(V, 0, spacing=(h,) * 3, gradient_direction='ascent'); p = (p + s.lo - pad).astype(F)
    if len(f) > tris: p, f = fast_simplification.simplify(p, f.astype(np.int32), target_count=int(tris), agg=3)
    p, f = split(p, f, L); p = p.astype(F)
    for _ in range(2): p = p - grad(s, p) * np.clip(s.f(p), -h, h)[:, None]
    n = grad(s, p); a, b, c = p[f[:, 0]], p[f[:, 1]], p[f[:, 2]]
    if (np.cross(b - a, c - a) * n[f[:, 0]]).sum() < 0: f = f[:, ::-1]
    return p, f, n


class Figure:
    def __init__(s, name): s.name, s.parts = name, []

    def add(s, shape, color, mat='vinyl', h=.005, hi=6000, lo=400, paint=None, uv=None, frame=None):
        """`color` is 0xrrggbb. `paint(p, n)` gives a multiplier or colour per point. `uv(p, n)` maps a texture. `frame` is (rotation, place) or (rotation, place, size)."""
        s.parts.append(dict(s=shape, c=color, m=mat, h=h, hi=hi, lo=lo, paint=paint, uv=uv, frame=frame)); return s


lin = lambda h: np.array([((h >> k & 255) / 255) ** 2.2 for k in (16, 8, 0)])


def bake(fig, level):
    """Mesh every part, then find the light in the corners of the whole thing."""
    out = []
    for q in fig.parts:
        m = mesh(q['s'], q['h'] * (1 if level == 'hi' else 1.8), q[level], .032 if level == 'hi' else .075)
        if m is None:
            if level == 'hi': print(f"{fig.name}: a part (#{q['c']:06x}, {q['m']}) is empty or too thin to cast")
            continue
        p, f, n = m; c = np.tile(lin(q['c']), (len(p), 1))
        if q['paint']: c = np.clip(q['paint'](p, n, c), 0, 1)
        t = q['uv'](p, n) if q['uv'] else None
        if q['frame']: R, o, k = (*q['frame'], 1)[:3]; p, n = p @ R.T.astype(F) * F(k) + np.array(o, F), n @ R.T.astype(F)
        if t is not None:
            # A pattern that goes all the way round needs a seam where it meets itself.
            u = t[f][:, :, 0]; bad = u.max(1) - u.min(1) > .5; low = np.unique(f[bad][u[bad] < .5]); new = {a: len(p) + i for i, a in enumerate(low)}
            if len(low): fb = f[bad]; f = f.copy(); f[bad] = np.array([[new[a] if t[a, 0] < .5 else a for a in r] for r in fb]); p, n, c, t = np.vstack([p, p[low]]), np.vstack([n, n[low]]), np.vstack([c, c[low]]), np.vstack([t, t[low] + [1, 0]])
        out.append(dict(p=p.astype(F), n=n.astype(F), f=f, c=c, m=q['m'], uv=t))
    shapes = [q['s'] if not q['frame'] else q['s'].at(*q['frame'][1], r=q['frame'][0], k=(*q['frame'], 1)[2]) for q in fig.parts]
    lo, hi = np.min([a.lo for a in shapes], 0) - .1, np.max([a.hi for a in shapes], 0) + .1; h = max(hi - lo) / 90
    n = np.ceil((hi - lo) / h).astype(int) + 1; g = np.stack(np.meshgrid(*[lo[i] + np.arange(n[i]) * h for i in range(3)], indexing='ij'), -1).reshape(-1, 3).astype(F)
    D = np.full(len(g), 9, F)
    for a in shapes: D = np.minimum(D, np.concatenate([a.f(x) for x in np.array_split(g, 4)]))
    D = np.minimum(D, g[:, 1] + .004).reshape(n)
    from scipy.ndimage import map_coordinates
    rng = np.random.default_rng(4); dirs = rng.normal(size=(40, 3)); dirs /= np.linalg.norm(dirs, axis=1)[:, None]
    for o in out:
        acc, w = np.zeros(len(o['p'])), np.zeros(len(o['p']))
        for d in dirs:
            c = o['n'] @ d; s = np.sign(c); dd = d[None] * s[:, None]; c = np.abs(c); vis = np.ones(len(c))
            for t in (.02, .045, .085, .15, .24):
                q = o['p'] + o['n'] * .008 + dd * t; e = map_coordinates(D, ((q - lo) / h).T, order=1, mode='nearest'); vis = np.minimum(vis, np.clip(.25 + 2.4 * e / t, 0, 1))
            acc += vis * c; w += c
        o['ao'] = np.clip(acc / w, 0, 1) ** 1.15
    return out


def glb(path, parts):
    """One mesh per material. Colour is painted per point, with the corner shading in its alpha."""
    by = {}
    for o in parts: by.setdefault(o['m'], []).append(o)
    buf, views, acc, prims, mats = b'', [], [], [], []
    def put(a, ct, ty, target, norm=False, mm=False):
        nonlocal buf
        raw = a.tobytes(); buf += b'\0' * (-len(buf) % 4); views.append(dict(buffer=0, byteOffset=len(buf), byteLength=len(raw), target=target)); buf += raw
        d = dict(bufferView=len(views) - 1, componentType=ct, count=len(a) if ty != 'SCALAR' else a.size, type=ty)
        if norm: d['normalized'] = True
        if mm: d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
        acc.append(d); return len(acc) - 1
    for m, os in by.items():
        P, N = np.vstack([o['p'] for o in os]), np.vstack([o['n'] for o in os]); C = np.vstack([np.column_stack([o['c'], o['ao']]) for o in os]); b, I = 0, []
        for o in os: I.append(o['f'].astype(np.uint32) + b); b += len(o['p'])
        at = dict(POSITION=put(P.astype(F), 5126, 'VEC3', 34962, mm=True), NORMAL=put(N.astype(F), 5126, 'VEC3', 34962), COLOR_0=put(np.rint(C * 65535).astype(np.uint16), 5123, 'VEC4', 34962, True))
        if any(o['uv'] is not None for o in os): at['TEXCOORD_0'] = put(np.vstack([o['uv'] if o['uv'] is not None else np.zeros((len(o['p']), 2)) for o in os]).astype(F), 5126, 'VEC2', 34962)
        prims.append(dict(name=m, primitives=[dict(attributes=at, indices=put(np.vstack(I).ravel(), 5125, 'SCALAR', 34963), material=len(mats))])); mats.append(dict(name=m))
    doc = dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=list(range(len(prims))))], nodes=[dict(mesh=i, name=q['name']) for i, q in enumerate(prims)], meshes=prims, materials=mats, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(buf))])
    j = json.dumps(doc).encode(); j += b' ' * (-len(j) % 4); buf += b'\0' * (-len(buf) % 4)
    with open(path, 'wb') as o: o.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(buf)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(buf), b'BIN\0') + buf)
