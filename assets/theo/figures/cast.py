"""
Everybody on the shelves, sculpted. Run `python cast.py [names]` to remake their
models in public/theo/figures: one to hold up close, and a light one for the shelf.

They are original. The small glowing people and the band are in the spirit of the
figures Tom collects, not copies of anybody's. See "Not allowed" in DESIGN.md.
"""
import os, subprocess, sys, tempfile
from clay import *

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../../public/theo/figures')
sides = (1, -1); pi = math.pi
INK, WHITE, SILVER, BRASS = 0x1d1922, 0xf7f1e6, 0xd6d8de, 0xe9b64e
mirror = lambda p, s: [(a[0] * s, *a[1:]) for a in p]
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
around = lambda k=1.0, h=1.0: lambda p, n: np.column_stack([(np.arctan2(p[:, 0], p[:, 2]) / (2 * pi) + 1) % 1, p[:, 1] / h])
def blush(spots, color, amt=.6):
    """Airbrushed: soft spots of another colour."""
    c2 = lin(color)
    def f(p, n, c):
        for x, y, z, r in spots: k = (np.exp(-((p - np.array([x, y, z], F)) ** 2).sum(1) / (r * r)) * amt)[:, None]; c = c * (1 - k) + c2 * k
        return c
    return f


# ------------------------------------------------------------------ the band
HEAD = v3(0, .682, 0); HR = v3(.226, .196, .208)
def on(az, el, k=1.04, c=(0, .012, -.012)):
    """A point on the skull: degrees round from the front, degrees up, and how far off the scalp."""
    a, e = math.radians(az), math.radians(el); return v3(math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e)) * (HR + .012) * k + v3(*c)
def sweep(a, b, k=1.05, n=5, lift=.03):
    """A line across the scalp from a to b, each (round, up)."""
    c = v3(0, .012, -.012); A, B = (unit((on(*q) - c) / HR) for q in (a, b)); w = math.acos(np.clip(A @ B, -1, 1)); out = []
    for t in np.linspace(0, 1, n): d = (math.sin((1 - t) * w) * A + math.sin(t * w) * B) / max(math.sin(w), 1e-6); out.append(d * (HR + .012) * (k + lift * math.sin(pi * t)) + c)
    return out


def head(f, skin, frame, ears=True):
    s = join(ball(1, 0, .012, 0, HR * (1, .95, 1)), *[ball(.1, x * .092, -.07, .082) for x in sides], ball(.06, 0, -.138, .1), k=.085)
    s = join(s, ball(.0115, 0, -.054, .211, (1.1, .8, .8)), k=.018)
    if ears: s = join(s, *[cut(ball(.05, x * .228, -.035, -.005, (.5, 1, .8)), ball(.033, x * .25, -.035, .012, (.5, 1, .8)), k=.012) for x in sides], k=.02)
    uv = lambda p, n: np.where((n[:, 2] > .05)[:, None], np.column_stack([.5 + p[:, 0] / .5, .5 + (p[:, 1] + .02) / .46]), .002)
    f.add(s, skin, 'face', h=.0055, hi=9000, lo=900, uv=uv, frame=frame, paint=blush([(x * .24, -.035, .02, .035) for x in sides], 0xe8707a, .45))


def cap_of_hair(low=-.05, face=1.0):
    """The hair under the hair: a snug shell with the face left open."""
    s = ball(1, 0, .012, -.012, HR + .016); return cut(s, ball(1, 0, -.075, .19, (.2 * face, .19, .16)), half((0, 1, -1), low), k=.02)


def hand(w, d, up, skin, f, curl=.6, r=1.0, side=1):
    """A mitten of a hand with real fingers. `d` is the way it points, `up` the back of it."""
    d, up = unit(d), v3(*up); up = unit(up - d * (up @ d)); a = np.cross(up, d) * side; w = v3(*w); ls = [([w - d * .012, w + d * .012, w + d * .03], [.017 * r, .023 * r, .021 * r])]
    for i in range(4):
        b = w + d * .036 * r + a * (i - 1.5) * .0125 * r; L = (.024, .028, .027, .021)[i] * r; k1 = curl; m = b + (d * math.cos(k1) - up * math.sin(k1)) * L; ls.append(([b - d * .01, b, m, m + (d * math.cos(k1 * 2.4) - up * math.sin(k1 * 2.4)) * L * .8], [.0082 * r, .008 * r, .0072 * r]))
    t = w + d * .014 - a * .02 * r; m = t + unit(d * .8 - a * .7 - up * curl * .6) * .02 * r; ls.append(([t, m, m + unit(d - up * curl) * .018 * r], [.0095 * r, .009 * r, .0075 * r]))
    lines = [(curve(p, 6) if len(p) > 2 else np.array(p), q) for p, q in ls]; f.add(tubes(lines, k=.007), skin, 'skin', h=.0032, hi=2600, lo=160)


def folds(at, amp=.0035, n=70, r=.05):
    """Creases in a sleeve or a sock, gathered round a point."""
    at = np.array(at, F)
    def g(p): q = p - at; d = np.sqrt((q * q).sum(1)); return amp * np.sin(q @ np.array([.35, .9, .2], F) * n + 2 * np.sin(q[:, 0] * 40)) * np.exp(-(d / r) ** 2)
    return g


def arm(f, pts, color, mat, r=(.036, .031, .03), cuff=None):
    c = curve(pts, 12); s = tubes([(c, list(r))]).bump(folds(pts[1], r=.055)); f.add(s, color, mat, h=.004, hi=3000, lo=220)
    if cuff: e, d = c[-1], unit(c[-1] - c[-3]); f.add(tubes([(np.array([e - d * .008, e + d * .008]), [r[-1] + .005] * 2)]), cuff, mat, h=.004, hi=900, lo=80)
    return c[-1], unit(c[-1] - c[-3])


def along(p, c):
    """How far down a line each point sits."""
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]; d = ((p[:, None] - c[None]) ** 2).sum(2); w = np.exp(-(d - d.min(1)[:, None]) / .0003); return (w * s).sum(1) / w.sum(1)


def legs(f, color, mat, x=.046, top=.29, uv=None, knees=None):
    for s in sides: f.add(tube([(x * s, top, 0), (s * (x + .006), .2, .012), (s * (x + .01), .08, .004)], [.044, .042, .034]), color, mat, h=.0045, hi=2600, lo=200, uv=uv and (lambda p, n, s=s: np.column_stack([(np.arctan2(p[:, 0] - s * (x + .005), p[:, 2] - .006) / (2 * pi) + 1) % 1, p[:, 1] * 2])))


def boots(f, color, sole, lace, x=.066, tall=.15, plat=.034, mat='leather', turn=8, toe=None):
    for s in sides:
        fr = (rot(0, turn * s, 0), v3(x * s, 0, .004)); y = plat
        up = join(can(.05, .054, tall - y - .02, .012, y + .02), ball(1, 0, y + .024, .028, (.052, .046, .08)), k=.03); up = cut(up, half((0, 1, 0), y - .002).at(), can(.043, .047, .1, .004, tall - .02), k=.004)
        up = both(up, S(lambda p, y=y: y - p[:, 1], [-1, y, -1], [1, 1, 1])); f.add(up, color, mat, h=.004, hi=4200, lo=260, frame=fr)
        so = plate([(math.cos(a) * (.056 + .004 * math.sin(a)), math.sin(a) * (.09 if math.sin(a) > 0 else .062)) for a in np.linspace(0, 2 * pi, 40, endpoint=False)], plat, .008).at(0, plat / 2, .022, (90, 0, 0)); so = so.at(); so = so.bump(lambda p: .0022 * (np.sin(np.arctan2(p[:, 0], p[:, 2] - .02) * 34) > 0) * (p[:, 1] < plat * .62), .003)
        f.add(so, sole, 'rubber', h=.004, hi=3000, lo=160, frame=fr); f.add(tubes([(np.array([(math.cos(a) * .0565, y + .001, .022 + math.sin(a) * (.088 if math.sin(a) > 0 else .061)) for a in np.linspace(0, 2 * pi, 44)]), [.0042])]), WHITE if sole != WHITE else INK, 'rubber', h=.003, hi=1300, lo=80, frame=fr)
        ls = []
        for i in range(4):
            yy = y + .052 + i * .024; z = .068 - i * .009 + (.006 if i == 0 else 0); w = .017
            for q in sides: ls.append((np.array([(q * w, yy, z - .006), (0, yy + .007, z + .006), (-q * w, yy + .016, z - .008)]), [.0034]))
        ls += [(curve([(0, y + .15, .046), (q * .022, y + .165, .058), (q * .03, y + .148, .058), (0, y + .15, .052)], 10), [.0034]) for q in sides] + [(curve([(0, y + .15, .052), (q * .012, y + .13, .062), (q * .016, y + .112, .066)], 6), [.0032]) for q in sides]
        if lace is not None and tall > .13: f.add(tubes(ls), lace, 'cloth', h=.0026, hi=2600, lo=120, frame=fr)
        if toe is not None: f.add(both(ball(1, 0, y + .024, .028, (.0545, .0485, .083)), S(lambda p, y=y: np.maximum(.062 - p[:, 2], y - p[:, 1]), [-1, y, .06], [1, 1, 1])), toe, 'gloss', h=.0035, hi=1100, lo=80, frame=fr)


def torso(f, color, mat='cloth', grow=0.0, paint=None, low=.3, high=.478, neck=.03):
    s = tubes([(np.array([(0, .3, 0), (0, .37, .002), (0, .45, 0)]), [.082, .066, .07])]).at(0, 0, 0); s = join(s, tubes([(np.array([(-.075, .452, -.002), (.075, .452, -.002)]), [.036, .036])]), k=.05)
    s = S(lambda p, g=s: g.f(p * np.array([1, 1, 1.16], F)), s.lo, s.hi).fat(grow); s = cut(s, S(lambda p: p[:, 1] - low, [-1, -1, -1], [1, low, 1]), k=.004); s = cut(s, ball(.05 + neck, 0, .515, .012), k=.006); f.add(s, color, mat, h=.0045, hi=5000, lo=300, paint=paint); return s


def neck(f, skin): f.add(tube([(0, .43, -.004), (0, .56, .0)], [.036, .034]), skin, 'skin', h=.005, hi=700, lo=60)


def stem(f, frame, at, k=1.0, lean=.05):
    """As on any good jalapeño."""
    a = v3(*at); f.add(join(tubes([(curve([a - v3(0, .012, 0), a + v3(0, .035 * k, 0), a + v3(lean * .5, .07 * k, .004), a + v3(lean, .092 * k, .01)], 10), [.018 * k, .0125 * k, .0105 * k, .0135 * k])]), ball(1, *a, (.05 * k, .013 * k, .05 * k)).bump(lambda p: .004 * np.cos(np.arctan2(p[:, 0] - a[0], p[:, 2] - a[2]) * 5), .005), k=.02), 0x4f9440, 'vinyl', h=.0035, hi=1800, lo=140, frame=frame, paint=lambda p, n, c: c * (.8 + .5 * sm(a[1], a[1] + .08 * k, p[:, 1]))[:, None])


def pleated(top, bot, r0, r1, n=14, deep=.013, thick=.006):
    def f(p):
        a = np.arctan2(p[:, 0], p[:, 2]); t = np.clip((p[:, 1] - bot) / (top - bot), 0, 1); w = np.abs(((a * n / (2 * pi)) % 1) * 2 - 1); saw = ((a * n / (2 * pi)) % 1); R = r1 + (r0 - r1) * t ** .8 + deep * (1 - t * .75) * (sm(0, .82, saw) - sm(.84, 1, saw)) - deep * .5
        return np.maximum((np.abs(np.sqrt(p[:, 0] ** 2 + (p[:, 2] * 1.1) ** 2) - R) - thick) * .62, np.maximum(p[:, 1] - top, bot - p[:, 1]))
    m = max(r0, r1) + deep + thick; return S(f, [-m, bot, -m], [m, top, m])


def jacket(f, color, mat, open_=.034, low=.318, grow=.015, lapel=True, trim=SILVER):
    """Open at the front, with a collar turned down."""
    b = tubes([(np.array([(0, .3, 0), (0, .37, .002), (0, .45, 0)]), [.082, .068, .07])]); b = join(b, tubes([(np.array([(-.078, .45, -.004), (.078, .45, -.004)]), [.038, .038])]), k=.05); b = S(lambda p, g=b: g.f(p * np.array([1, 1, 1.13], F)), b.lo, b.hi)
    wedge = S(lambda p: np.maximum(np.abs(p[:, 0]) - open_ - np.clip(p[:, 1] - low, 0, 1) * .16, -p[:, 2] + .01), [-.2, 0, 0], [.2, 1, .3])
    s = cut(b.fat(grow), b.fat(grow - .011), wedge, S(lambda p: p[:, 1] - low, [-1, 0, -1], [1, low, 1]), ball(.074, 0, .515, .0), k=.004).bump(folds((.05, .35, .07), .002, 60, .06), .003); f.add(s, color, mat, h=.0038, hi=8000, lo=420)
    if lapel:
        for q in sides:
            o = [(0, 0), (.03, .012), (.046, -.012), (.03, -.026), (.04, -.034), (.012, -.105), (-.002, -.11)]; f.add(plate([(x * q, y) for x, y in o], .009, .004).at(q * .038, .487, .064, (-14, q * 26, q * 5)), color, mat, h=.003, hi=1500, lo=90)
        f.add(cut(ring(.056, .016, (1, .95, 1)).at(0, .492, -.006, (14, 0, 0)), S(lambda p: -p[:, 2] + .03, [-1, 0, .03], [1, 1, 1]), k=.004), color, mat, h=.004, hi=1400, lo=100)
    if trim:
        z = []
        for q in sides:
            for i in range(16):
                y = low + .006 + i * .0078; x = open_ + (y - low) * .16 + .002; r = .082 + grow; z.append(ball(.0034, q * x, y, 0.0)); 
            c = [(q * (open_ + (y - low) * .16 - .001), y) for y in np.linspace(low + .003, low + .12, 12)]; pts = []
            for x, y in c:
                P = np.column_stack([np.full(80, x), np.full(80, y), np.linspace(.03, .16, 80)]).astype(F); pts.append((x, y, float(P[np.argmin(np.abs(b.fat(grow - .003).f(P))), 2])))
            f.add(tubes([(np.array(pts), [.0042])]).bump(lambda p: .0016 * np.sign(np.sin(p[:, 1] * 900)), .002), trim, 'metal', h=.0022, hi=2200, lo=70)


def serrana():
    f = Figure('serrana'); skin = 0xffdcc2; pink = 0xff5f9e; R = rot(-4, 6, -5); fr = (R, HEAD); head(f, 0xffffff, fr); neck(f, skin)
    L = []; g = np.random.default_rng(2)
    # From the parting to each bunch, then the fringe, then the bunches themselves.
    for q in sides:
        for i in range(11): L += lock(sweep((0 if i < 7 else 180, 46 + i * 14 if i < 7 else 78 - (i - 7) * 26), (q * 98, 30 + (i - 5) * 1.2), 1.03), [.03, .036, .026], 9, seed=i)
        for i in range(7): L += lock(sweep((180, 62 - i * 17), (q * 100, 27 - i * 1.5), 1.03), [.03, .036, .026], 9, seed=i)
        for i in range(4): L += lock([on(q * 4, 74, 1.06), on(q * (16 + i * 9), 52, 1.13), on(q * (15 + i * 14.5), 27, 1.13), on(q * (11 + i * 17), 6 - i * 3 + (i == 1) * 4, 1.10)], [.03, .036, .028, .003], 12, seed=i * 2)
        L += lock([on(q * 66, 52, 1.05), on(q * 76, 20, 1.12), on(q * 72, -12, 1.16), on(q * 64, -44, 1.2), on(q * 70, -56, 1.32)], [.028, .03, .024, .016, .002], 14, seed=1)
    f.add(join(cap_of_hair(-.02), tubes(L, k=.006), k=.004), pink, 'hair', h=.0046, hi=26000, lo=2000, frame=fr, paint=strands(pink, 0xff9cc4))
    for q in sides:
        T = []; o = v3(q * .235, .115, -.03)
        for i in range(9):
            a = i / 9 * 2 * pi; d = v3(math.cos(a) * .045, math.sin(a) * .03, math.sin(a) * .05); T += lock([o, o + v3(q * .07, .05, 0) + d * 1.1, o + v3(q * .125, -.05, 0) + d * 1.5, o + v3(q * .12, -.2, .01) + d * 1.25, o + v3(q * .085, -.31, .03) + d * .8, o + v3(q * (.13 + .03 * math.cos(a)), -.37 - .035 * math.sin(a * 2), .05) + d * .7], [.02, .036, .042, .036, .022, .002], 18, seed=i)
        f.add(tubes(T, k=.007), pink, 'hair', h=.0046, hi=13000, lo=900, frame=fr, paint=strands(pink, 0xffb3d2, (.1, -.28)))
        f.add(ring(.034, .0125).at(q * .24, .125, -.03, (0, 0, q * -62)).bump(lambda p: .002 * np.sin(np.arctan2(p[:, 1] - .125, p[:, 2] + .03) * 18), .003), INK, 'cloth', h=.0035, hi=1400, lo=90, frame=fr)
    stem(f, fr, (0, .222, -.02), .95)
    torso(f, WHITE); f.add(pepper().at(0, .405, .083, (6, 0, -30), .032), 0xe23a30, 'gloss', h=.0016, hi=700, lo=60); jacket(f, 0x211d26, 'leather')
    f.add(pleated(.336, .2, .082, .15), 0xffffff, 'plaid', h=.004, hi=12000, lo=900, uv=lambda p, n: np.column_stack([(np.arctan2(p[:, 0], p[:, 2]) / (2 * pi) + 1) % 1, (p[:, 1] - .2) / .15]))
    f.add(ring(.083, .0085, (1, 1.3, .92)).at(0, .334), INK, 'leather', h=.004, hi=1400, lo=90); f.add(tubes([(np.array([(math.sin(a) * .094, .334, math.cos(a) * .0865), (math.sin(a) * .097, .334, math.cos(a) * .0895)]), [.0052, .003]) for a in np.linspace(0, 2 * pi, 22, endpoint=False)]), SILVER, 'metal', h=.0022, hi=2200, lo=160)
    legs(f, 0xffffff, 'net', uv=True); boots(f, 0x211d26, 0x2b2730, 0xff5f9e, tall=.17, plat=.042)
    e, d = arm(f, [(-.088, .452, 0), (-.165, .5, .015), (-.2, .59, .055)], 0x211d26, 'leather', (.04, .036, .034), 0x2b2730); f_rock(f, e, d, skin, -1)
    e, d = arm(f, [(.088, .452, 0), (.15, .39, .06), (.105, .44, .17)], 0x211d26, 'leather', (.04, .036, .034), 0x2b2730); hand(e, d, (.4, .9, 0), skin, f, 1.15)
    for q in sides: f.add(tubes([(np.array([(q * (.07 + i * .014), .492 - i * .0035 - abs(j) * .004, j * .016)] * 2) + [[0, 0, 0], [q * .002, .007, 0]], [.0055, .001]) for i in range(3) for j in (-1, 0, 1)]), SILVER, 'metal', h=.0022, hi=1400, lo=90)
    mic(f, (.085, .0, .2), .5)
    return f


def strands(a, b, y=(.16, -.1)):
    """Two tones of the same dye, lighter towards the tips."""
    A, B = lin(a), lin(b)
    return lambda p, n, c: A + (B - A) * (sm(y[0], y[1], p[:, 1]) * .8)[:, None] * 1.0


def pepper(): return join(tube([(-.9, .25, 0), (-.3, .42, 0), (.45, .15, 0), (1, -.5, 0)], [.36, .42, .3, .03]), tube([(-.95, .28, 0), (-1.35, .62, 0)], [.14, .1]), k=.12)


def f_rock(f, w, d, skin, side):
    """Horns up."""
    up = v3(0, .1, -1); up = unit(up - d * (up @ d)); a = np.cross(up, d) * side; ls = [(np.array([w - d * .01, w + d * .014, w + d * .034]), [.017, .023, .021])]
    for i in range(4):
        b = w + d * .034 + a * (i - 1.5) * .0125
        if i in (0, 3): ls.append((np.array([b - d * .008, b + d * .03 + a * (i - 1.5) * .004, b + d * .054 + a * (i - 1.5) * .008]), [.0085, .0078, .0072]))
        else: ls.append((curve([b, b + d * .014 - up * .012, b - d * .004 - up * .024, b - d * .014 - up * .016], 6), [.0085, .008]))
    t = w + d * .012 - a * .02; ls.append((curve([t, t - up * .018 + d * .01, w + d * .024 - up * .029 + a * .006], 6), [.0095, .008])); f.add(tubes(ls, k=.006), skin, 'skin', h=.003, hi=2800, lo=170)


def mic(f, at, h):
    o = v3(*at); f.add(lathe([(.07, 0), (.07, .008), (.03, .018), (.01, .026)], .002).at(*o), 0x2b2730, 'metal', h=.004, hi=1200, lo=120); top = v3(.045, h + .035, .205)
    f.add(tubes([(np.array([o + v3(0, .02, 0), v3(.082, h - .05, .2)]), [.0065, .0055]), (np.array([v3(.084, h - .09, .2), v3(.083, h - .055, .2)]), [.0095, .0095])]), SILVER, 'metal', h=.003, hi=1200, lo=90)
    a, b = v3(.098, h - .055, .202), top; f.add(tubes([(np.array([a, b]), [.0115, .0165])]), INK, 'vinyl', h=.003, hi=900, lo=80); d = unit(b - a); c = b + d * .02
    f.add(ball(.0275, *c).bump(lambda p: .0012 * np.sin(p[:, 0] * 900) * np.sin(p[:, 1] * 900) * np.sin(p[:, 2] * 900), .002), SILVER, 'metal', h=.0022, hi=4000, lo=140); f.add(ring(.0275, .0035).at(*(b + d * .012), align(d)), SILVER, 'metal', h=.0025, hi=700, lo=50)
    f.add(tubes([(curve([a, a - d * .02 + v3(.01, -.02, 0), v3(.12, h - .2, .23), v3(.07, h - .32, .2), v3(.115, h - .42, .22), v3(.16, .012, .26)], 40), [.0045])]), INK, 'rubber', h=.003, hi=1800, lo=120)
    s = []
    for i in range(3): s.append((curve([(.083, h - .1, .2), (.083 + .02 * (i - 1), h - .15, .222), (.075 + .032 * (i - 1), h - .22, .215 + .01 * i), (.085 + .036 * (i - 1), h - .28, .225)], 10), [.012, .016, .017, .02]))
    f.add(S(lambda p, g=tubes(s, k=.01): g.f(p), tubes(s).lo, tubes(s).hi), 0xe23a30, 'cloth', h=.0035, hi=2200, lo=160)


def align(d):
    """The turn that takes straight up to d."""
    d = unit(d); x = np.cross([0, 1, 0], d); x = unit(x) if np.linalg.norm(x) > 1e-6 else v3(1, 0, 0); return np.column_stack([x, d, np.cross(x, d)])


# ------------------------------------------------------------------ the small people who glow
SKIN = 0xdcf2cc
def nightlight(name, hip, hd, hands, feet, tilt=(0, 0, 0), look=(0, 0), shut=False, up=1, curl=1, face=True):
    """Hip, head, hands and feet, and he is anybody. A drop of light with legs."""
    f = Figure(name); hip, hd = v3(*hip), v3(*hd); R = rot(*tilt); sh = hip + (hd - hip) * .52; fr = (R, hd)
    d = unit(hd - hip); b = [ball(1, 0, 0, 0, (.155, .175, .14)).at(*(hip + d * .05), align(d)), tubes([(np.array([hip + d * .06, sh, sh + (hd - sh) * .6]), [.13, .105, .085])])]
    rt = R @ v3(1, 0, 0) if abs(tilt[2]) < 120 else v3(1, 0, 0); ax = v3(1, 0, 0) if abs(d @ v3(1, 0, 0)) < .7 else v3(0, 0, 1); ls = []
    for i, h in enumerate(hands):
        q = 1 if i == 0 else -1; h = v3(*h); s = sh + ax * q * .085; e = (s + h) / 2 + ax * q * .045 - d * .03 * up; ls += [(curve([s, e, h], 10), [.052, .046, .044, .05]), (curve([h, h + unit(h - e) * .02 + v3(0, .03, .012)], 4), [.02, .017])]
    for i, h in enumerate(feet):
        q = 1 if i == 0 else -1; h = v3(*h); s = hip + ax * q * .075 - d * .05; k = (s + h) / 2 + v3(0, .03, 0); ls.append((curve([s, k, h], 10), [.075, .064, .058, .064]))
    body = join(*b, tubes(ls, k=.03), k=.05); f.add(body, SKIN, 'glow', h=.0062, hi=9000, lo=900, paint=blush([(*v3(*h), .05) for h in list(hands) + list(feet)], 0xffc09a, .38))
    # The head: rounder than an egg, with one curl of light on top.
    c = [(0, .15, -.02), (.0, .245, -.03), (.035 * curl, .3, -.03), (.085 * curl, .305, -.022), (.088 * curl, .27, -.018)]
    h = join(ball(1, 0, 0, 0, (.247, .212, .222)), *[ball(.12, q * .11, -.065, .07) for q in sides], tube(c, [.1, .05, .03, .023, .014], 18), k=.1)
    f.add(h, SKIN, 'glow', h=.0062, hi=9000, lo=900, frame=fr, paint=blush([(q * .152, -.058, .175, .05) for q in sides], 0xff9a86, .7))
    if face:
        a, e = look
        for q in sides:
            x = q * .078 + a * .02; g = lambda x, y: float(np.linspace(.1, .3, 200)[np.argmin(np.abs(h.f(np.column_stack([np.full(200, x), np.full(200, y), np.linspace(.1, .3, 200)]).astype(F))))])
            y = -.012 + e * .02
            if shut: P = [(x + t * .026, y - .012 * (1 - t * t)) for t in np.linspace(-1, 1, 9)]; f.add(tubes([(np.array([(u, w, g(u, w)) for u, w in P]), [.0035, .006, .0035])]), INK, 'gloss', h=.0022, hi=900, lo=60, frame=fr)
            else: f.add(ball(1, x, y, g(x, y) - .003, (.0185, .0245, .0105)), INK, 'gloss', h=.0025, hi=1100, lo=70, frame=fr); f.add(ball(1, x - .005, y + .009, g(x, y) + .0062, (.0058, .0068, .0026)), 0xffffff, 'gloss', h=.0012, hi=300, lo=16, frame=fr)
        P = [(a * .02 + t * .016, -.05 + e * .02 - .0075 * (1 - t * t)) for t in np.linspace(-1, 1, 9)]; f.add(tubes([(np.array([(u, w, g(u, w)) for u, w in P]), [.0022, .0042, .0022])]), 0x6b3f46, 'gloss', h=.0018, hi=700, lo=40, frame=fr)
    f.head = fr; f.up = up
    return f


def cup(f, at, k=1.0, color=0xf4e2c4, fr=None):
    o = v3(*at); s = lathe([(.07, 0), (.078, .004), (.098, .06), (.103, .15), (.1, .156), (.092, .15), (.088, .06), (.06, .02), (0, .018)], .002); s = join(s, tube([(.095, .125, 0), (.145, .125, 0), (.155, .07, 0), (.09, .045, 0)], [.0125, .0135, .0125], 16), k=.008); s = s.at(*o, k=k); line = o[1] + .05 * k; drip = lambda p: line + .008 * k * np.sin(np.arctan2(p[:, 0] - o[0], p[:, 2] - o[2]) * 5) + .005 * k * np.sin(np.arctan2(p[:, 0] - o[0], p[:, 2] - o[2]) * 9)
    f.add(S(lambda p: np.maximum(s.f(p), drip(p) - p[:, 1]), s.lo, s.hi), color, 'ceramic', h=.0034, hi=6000, lo=420); f.add(S(lambda p: np.maximum(s.f(p) + .0012, p[:, 1] - drip(p)), s.lo, s.hi), 0xc48058, 'cloth', h=.0034, hi=2400, lo=160)
    def latte(p, n, c):
        x, z = (p[:, 0] - o[0]) / (.09 * k), (p[:, 2] - o[2]) / (.09 * k); r = np.hypot(x, z); hrt = np.abs(np.sin((z + np.abs(x) * .9) * 10)) * (np.abs(x) < .62 - np.abs(z) * .45); w = sm(.35, .6, hrt * (r < .8)); return lin(0x8a4d28) * (1 - w[:, None]) + lin(0xf7e2c0) * w[:, None]
    f.add(can(.091, .091, .008, .002, .134).at(*o, k=k), 0xffffff, 'ceramic', h=.0026, hi=3500, lo=140, paint=latte)


def sip():
    f = nightlight('sip', (0, .165, -.07), (0, .64, -.03), [(.1, .335, .2), (-.1, .335, .2)], [(.17, .066, .3), (-.17, .066, .3)], (6, 0, 4)); cup(f, (0, .262, .235)); return f



def bass(f, body, shape='guitar', at=(0, .33, .125), lean=33, k=1.0, guard=WHITE, neck_c=0xd9a066, strap=0x2b2730):
    """A guitar with everything on it. Built lying along x, neck to the right."""
    if shape == 'guitar': o = [(-.17, .0), (-.165, .05), (-.13, .078), (-.085, .066), (-.05, .052), (-.01, .062), (.045, .088), (.07, .078), (.05, .045), (.05, .02), (.05, -.02), (.06, -.05), (.085, -.075), (.06, -.092), (.01, -.07), (-.045, -.056), (-.09, -.078), (-.14, -.08), (-.167, -.05)]
    else: o = [(-.18, .02), (-.17, .065), (-.12, .085), (-.05, .06), (.0, .07), (.075, .115), (.105, .108), (.07, .05), (.055, .02), (.055, -.02), (.075, -.06), (.055, -.078), (-.01, -.06), (-.07, -.085), (-.14, -.105), (-.175, -.07), (-.185, -.02)]
    sm_ = curve(o + [o[0]], 80)[:-1]; R = rot(-8, 0, 0) @ rot(0, 0, lean); o0 = v3(*at); fr = (R * 1.0, o0); L = .3 * k
    z = .017; f.add(plate(sm_ * k, .036, .012), body, 'gloss', h=.0034, hi=4200, lo=260, frame=fr); f.add(plate([(x * k, y * k) for x, y in [(-.06, -.012), (-.05, -.05), (0, -.052), (.045, -.045), (.05, .03), (.03, .045), (.0, .03), (-.03, .012)]], .004, .0015).at(0, 0, z + .001), guard, 'vinyl', h=.0022, hi=900, lo=60, frame=fr)
    f.add(block(L + .06, .026, .018, .006, .04 + (L + .06) / 2 - .02, 0, z + .001), neck_c, 'wood', h=.003, hi=900, lo=60, frame=fr); f.add(block(L + .04, .025, .006, .002, .05 + (L + .04) / 2 - .02, 0, z + .0115), 0x4a2c22, 'wood', h=.0026, hi=700, lo=40, frame=fr)
    hx = .04 + L + .035; f.add(plate(curve([(hx, -.014), (hx + .02, -.022), (hx + .08, -.012), (hx + .092, .012), (hx + .07, .03), (hx + .02, .026), (hx, .014), (hx, -.014)], 40)[:-1], .014, .004).at(0, 0, z - .002), body if shape != 'guitar' else neck_c, 'gloss', h=.003, hi=1000, lo=70, frame=fr)
    t = [tubes([(np.array([(hx + .018 + i * .016, .02, z - .002), (hx + .018 + i * .016, .043, z - .002)]), [.004, .004]), (np.array([(hx + .018 + i * .016, .044, z - .002), (hx + .018 + i * .016, .048, z - .002)]), [.0072, .0072])]) for i in range(4)]
    fr_ = [tubes([(np.array([(x, -.012, z + .0145), (x, .012, z + .0145)]), [.0011, .0011])]) for x in [.07 + L * (1 - .87 ** i) * 1.25 for i in range(9)]]; strings = tubes([(np.array([(-.075 * k, -.0085 + i * .0057, z + .017), (hx + .02 + i * .014, -.007 + i * .006, z + .014)]), [.001]) for i in range(4)])
    f.add(join(*t, *fr_, strings, block(.022, .04, .012, .003, -.078 * k, 0, z + .008), *[can(.0085, .0075, .011, .002).at(-.1 * k + i * .02, -.045 * k - i * .004, z, (90, 0, 0)) for i in range(3)]), SILVER, 'metal', h=.0021, hi=6000, lo=240, frame=fr)
    f.add(join(*[block(.018, .036, .008, .004, x * k, 0, z + .007) for x in (-.04, .015)]), INK, 'vinyl', h=.0024, hi=700, lo=50, frame=fr)
    p = lambda x, y, z=0: tuple(R @ v3(x, y, z) + o0)
    f.add(S(lambda q, g=tubes([(curve([p(-.17 * k, 0), (-.12, .4, -.03), (-.09, .47, -.055), (.02, .5, -.05), (.09, .485, .045), p(.07 * k, .09 * k)], 26), [.011])]): g.f(q), [-.22, .2, -.12], [.22, .56, .2]), strap, 'leather', h=.004, hi=1800, lo=140)
    return R, o0


def poblana():
    f = Figure('poblana'); skin = 0xd99a6c; green = 0x3fa650; R = rot(3, -8, 6); fr = (R, HEAD); head(f, 0xffffff, fr); neck(f, skin); L = []
    # A bob, turned under at the jaw, with a blunt fringe.
    for i in range(23):
        a = 62 + i * (360 - 124) / 22; s = 1 if a < 180 else -1; back = abs(a - 180) < 70; L += lock([on(a, 70, 1.04), on(a, 34, 1.1), on(a, -4, 1.17), on(a, -34, 1.22 if not back else 1.16), on(a - s * 7, -58, 1.16 if not back else 1.02)], [.026, .036, .041, .036, .008], 14, seed=i, twist=.7)
    for i in range(9): a = -50 + i * 12.5; L += lock([on(a * .5, 76, 1.05), on(a * .9, 50, 1.12), on(a, 28, 1.14), on(a * 1.02, 10 - (i % 2) * 2, 1.115)], [.024, .034, .031, .011], 11, seed=i, twist=.6)
    f.add(join(cap_of_hair(-.03), tubes(L, k=.006), k=.004), green, 'hair', h=.0046, hi=36000, lo=2300, frame=fr, paint=strands(green, 0x9bdc5c, (.02, -.2))); stem(f, fr, (0, .22, -.02), 1.1, -.05)
    for q in (1,): f.add(plate([(math.cos(a) * r, math.sin(a) * r) for a, r in [(i / 10 * 2 * pi + pi / 2, .036 if i % 2 == 0 else .018) for i in range(10)]], .012, .005).at(.198, .1, .115, (0, 58, 12)), 0xffd24a, 'gloss', h=.0025, hi=900, lo=60, frame=fr)
    s = torso(f, 0x1d1922, grow=.004, high=.5)
    # An oversized jumper with a rolled hem, over a corduroy skirt.
    b = tubes([(np.array([(0, .315, 0), (0, .37, .002), (0, .445, 0)]), [.1, .098, .082])]); b = join(b, tubes([(np.array([(-.085, .445, 0), (.085, .445, 0)]), [.045, .045])]), k=.05); b = S(lambda p, g=b: g.f(p * np.array([1, 1, 1.12], F)), b.lo, b.hi).bump(lambda p: .0016 * np.sin(np.arctan2(p[:, 0], p[:, 2]) * 60), .003); b = cut(b, S(lambda p: p[:, 1] - .295, [-1, 0, -1], [1, .295, 1]), ball(.066, 0, .522, .01), k=.006)
    f.add(b, 0xffffff, 'stripe', h=.004, hi=10000, lo=700, uv=lambda p, n: np.column_stack([(np.arctan2(p[:, 0], p[:, 2]) / (2 * pi) + 1) % 1, p[:, 1] * 2.2])); f.add(ring(.062, .013, (1, 1, .95)).at(0, .488, .004, (10, 0, 0)), 0x7a4fb0, 'cloth', h=.004, hi=1200, lo=90)
    f.add(pleated(.312, .205, .094, .13, 40, .004, .008), 0xc4852f, 'cloth', h=.0038, hi=11000, lo=600); legs(f, 0xffffff, 'stripe', uv=True); boots(f, 0xf7efe0, 0xf7efe0, 0x3fa650, tall=.115, plat=.036, mat='leather', toe=0xf7efe0)
    R2, o = bass(f, 0xe5432f, 'guitar', (-.02, .335, .135), 30)
    for q, pts in ((1, [(.092, .448, 0), (.185, .39, .05), tuple(R2 @ v3(.245, -.03, .0) + o)]), (-1, [(-.092, .448, 0), (-.185, .36, .07), tuple(R2 @ v3(-.075, .055, .055) + o)])):
        c = curve(pts, 14); f.add(tubes([(c, [.045, .042, .037])]).bump(folds(pts[1], r=.06)), 0xffffff, 'stripe', h=.0038, hi=4000, lo=260, uv=lambda p, n, c=c: np.column_stack([0 * p[:, 0] + .5, along(p, c) * 2.2])); d = unit(c[-1] - c[-3]); f.add(tubes([(np.array([c[-1] - d * .008, c[-1] + d * .01]), [.04, .036])]), 0x7a4fb0, 'cloth', h=.004, hi=900, lo=70)
        if q > 0: hand(c[-1] + d * .012, R2 @ v3(-.1, 1, .25), R2 @ v3(0, 0, -1), skin, f, 1.0, side=-1)
        else: hand(c[-1] + d * .012, R2 @ v3(.35, -1, -.12), R2 @ v3(0, 0, 1), skin, f, .45, side=1)
    return f


def habanera():
    f = Figure('habanera'); skin = 0x9a6240; orange = 0xf5862a; R = rot(2, 5, 3); fr = (R, HEAD); head(f, 0xffffff, fr); neck(f, skin); L = []
    for i in range(17):
        a = 74 + i * (360 - 148) / 16; s = 1 if a < 180 else -1; w = math.sin(i * 2.4) * 5; e = -.28 - .05 * math.cos(i * 1.7); o = on(a, -20, 1.17); L += lock([on(a, 66, 1.04), on(a, 30, 1.1), on(a + w, -8, 1.17), v3(o[0] * 1.08, -.2, o[2] * 1.05 - .02), v3(o[0] * 1.02 + .01 * s, e, o[2] * 1.1 - .015), v3(o[0] * 1.16, e - .075, o[2] * 1.1)], [.026, .037, .042, .042, .032, .003], 20, seed=i, twist=2.0)
    for q in sides:
        for i in range(4): L += lock([on(q * 6, 76, 1.05), on(q * (14 + i * 10), 56, 1.12), on(q * (24 + i * 13), 34, 1.13), on(q * (40 + i * 13), 12 - i * 7, 1.12), on(q * (50 + i * 11), -4 - i * 12, 1.13)], [.026, .035, .034, .024, .003], 14, seed=i)
        # Two buns, wound up like cinnamon rolls.
        c = v3(q * .145, .205, -.045); d = unit(v3(q * .62, 1, -.1)); A = align(d); t = np.linspace(0, 1, 46); L.append((np.array([c + A @ v3(math.cos(a * 15) * .062 * (1 - a * .82), .004 + a * .06, math.sin(a * 15) * .062 * (1 - a * .82)) for a in t]), [.03, .028, .022]))
    f.add(join(cap_of_hair(-.05), tubes(L, k=.006), k=.004), orange, 'hair', h=.0048, hi=42000, lo=2600, frame=fr, paint=strands(orange, 0xffd15c, (.05, -.34))); stem(f, fr, (0, .222, -.02), .9)
    torso(f, 0xf7ecd6); jacket(f, 0x1f8a86, 'gloss', open_=.03, low=.305, grow=.022, trim=BRASS)
    f.add(S(lambda p, g=ring(.098, .015, (1, 1, .9)).at(0, .312): np.maximum(g.f(p) - .0016 * np.sin(np.arctan2(p[:, 0], p[:, 2]) * 70), .034 - np.abs(p[:, 0]) * (p[:, 2] > 0) - (p[:, 2] <= 0)), [-.12, .29, -.11], [.12, .335, .11]), 0xf2a23c, 'cloth', h=.0036, hi=2600, lo=160)
    f.add(join(tubes([(np.array([(0, .32, 0), (0, .29, 0)]), [.08, .085])]), *[tube([(q * .046, .3, 0), (q * .055, .22, .008), (q * .06, .12, .002)], [.056, .052, .056]) for q in sides], k=.02).bump(folds((.0, .19, .04), .003, 80, .09), .004), 0xffffff, 'check', h=.0045, hi=7000, lo=420, uv=lambda p, n: np.column_stack([(np.arctan2(p[:, 0], p[:, 2]) / (2 * pi) + 1) % 1, p[:, 1] * 2.6]))
    boots(f, 0xf7efe0, 0xf5862a, 0x1f8a86, x=.066, tall=.15, plat=.046); R2, o = bass(f, 0x1f1a26, 'bass', (-.03, .32, .145), 34, 1.12, 0xf7efe0, 0x8a4f32, 0xf2a23c)
    for q, pts in ((1, [(.095, .452, 0), (.19, .4, .06), tuple(R2 @ v3(.29, -.032, .0) + o)]), (-1, [(-.095, .452, 0), (-.19, .365, .08), tuple(R2 @ v3(-.075, .06, .058) + o)])):
        e, d = arm(f, pts, 0x1f8a86, 'gloss', (.046, .042, .037), 0xf2a23c)
        if q > 0: hand(e + d * .006, R2 @ v3(-.1, 1, .25), R2 @ v3(0, 0, -1), skin, f, 1.0, side=-1)
        else: hand(e + d * .006, R2 @ v3(.35, -1, -.12), R2 @ v3(0, 0, 1), skin, f, .4, side=1)
    for q in sides: f.add(ring(.03, .0045).at(q * .232, -.115, .005, (90, q * 70, 0)), BRASS, 'metal', h=.0024, hi=900, lo=70, frame=fr)
    return f


def cayenne():
    f = Figure('cayenne'); skin = 0xf8cfa8; red = 0xe03a24; R = rot(-3, 0, -7); H = HEAD + v3(0, -.03, -.03); fr = (R, H); head(f, 0xffffff, fr); f.add(tube([(0, .4, -.03), (0, .54, -.03)], [.036, .034]), skin, 'skin', h=.005, hi=700, lo=60); L = []
    # Shaved at the sides, and a row of spikes that took an hour.
    f.add(join(cut(ball(1, 0, .012, -.012, HR + .007), ball(1, 0, -.075, .19, (.2, .19, .16)), half((0, 1, -1), -.02), k=.02), k=.012).bump(lambda p: .0014 * np.sin(np.arctan2(p[:, 2], p[:, 1] + .1) * 90 + p[:, 0] * 30), .003), 0x7c2016, 'hair', h=.0042, hi=14000, lo=700, frame=fr)
    M = []
    for i in range(9):
        e = 38 + i * 19.5; c = v3(0, .012, -.012); d = v3(0, math.sin(math.radians(e)), math.cos(math.radians(e))); o = c + d * (HR + .004); l = .2 - abs(i - 3.2) * .012; tip = o + unit(d + v3(0, .22, -.12)) * l
        for j in range(5): a = (j - 2) * .016; M.append((curve([o + v3(a, 0, 0) - d * .03, o + v3(a * 1.3, 0, 0) + (tip - o) * .35, tip + v3(a * .12, 0, 0)], 9), [.02, .021, .0022]))
    f.add(tubes(M, k=.008), red, 'hair', h=.0046, hi=20000, lo=1500, frame=fr, paint=lambda p, n, c: lin(red) + (lin(0xffc53d) - lin(red)) * sm(.235, .37, np.sqrt((p[:, 1] - .01) ** 2 + p[:, 2] ** 2))[:, None])
    f.add(join(ring(.026, .0042).at(.23, -.085, .0, (90, 80, 0)), *[ball(.0075, q * .236, -.0 - i * .018, .012 - i * .004) for q in sides for i in range(2)]), SILVER, 'metal', h=.0024, hi=900, lo=70, frame=fr)
    # Sitting on a stool behind a small kit.
    dz = v3(0, -.04, -.04); mv = lambda s: s.at(*dz)
    k = Figure('x'); torso(k, 0xf5a52c); jacket(k, 0xffffff, 'denim', open_=.036, low=.315, grow=.013, trim=None, lapel=True); boots(k, 0xc8302a, WHITE, WHITE, tall=.13, plat=.03, toe=WHITE)
    for i, q in enumerate(k.parts):
        if q['m'] == 'denim': q['uv'] = lambda p, n: np.column_stack([(np.arctan2(p[:, 0], p[:, 2]) / (2 * pi) + 1) % 1, p[:, 1] * 2])
        if q['frame'] and q['frame'][1][1] == 0: s = np.sign(q['frame'][1][0]); q['frame'] = (rot(0, 16 * s, 0), v3(s * .15, 0, .1))
        else: R_, o_ = q['frame'] or (np.eye(3), v3(0, 0, 0)); q['frame'] = (R_, v3(*o_) + dz)
        f.parts.append(q)
    f.add(join(ball(.1, 0, .265, -.04, (1, .72, .92)), *[tube([(q * .05, .262, -.02), (q * .125, .255, .07), (q * .15, .1, .095)], [.056, .05, .036]) for q in sides], k=.03), 0x26202c, 'cloth', h=.0045, hi=5000, lo=300)
    f.add(join(*[tube([(0, .17, -.05), (math.sin(a) * .1, .006, -.05 + math.cos(a) * .1)], [.008, .008]) for a in (0.6, 2.7, 4.8)]), SILVER, 'metal', h=.003, hi=900, lo=60); f.add(can(.082, .082, .035, .012, .17).at(0, 0, -.05), 0x2b2730, 'leather', h=.004, hi=1200, lo=90)
    drum(f, (0, .135, .275), .13, .15, (90, 0, 0), 0x17807c, front=True); drum(f, (-.235, .285, .2), .082, .07, (16, 0, -8), 0x17807c); drum(f, (.0, .325, .245), .068, .065, (24, 0, 0), 0x17807c)
    m = []; legs_ = lambda x, z, h: [(np.array([(x, .06, z), (x + math.sin(a) * .06, .004, z + math.cos(a) * .06)]), [.0042]) for a in (0.3, 2.4, 4.5)]
    for x, z, h in ((-.33, .1, .52), (.3, .16, .4), (-.235, .2, .25)): m += [(np.array([(x, .02, z), (x, h, z)]), [.0055, .0045])] + legs_(x, z, h)
    f.add(tubes(m), SILVER, 'metal', h=.003, hi=3600, lo=280)
    for x, y, z, r, t in ((-.33, .515, .1, .108, (10, 0, 9)), (.3, .395, .16, .085, (6, 0, -6)), (.3, .381, .16, .085, (6, 0, -6))): f.add(lathe([(r, 0), (r, .0025), (r * .35, .013), (r * .2, .024), (0, .026), (0, .023), (r * .3, .01), (0, .009)][:5], .001).bump(lambda p, c=v3(x, y, z): .0006 * np.sin(np.sqrt(((p) ** 2)[:, [0, 2]].sum(1)) * 900), .001).at(x, y, z, t), 0xf2bd4a, 'metal', h=.0026, hi=3600, lo=160)
    tips = [v3(.085, .395, .2), v3(-.19, .47, .17)]
    for q, pts in ((1, [(.088, .412, -.04), (.17, .36, .02), (.155, .4, .1)]), (-1, [(-.088, .412, -.04), (-.18, .4, .01), (-.2, .46, .08)])):
        c = curve(pts, 12); f.add(tubes([(c, [.034, .029, .025])]), skin, 'skin', h=.004, hi=2200, lo=180); d = unit(c[-1] - c[-3]); f.add(tubes([(np.array([c[-1] - d * .012, c[-1] - d * .0]), [.031, .031])]), INK, 'leather', h=.0035, hi=700, lo=60); aim = tips[0] if q > 0 else tips[1]; hand(c[-1], unit(aim - c[-1]) + v3(0, .1, 0), (0, 1, .1), skin, f, 1.3, side=-q)
        g = c[-1] + d * .026; e = aim if q > 0 else aim + v3(-.06, .09, .0); u = unit(e - g); f.add(join(tubes([(np.array([g - u * .05, e]), [.0062, .0045])]), ball(.0085, *e, (1, 1, 1)), k=.005), 0xe0ad72, 'wood', h=.0028, hi=700, lo=50)
    return f


def drum(f, at, r, h, turn, color, front=False):
    fr = (rot(*turn), v3(*at)); y = -h / 2; f.add(can(r, r, h, .002, y), color, 'gloss', h=.0045, hi=3000, lo=140, frame=fr, paint=lambda p, n, c: c * (.75 + .5 * (np.sin(p[:, 0] * 700 + np.sin(p[:, 1] * 300) * 3) * np.sin(p[:, 2] * 760) > .8))[:, None])
    f.add(can(r * .955, r * .955, h + .008, .002, y - .004), 0xf9f1e0, 'vinyl', h=.004, hi=1600, lo=90, frame=fr, paint=None); f.add(join(ring(r, .0065).at(0, h / 2, 0), ring(r, .0065).at(0, -h / 2, 0), *[tubes([(np.array([v3(math.cos(a) * (r + .008), -h / 2, math.sin(a) * (r + .008)), v3(math.cos(a) * (r + .008), h / 2, math.sin(a) * (r + .008))]), [.0032]), (np.array([v3(math.cos(a) * (r + .004), -.012, math.sin(a) * (r + .004)), v3(math.cos(a) * (r + .004), .012, math.sin(a) * (r + .004))]), [.008])]) for a in np.linspace(0, 2 * pi, 8, endpoint=False)]), SILVER, 'metal', h=.0032, hi=5000, lo=300, frame=fr)
    if front: f.add(pepper().at(0, h / 2 + .005, .0, (-90, 0, 28), .062), 0xe03a24, 'gloss', h=.0028, hi=1400, lo=90, frame=fr)


def star(r, inner=.58, n=5): return [(math.cos(a) * q, math.sin(a) * q) for a, q in ((i / (2 * n) * 2 * pi + pi / 2, r if i % 2 == 0 else r * inner) for i in range(2 * n))]
def hug():
    f = nightlight('hug', (0, .3, 0), (0, .77, 0), [(.155, .45, .195), (-.155, .43, .195)], [(.085, .06, .035), (-.085, .06, .035)], (8, 0, -6), curl=-1)
    P = np.array(star(.2), F)
    # A cushion, not a biscuit: fattest in the middle and stitched round the edge.
    def cushion(p):
        q = p.copy(); q[:, 2] = 0; fl = plate(star(.2), .5, .004); e = -(fl.f(q)); e = np.clip(e, 0, .1); T = .07 * np.sqrt(np.clip(e / .1, 0, 1)) + .008
        return np.maximum((np.abs(p[:, 2]) - T) * .55, fl.f(q) - .008)
    s = S(cushion, [-.215, -.18, -.085], [.215, .215, .085]).at(0, .435, .205, (-6, 0, 9)); f.add(s, 0xffc93c, 'cloth', h=.0044, hi=9000, lo=700)
    e = np.vstack([[*p, 0] for p in np.vstack([P, P[:1]])]); st = []
    for a, b in zip(e[:-1], e[1:]):
        for t in np.linspace(.08, .92, 7): c = a + (b - a) * t; d = unit(b - a); st.append((np.array([c * 1.0 - d * .0045, c + d * .0045]), [.0028]))
    f.add(tubes(st).at(0, .435, .205, (-6, 0, 9)).fat(.0062), 0xd98a1e, 'cloth', h=.003, hi=2600, lo=200)
    for q in sides: f.add(ball(1, q * .038, .0, .0, (.0085, .011, .005)).at(0, .44, .284, (-6, 0, 9)), INK, 'gloss', h=.0022, hi=300, lo=24)
    return f
def flip():
    f = nightlight('flip', (.01, .73, 0), (0, .3, .02), [(.25, .055, .07), (-.25, .055, .07)], [(.17, 1.02, .1), (-.2, .95, -.08)], (0, 0, 180), up=-1)
    for at, d in (((.17, 1.02, .1), (.55, .85, .3)), ((-.2, .95, -.08), (-.66, .72, -.25))):
        a, d = v3(*at), unit(d); f.add(join(tubes([(np.array([a - d * .085, a + d * .004]), [.069, .072])]), ball(.071, *(a + d * .012)), k=.01), 0xffffff, 'sock', h=.0042, hi=4000, lo=500, uv=lambda p, n, d=d: np.column_stack([0 * p[:, 0] + .5, p @ d * 2])); f.add(ring(.069, .0125).at(*(a - d * .08), align(d)), 0xe8553f, 'cloth', h=.004, hi=1200, lo=90)
    return f
def nap():
    f = nightlight('nap', (.2, .15, 0), (-.25, .285, .02), [(-.1, .13, .19), (-.2, .14, .2)], [(.5, .1, .05), (.5, .12, -.07)], (0, 0, 74), shut=True)
    f.add(ball(1, -.3, .075, .0, (.235, .085, .2)).bump(lambda p: .006 * np.sin(p[:, 0] * 30) * np.sin(p[:, 2] * 26), .008), 0xfdf3e0, 'cloth', h=.005, hi=5000, lo=300)
    ang = lambda p: np.arctan2(p[:, 1] - .06, p[:, 2] / 1.25)
    def bed(p): x = np.maximum(p[:, 0] - .4, 0); return np.maximum(np.maximum((np.sqrt((p[:, 1] - .06) ** 2 + (p[:, 2] / 1.25) ** 2 + x ** 2) - .2) * .8, .03 - p[:, 0]), -p[:, 1])
    puff = lambda p: .013 * (np.abs(np.sin(p[:, 0] / .0775 * pi)) * np.abs(np.sin(ang(p) / (pi / 8) * pi))) ** .5
    f.add(S(bed, [.03, 0, -.27], [.62, .28, .27]).bump(puff, .014), 0xffffff, 'quilt', h=.0046, hi=16000, lo=1400, uv=lambda p, n: np.column_stack([p[:, 0] / .62, np.clip(ang(p) / pi, 0, 1)]))
    f.add(S(lambda p: np.sqrt(((np.sqrt((p[:, 1] - .06) ** 2 + (p[:, 2] / 1.25) ** 2) - .203) * .9) ** 2 + (p[:, 0] - .035) ** 2) - .021, [0, 0, -.29], [.07, .3, .29]), 0xf7ecd6, 'cloth', h=.0045, hi=2600, lo=200)
    return f
def mug():
    f = nightlight('mug', (0, .3, 0), (0, .66, .02), [(.17, .47, .235), (-.17, .47, .235)], [(.08, .15, .06), (-.08, .15, .06)], (4, 0, 7), look=(0, -.2))
    s = lathe([(.2, .0), (.235, .012), (.262, .05), (.27, .43), (.278, .445), (.268, .457), (.255, .445), (.248, .06), (0, .045)], .003); s = join(s, tube([(.262, .35, 0), (.39, .36, 0), (.42, .24, 0), (.375, .13, 0), (.262, .125, 0)], [.03, .031, .03], 26), k=.02); f.add(s, 0xdb5239, 'ceramic', h=.0055, hi=9000, lo=800); f.add(ring(.268, .0105).at(0, .45, 0), 0xfaf0de, 'ceramic', h=.004, hi=2600, lo=200)
    f.add(both(plate(curve([(0, -.075), (-.085, .015), (-.06, .07), (-.015, .055), (0, .03), (.015, .055), (.06, .07), (.085, .015), (0, -.075)], 44)[:-1], .3, .003).at(0, .22, .25), lathe([(.264, 0), (.272, .43)], .003)), 0xfaf0de, 'ceramic', h=.004, hi=2400, lo=200)
    return f
def read():
    f = nightlight('read', (0, .165, -.09), (0, .64, -.05), [(.165, .32, .2), (-.165, .32, .2)], [(.13, .062, .32), (-.13, .062, .32)], (15, 0, -3), look=(0, -.5)); Rb = rot(-32, 0, 0); o = v3(0, .335, .235)
    for q in sides:
        fr = (Rb @ rot(0, q * -16, 0), o); f.add(block(.158, .215, .009, .003, q * .08, 0, 0), 0x5b4596, 'cloth', h=.0034, hi=1200, lo=60, frame=fr)
        page = S(lambda p, q=q: np.maximum(np.maximum(np.abs(p[:, 0] - q * .076) - .072, np.abs(p[:, 1]) - .1), np.abs(p[:, 2] + .013 + .006 * np.sin(np.abs(p[:, 0]) * 20)) - .009) - .0012, [-.16, -.11, -.05], [.16, .11, .02]); f.add(page, 0xfdf5e2, 'cloth', h=.0028, hi=2400, lo=90, frame=fr)
        f.add(tubes([(np.array([(q * .02, .075 - i * .02, -.0295), (q * (.13 - (i * 37 % 5) * .008), .075 - i * .02, -.0292)]), [.0021]) for i in range(8)]), 0x7a6a70, 'cloth', h=.0018, hi=900, lo=40, frame=fr)
    f.add(plate(star(.036), .006, .002).at(-.085, .01, .006), 0xffcf4a, 'gold', h=.0022, hi=500, lo=40, frame=(Rb @ rot(0, 16, 0), o))
    fr = f.head; f.add(join(*[ring(.052, .0068).at(q * .08, -.02, .236, (90 - 8, q * 14, 0)) for q in sides], tube([(-.03, -.012, .247), (0, -.004, .252), (.03, -.012, .247)], [.0058]), *[tube([(q * .131, -.012, .222), (q * .2, .0, .15), (q * .245, .005, .04)], [.0058]) for q in sides], k=.004), 0x6b4226, 'gloss', h=.003, hi=3600, lo=260, frame=fr); return f
def chin():
    f = nightlight('chin', (0, .14, -.3), (0, .39, .1), [(.125, .19, .19), (-.125, .19, .19)], [(.1, .43, -.44), (-.11, .3, -.52)], (-6, 0, 5), look=(0, .5)); return f


def hop():
    # Not for sale: he is somewhere different in the room every day, waving.
    return nightlight('hop', (0, .3, 0), (0, .77, 0), [(.3, .72, .05), (-.2, .3, .1)], [(.085, .06, .035), (-.085, .06, .035)], (2, 0, -9), curl=1)
def cactus():
    f = Figure('cactus'); ribs = lambda o, n=11, a=.011: (lambda p: a * np.abs(np.cos(np.arctan2(p[:, 0] - o[0], p[:, 2] - o[2]) * n / 2)) ** .7)
    f.add(lathe([(.155, 0), (.165, .008), (.198, .2), (.215, .2), (.222, .212), (.222, .262), (.212, .27), (.198, .262), (.194, .225), (0, .225)], .003), 0xc9683f, 'cloth', h=.0045, hi=5000, lo=420, paint=lambda p, n, c: c * (.92 + .12 * np.sin(p[:, 1] * 160 + np.sin(p[:, 0] * 30)))[:, None]); g = np.random.default_rng(1)
    f.add(join(*[ball(.017 + g.random() * .012, math.cos(a) * r, .232, math.sin(a) * r) for a, r in zip(g.random(60) * 6.28, .19 * np.sqrt(g.random(60)))], k=.0), 0xd8c4a0, 'ceramic', h=.004, hi=4000, lo=200)
    b = tubes([(np.array([(0, .22, 0), (0, .45, 0), (0, .63, 0)]), [.125, .15, .135])]).bump(ribs((0, 0, 0), 13), .012); arms = tubes([(curve([(.12, .4, 0), (.225, .4, 0), (.25, .47, 0), (.25, .56, 0)], 16), [.05, .056, .05]), (curve([(-.12, .47, 0), (-.215, .47, 0), (-.235, .53, 0), (-.235, .6, 0)], 16), [.045, .05, .045])]).bump(lambda p: .005 * np.abs(np.cos(np.arctan2(np.abs(p[:, 0]) - .245, p[:, 2]) * 4)), .006); s = join(b, arms, k=.02); f.add(s, 0x4e9a58, 'vinyl', h=.0045, hi=14000, lo=1100, paint=lambda p, n, c: c * (.78 + .5 * sm(.25, .75, p[:, 1]))[:, None])
    t = []
    for i in range(13):
        a = (i + .5) / 13 * 2 * pi
        for y in np.arange(.29, .66, .052):
            if abs(math.sin(a / 2)) < .34 and .42 < y < .62: continue
            o = v3(math.sin(a), 0, math.cos(a)) * (.166 if y < .6 else .15) + v3(0, y, 0)
            for j in range(3): d = unit(v3(math.sin(a + (j - 1) * .7), (j == 1) * .5 - .1, math.cos(a + (j - 1) * .7))); t.append((np.array([o - d * .004, o + d * .024]), [.0024, .0008]))
    f.add(tubes(t), 0xfdf5e2, 'vinyl', h=.0022, hi=8000, lo=300)
    for q in sides: f.add(ball(1, q * .05, .53, .158, (.0155, .021, .009)), INK, 'gloss', h=.0024, hi=800, lo=50); f.add(ball(1, q * .05 - .004, .538, .1665, (.0048, .0056, .0024)), 0xffffff, 'gloss', h=.0011, hi=240, lo=12); f.add(ball(1, q * .088, .493, .142, (.022, .013, .008)), 0xff8d7a, 'vinyl', h=.0026, hi=500, lo=40)
    f.add(tube([(-.018, .5, .161), (0, .491, .164), (.018, .5, .161)], [.0024, .0042, .0024]), INK, 'gloss', h=.0018, hi=500, lo=30); 
    # A straw hat, woven.
    weave = lambda p: .0016 * np.sin(np.sqrt(p[:, 0] ** 2 + p[:, 2] ** 2) * 330 + p[:, 1] * 330)
    hat = lathe([(.295, .035), (.3, .042), (.25, .012), (.15, .004), (.137, .02), (.118, .125), (.085, .15), (.0, .135), (.0, .12), (.08, .13), (.105, .11), (.12, .0), (.25, -.004)][:8], .004).bump(weave, .004); hat = S(lambda p, g=hat: g.f(p - np.column_stack([0 * p[:, 0], (np.abs(p[:, 0]) / .3) ** 2 * .055 - .02, 0 * p[:, 0]]).astype(F)) * .85, hat.lo - .02, hat.hi + .05); fr = (rot(-6, 0, -9), v3(0, .715, 0)); f.add(hat, 0xe9c37e, 'cloth', h=.0042, hi=16000, lo=900, frame=fr); f.add(ring(.133, .012, (1, 1.5, 1)).at(0, .03, 0), 0xc8402f, 'cloth', h=.004, hi=1600, lo=120, frame=fr)
    P = [ball(1, math.cos(a) * .024, .0, math.sin(a) * .024, (.02, .008, .02)) for a in np.linspace(0, 2 * pi, 6)[:-1]]; f.add(join(*P, k=.006).at(.25, .615, .02, (30, 0, -10)), 0xff6f9e, 'vinyl', h=.0026, hi=1300, lo=80); f.add(ball(.011, .251, .623, .026), 0xffd24a, 'vinyl', h=.0022, hi=300, lo=24); return f


def rocket():
    f = Figure('rocket'); prof = curve([(.1, .16, 0), (.158, .26, 0), (.182, .42, 0), (.165, .6, 0), (.105, .77, 0), (.04, .875, 0), (.0, .91, 0)], 40)[:, :2]; b = lathe(prof, .002); cutb = lambda a, z: S(lambda p, a=a, z=z: np.maximum(b.f(p), np.maximum(a - p[:, 1], p[:, 1] - z)), b.lo, b.hi)
    f.add(cutb(.16, .688), 0xf6efe2, 'gloss', h=.0045, hi=7000, lo=420); f.add(cutb(.69, 1), 0xdf4632, 'gloss', h=.004, hi=3000, lo=220); f.add(S(lambda p: b.f(p) - .0035 + 9 * np.maximum(np.abs(p[:, 1] - .3) - .012, 0), [-.2, .28, -.2], [.2, .32, .2]), 0x2f8f8a, 'gloss', h=.004, hi=2000, lo=140); f.add(ring(.136, .006).at(0, .689, 0), SILVER, 'metal', h=.003, hi=1300, lo=100)
    r = []
    for y in (.335, .655): 
        R = float(np.interp(y, prof[:, 1], prof[:, 0])); r += [ball(.0052, math.cos(a) * R, y, math.sin(a) * R) for a in np.linspace(0, 2 * pi, 20, endpoint=False)]
    f.add(tubes([(np.array([q.lo + .0052, q.lo + .0052 + [0, .0001, 0]]), [.0052]) for q in r]), SILVER, 'metal', h=.002, hi=2400, lo=160); fr = (rot(94, 0, 0), v3(0, .5, .172)); f.add(join(ring(.062, .0125), *[ball(.0055, math.cos(a) * .062, .0125, math.sin(a) * .062) for a in np.linspace(0, 2 * pi, 8, endpoint=False)], k=.002), BRASS, 'metal', h=.0032, hi=3000, lo=220, frame=fr); f.add(ball(1, 0, -.004, 0, (.058, .022, .058)), 0x234a78, 'gloss', h=.0034, hi=1300, lo=100, frame=fr)
    f.add(join(ball(1, -.013, .015, .008, (.03, .005, .026)), *[ball(1, -.013 + q * .02, .014, -.018, (.009, .005, .015)) for q in sides], k=.004), INK, 'vinyl', h=.0024, hi=700, lo=50, frame=fr)
    for i in range(4): f.add(plate(curve([(.13, .33), (.22, .27), (.285, .1), (.29, .0), (.25, .0), (.2, .11), (.12, .18), (.12, .26), (.13, .33)], 50)[:-1], .026, .011).at(r=(0, 45 + i * 90, 0)), 0xdf4632, 'gloss', h=.004, hi=2200, lo=150)
    f.add(lathe([(.05, .17), (.062, .15), (.095, .1), (.1, .092), (.09, .092), (.05, .14)], .003), 0x5a5560, 'metal', h=.0036, hi=1800, lo=140); fl = [(curve([(math.cos(a) * .03, .13, math.sin(a) * .03), (math.cos(a) * .055, .07, math.sin(a) * .055), (math.cos(a) * .03, .0, math.sin(a) * .03)], 9), [.03, .032, .003]) for a in np.linspace(0, 2 * pi, 8)[:-1]]; f.add(tubes(fl, k=.01), 0xffb02e, 'vinyl', h=.0036, hi=3000, lo=240, paint=lambda p, n, c: lin(0xff5a24) + (lin(0xffe27a) - lin(0xff5a24)) * sm(.02, .12, p[:, 1])[:, None]); return f


def jack():
    f = Figure('jack'); red = 0xc33a2c; f.add(block(.62, .045, .3, .012, 0, .0225, 0), 0xc9a27a, 'cloth', h=.0045, hi=2200, lo=60, paint=lambda p, n, c: c * (.9 + .14 * np.sin(p[:, 0] * 70 + np.sin(p[:, 2] * 40)))[:, None]); f.add(block(.56, .02, .2, .004, 0, .053, 0), 0x55505c, 'metal', h=.004, hi=900, lo=40)
    L = []
    for q in sides: L += [(np.array([(-.13, .06, q * .08), (-.03, .56, q * .018)]), [.0135, .011]), (np.array([(.1, .06, q * .08), (-.01, .56, q * .018)]), [.0135, .011]), (np.array([(-.105, .19, q * .065), (.072, .19, q * .065)]), [.0075]), (np.array([(-.07, .37, q * .042), (.04, .37, q * .042)]), [.0075]), (np.array([(-.105, .19, q * .065), (.04, .37, q * .042)]), [.006])]
    f.add(tubes(L), red, 'gloss', h=.0036, hi=6000, lo=420); a = 9; fr = (rot(0, 0, a), v3(-.02, .575, 0))
    f.add(join(block(.56, .022, .05, .004, .01, .024, 0), block(.56, .022, .05, .004, .01, -.024, 0), block(.55, .06, .014, .003, .01, 0, 0)), red, 'gloss', h=.0036, hi=3000, lo=160, frame=fr); f.add(tubes([(np.array([(0, -.03, -.05), (0, -.03, .05)]), [.02])]), 0x55505c, 'metal', h=.0034, hi=700, lo=60, frame=fr)
    ho = curve([(-.25, .055), (-.3, .1), (-.355, .085), (-.385, .0), (-.375, -.095), (-.34, -.12), (-.325, -.06), (-.3, -.03), (-.25, -.04), (-.25, .055)], 60)[:-1]; f.add(plate(ho, .07, .01), red, 'gloss', h=.0038, hi=3600, lo=260, frame=fr)
    for q in sides: f.add(ball(1, -.325, .035, q * .036, (.016, .018, .006)), WHITE, 'gloss', h=.0024, hi=500, lo=40, frame=fr); f.add(ball(1, -.33, .033, q * .0415, (.008, .01, .003)), INK, 'gloss', h=.0016, hi=300, lo=20, frame=fr)
    f.add(tubes([(np.array([(-.39, .47, z), (-.375, .14, 0)]), [.0036]) for z in (-.02, .02)] + [(np.array([(-.375, .15, 0), (-.375, .06, 0)]), [.009])]), SILVER, 'metal', h=.0026, hi=1300, lo=90); f.add(join(can(.034, .034, .07, .006, .05), block(.1, .022, .022, .008, 0, .1, 0), can(.022, .022, .05, .004, .11)).at(-.375, 0, 0), 0x3f7f4a, 'gloss', h=.0034, hi=2200, lo=160)
    f.add(join(block(.13, .1, .13, .012, .205, .115, 0), tubes([(np.array([(.205, .2, -.1), (.205, .2, .1)]), [.018])]), k=.01), 0x4d4855, 'vinyl', h=.004, hi=1500, lo=100); w = curve([(-.03, .06), (.07, .055), (.1, 0), (.07, -.055), (-.03, -.06), (-.045, 0), (-.03, .06)], 40)[:-1]
    for q in sides: f.add(plate(w, .024, .006).at(.205, .2, q * .1, (0, 0, -52)), 0xf0b73f, 'gloss', h=.0036, hi=1500, lo=110)
    f.add(tubes([(np.array([(.24, .155, q * .083), (.235, .6, q * .02)]), [.0062]) for q in sides] + [(np.array([(.235, .6, -.03), (.235, .6, .03)]), [.012])]), SILVER, 'metal', h=.003, hi=1500, lo=110); f.add(join(*[ball(.018, x, .055, z, (1, .8, 1)) for x, z in ((-.25, .11), (-.22, .125), (.29, -.12), (.31, .1), (-.06, .13))], k=.0), 0x9a8672, 'cloth', h=.0036, hi=900, lo=70); return f


def gold():
    f = Figure('gold'); g = 0xffc24a; hd = v3(0, .63, .04); fr = (rot(4, 0, -4), hd)
    b = join(ball(1, 0, .2, -.03, (.205, .2, .19)), ball(1, 0, .38, .0, (.135, .15, .13)), *[ball(1, q * .12, .1, .05, (.09, .1, .14)) for q in sides], *[tubes([(curve([(q * .1, .06, .06), (q * .1, .045, .18)], 4), [.05, .046])]) for q in sides], tube([(-.08, .4, .06), (-.095, .24, .13), (-.075, .06, .165)], [.055, .046, .046]), tube([(.09, .41, .04), (.23, .45, .1), (.27, .57, .14)], [.053, .046, .052]), k=.045); b = join(b, tube([(.12, .06, -.14), (.27, .055, -.12), (.33, .16, -.1), (.27, .28, -.1), (.3, .36, -.1)], [.05, .046, .04], 24), k=.03); f.add(b, g, 'gold', h=.0056, hi=14000, lo=1100)
    ear = lambda q: cut(tubes([(np.array([(q * .135, .12, -.01), (q * .185, .27, -.02)]), [.088, .016])]).at(0, 0, 0), tubes([(np.array([(q * .143, .13, .068), (q * .184, .245, .035)]), [.052, .006])]), k=.012); h = join(ball(1, 0, 0, 0, (.232, .19, .195)), *[ball(.105, q * .1, -.055, .06) for q in sides], *[ball(1, q * .034, -.072, .172, (.045, .036, .04)) for q in sides], k=.06); h = join(h, *[ear(q) for q in sides], k=.03); toes = None
    f.add(h, g, 'gold', h=.005, hi=13000, lo=1000, frame=fr); f.add(ball(1, 0, -.045, .212, (.019, .013, .011)), 0xb5742a, 'gold', h=.0024, hi=500, lo=40, frame=fr)
    for q in sides:
        f.add(ball(1, q * .086, .012, .168, (.044, .05, .03)), 0x3b2a18, 'gloss', h=.0032, hi=1400, lo=90, frame=fr); f.add(ball(1, q * .086 - .012, .03, .193, (.0115, .0135, .007)), 0xffffff, 'gloss', h=.0018, hi=300, lo=20, frame=fr)
        f.add(tubes([(curve([(q * .06, -.07 - i * .013, .195), (q * .15, -.062 - i * .022, .19), (q * .235, -.065 - i * .035, .15)], 9), [.0032, .003, .0012]) for i in range(3)]), 0xb5742a, 'gold', h=.0022, hi=900, lo=60, frame=fr)
    f.add(tubes([(curve([(q * .001, -.058, .216), (q * .006, -.08, .215), (q * .03, -.094, .206), (q * .05, -.085, .195)], 9), [.0035]) for q in sides]), 0x7a4a1c, 'gold', h=.0022, hi=700, lo=50, frame=fr); f.add(ring(.142, .02, (1, 1, .95)).at(0, .465, .012, (12, 0, 0)), 0xc8302a, 'gloss', h=.004, hi=2200, lo=160); f.add(cut(ball(.044, 0, .425, .15), block(.05, .007, .05, .002, 0, .412, .18), ball(.009, 0, .4, .19), k=.002), 0xffd76a, 'metal', h=.0028, hi=2200, lo=120); return f


ALL = dict(sip=sip, hug=hug, flip=flip, nap=nap, mug=mug, read=read, chin=chin, hop=hop, serrana=serrana, poblana=poblana, cayenne=cayenne, habanera=habanera, cactus=cactus, rocket=rocket, jack=jack, gold=gold)
FLAT = dict(plaid=0xa8332f, net=0x9a7a70, stripe=0xa396ac, denim=0x3f6394, check=0x8f8a88, sock=0xf0a08c, quilt=0xb98a78)
if __name__ == '__main__':
    import time
    os.makedirs(OUT, exist_ok=True)
    for name in sys.argv[1:] or ALL:
        t = time.time(); f = ALL[name](); n = {}
        for level in ('hi', 'lo'):
            o = bake(f, level); n[level] = sum(len(q['f']) for q in o); raw = os.path.join(tempfile.gettempdir(), f'{name}-{level}.glb')
            if level == 'lo':
                for q in o:
                    if q['m'] in FLAT: q['c'] = np.tile(lin(FLAT[q['m']]), (len(q['p']), 1))
                    if q['m'] not in ('glow', 'face', 'gold', 'metal'): q['m'], q['uv'] = 'toy', None
            glb(raw, o); subprocess.run(['npx', '--yes', '@gltf-transform/cli@4', 'meshopt', raw, os.path.join(OUT, f'{name}-{level}.glb')], check=True, stdout=subprocess.DEVNULL)
        print(name, n, f'{time.time() - t:.0f}s', flush=True)
