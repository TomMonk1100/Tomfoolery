"""
The Jalapeños: four girls in a van, first on stage and then on their day off.

Tall and long legged, about five heads high, with small faces, big shoes and
clothes a size too large. They are Tom's site's own characters: collectible band
figures in general are the inspiration, nobody's in particular.

A girl stands 1 unit tall. Her clothes are modelled as if she stood straight, in
`g.up`, a frame that bends and leans with her. Her head is modelled at about twice
its size, in `g.hd`. Arms and legs are laid from joint to joint in the open.
"""
from parts import *

HAIR = v3(0, .03, -.012); HR = v3(.212, .194, .204); HK = .43


# ------------------------------------------------------------------ frames and joints
class Frame:
    """Turned, moved and sized. Call it with a point."""
    def __init__(s, r=(0, 0, 0), o=(0, 0, 0), k=1.0): s.R = r if isinstance(r, np.ndarray) else rot(*r); s.o = v3(*o); s.k = k
    def __call__(s, *p): return s.R @ v3(*p) * s.k + s.o
    def way(s, *d): return s.R @ v3(*d)
    def then(s, r=(0, 0, 0), o=(0, 0, 0), k=1.0): b = Frame(r, o, k); return Frame(s.R @ b.R, s(*b.o), s.k * b.k)
    @property
    def t(s): return (s.R, s.o, s.k)


def bend(a, b, la, lb, pole):
    """Where the elbow goes, for a limb from a to b."""
    a, b = v3(*a), v3(*b); d = b - a; L = min(np.linalg.norm(d), (la + lb) * .999); u = unit(d); x = (la * la - lb * lb + L * L) / (2 * L); q = v3(*pole); q = unit(q - u * (q @ u)); return a + u * x + q * math.sqrt(max(la * la - x * x, 0)), a + u * L


class Girl:
    def __init__(g, name, skin, hips=(0, .5, 0), lean=(0, 0, 0), look=(0, 0, 0), hands=None, feet=None, elbows=None, knees=None, neck=(0, 0, 0)):
        """`hips` is where she stands, `lean` how she bends from there, `look` which way her head is turned. Hands and feet are where they end up; hers left first."""
        g.f = Figure(name); g.skin = skin; g.hips = Frame((lean[0] * .25, lean[1] * .4, lean[2] * -.35), hips); g.up = Frame(rot(*lean), hips).then(o=(0, -.5, 0)); g.hd = Frame(rot(*look), g.up(.0 + neck[0], .85 + neck[1], .01 + neck[2]), HK)
        g.arms, g.legs = [], []
        for i, q in enumerate(sides):
            s = g.up(q * .064, .706, 0); e, w = bend(s, hands[i], .122, .115, (elbows or [(q, -.5, -.6) for q in sides])[i]); g.arms.append((s, e, w)); a = g.hips(q * .036, -.012, .0); k, n = bend(a, feet[i][0], .222, .222, (knees or [(q * .12, 0, 1) for q in sides])[i]); g.legs.append((a, k, n))
        g.feet = feet

    def add(g, *a, **k): g.f.add(*a, **k)

    # ---- the girl herself
    def head(g, ears=True):
        s = join(ball(1, 0, .03, -.016, (.203, .186, .196)), ball(1, 0, -.045, .05, (.158, .118, .138)), k=.09); s = join(s, *[ball(1, q * .088, -.068, .088, (.07, .062, .07)) for q in sides], ball(1, 0, -.15, .115, (.042, .034, .042)), k=.075)
        s = join(s, ball(1, 0, -.058, .195, (.0125, .011, .016)), k=.03); f = g.f
        if ears: s = join(s, *[cut(ball(.05, q * .205, -.028, -.005, (.45, 1, .75)), ball(.033, q * .226, -.028, .012, (.45, 1, .75)), k=.012) for q in sides], k=.02)
        uv = lambda p, n: np.where((n[:, 2] > .05)[:, None], np.column_stack([.5 + p[:, 0] / .5, .5 + (p[:, 1] + .02) / .46]), .002); g.face = s
        f.add(s, 0xffffff, 'face', h=.0055, hi=9000, lo=900, uv=uv, frame=g.hd.t, paint=blush([(q * .212, -.03, .02, .035) for q in sides], 0xe8707a, .4)); a, b = g.up(0, .70, -.004), g.hd(0, -.05, -.02)
        f.add(tubes([(np.array([a, a + (b - a) * .45, b]), [.027, .0205, .021])]), g.skin, 'skin', h=.004, hi=900, lo=60)

    def body(g, low=.4, high=.72):
        """Skin, for wherever the clothes stop."""
        s = join(ball(1, 0, .505, 0, (.064, .05, .05)), tubes([(np.array([(0, .53, 0), (0, .585, .002), (0, .66, 0)]), [.048, .041, .042])]), tubes([(np.array([(-.052, .703, -.002), (.052, .703, -.002)]), [.021, .021])]), k=.03)
        s = both(s, S(lambda p: np.maximum(low - p[:, 1], p[:, 1] - high), [-1, low, -1], [1, high, 1])); g.f.add(s, g.skin, 'skin', h=.0042, hi=4000, lo=240, frame=g.up.t); return s

    def bare(g, i, arm=True, r=None, a=0.0, b=1.0):
        c = curve(g.arms[i] if arm else g.legs[i], 16); n = len(c) - 1; c = c[round(a * n):round(b * n) + 1]; r = r or ([.0225, .02, .0165] if arm else [.042, .037, .028, .031, .021]); R = np.interp(np.linspace(a, b, 9), np.linspace(0, 1, len(r)), r)
        s = tubes([(c, list(R))])
        if not arm: k = g.legs[i][1]; s = join(s, ball(.026, *(k + v3(0, 0, .005))), k=.03)
        g.f.add(s, g.skin, 'skin', h=.0038, hi=2400, lo=170, paint=None if arm else blush([(*(g.legs[i][1] + v3(0, 0, .035)), .028)], 0xe8707a, .32))

    def hand(g, i, d, up, curl=.6, r=.82, off=.004): w = g.arms[i][2]; hand(w + unit(d) * off, d, up, g.skin, g.f, curl, r, -1 if i == 0 else 1)

    # ---- clothes
    def shell(g, r=((.44, .1), (.58, .088), (.7, .07)), low=.44, thick=.007, flat=1.22, neck=.034, front=None, shoulders=.024, wide=.066, rump_=None):
        """Something cut from cloth that hangs from the shoulders, hollow, open at the bottom."""
        b = tubes([(np.array([(0, y, 0) for y, _ in r]), [q for _, q in r])]); b = S(lambda p, h=b: h.f(p * np.array([1, 1, flat], F)) * .9, b.lo, b.hi); b = join(b, tubes([(np.array([(-wide, .7, -.002), (wide, .7, -.002)]), [shoulders, shoulders])]), k=.045)
        if rump_: b = b.bump(rump_, .008)
        g.last = b; s = cut(b, b.fat(-thick), k=.003); s = cut(s, S(lambda p: p[:, 1] - low, [-1, -1, -1], [1, low, 1]), k=.003)
        # The hollow must not show through the top, so it is only hollow below the ribs.
        s = join(s, both(b, S(lambda p: low + .05 - p[:, 1], [-1, low, -1], [1, 1, 1])))
        if neck: s = cut(s, ball(1, 0, .752, .012, (neck, .042, neck)), k=.006)
        if front: s = cut(s, front, k=.004)
        return s

    def sleeve(g, i, color, mat, r=(.034, .034, .03), a=0.0, b=1.0, uv=None, rump_=None, cuff=None, flare=0, hi=3400, lo=230):
        """Cut square at the end, with the arm going in."""
        c = curve(g.arms[i], 20); n = len(c) - 1; c = c[round(a * n):round(b * n) + 1]; d = unit(c[-1] - c[-2]); e = c[-1]; cc = np.vstack([c, e + d * .02]); R = np.interp(np.linspace(0, 1, len(cc)), np.linspace(0, 1, len(r)), r); s = tubes([(cc, list(R))]); s0 = g.arms[i]
        s = s.bump(rumple(s0[0], s0[1], .0028, 90, .9, .35, i) if rump_ is None else rump_, .007); s = cut(s, S(lambda p: -((p - e.astype(F)) @ d.astype(F)), [-9] * 3, [9] * 3), k=.003); s = cut(s, tubes([(np.array([e - d * .022, e + d * .03]), [r[-1] - .007] * 2)]), k=.003); g.f.add(s, color, mat, h=.0036, hi=hi, lo=lo, uv=uv(c) if uv else None)
        if cuff: g.f.add(slab(e - d * .008, e + d * .02, r[-1] + .003, r[-1] - .003).bump(ribs(e, d, 22, .0013), .002), cuff, 'cloth', h=.0026, hi=5200, lo=90)
        return e, d

    def trousers(g, color, mat='cloth', r=(.058, .054, .06, .066), hem=.02, top=.545, uv=None, amp=.005, waist=.062, hi=9000, lo=560, end=None, stack=1.0):
        """Baggy, with the cloth piling up where it meets the shoe."""
        ps = []
        for i, q in enumerate(sides):
            a, k, n = g.legs[i]; d = unit(n - k); e = n + d * hem if end is None else a + (k - a) * end; c = curve([a, k, e] if end is None else [a, (a + e) / 2, e], 18); d = d if end is None else unit(k - a); cc = np.vstack([c, e + d * .03]); R = np.interp(np.linspace(0, 1, len(cc)), np.linspace(0, 1, len(r)), r); s = tubes([(cc, list(R))]).bump(lambda p, a=a, k=k, e=e, i=i: rumple(a, k, amp * .7, 70, 1.0, .3, i)(p) + rumple(k, e, amp * stack, 95, .72, .26, i + 2)(p) + rumple(k, e, amp * .8, 60, .1, .25, i + 5)(p), .012)
            s = cut(s, S(lambda p, e=e, d=d: -((p - e.astype(F)) @ d.astype(F)), [-9] * 3, [9] * 3), k=.004); ps.append(cut(s, tubes([(np.array([e - d * .03, e + d * .05]), [r[-1] - .016] * 2)]), k=.006))
        H = g.hips; pel = ball(1, 0, -.004, 0, (waist + .008, .058, waist * .84)).at(*H.o, H.R); w = tubes([(np.array([(0, .505, 0), (0, top, 0)]), [waist, waist - .008])]); w = S(lambda p, h=w: h.f(p * np.array([1, 1, 1.2], F)) * .9, w.lo, w.hi).at(*g.up.o, g.up.R); s = join(*ps, k=.012); s = join(s, pel, w, k=.03); top_ = S(lambda p: top - ((p - g.up.o.astype(F)) @ g.up.R.astype(F))[:, 1], [-9] * 3, [9] * 3); s = cut(s, top_, k=.003)
        g.f.add(s, color, mat, h=.004, hi=hi, lo=lo, uv=uv)

    def belt(g, y, r, color, w=.011, studs=0, buckle=None, flat=1.2):
        g.f.add(ring(r, w * .55, (1, 1.7, 1 / flat)).at(0, y), color, 'leather', h=.0032, hi=1700, lo=100, frame=g.up.t)
        if studs: g.f.add(tubes([(np.array([(math.sin(a) * (r + w * .4), y, math.cos(a) * (r + w * .4) / flat), (math.sin(a) * (r + w * .85), y, math.cos(a) * (r + w * .85) / flat)]), [.0042, .0022]) for a in np.linspace(0, 2 * pi, studs, endpoint=False)]), SILVER, 'metal', h=.002, hi=2200, lo=150, frame=g.up.t)
        if buckle: g.f.add(cut(block(.03, .024, .008, .003), block(.018, .013, .03, .002)).at(0, y, (r + w * .55) / flat), buckle, 'metal', h=.0022, hi=700, lo=50, frame=g.up.t)

    def shoes(g, upper, sole, lace, tall=.1, plat=.034, mat='leather', toe=None, trim=WHITE, k=.86, lace_mat='cloth', stripe=None):
        """Big ones. `tall` is where the ankle stops."""
        for i, q in enumerate(sides):
            _, yaw, pitch = g.feet[i]; n = g.legs[i][2]; R = rot(pitch, yaw, 0); o = n - R @ v3(0, .066, 0); fr = (R, o, k); y = plat; f = g.f
            s = join(can(.046, .05, tall - y - .02, .012, y + .02), ball(1, 0, y + .026, .03, (.052, .046, .083)), k=.03); s = cut(s, half((0, 1, 0), y - .002), can(.039, .043, .1, .004, tall - .02), k=.004); s = both(s, S(lambda p, y=y: y - p[:, 1], [-1, y, -1], [1, 1, 1])); s = s.bump(lambda p: -.0016 * np.exp(-((p[:, 2] - .066) / .004) ** 2) - .0014 * np.exp(-((p[:, 1] - tall + .016) / .003) ** 2), .003); f.add(s, upper, mat, h=.004, hi=4200, lo=240, frame=fr)
            out = [(math.cos(a) * (.058 + .004 * math.sin(a)), math.sin(a) * (.093 if math.sin(a) > 0 else .064)) for a in np.linspace(0, 2 * pi, 44, endpoint=False)]; so = plate(out, plat, .009).at(0, plat / 2, .022, (90, 0, 0)); so = cut(so, *[block(.2, .012, .012, .002, 0, 0, z) for z in (-.026, .004, .034, .064, .092)], k=.003); f.add(so, sole, 'rubber', h=.0038, hi=3600, lo=150, frame=fr)
            f.add(tubes([(np.array([(x * .985, y - .004, .022 + z * .985) for x, z in out + out[:1]]), [.0045])]), trim, 'rubber', h=.003, hi=1300, lo=80, frame=fr)
            if toe is not None: f.add(both(ball(1, 0, y + .026, .03, (.0545, .0485, .0855)), S(lambda p, y=y: np.maximum(.066 - p[:, 2], y - p[:, 1]), [-1, y, .06], [1, 1, 1])), toe, 'rubber', h=.0035, hi=1100, lo=80, frame=fr)
            if stripe is not None: f.add(both(S(lambda p, s=s: s.f(p) - .0016, s.lo, s.hi), S(lambda p, y=y: np.abs(np.abs(p[:, 2] + .5 * (p[:, 1] - y) - .022) - .011) - .0052, [-1, y + .006, -.05], [1, y + .05, .08]), S(lambda p: .03 - np.abs(p[:, 0]), [-1, -1, -1], [1, 1, 1])), stripe, 'vinyl', h=.0026, hi=900, lo=50, frame=fr)
            if lace is not None:
                ls = []; m = 3 if tall < .12 else 5
                for j in range(m):
                    yy = y + .05 + j * .019; z = float(np.linspace(.0, .13, 260)[np.argmin(np.abs(s.f(np.column_stack([np.zeros(260), np.full(260, yy + .006), np.linspace(.0, .13, 260)]).astype(F))))])
                    for w in sides: ls.append((np.array([(w * .017, yy, z - .003), (0, yy + .006, z + .002), (-w * .017, yy + .013, z - .006)]), [.0033]))
                top = v3(0, y + .056 + m * .019, z + .001)
                for w in sides: ls += [(curve([top, top + v3(w * .022, .012, .008), top + v3(w * .029, -.004, .009), top], 10), [.0032]), (curve([top, top + v3(w * .012, -.02, .012), top + v3(w * .016, -.036, .014)], 6), [.003])]
                f.add(tubes(ls), lace, lace_mat, h=.0026, hi=2600, lo=110, frame=fr)

    def sock(g, i, color, a=.55, b=1.0, r=(.033, .03, .03), mat='cloth', uv=None, band_=None, amp=.0022, n=130, hi=2600, lo=170):
        """On the shin, from a to b of the way down from the knee."""
        _, k, e = g.legs[i]; A, B = k + (e - k) * a, k + (e - k) * b; c = np.linspace(A, B, 8); s = tubes([(c, list(np.interp(np.linspace(0, 1, 8), np.linspace(0, 1, len(r)), r)))]).bump(rumple(A, B, amp, n, .8, .5, i), .007); d = unit(B - A); s = cut(s, S(lambda p: (p - A.astype(F)) @ d.astype(F), [-9] * 3, [9] * 3), k=.004); g.f.add(s, color, mat, h=.0036, hi=hi, lo=lo, uv=uv and uv(c))
        if band_: g.f.add(slab(A - d * .008, A + d * .018, r[0] + .003, r[0] + .003).bump(ribs(A, d, 22, .0013), .002), band_, 'cloth', h=.0026, hi=4200, lo=90)

    def print_(g, on, shape, at, color, mat='vinyl', d=.0014, hi=1200, lo=60):
        """Ink on cloth: whatever part of the shape lies over `on`. The shape is drawn flat, facing front."""
        x, y = at; g.f.add(both(on.fat(d), S(lambda p: np.maximum(shape(p[:, 0] - x, p[:, 1] - y), .02 - p[:, 2]), [x - .07, y - .07, .02], [x + .07, y + .07, .2])), color, mat, h=.0021, hi=hi, lo=lo, frame=g.up.t)


def slab(a, b, ra, rb, r=.005):
    """A short fat cylinder from a to b."""
    a, b = v3(*a), v3(*b); return can(ra, rb, float(np.linalg.norm(b - a)), r).at(*a, align(b - a))


def ribs(o, d, n=30, a=.0012):
    """Knitted up and down."""
    o, d = v3(*o), unit(d); x = unit(np.cross(d, [.2, .1, 1.0])); y = np.cross(d, x); o, x, y = o.astype(F), x.astype(F), y.astype(F); 
    def g(p): u, v = (p - o) @ x, (p - o) @ y; return a * np.sin(np.arctan2(u, v) * n) * np.minimum(1, (u * u + v * v) * 2200)
    return g


def rumple(a, b, amp=.003, n=80, at=.9, wide=.3, seed=0):
    """Creases that run round a sleeve or a leg, thickest at one spot along it, and never quite level."""
    a, b = v3(*a), v3(*b); L = np.linalg.norm(b - a); d = (b - a) / L; x = unit(np.cross(d, [.2, .1, 1.0])); y = np.cross(d, x); a, d, x, y = (q.astype(F) for q in (a, d, x, y)); s = seed * 1.7
    def g(p):
        q = p - a; t = q @ d; u, v = q @ x, q @ y; r = np.sqrt(u * u + v * v) + 1e-5; u, v = u / r, v / r; w = np.exp(-((t / L - at) / wide) ** 2); f = t * n + 1.9 * np.sin(1.3 * u + 2 * v + s) + 1.2 * (u * v * 2 + math.sin(s)) + .8 * np.sin(3 * u - v + s * 2); return amp * w * (np.sin(f) * .75 + .35 * np.sin(f * .53 + 2 * u + s)) * np.minimum(1, r / .02)
    return g


# ------------------------------------------------------------------ hair
def on(az, el, k=1.04, c=HAIR):
    """A point on the skull: degrees round from the front, degrees up, and how far off the scalp."""
    a, e = math.radians(az), math.radians(el); return v3(math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e)) * (HR + .012) * k + c
def sweep(a, b, k=1.05, n=5, lift=.03):
    """A line across the scalp from a to b, each (round, up)."""
    A, B = (unit((on(*q) - HAIR) / HR) for q in (a, b)); w = math.acos(np.clip(A @ B, -1, 1)); out = []
    for t in np.linspace(0, 1, n): d = (math.sin((1 - t) * w) * A + math.sin(t * w) * B) / max(math.sin(w), 1e-6); out.append(d * (HR + .012) * (k + lift * math.sin(pi * t)) + HAIR)
    return out
def scalp(low=-.03, face=1.0, off=.016):
    """The hair under the hair: a snug shell with the face left open."""
    s = ball(1, *HAIR, HR + off); return cut(s, ball(1, 0, -.075, .19, (.185 * face, .19, .16)), half((0, 1, -1), low), k=.02)
def tuft(pts, r, n=12, seed=0): return lock(pts, r, n, strands=3, twist=.7, spread=.42, seed=seed)


def stem(g, at, k=1.0, lean=.05):
    """As on any good jalapeño."""
    a = v3(*at); g.f.add(join(tubes([(curve([a - v3(0, .012, 0), a + v3(0, .035 * k, 0), a + v3(lean * .5, .07 * k, .004), a + v3(lean, .092 * k, .01)], 10), [.018 * k, .0125 * k, .0105 * k, .0135 * k])]), ball(1, *a, (.05 * k, .013 * k, .05 * k)).bump(lambda p: .004 * np.cos(np.arctan2(p[:, 0] - a[0], p[:, 2] - a[2]) * 5), .005), k=.02), 0x5a8f45, 'vinyl', h=.0045, hi=1500, lo=120, frame=g.hd.t, paint=lambda p, n, c: c * (.8 + .4 * sm(a[1], a[1] + .08 * k, p[:, 1]))[:, None])


def dye(g, L, color, tip, y=(.16, -.1), cap=(-.03, 1.0), k=.007, h=.0056, hi=26000, lo=1900):
    g.f.add(join(scalp(*cap), tubes(L, k=k), k=.006), color, 'hair', h=h, hi=hi, lo=lo, frame=g.hd.t, paint=strands(color, tip, y))


# ------------------------------------------------------------------ things to play
def guitar(g, fr, body, shape='guitar', guard=WHITE, neck_c=0xd9a066, reach=.3, strap=0x2b2730, over=None):
    """Built lying along x, neck to the right."""
    if shape == 'guitar': o = [(-.17, .0), (-.165, .05), (-.13, .078), (-.085, .066), (-.05, .052), (-.01, .062), (.045, .088), (.07, .078), (.05, .045), (.05, .02), (.05, -.02), (.06, -.05), (.085, -.075), (.06, -.092), (.01, -.07), (-.045, -.056), (-.09, -.078), (-.14, -.08), (-.167, -.05)]
    else: o = [(-.18, .02), (-.17, .065), (-.12, .085), (-.05, .06), (.0, .07), (.075, .115), (.105, .108), (.07, .05), (.055, .02), (.055, -.02), (.075, -.06), (.055, -.078), (-.01, -.06), (-.07, -.085), (-.14, -.105), (-.175, -.07), (-.185, -.02)]
    f, t, z, L = g.f, fr.t, .017, reach; f.add(plate(curve(o + [o[0]], 80)[:-1], .036, .012), body, 'gloss', h=.0034, hi=4200, lo=260, frame=t); f.add(plate([(-.06, -.012), (-.05, -.05), (0, -.052), (.045, -.045), (.05, .03), (.03, .045), (.0, .03), (-.03, .012)], .004, .0015).at(0, 0, z + .001), guard, 'vinyl', h=.0022, hi=900, lo=60, frame=t)
    f.add(block(L + .06, .026, .018, .006, .04 + (L + .06) / 2 - .02, 0, z + .001), neck_c, 'wood', h=.003, hi=900, lo=60, frame=t); f.add(block(L + .04, .025, .006, .002, .05 + (L + .04) / 2 - .02, 0, z + .0115), 0x4a2c22, 'wood', h=.0026, hi=700, lo=40, frame=t); hx = .04 + L + .035
    f.add(plate(curve([(hx, -.014), (hx + .02, -.022), (hx + .08, -.012), (hx + .092, .012), (hx + .07, .03), (hx + .02, .026), (hx, .014), (hx, -.014)], 40)[:-1], .014, .004).at(0, 0, z - .002), body if shape != 'guitar' else neck_c, 'gloss', h=.003, hi=1000, lo=70, frame=t)
    pegs = [tubes([(np.array([(hx + .018 + i * .016, .02, z - .002), (hx + .018 + i * .016, .043, z - .002)]), [.004, .004]), (np.array([(hx + .018 + i * .016, .044, z - .002), (hx + .018 + i * .016, .048, z - .002)]), [.0072, .0072])]) for i in range(4)]
    frets = [tubes([(np.array([(x, -.012, z + .0145), (x, .012, z + .0145)]), [.0011, .0011])]) for x in [.07 + L * (1 - .87 ** i) * 1.25 for i in range(9)]]; strings = tubes([(np.array([(-.075, -.0085 + i * .0057, z + .017), (hx + .02 + i * .014, -.007 + i * .006, z + .014)]), [.0012]) for i in range(4)])
    f.add(join(*pegs, *frets, strings, block(.022, .04, .012, .003, -.078, 0, z + .008), *[can(.0085, .0075, .011, .002).at(-.1 + i * .02, -.045 - i * .004, z, (90, 0, 0)) for i in range(3)]), SILVER, 'metal', h=.0021, hi=6000, lo=240, frame=t); f.add(join(*[block(.018, .036, .008, .004, x, 0, z + .007) for x in (-.04, .015)]), INK, 'vinyl', h=.0024, hi=700, lo=50, frame=t)
    if over: P = curve([fr(-.17, 0, 0), *over, fr(.06, .075, 0)], 30); T = np.gradient(P, axis=0); f.add(tubes([(P, [.0085])]), strap, 'leather', h=.0034, hi=1800, lo=140)


def mic(g, base, top, aim):
    """A stand on the floor, and a microphone on it pointing at whoever is singing."""
    f, o, t = g.f, v3(*base), v3(*top); f.add(lathe([(.062, 0), (.062, .007), (.026, .016), (.009, .022)], .002).at(*o), 0x2b2730, 'metal', h=.0036, hi=1200, lo=120); u = unit(t - o); f.add(tubes([(np.array([o + v3(0, .015, 0), t]), [.0055, .0048]), (np.array([o + u * .3, o + u * .335]), [.0082, .0082])]), SILVER, 'metal', h=.0026, hi=1200, lo=90)
    d = unit(v3(*aim) - t); a = t - d * .012; b = t + d * .052; f.add(tubes([(np.array([a, b]), [.0088, .0125])]), INK, 'vinyl', h=.0026, hi=900, lo=80); c = b + d * .014; f.add(ball(.0205, *c).bump(lambda p: .001 * np.sin(p[:, 0] * 1100) * np.sin(p[:, 1] * 1100) * np.sin(p[:, 2] * 1100), .002), SILVER, 'metal', h=.002, hi=3400, lo=140); f.add(ring(.0208, .0028).at(*(b + d * .008), align(d)), BRASS, 'metal', h=.002, hi=700, lo=50)
    f.add(tubes([(curve([a, a - d * .015 + v3(.008, -.02, 0), o + v3(.03, .4, .012), o + v3(-.018, .26, .012), o + v3(.028, .12, .0), o + v3(.07, .008, .05), o + v3(.12, .006, .02)], 44), [.0036])]), INK, 'rubber', h=.0026, hi=2000, lo=120)


# ------------------------------------------------------------------ who has what hair
PINK, GREEN, RED, ORANGE = 0xe8659a, 0x4f9a57, 0xc83c2a, 0xe88a3a
def fringe(L, rows=4, wide=14.5, low=8, part=4, seed=0):
    for q in sides:
        for i in range(rows): L += tuft([on(q * part, 74, 1.06), on(q * (part + 12 + i * 9), 52, 1.12), on(q * (part + 11 + i * wide), 29, 1.12), on(q * (part + 8 + i * (wide + 2)), low - i * 3 + (i == 1) * 5, 1.09)], [.032, .04, .031, .003], 12, seed + i * 2)


def bunches(g, color=PINK, tip=0xf2a0bf, long=1.0, out=1.0, n=5):
    """Two high bunches, all bounce, with a stem between them."""
    L = []
    for q in sides:
        for i in range(6): L += tuft(sweep((0 if i < 4 else 180, 44 + i * 25 if i < 4 else 70 - (i - 4) * 32), (q * 98, 32 + (i - 3) * 3), 1.03), [.04, .052, .034], 9, i)
        for i in range(4): L += tuft(sweep((180, 58 - i * 27), (q * 100, 28 - i * 2), 1.03), [.04, .052, .034], 9, i)
        L += tuft([on(q * 62, 54, 1.05), on(q * 74, 20, 1.1), on(q * 70, -12, 1.12), on(q * 60, -40, 1.12), on(q * 66, -62, 1.3)], [.032, .038, .03, .02, .003], 14, 1)
    fringe(L); dye(g, L, color, tip)
    for q in sides:
        T, o = [], v3(q * .212, .16, -.03)
        for i in range(n):
            a = i / n * 2 * pi + q; d = v3(math.cos(a) * .05, math.sin(a) * .03, math.sin(a) * .055); l = long * (1 + .14 * math.sin(i * 2.6)); T += tuft([o, o + v3(q * .085 * out, .055, 0) + d, o + v3(q * .15 * out, -.06, 0) + d * 1.35, o + v3(q * .14 * out, -.24 * l, .01) + d * 1.25, o + v3(q * .11 * out, -.38 * l, .03) + d * 1.0, o + v3(q * (.17 * out + .05 * math.cos(a)), -.5 * l, .05) + d * 1.1], [.022, .048, .056, .05, .032, .003], 18, i)
        g.f.add(tubes(T, k=.009), color, 'hair', h=.0056, hi=13000, lo=850, frame=g.hd.t, paint=strands(color, tip, (.1, -.32 * long))); g.f.add(ring(.034, .0135).at(q * .222, .165, -.03, (0, 0, q * -58)).bump(lambda p: .0025 * np.sin(np.arctan2(p[:, 1] - .165, p[:, 2] + .03) * 16), .003), INK, 'cloth', h=.0042, hi=1300, lo=80, frame=g.hd.t)
    stem(g, (0, .238, -.02), .95)


def bob(g, color=GREEN, tip=0x9cc46a, band_=None):
    """Chin length, cut at home, with the ends going wherever they like."""
    L = []; rng = np.random.default_rng(5)
    for i in range(11):
        a = 60 + i * 24; s = 1 if a < 180 else -1; back = abs(a - 180) < 60; r = rng.random(3); el = -52 - r[0] * 12; w = (r[1] - .3) * 12 * s
        L += tuft([on(a * .96 + 7, 72, 1.04), on(a, 36, 1.085), on(a + w * .5, -2, 1.12), on(a + w, -32, 1.13 if not back else 1.07), on(a + w + s * (6 + r[2] * 10), el, (1.2 if not back else 1.12) + r[2] * .14)], [.04, .064, .068, .054, .004], 14, i)
        if i % 2: L += tuft([on(a + 12, 40, 1.08), on(a + 12, 0, 1.13), on(a + 10, -30, 1.15), on(a + 16 * s, -50, 1.3)], [.03, .042, .036, .003], 12, i + 3)
    for a, b, e in ((-10, -44, 0), (-6, -25, 12), (-2, -7, 16), (10, 14, 10), (16, 34, 14), (20, 52, -4)): L += tuft([on(a, 76, 1.05), on((a + b) / 2 + 2, 52, 1.12), on(b * .86, 30, 1.13), on(b * 1.08, e, 1.1)], [.034, .046, .038, .003], 11, b)
    dye(g, L, color, tip, (.02, -.2), hi=34000, lo=2100, k=.012); stem(g, (0, .236, -.02), 1.05, -.05); g.f.add(plate(star(.038, .5), .012, .005).at(.182, .115, .13, (0, 54, 12)), 0xe9b64e, 'metal', h=.0028, hi=800, lo=50, frame=g.hd.t)


def spikes(g, color=RED, tip=0xf0b04a, hat=False):
    """Shaved at the sides, and a row of spikes that took an hour."""
    g.f.add(scalp(-.02, 1.05, .007).bump(lambda p: .0013 * np.sin(np.arctan2(p[:, 2], p[:, 1] + .1) * 90 + p[:, 0] * 30), .003), 0x6e231a, 'hair', h=.0048, hi=12000, lo=650, frame=g.hd.t); M = []
    for i in range(8):
        e = 34 + i * 21; d = v3(0, math.sin(math.radians(e)), math.cos(math.radians(e))); o = HAIR + d * (HR + .002); l = .225 - abs(i - 2.6) * .016; fl = v3(.035 * math.sin(i * 2.1), 0, 0); t = o + unit(d + v3(0, .2, -.16)) * l + fl
        for j in range(3): a = (j - 1) * .042; M.append((curve([o + v3(a, 0, 0) - d * .03, o + v3(a * 1.25, 0, 0) + (t - o) * .4, t + v3(a * .15, 0, 0)], 10), [.03, .031, .003]))
    # A few that would not stay up.
    M += [m for q in sides for m in tuft([on(q * 6, 62, 1.05), on(q * 13, 44, 1.14), on(q * 17, 24, 1.13), on(q * (24 if q > 0 else 12), 7, 1.1)], [.026, .034, .024, .003], 12, q + 2)]
    # And two long pieces by her ears.
    M += [m for q in sides for m in tuft([on(q * 74, 34, 1.03), on(q * 72, 4, 1.09), on(q * 66, -26, 1.1), on(q * 60, -52, 1.16), v3(q * .15, -.29, .1)], [.02, .034, .032, .024, .003], 14, q + 5)]
    g.f.add(tubes(M, k=.012), color, 'hair', h=.0054, hi=20000, lo=1500, frame=g.hd.t, paint=lambda p, n, c: lin(color) + (lin(tip) - lin(color)) * sm(.25, .4, np.sqrt((p[:, 1] - .03) ** 2 + p[:, 2] ** 2))[:, None])
    g.f.add(join(ring(.026, .0046).at(.212, -.078, .0, (90, 80, 0)), *[ball(.008, q * .222, .008 - i * .02, .012 - i * .004) for q in sides for i in range(2)]), SILVER, 'metal', h=.0026, hi=900, lo=70, frame=g.hd.t)


def waves(g, color=ORANGE, tip=0xf3c56a, buns=True, long=1.0):
    """Long and slow, with two buns wound up like cinnamon rolls."""
    L = []
    for i in range(13):
        a = 74 + i * (360 - 148) / 12; s = 1 if a < 180 else -1; w = math.sin(i * 2.4) * 6; e = (-.36 - .06 * math.cos(i * 1.7)) * long; o = on(a, -20, 1.14); L += lock([on(a, 66, 1.04), on(a, 30, 1.1), on(a + w, -8, 1.15), v3(o[0] * 1.05, -.2, o[2] * 1.05 - .02), v3(o[0] * .98 + .012 * s, e, o[2] * 1.1 - .015), v3(o[0] * 1.14, e - .1, o[2] * 1.1)], [.033, .047, .053, .052, .04, .004], 20, seed=i, twist=1.8, spread=.44)
    for q in sides:
        for i in range(3): L += tuft([on(q * 6, 76, 1.05), on(q * (15 + i * 13), 56, 1.12), on(q * (27 + i * 17), 33, 1.12), on(q * (44 + i * 17), 10 - i * 10, 1.1), on(q * (54 + i * 14), -8 - i * 16, 1.12)], [.032, .043, .042, .03, .004], 14, i)
        if buns: c = v3(q * .135, .218, -.045); A = align(unit(v3(q * .62, 1, -.1))); t = np.linspace(0, 1, 46); L.append((np.array([c + A @ v3(math.cos(a * 15) * .062 * (1 - a * .82), .004 + a * .06, math.sin(a * 15) * .062 * (1 - a * .82)) for a in t]), [.03, .028, .022]))
    dye(g, L, color, tip, (.05, -.42 * long), (-.05, 1.0), hi=36000, lo=2300); stem(g, (0, .238, -.02), .9)
    for q in sides: g.f.add(ring(.028, .0048).at(q * .212, -.108, .005, (90, q * 70, 0)), BRASS, 'metal', h=.0026, hi=900, lo=70, frame=g.hd.t)


def horns(g, i, d):
    x = Figure('x'); w = g.arms[i][2]; f_rock(x, v3(0, 0, 0), unit(d), g.skin, -1 if i == 0 else 1)
    for q in x.parts: q['frame'] = (np.eye(3), w + unit(d) * .004, .82); g.f.parts.append(q)
wrap = lambda y0, h, n=1: lambda p, nn: np.column_stack([(np.arctan2(p[:, 0], p[:, 2]) / (2 * pi) + 1) % 1, (p[:, 1] - y0) / h])
down = lambda k: lambda c: lambda p, n: np.column_stack([0 * p[:, 0] + .5, along(p, c) * k])
chili = lambda s: (lambda sh: lambda x, y: sh.f(np.column_stack([x, y, 0 * x]).astype(F)))(pepper().at(0, 0, 0, (0, 0, -30), s))
def notch(low, w0, k, z=.0): return S(lambda p: np.maximum(np.abs(p[:, 0]) - w0 - np.clip(p[:, 1] - low, 0, 1) * k, z - p[:, 2]), [-.2, 0, z], [.2, 1, .3])


# ------------------------------------------------------------------ on stage
def strapped(g, fr, back=.08):
    """Where a strap goes: round behind her right hip, up her back and over her left shoulder."""
    return [g.up(-.088, .56, -.015), g.up(-.045, .64, -back), g.up(.035, .715, -back * .72), g.up(.064, .745, -.004), g.up(.066, .69, back * .78)]


def serrana():
    g = Girl('serrana', 0xf6cfb2, hips=(-.012, .5, 0), lean=(-3, 4, 5), look=(-6, 6, -9), hands=[(.115, .735, .155), (-.2, .9, .07)], elbows=[(.8, -.8, .1), (-1, -.4, -.1)], feet=[((.088, .068, .03), 26, 0), ((-.078, .068, -.01), -16, 0)])
    g.head(); bunches(g); g.body(low=.54)
    top = g.shell(((.6, .064), (.66, .064), (.7, .056)), low=.594, neck=.04, shoulders=.022, wide=.05); g.add(top, WHITE, 'cloth', h=.0036, hi=5000, lo=260, frame=g.up.t); g.print_(g.last, chili(.02), (0, .655), 0xc83c2a)
    # A jacket too short to be warm.
    dark = 0x2c2833; j = g.shell(((.585, .079), (.64, .077), (.7, .072)), low=.592, thick=.01, neck=.042, front=notch(.592, .026, .12), shoulders=.03, wide=.068); g.add(j, dark, 'leather', h=.0034, hi=9000, lo=420, frame=g.up.t)
    g.add(cut(ring(.05, .013, (1.05, 1, .95)).at(0, .735, .004, (20, 0, 0)), ball(1, 0, .72, .075, (.026, .04, .05)), k=.005), dark, 'leather', h=.003, hi=1500, lo=100, frame=g.up.t)
    for q in sides: g.add(tubes([(np.array([(q * (.064 + i * .012), .7275 - i * .002 - abs(k) * .003, k * .014)] * 2) + [[0, 0, 0], [q * .002, .0075, 0]], [.0046, .001]) for i in range(3) for k in (-1, 0, 1)]), SILVER, 'metal', h=.002, hi=1300, lo=80, frame=g.up.t)
    for i in (0, 1): g.sleeve(i, dark, 'leather', (.037, .033, .029))
    g.add(pleated(.55, .438, .061, .118, 15, .011, .005), 0xffffff, 'plaid', h=.0034, hi=12000, lo=850, uv=wrap(.438, .15), frame=g.up.t); g.belt(.548, .062, INK, .012, studs=20, buckle=SILVER)
    for i in (0, 1): g.bare(i, arm=False); g.sock(i, 0xffffff, .42, 1, (.033, .032, .034), 'sock', uv=down(3.4), band_=0xf6e9d4, amp=.003)
    g.shoes(dark, 0x2b2730, PINK, tall=.15, plat=.044); g.hand(0, (-.5, .35, .3), (.3, .2, .8), 1.3); horns(g, 1, g.arms[1][2] - g.arms[1][1]); mic(g, (.15, 0, .2), (.098, .765, .185), g.hd(0, -.12, .2)); return g.f


def poblana():
    fr = Frame(rot(-6, -10, 0) @ rot(0, 0, 24), (-.035, .5, .125), .82)
    g = Girl('poblana', 0xc98d62, hips=(.012, .485, 0), lean=(5, -8, -5), look=(8, -14, 7), hands=[fr(.235, -.034, -.012), fr(-.075, .062, .045)], elbows=[(.7, -1, -.3), (-1, -.1, -.4)], feet=[((.115, .068, .035), 28, 0), ((-.1, .068, -.02), -24, 0)])
    g.head(); bob(g); g.body(low=.5)
    # A jumper that belonged to somebody taller.
    j = g.shell(((.5, .1), (.57, .096), (.64, .082), (.7, .068)), low=.492, neck=.046, shoulders=.03, wide=.07, rump_=rumple((0, .72, 0), (0, .48, 0), .0042, 75, .85, .3, 1)); g.add(j, 0xffffff, 'stripe', h=.0036, hi=11000, lo=700, uv=lambda p, n: np.column_stack([0 * p[:, 0] + .5, p[:, 1] * 2.6]), frame=g.up.t); g.add(ring(.047, .0085, (1, 1, .95)).at(0, .732, .004, (10, 0, 0)).bump(ribs((0, .73, .004), (0, 1, .15), 40, .001), .002), 0x6d5a94, 'cloth', h=.0026, hi=5000, lo=90, frame=g.up.t); g.add(ring(.095, .0095, (1, 1.2, .83)).at(0, .5).bump(ribs((0, .5, 0), (0, 1, 0), 60, .001), .002), 0x6d5a94, 'cloth', h=.0028, hi=7000, lo=140, frame=g.up.t)
    for i in (0, 1): g.sleeve(i, 0xffffff, 'stripe', (.034, .04, .034), uv=down(2.6), cuff=0x6d5a94)
    g.trousers(0xffffff, 'denim', (.056, .054, .062, .072), hem=.025, uv=lambda p, n: np.column_stack([(np.arctan2(p[:, 0] - np.sign(p[:, 0]) * .06, p[:, 2]) / (2 * pi) + 1) % 1, p[:, 1] * 2.4]))
    k = g.legs[0][1]; g.add(plate(star(.03, .5), .006, .002).at(k[0] + .012, k[1] - .005, k[2] + .057, (-6, 14, 12)), 0xe0a23c, 'cloth', h=.0026, hi=500, lo=40)
    g.shoes(0xc8452f, WHITE, WHITE, tall=.1, plat=.036, mat='cloth', toe=WHITE); guitar(g, fr, 0xd9482f, over=strapped(g, fr, .092)); g.hand(0, fr.way(-.1, 1, .3), fr.way(0, 0, -1), 1.1, off=.0); g.hand(1, fr.way(.35, -1, -.2), fr.way(0, 0, 1), .45, off=.006); return g.f


def habanera():
    fr = Frame(rot(-4, 8, 0) @ rot(0, 0, 33), (-.045, .465, .118), .86); teal = 0x2c7f7c
    g = Girl('habanera', 0x94603f, hips=(0, .505, 0), lean=(-2, 6, 3), look=(4, 10, -5), hands=[fr(.27, -.034, -.012), fr(-.07, .066, .045)], elbows=[(1, -.8, -.3), (-1, -.1, -.5)], feet=[((.062, .072, .03), 16, 0), ((-.06, .072, -.012), -20, 0)])
    g.head(); waves(g); g.body(low=.52)
    top = g.shell(((.6, .06), (.66, .061), (.7, .054)), low=.6, neck=.036, shoulders=.02, wide=.044); g.add(top, 0xe9c25a, 'cloth', h=.0036, hi=4000, lo=240, frame=g.up.t)
    # A satin bomber, hanging open and a little off the shoulders.
    j = g.shell(((.54, .092), (.6, .098), (.66, .084), (.7, .07)), low=.538, thick=.01, neck=.045, front=notch(.538, .034, .06), shoulders=.033, wide=.072, rump_=rumple((0, .72, 0), (0, .53, 0), .004, 70, .9, .35, 3)); g.add(j, teal, 'satin', h=.0034, hi=10000, lo=520, frame=g.up.t)
    open_ = S(lambda p: np.maximum(np.abs(p[:, 0]) - .036, -p[:, 2]), [-.1, .4, 0], [.1, .8, .2])
    g.add(cut(ring(.09, .0125, (1, 1.2, .82)).at(0, .545), open_, k=.003).bump(ribs((0, .54, 0), (0, 1, 0), 56, .001), .002), 0xe0953a, 'cloth', h=.0028, hi=7000, lo=150, frame=g.up.t); g.add(cut(ring(.052, .012, (1.05, 1.15, .95)).at(0, .735, .002, (16, 0, 0)), ball(1, 0, .72, .075, (.03, .04, .05)), k=.004).bump(ribs((0, .735, 0), (0, 1, .2), 44, .001), .002), 0xe0953a, 'cloth', h=.0026, hi=5000, lo=100, frame=g.up.t)
    for i in (0, 1): g.sleeve(i, teal, 'satin', (.037, .045, .035), cuff=0xe0953a); g.add(tubes([(np.array([(x, .738, .052 - abs(x) * .4), (x * .4, .69 - .012 * (1 - abs(x) / .04), .066)]), [.002]) for x in ((.036, -.036)[i],)]), BRASS, 'metal', h=.002, hi=300, lo=30, frame=g.up.t)
    g.add(ring(.011, .0032).at(0, .682, .07, (80, 0, 0)), BRASS, 'metal', h=.002, hi=500, lo=40, frame=g.up.t)
    g.trousers(0x2f2a38, 'cloth', (.054, .055, .066, .082), hem=.03, top=.56, amp=.0055, hi=10000); g.belt(.55, .058, 0x7a4a30, .012, buckle=BRASS)
    for i in (0, 1):
        a, k, n = g.legs[i]; q = sides[i]; P = [v3(q * .058, -.03, 0) @ g.hips.R.T + g.hips.o, k + v3(q * .056, 0, .0), n + v3(q * .066, .0, 0)]; g.add(tubes([(curve(P, 14), [.0062])]), 0xe9e0cc, 'cloth', h=.003, hi=900, lo=60)
    g.shoes(0xe9e0cc, 0xe0953a, teal, tall=.13, plat=.05); guitar(g, fr, 0x241f2b, 'bass', 0xe9e0cc, 0x8a5a38, .34, 0x7a4a30, strapped(g, fr, .094)); g.hand(0, fr.way(-.1, 1, .3), fr.way(0, 0, -1), 1.1, off=0); g.hand(1, fr.way(.35, -1, -.2), fr.way(0, 0, 1), .4, off=.006); return g.f


def cayenne():
    # Sitting on her own floor tom, which is not what it is for.
    g = Girl('cayenne', 0xeeb98e, hips=(0, .36, -.02), lean=(7, -4, 3), look=(-6, 12, -7), hands=[(.185, .735, .1), (-.2, .56, .17)], elbows=[(1, -.6, -.3), (-1, -.4, -.4)], feet=[((.165, .068, .19), 24, 0), ((-.15, .16, .235), -16, -18)], knees=[(.55, .5, 1), (-.5, .6, 1)])
    g.head(); spikes(g); g.body(low=.5); v = g.shell(((.52, .07), (.58, .064), (.66, .064), (.7, .054)), low=.505, neck=.045, shoulders=.017, wide=.046, rump_=rumple((0, .7, 0), (0, .5, 0), .003, 85, .9, .3)); g.add(v, WHITE, 'cloth', h=.0036, hi=6000, lo=340, frame=g.up.t); L = plate([(-.008, .02), (.012, .02), (.002, .004), (.012, .004), (-.008, -.024), (-.001, -.004), (-.012, -.004)], .1, .001); g.print_(g.last, lambda x, y: L.f(np.column_stack([x / 1.25, y / 1.25, 0 * x]).astype(F)) * 1.25, (0, .635), 0xe0953a)
    for i in (0, 1): g.bare(i); e, w = g.arms[i][1:]; d = unit(w - e); g.add(slab(w - d * .03, w - d * .004, .0215, .021).bump(ribs(w, d, 22, .001), .002), 0xc83c2a, 'cloth', h=.003, hi=900, lo=60)
    olive = 0x6f7350; g.trousers(olive, 'cloth', (.056, .058, .06, .062), top=.545, end=.95, amp=.004, waist=.064, hi=8000); g.belt(.54, .062, INK, .012, studs=18)
    for i, q in enumerate(sides):
        g.bare(i, arm=False, a=.5); g.sock(i, 0xffffff, .4, 1, (.033, .031, .031), 'sock', uv=down(3.6), amp=.0026)
        # Braces nobody put back up.
        g.add(tubes([(curve([g.up(q * .045, .55, .045), g.up(q * .1, .5, .05), g.up(q * .11, .5, -.03), g.up(q * .05, .55, -.045)], 18), [.0055])]), 0xc83c2a, 'cloth', h=.0028, hi=900, lo=60)
    g.shoes(0x2c2833, WHITE, WHITE, tall=.125, plat=.034, mat='cloth', toe=WHITE); drum(g, (0, .15, -.035), .125, .27, 0xc83c2a)
    for i, aim in ((0, v3(.05, .98, .14)), (1, v3(-.03, .665, .26))):
        w = g.arms[i][2]; g.hand(i, (aim - w) * (1, .6, 1) + v3(0, .05, .02), (sides[i] * .7, .3, .5), 1.35); u = unit(aim - w); c = w + v3(0, .02, .024); g.add(join(tubes([(np.array([c - u * .065, c + u * .23]), [.0062, .0044])]), ball(.0082, *(c + u * .235)), k=.005), 0xd9ab74, 'wood', h=.0026, hi=700, lo=50)
    return g.f


def drum(g, at, r, h, color):
    f, fr = g.f, (np.eye(3), v3(*at)); y = -h / 2; f.add(can(r, r, h, .002, y), color, 'gloss', h=.0045, hi=3000, lo=140, frame=fr); f.add(can(r * .955, r * .955, h + .008, .002, y - .004), 0xf3e9d6, 'vinyl', h=.004, hi=1600, lo=90, frame=fr); A = np.linspace(0, 2 * pi, 8, endpoint=False) + .2; ro = lambda a, k, y: v3(math.cos(a) * (r + k), y, math.sin(a) * (r + k))
    f.add(join(ring(r, .0075).at(0, h / 2 - .004, 0), ring(r, .0075).at(0, -h / 2 + .008, 0), *[tubes([(np.array([ro(a, .009, -h / 2 + .01), ro(a, .009, h / 2 - .004)]), [.0032]), (np.array([ro(a, .004, s * h * .28 - .016), ro(a, .004, s * h * .28 + .016)]), [.0085])]) for a in A for s in sides]), SILVER, 'metal', h=.0032, hi=6000, lo=300, frame=fr)
    f.add(both(can(r + .0016, r + .0016, h, .001, y), S(lambda p, sh=star(.055, .45): np.maximum(plate(sh, .2, .001).f(np.column_stack([p[:, 0], p[:, 1], 0 * p[:, 0]]).astype(F)), .02 - p[:, 2]), [-.06, -.06, .02], [.06, .06, .2])), 0xe9b64e, 'gloss', h=.0028, hi=900, lo=50, frame=fr)


# ------------------------------------------------------------------ and on their day off
def knot(g, color=PINK, tip=0xf2a0bf):
    """Tied up in the dark, mostly."""
    L = []
    for i in range(12): a = i * 30 + 15; L += tuft(sweep((a, 2 if 60 < a < 300 else 34), (a * .3 if a < 180 else 360 - (360 - a) * .3, 82), 1.04, 6, .02), [.03, .05, .04], 10, i)
    fringe(L, 3, 17, 6, 9, 3)
    for q in sides: L += tuft([on(q * 66, 44, 1.05), on(q * 78, 12, 1.1), on(q * 74, -20, 1.12), on(q * 62, -46, 1.14), v3(q * .14, -.3, .1)], [.026, .034, .028, .02, .003], 14, 1)
    c = v3(.02, .315, -.05); t = np.linspace(0, 1, 60); L.append((np.array([c + v3(math.cos(a * 17) * .072 * math.sin(.35 + a * 2.5), -.055 + a * .125, math.sin(a * 17) * .072 * math.sin(.35 + a * 2.5)) for a in t]), [.034, .038, .026]))
    for a, l in ((.6, .1), (2.4, .12), (4.1, .1), (5.3, .13)): d = v3(math.cos(a), .5, math.sin(a)); L += tuft([c, c + d * .08, c + d * l + v3(0, .03, 0)], [.024, .02, .003], 8, a)
    dye(g, L, color, tip, (.3, -.2), (-.06, 1.0)); stem(g, (.02, .385, -.05), .8); g.f.add(ring(.052, .014, (1, 1, 1)).at(.015, .252, -.045, (-8, 0, -4)), 0x4f9a57, 'cloth', h=.0042, hi=1200, lo=80, frame=g.hd.t)


def serrana_off():
    g = Girl('serrana-off', 0xf6cfb2, hips=(0, .488, 0), lean=(3, 0, -3), look=(13, -5, 9), hands=[(.034, .632, .145), (-.034, .632, .145)], elbows=[(1, -.5, -.2), (-1, -.5, -.2)], feet=[((.05, .058, .0), 6, 0), ((-.046, .058, .02), 14, 0)], knees=[(-.15, 0, 1), (.2, 0, 1)])
    g.head(); knot(g); g.body(low=.46, high=.72); lilac = 0xb9a2c8
    j = g.shell(((.4, .112), (.5, .112), (.62, .093), (.7, .07)), low=.395, neck=.045, shoulders=.036, wide=.072, rump_=rumple((0, .72, 0), (0, .4, 0), .005, 80, .7, .4, 4)); g.add(j, lilac, 'cloth', h=.0036, hi=11000, lo=600, frame=g.up.t); g.add(ring(.1085, .0105, (1, 1.3, .82)).at(0, .405).bump(ribs((0, .4, 0), (0, 1, 0), 64, .0011), .002), 0xa48cb8, 'cloth', h=.0028, hi=7000, lo=160, frame=g.up.t); g.add(ring(.048, .0105, (1, 1, .95)).at(0, .735, .004, (10, 0, 0)).bump(ribs((0, .73, .004), (0, 1, .15), 38, .001), .002), 0xa48cb8, 'cloth', h=.0026, hi=5000, lo=90, frame=g.up.t); g.print_(g.last, chili(.033), (0, .565), 0xc83c2a, 'cloth', .003, 1800, 90)
    for i in (0, 1): g.sleeve(i, lilac, 'cloth', (.038, .046, .036), cuff=0xa48cb8); g.hand(i, (-.55 * sides[i], .35, .35), (sides[i] * .8, -.1, .5), .8, off=.012)
    f = g.f; cup(f, (0, .622, .178), .42, 0x6fa08a, .0019)
    for i in (0, 1): g.bare(i, arm=False); g.sock(i, 0xf3ead6, .3, .98, (.036, .037, .036, .04), amp=.0048, n=100, band_=0xe5d8bd)
    g.shoes(0x5a9a5c, 0xf3e9d6, None, tall=.066, plat=.022, mat='cloth', trim=0x4a7a4c, k=.92)
    # Slippers with a stem on the toe.
    for i in (0, 1): n = g.legs[i][2]; R = rot(0, g.feet[i][1], 0); b = n - v3(0, .066, 0) + R @ v3(0, .062, .078); f.add(tubes([(curve([b, b + v3(.0, .018, .003), b + R @ v3(.012, .032, .006)], 8), [.0075, .0055, .0065])]), 0x3f7a42, 'vinyl', h=.0026, hi=500, lo=40)
    return f


def poblana_off():
    g = Girl('poblana-off', 0xc98d62, hips=(0, .49, 0), lean=(-5, -5, 4), look=(12, -20, 15), hands=[(-.05, .575, .15), (.045, .5, .14)], elbows=[(1, -.45, -.1), (-1, -.5, -.1)], feet=[((.078, .068, .01), 22, 0), ((-.066, .068, .03), -12, 0)])
    g.head(); bob(g); g.body(low=.5); mustard, blue = 0xdca544, 0x5f7f9c
    # A headscarf, knotted on top.
    s = both(S(lambda p: np.abs(np.sqrt((((p - HAIR.astype(F)) / HR.astype(F)) ** 2).sum(1)) - 1.35) * .2 - .012, HAIR - .29, HAIR + .29), S(lambda p: np.abs(p[:, 2] - .035 + .35 * (p[:, 1] - .2)) - .032 - .012 * np.sin(p[:, 0] * 9), [-1, -.02, -1], [1, 1, 1]), S(lambda p: -.02 - p[:, 1], [-1, -.02, -1], [1, 1, 1]))
    g.add(s, 0xc8452f, 'cloth', h=.0045, hi=4000, lo=220, frame=g.hd.t)
    t = g.shell(((.5, .076), (.6, .074), (.7, .064)), low=.49, neck=.042, shoulders=.029, wide=.064); g.add(t, 0xffffff, 'stripe', h=.0036, hi=7000, lo=420, uv=lambda p, n: np.column_stack([0 * p[:, 0] + .5, p[:, 1] * 3.2]), frame=g.up.t); base = g.last
    for i in (0, 1): g.sleeve(i, 0xffffff, 'stripe', (.034, .04, .043), a=0, b=.42, uv=down(3.2)); g.bare(i)
    for q in sides: g.add(both(base.fat(.006), S(lambda p, q=q: np.maximum(np.abs(p[:, 0] - q * (.04 + (p[:, 1] - .6) * .06)) - .0095, .6 - p[:, 1]), [-.09, .59, -.1], [.09, .76, .1])), blue, 'cloth', h=.003, hi=1500, lo=110, frame=g.up.t); g.add(can(.0085, .0085, .006, .002).at(q * .037, .628, .066, (84, 0, 0)), BRASS, 'metal', h=.002, hi=400, lo=30, frame=g.up.t)
    g.add(both(base.fat(.008), S(lambda p: np.maximum(np.maximum(np.abs(p[:, 0]) - .052, np.abs(p[:, 1] - .58) - .06), -p[:, 2]), [-.06, .51, 0], [.06, .65, .12]), k=.006), blue, 'cloth', h=.0032, hi=2200, lo=130, frame=g.up.t)
    g.trousers(blue, 'cloth', (.057, .058, .062, .066), hem=-.02, top=.56, waist=.068, hi=10000)
    for i in (0, 1): e = g.legs[i][2]; d = unit(e - g.legs[i][1]); g.add(slab(e - d * .052, e - d * .012, .067, .068, .008), 0x86a2ba, 'cloth', h=.0034, hi=1500, lo=90); g.sock(i, WHITE, .7, 1, (.031, .031, .031))
    g.shoes(mustard, WHITE, WHITE, tall=.1, plat=.032, mat='cloth', toe=WHITE); theo(g.f, Frame((6, 4, -4), (.0, .505, .125), .275), -4); g.hand(0, (-.7, .12, -.45), (-.5, .1, 1), .7); g.hand(1, (1, .05, .1), (0, -1, .4), .6)
    return g.f


def cayenne_off():
    g = Girl('cayenne-off', 0xeeb98e, hips=(.0, .455, -.03), lean=(12, 14, -5), look=(-12, 6, 5), hands=[(.265, .72, .07), (-.27, .60, .04)], elbows=[(.2, -1, -.6), (-.2, -1, -.6)], feet=[((.145, .148, .0), 52, 0), ((-.155, .148, .0), 70, 0)], knees=[(.5, .1, 1), (-.35, .1, 1)])
    g.head(); spikes(g); g.body(low=.5); hood = 0xd9a23c
    j = g.shell(((.49, .1), (.55, .105), (.64, .086), (.7, .07)), low=.49, neck=.044, shoulders=.035, wide=.07, rump_=rumple((0, .72, 0), (0, .47, 0), .005, 78, .85, .3, 6)); g.add(j, hood, 'cloth', h=.0036, hi=11000, lo=600, frame=g.up.t); b = g.last; g.add(ring(.096, .01, (1, 1.3, .83)).at(0, .5).bump(ribs((0, .5, 0), (0, 1, 0), 58, .0011), .002), 0xc38c2c, 'cloth', h=.0028, hi=7000, lo=150, frame=g.up.t)
    g.add(both(b.fat(.007), S(lambda p: np.maximum(np.maximum(np.abs(p[:, 0]) - .058 + np.maximum(p[:, 1] - .555, 0) * .7, np.abs(p[:, 1] - .555) - .032), -p[:, 2]), [-.07, .5, 0], [.07, .58, .15]), k=.005), 0xcf9833, 'cloth', h=.0032, hi=1900, lo=110, frame=g.up.t)
    g.add(join(ring(.052, .017, (1.05, 1.05, 1)).at(0, .735, -.006, (20, 0, 0)), ball(1, 0, .7, -.075, (.052, .05, .03)), k=.03), hood, 'cloth', h=.0036, hi=2600, lo=170, frame=g.up.t); g.add(tubes([(curve([(q * .02, .727, .056), (q * .024, .69, .068), (q * (.022 + .004 * q), .645 - q * .008, .077)], 9), [.003, .003, .0042]) for q in sides]), WHITE, 'cloth', h=.0024, hi=700, lo=50, frame=g.up.t); L = star(.03, .45); L = plate(L, .1, .001); g.print_(b, lambda x, y: L.f(np.column_stack([x, y, 0 * x]).astype(F)), (0, .63), 0xc83c2a, d=.002)
    for i in (0, 1): g.sleeve(i, hood, 'cloth', (.038, .043, .035), cuff=0xc38c2c); g.hand(i, g.arms[i][2] - g.arms[i][1] + v3(0, .03, .03), (0, 1, .1), .25, off=.014)
    g.trousers(0x3f4a5c, 'cloth', (.058, .062, .067), top=.54, end=.98, amp=.004, waist=.064, hi=8000)
    for i in (0, 1): g.bare(i, arm=False, a=.45); g.sock(i, 0xffffff, .36, 1, (.033, .031, .031), 'sock', uv=down(3.6), amp=.0024)
    k = g.legs[0][1]; d = unit(g.legs[0][2] - k); o = unit(v3(.5, .1, 1)); g.add(join(slab(k + d * .012, k + d * .06, .038, .037), ball(1, *(k + d * .034 + o * .027), (.026, .03, .022)), k=.01), INK, 'rubber', h=.0036, hi=1500, lo=110)
    g.shoes(0xc83c2a, WHITE, WHITE, tall=.11, plat=.03, mat='cloth', toe=WHITE, stripe=WHITE); f = g.f; deck = lambda e: S(lambda p, e=e: np.maximum(np.abs(p[:, 1] - .068 - .9 * np.maximum(np.abs(p[:, 0]) - .2, 0) ** 1.25) * .82 - .0055 + e, plate(curve([(.29, .0), (.27, .05), (.2, .066), (-.2, .066), (-.27, .05), (-.29, 0), (-.27, -.05), (-.2, -.066), (.2, -.066), (.27, -.05), (.29, 0)], 60)[:-1], .6, .001).f(np.column_stack([p[:, 0], p[:, 2], 0 * p[:, 0]]).astype(F)) + e * 2), [-.31, .05, -.08], [.31, .15, .08])
    f.add(deck(0), 0xd9ab74, 'wood', h=.0038, hi=5000, lo=300, paint=lambda p, n, c: np.where((n[:, 1] > .5)[:, None], lin(0x2c2833), np.where((n[:, 1] < -.5)[:, None], lin(0x3f8f86), c)))
    for q in sides: f.add(join(block(.055, .014, .04, .004, q * .165, .056, 0), tubes([(np.array([(q * .165, .034, -.05), (q * .165, .034, .05)]), [.008])]), k=.012), SILVER, 'metal', h=.003, hi=1000, lo=70); f.add(join(*[can(.027, .027, .032, .008, -.016).at(q * .165, .027, z, (90, 0, 0)) for z in (-.058, .058)]), 0xf0c04a, 'rubber', h=.0032, hi=2000, lo=150)
    return f


def habanera_off():
    g = Girl('habanera-off', 0x94603f, hips=(0, .335, -.03), lean=(8, 0, 2), look=(10, 6, -9), hands=[(.098, .5, .16), (-.098, .5, .16)], elbows=[(1, -.3, -.4), (-1, -.3, -.4)], feet=[((.085, .072, .2), 14, 0), ((-.095, .072, .16), -20, 0)], knees=[(.3, .7, 1), (-.35, .7, 1)])
    g.head(); waves(g, buns=False, long=1.05); g.body(low=.5); rust, moss = 0xa8553a, 0x66794f
    t = g.shell(((.52, .07), (.6, .066), (.7, .058)), low=.51, neck=.036, shoulders=.024, wide=.056); g.add(t, WHITE, 'cloth', h=.0036, hi=5000, lo=280, frame=g.up.t)
    j = g.shell(((.48, .1), (.56, .1), (.64, .086), (.7, .071)), low=.475, thick=.011, neck=.043, front=notch(.475, .026, .05), shoulders=.034, wide=.071, rump_=rumple((0, .72, 0), (0, .48, 0), .004, 76, .8, .35, 8)); j = j.bump(lambda p: .0011 * np.sin(np.arctan2(p[:, 0], p[:, 2]) * 46), .002); g.add(j, moss, 'cloth', h=.0034, hi=12000, lo=560, frame=g.up.t)
    for y in (.52, .56, .6): g.add(can(.0085, .0085, .005, .002).at(-.036 - (y - .475) * .05, y, .0865 - (y - .52) * .12, (88, -18, 0)), 0xd9ab74, 'wood', h=.002, hi=400, lo=30, frame=g.up.t)
    for i in (0, 1): g.sleeve(i, moss, 'cloth', (.038, .046, .036), cuff=0x586a44)
    g.trousers(rust, 'cloth', (.058, .058, .066, .076), hem=.012, top=.55, waist=.064, amp=.0045, hi=10000); g.shoes(0x7a4a30, 0xd9ab74, None, tall=.075, plat=.044, trim=0xd9ab74, k=.9)
    # Headphones, a crate to sit on, and the record she came home for.
    f, t = g.f, g.hd; A = np.linspace(-.08, pi + .08, 30); f.add(tubes([(np.array([(math.cos(a) * .262, .045 + math.sin(a) * .245, -.012) for a in A]), [.013, .016, .013])]), INK, 'vinyl', h=.0045, hi=1800, lo=130, frame=t.t)
    for q in sides: f.add(can(.072, .066, .04, .012, -.02).at(q * .252, .015, -.005, (0, 0, -90 * q)), INK, 'vinyl', h=.0045, hi=1500, lo=100, frame=t.t); f.add(can(.05, .046, .012, .004, 0).at(q * .27, .015, -.005, (0, 0, -90 * q)), 0xe0953a, 'metal', h=.0036, hi=700, lo=60, frame=t.t)
    a = .3; bx = []
    for y in (.02, .1, .18, .26): bx += [block(a, .022, .02, .004, 0, y, z) for z in (-a / 2 + .01, a / 2 - .01)] + [block(.02, .022, a, .004, x, y, 0) for x in (-a / 2 + .01, a / 2 - .01)]
    for u in (-.14, -.047, .047, .14): bx += [block(.022, .27, .018, .004, u, .135, z) for z in (-a / 2 + .01, a / 2 - .01)] + [block(.018, .27, .022, .004, x, .135, u) for x in (-a / 2 + .01, a / 2 - .01)]
    f.add(join(*bx, block(a - .02, .014, a - .02, .003, 0, .265, 0)).at(0, 0, -.075), 0x3f8f86, 'vinyl', h=.0042, hi=9000, lo=700); f.add(join(*[block(.012, .2, .2, .002, -.1 + i * .024 + .003 * (i % 3), .13, 0) for i in range(8)]).at(0, 0, -.075), 0xffffff, 'cloth', h=.004, hi=2600, lo=160, paint=lambda p, n, c: np.array([lin(h) for h in (0xe9b64e, 0xc83c2a, 0xf3e9d6, 0x5a9a5c, 0x2c2833, 0xe8659a, 0x5f7f9c, 0xe0953a)])[np.clip(np.round((p[:, 0] + .1) / .0245).astype(int), 0, 7)])
    fr = Frame((-32, 0, 0), (0, .5, .185)); f.add(block(.18, .18, .008, .002), 0xe9c25a, 'cloth', h=.0034, hi=1500, lo=60, frame=fr.t); f.add(can(.062, .062, .008, .002).at(0, .004, -.002, (90, 0, 0)), 0xc83c2a, 'cloth', h=.0026, hi=900, lo=70, frame=fr.t); f.add(join(*[block(.176, .011, .008, .002, 0, -.05 - i * .015, .003) for i in range(3)]), 0x3f8f86, 'cloth', h=.0024, hi=700, lo=40, frame=fr.t)
    f.add(can(.082, .082, .003, .001).at(0, .035, -.001, (90, 0, 0)).bump(lambda p: 0 * p[:, 0], .001), INK, 'gloss', h=.0024, hi=1500, lo=80, frame=fr.t)
    for i in (0, 1): g.hand(i, (-.5 * sides[i], .15, .6), (sides[i] * .7, -.6, .3), .7, off=.008)
    return f


def roadie():
    f = Figure('roadie'); w, h, d = .56, .4, .3; f.add(block(w, h, d, .022, 0, h / 2 + .02, 0), 0x2c2833, 'leather', h=.005, hi=3000, lo=160); f.add(block(w - .06, h - .14, .02, .006, 0, .185, d / 2), 0xc9a878, 'cloth', h=.0034, hi=900, lo=60); f.add(tubes([(np.array([(-.225, y, d / 2 + .009), (.225, y, d / 2 + .009)]), [.0022]) for y in np.linspace(.075, .295, 19)]), 0x9c7f55, 'cloth', h=.003, hi=3600, lo=160)
    f.add(block(w - .06, .05, .016, .005, 0, .375, d / 2), 0xe9b64e, 'metal', h=.0034, hi=900, lo=60); f.add(join(*[can(.017, .014, .02, .004).at(-.19 + i * .062, .375, d / 2 + .006, (90, 0, 0)) for i in range(6)]), INK, 'vinyl', h=.003, hi=2400, lo=160); f.add(ball(.011, .215, .375, d / 2 + .01), 0xe03a24, 'gloss', h=.0026, hi=400, lo=30); f.add(join(*[ball(.03, x, y, z) for x in (-w / 2 + .012, w / 2 - .012) for y in (.034, h + .006) for z in (-d / 2 + .012, d / 2 - .012)]), SILVER, 'metal', h=.004, hi=2400, lo=240); f.add(join(*[can(.028, .024, .024, .005).at(x, 0, z) for x in (-.21, .21) for z in (-.1, .1)]), INK, 'rubber', h=.004, hi=800, lo=60)
    f.add(tube([(-.09, h + .024, .0), (-.08, h + .05, 0), (.08, h + .05, 0), (.09, h + .024, 0)], [.011]).at(.0, 0, -.12), INK, 'leather', h=.0034, hi=900, lo=60); f.add(pepper().at(.2, .1, d / 2 + .012, (0, 0, -30), .02), 0xc83c2a, 'gloss', h=.0022, hi=600, lo=40)
    fr = Frame((0, -9, 0), (-.02, h + .018, -.01), .62); theo(f, fr, -3, bell=False); hd = fr.then((1, 0, -5), (0, .63, .04)); A = np.linspace(-.05, pi + .05, 30); f.add(tubes([(np.array([(math.cos(a) * .262, .02 + math.sin(a) * .215, -.045) for a in A]), [.014, .018, .014])]), 0xc83c2a, 'vinyl', h=.005, hi=1800, lo=130, frame=hd.t)
    for q in sides: f.add(can(.075, .068, .045, .013, -.02).at(q * .248, -.01, -.03, (0, 0, -90 * q)), 0xc83c2a, 'vinyl', h=.005, hi=1500, lo=100, frame=hd.t)
    # His pass. All areas, especially the kitchen.
    f.add(tubes([(curve([(q * .1, .5, -.02), (q * .115, .46, .09), (q * .05, .4, .148), (0, .35, .168)], 14), [.0075]) for q in sides]), 0x3f8f86, 'cloth', h=.0044, hi=1300, lo=90, frame=fr.t); f.add(block(.1, .125, .008, .003, 0, .285, .183).at(), 0xf3e9d6, 'gloss', h=.0034, hi=900, lo=50, frame=fr.t); f.add(join(block(.07, .02, .01, .003, 0, .322, .188), block(.05, .009, .01, .003, 0, .25, .188), block(.036, .009, .01, .003, 0, .234, .188)), 0xc83c2a, 'cloth', h=.0028, hi=600, lo=30, frame=fr.t); f.add(join(ball(1, 0, .282, .187, (.02, .016, .006)), *[plate([(-.01, 0), (.01, 0), (.004 * q, .018)], .01, .002).at(q * .011, .29, .187) for q in sides]), INK, 'cloth', h=.0024, hi=400, lo=30, frame=fr.t)
    return f


ALL = {'serrana': serrana, 'poblana': poblana, 'cayenne': cayenne, 'habanera': habanera, 'serrana-off': serrana_off, 'poblana-off': poblana_off, 'cayenne-off': cayenne_off, 'habanera-off': habanera_off, 'roadie': roadie}
