"""
Small things several of the figures are made with: dye, creases, hands, pleats, stars.
"""
from clay import *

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



def align(d):
    """The turn that takes straight up to d."""
    d = unit(d); x = np.cross([0, 1, 0], d); x = unit(x) if np.linalg.norm(x) > 1e-6 else v3(1, 0, 0); return np.column_stack([x, d, np.cross(x, d)])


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


def along(p, c):
    """How far down a line each point sits."""
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]; d = ((p[:, None] - c[None]) ** 2).sum(2); w = np.exp(-(d - d.min(1)[:, None]) / .0003); return (w * s).sum(1) / w.sum(1)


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


def star(r, inner=.58, n=5): return [(math.cos(a) * q, math.sin(a) * q) for a, q in ((i / (2 * n) * 2 * pi + pi / 2, r if i % 2 == 0 else r * inner) for i in range(2 * n))]


def pleated(top, bot, r0, r1, n=14, deep=.013, thick=.006):
    def f(p):
        a = np.arctan2(p[:, 0], p[:, 2]); t = np.clip((p[:, 1] - bot) / (top - bot), 0, 1); w = np.abs(((a * n / (2 * pi)) % 1) * 2 - 1); saw = ((a * n / (2 * pi)) % 1); R = r1 + (r0 - r1) * t ** .8 + deep * (1 - t * .75) * (sm(0, .82, saw) - sm(.84, 1, saw)) - deep * .5
        return np.maximum((np.abs(np.sqrt(p[:, 0] ** 2 + (p[:, 2] * 1.1) ** 2) - R) - thick) * .62, np.maximum(p[:, 1] - top, bot - p[:, 1]))
    m = max(r0, r1) + deep + thick; return S(f, [-m, bot, -m], [m, top, m])


def cup(f, at, k=1.0, color=0xf4e2c4, h=.0034):
    o = v3(*at); s = lathe([(.07, 0), (.078, .004), (.098, .06), (.103, .15), (.1, .156), (.092, .15), (.088, .06), (.06, .02), (0, .018)], .002); s = join(s, tube([(.095, .125, 0), (.145, .125, 0), (.155, .07, 0), (.09, .045, 0)], [.0125, .0135, .0125], 16), k=.008); s = s.at(*o, k=k); line = o[1] + .05 * k; drip = lambda p: line + .008 * k * np.sin(np.arctan2(p[:, 0] - o[0], p[:, 2] - o[2]) * 5) + .005 * k * np.sin(np.arctan2(p[:, 0] - o[0], p[:, 2] - o[2]) * 9)
    f.add(S(lambda p: np.maximum(s.f(p), drip(p) - p[:, 1]), s.lo, s.hi), color, 'ceramic', h=h, hi=6000, lo=420); f.add(S(lambda p: np.maximum(s.f(p) + .0012, p[:, 1] - drip(p)), s.lo, s.hi), 0xc48058, 'cloth', h=h, hi=2400, lo=160)
    def latte(p, n, c):
        x, z = (p[:, 0] - o[0]) / (.09 * k), (p[:, 2] - o[2]) / (.09 * k); r = np.hypot(x, z); hrt = np.abs(np.sin((z + np.abs(x) * .9) * 10)) * (np.abs(x) < .62 - np.abs(z) * .45); w = sm(.35, .6, hrt * (r < .8)); return lin(0x8a4d28) * (1 - w[:, None]) + lin(0xf7e2c0) * w[:, None]
    f.add(can(.091, .091, .008, .002, .134).at(*o, k=k), 0xffffff, 'ceramic', h=.0026, hi=3500, lo=140, paint=latte)


def theo(f, fr, gaze=0.0, bell=True, whiskers=1):
    """The cat himself, about 0.9 tall, sitting up nicely for once."""
    fur, t = 0x241f29, fr.t; hd = fr.then((4 + gaze, 0, -5), (0, .63, .04)).t
    b = join(ball(1, 0, .2, -.03, (.2, .2, .185)), ball(1, 0, .38, .0, (.135, .15, .13)), *[ball(1, q * .12, .1, .05, (.085, .1, .14)) for q in sides], *[tube([(q * .085, .4, .05), (q * .085, .22, .13), (q * .075, .055, .175)], [.056, .046, .05]) for q in sides], *[ball(1, q * .13, .045, .15, (.05, .043, .075)) for q in sides], tube([(.1, .07, -.14), (.27, .06, -.12), (.33, .17, -.1), (.27, .29, -.1), (.31, .37, -.1)], [.05, .048, .044], 24), k=.04)
    f.add(b, fur, 'vinyl', h=.0075, hi=9000, lo=650, frame=t); ear = lambda q: cut(tubes([(np.array([(q * .135, .12, -.01), (q * .185, .275, -.02)]), [.088, .014])]), tubes([(np.array([(q * .143, .13, .068), (q * .184, .245, .035)]), [.052, .006])]), k=.012)
    h = join(ball(1, 0, 0, 0, (.235, .19, .195)), *[ball(.105, q * .1, -.055, .06) for q in sides], *[ball(1, q * .034, -.072, .172, (.045, .036, .04)) for q in sides], k=.06); h = join(h, *[ear(q) for q in sides], k=.03); f.add(h, fur, 'vinyl', h=.0065, hi=9000, lo=650, frame=hd); f.add(ball(1, 0, -.045, .213, (.02, .014, .011)), 0xc87886, 'vinyl', h=.003, hi=400, lo=30, frame=hd)
    for q in sides:
        f.add(tubes([(np.array([(q * .15, .15, .046), (q * .18, .225, .03)]), [.03, .01])]).bump(lambda p: 0 * p[:, 0] - .004, .001), 0x8a5a6a, 'vinyl', h=.0045, hi=500, lo=40, frame=hd); f.add(ball(1, q * .087, .012, .166, (.052, .056, .034)), 0xc6cc52, 'gloss', h=.004, hi=1300, lo=90, frame=hd); f.add(ball(1, q * .085, .012, .1865, (.02, .038, .0175)), INK, 'gloss', h=.003, hi=600, lo=50, frame=hd); f.add(ball(1, q * .085 - .012, .032, .2, (.0105, .012, .006)), 0xffffff, 'gloss', h=.002, hi=300, lo=20, frame=hd)
        f.add(tubes([(curve([(0, -.058, .215), (q * .006, -.08, .215), (q * .03, -.094, .206), (q * .05, -.085, .195)], 9), [.0042])]), 0x8d7482, 'vinyl', h=.0028, hi=400, lo=30, frame=hd); f.add(tubes([(curve([(q * .06, -.07 - i * .013, .195), (q * .15, -.062 - i * .022, .19), (q * (.15 + .1 * whiskers), -.065 - i * .035 * whiskers, .19 - .04 * whiskers)], 9), [.0032, .003, .0014]) for i in range(3)]), 0xe8e2ea, 'vinyl', h=.0026, hi=800, lo=50, frame=hd)
    if bell: f.add(ring(.14, .02, (1, 1, .95)).at(0, .465, .012, (12, 0, 0)), 0xc23b2a, 'leather', h=.005, hi=1500, lo=110, frame=t); f.add(cut(ball(.046, 0, .425, .15), block(.05, .007, .05, .002, 0, .412, .18), ball(.009, 0, .4, .19), k=.002), BRASS, 'metal', h=.0034, hi=1300, lo=90, frame=t)
