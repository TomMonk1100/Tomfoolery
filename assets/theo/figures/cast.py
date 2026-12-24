"""
Everybody on the shelves, sculpted. Run `python cast.py [names]` to remake their
models in public/theo/figures: one to hold up close, and a light one for the shelf.

They are original. The small glowing people and the band are in the spirit of the
figures Tom collects, not copies of anybody's. See "Not allowed" in DESIGN.md.
"""
import os, subprocess, sys, tempfile
from parts import *
import band, tiny

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../../public/theo/figures')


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


def sip():
    f = nightlight('sip', (0, .165, -.07), (0, .64, -.03), [(.1, .335, .2), (-.1, .335, .2)], [(.17, .066, .3), (-.17, .066, .3)], (6, 0, 4)); cup(f, (0, .262, .235)); return f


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
def leaf():
    # Somebody told him it might rain.
    f = nightlight('leaf', (0, .3, 0), (0, .73, 0), [(.23, .56, .13), (-.16, .4, .16)], [(.085, .06, .035), (-.1, .06, .09)], (4, 0, 5), look=(.4, .5)); fr = (rot(-68, 0, -10), v3(.06, 1.08, .06)); o = []
    for a in np.linspace(-pi, pi, 160, endpoint=False):
        r = .3 * (1 - .32 * math.exp(-((abs(a) - pi) / .28) ** 2) * 2.2 + .12 * math.exp(-(a / .3) ** 2)); r *= 1 - .42 * max(0, math.cos(a * 9)) ** 9 * (.35 < abs(a) < 2.6); o.append((math.sin(a) * r * .95, math.cos(a) * r))
    s = plate(o, .022, .009); f.add(S(lambda p: s.f(p + np.column_stack([0 * p[:, 0], 0 * p[:, 0], (p[:, 0] ** 2 + p[:, 1] ** 2) * .9]).astype(F)) * .8, s.lo - [0, 0, .1], s.hi), 0x3f8a4a, 'vinyl', h=.005, hi=9000, lo=700, frame=fr, paint=lambda p, n, c: c * (.85 + .5 * np.exp(-(p[:, 0] / .012) ** 2) + .25 * np.exp(-(((np.abs(p[:, 0]) * .6 - p[:, 1]) * 9 % 1 - .5) / .09) ** 2) * (np.abs(p[:, 0]) < .2))[:, None])
    f.add(tube([(.235, .42, .16), (.235, .6, .15), (.2, .85, .1), (.07, 1.07, .06)], [.015, .013, .011]), 0x5a9a55, 'vinyl', h=.0038, hi=1500, lo=120); return f
def moon():
    f = nightlight('moon', (.02, .34, .03), (.04, .76, .02), [(.2, .44, .16), (-.15, .42, .17)], [(.12, .2, .24), (-.08, .17, .25)], (-2, 0, -7), shut=True); disc = lambda r, x, y, d: S(lambda p: (np.sqrt(((p[:, 0] - x) / r) ** 2 + ((p[:, 1] - y) / r) ** 2 + (p[:, 2] / d) ** 2) - 1) * d, [x - r, y - r, -d], [x + r, y + r, d])
    c = cut(disc(.45, 0, .45, .17), disc(.40, .11, .63, .5), k=.03); f.add(both(c, S(lambda p: -p[:, 1], [-1, 0, -1], [1, 1, 1])).bump(lambda p: -.007 * sum(np.exp(-((p[:, 0] - x) ** 2 + (p[:, 1] - y) ** 2) / r ** 2) for x, y, r in ((-.3, .3, .05), (-.36, .5, .035), (.1, .08, .04), (-.18, .13, .032), (.28, .17, .028))), .008), 0xf6d885, 'vinyl', h=.0058, hi=9000, lo=700); f.add(plate(star(.05, .5), .03, .01).at(.33, .72, .0, (0, 0, 14)), 0xffd24a, 'gloss', h=.0034, hi=700, lo=50); f.add(tubes([(np.array([(.33, .69, 0), (.335, .3, 0)]), [.0035])]), SILVER, 'metal', h=.0026, hi=300, lo=30); return f
def yarn():
    # Theo would like this back.
    f = nightlight('yarn', (0, .165, -.08), (0, .64, -.04), [(.165, .32, .17), (-.165, .34, .17)], [(.2, .062, .26), (-.2, .062, .26)], (10, 0, -5), look=(0, -.4)); o = v3(0, .25, .2); w = []; g = np.random.default_rng(3)
    for i in range(16): R = rot(*(g.random(3) * 360)); w.append((np.array([o + R @ v3(math.cos(a) * .118, (i % 4 - 1.5) * .02, math.sin(a) * .118) for a in np.linspace(0, 2 * pi, 40)]), [.0135]))
    f.add(join(tubes(w), ball(.12, *o)), 0xe0563f, 'cloth', h=.0042, hi=12000, lo=700); hd = f.head[1]; f.add(tubes([(curve([o + v3(.1, .05, .06), (.24, .4, .12), hd + v3(.235, .02, .05), hd + v3(.05, .1, .2), hd + v3(-.2, .12, .09), hd + v3(-.235, .06, -.05), hd + v3(-.25, -.09, -.02), hd + v3(-.23, -.2, .07), (-.27, .28, .1), (-.3, .05, .12), (-.33, .014, .25), (-.2, .014, .4), (.0, .014, .37), (.12, .014, .44)], 150), [.0125])]), 0xe0563f, 'cloth', h=.004, hi=7000, lo=420); return f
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


ALL = dict(sip=sip, hug=hug, flip=flip, nap=nap, mug=mug, read=read, chin=chin, hop=hop, leaf=leaf, moon=moon, yarn=yarn, **band.ALL, **tiny.ALL, cactus=cactus, rocket=rocket, jack=jack, gold=gold)
FLAT = dict(plaid=0xa8332f, net=0x9a7a70, stripe=0xa396ac, denim=0x3f6394, check=0x8f8a88, sock=0xf0a08c, quilt=0xb98a78)
if __name__ == '__main__':
    import time
    os.makedirs(OUT, exist_ok=True)
    for name in sys.argv[1:] or ALL:
        if os.environ.get('FAST'):
            # A rough cast to look at, left in the temporary folder.
            f = ALL[name](); [q.update(h=q['h'] * 1.5) for q in f.parts]; glb(os.path.join(tempfile.gettempdir(), f'{name}-hi.glb'), bake(f, 'hi')); print(name, flush=True); continue
        t = time.time(); f = ALL[name](); n = {}
        for level in ('hi', 'lo'):
            o = bake(f, level); n[level] = sum(len(q['f']) for q in o); raw = os.path.join(tempfile.gettempdir(), f'{name}-{level}.glb')
            if level == 'lo':
                for q in o:
                    if q['m'] in ('stripe', 'plaid'): continue
                    if q['m'] in FLAT: q['c'] = np.tile(lin(FLAT[q['m']]), (len(q['p']), 1))
                    if q['m'] not in ('glow', 'face', 'gold', 'metal'): q['m'], q['uv'] = 'toy', None
            glb(raw, o); subprocess.run(['npx', '--yes', '@gltf-transform/cli@4', 'meshopt', raw, os.path.join(OUT, f'{name}-{level}.glb')], check=True, stdout=subprocess.DEVNULL)
        print(name, n, f'{time.time() - t:.0f}s', flush=True)
