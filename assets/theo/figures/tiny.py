"""
Tiny Theos: the cat himself in six kinds of trouble. The roadie in band.py is his cousin.
"""
from clay import *
from parts import *
from band import Frame

HEAD = ((4, 0, -5), (0, .63, .04))


def toast():
    """Somebody made a sandwich and he climbed into it."""
    f = Figure('toast'); fr = Frame(); theo(f, fr); hd = fr.then(*HEAD)
    o = curve([(0, .3), (.2, .325), (.345, .265), (.375, .15), (.315, .04), (.31, -.12), (.3, -.24), (.24, -.275), (0, -.28), (-.24, -.275), (-.3, -.24), (-.31, -.12), (-.315, .04), (-.375, .15), (-.345, .265), (-.2, .325), (0, .3)], 90)[:-1]
    s = plate(o, .085, .02); rim = plate(o, 9, .001); g = np.random.default_rng(5); H = g.uniform((-.33, -.25), (.33, .29), (90, 2)); R = g.uniform(.005, .015, 90)
    crumb = lambda p: sum(r * .55 * np.exp(-(((p[:, 0] - x) ** 2 + (p[:, 1] - y) ** 2) / (r * r))) for (x, y), r in zip(H, R))
    def paint(p, n, c):
        d = -rim.f(p); face = np.abs(n[:, 2]) > .6; k = sm(.012, .034, d) * face; t = sm(.25, .03, d) * .55 + .16 * np.sin(p[:, 0] * 13 + 2) * np.sin(p[:, 1] * 11); soft = lin(0xf8e3b4) * (1 - np.clip(t, 0, 1))[:, None] + lin(0xd99a4e) * np.clip(t, 0, 1)[:, None]
        return (lin(0x9c5a24) * (1 - k[:, None]) + soft * k[:, None]) * (1 - 14 * crumb(p) * face)[:, None].clip(.6, 1)
    f.add(s.bump(crumb, .006), 0xffffff, 'cloth', h=.0056, hi=11000, lo=520, frame=hd.then((0, 0, 3), (0, .02, -.055)).t, paint=paint)
    # The butter slid.
    f.add(join(block(.085, .085, .022, .009), ball(1, -.02, -.05, -.004, (.03, .035, .008)), k=.03), 0xffd75e, 'gloss', h=.0036, hi=1100, lo=70, frame=hd.then((0, 0, 14), (.288, .2, -.004)).t); return f


def ghost():
    """You can't tell who it is."""
    f = Figure('ghost'); hd = v3(0, .62, .03)
    ear = [tubes([(np.array([(q * .14, .72, .02), (q * .205, .93, .01)]), [.1, .022])]) for q in sides]
    core = join(ball(1, *hd, (.262, .215, .222)), tubes([(np.array([(0, .6, .01), (0, .34, .0), (0, -.1, .0)]), [.2, .232, .315])]), *ear, k=.09)
    def drape(p): a = np.arctan2(p[:, 0], p[:, 2]); k = sm(.5, .1, p[:, 1]); return k * (.024 * np.sin(a * 9 + .8 * np.sin(a * 2)) + .012 * np.sin(a * 17 + 1))
    hem = lambda p: .035 + .018 * np.sin(np.arctan2(p[:, 0], p[:, 2]) * 9 + 1.1); loose = core.bump(drape, .04); sheet = S(lambda p: -smin(-loose.f(p), p[:, 1] - hem(p), .02), loose.lo, loose.hi)
    weave = lambda p, n, c: c * (.965 + .02 * np.sin(p[:, 1] * 420) * np.sin(p[:, 0] * 420))[:, None]
    f.add(sheet, 0xf7f3ea, 'cloth', h=.0062, hi=15000, lo=1100, paint=weave); fur = 0x241f29
    f.add(join(*[ball(1, q * .1, .036, .275, (.062, .04, .085)) for q in sides], tube([(.16, .05, -.2), (.32, .05, -.2), (.4, .13, -.16), (.37, .25, -.15)], [.045, .046, .043], 20)), fur, 'vinyl', h=.005, hi=2200, lo=180)
    # Two holes, cut with the good scissors.
    for q in sides:
        fr = (rot(3, q * 23, 0), v3(q * .092, .642, .222)); f.add(ball(1, 0, 0, 0, (.074, .08, .03)), fur, 'vinyl', h=.004, hi=900, lo=70, frame=fr); f.add(ball(1, 0, 0, .012, (.054, .06, .03)), 0xc6cc52, 'gloss', h=.0036, hi=1200, lo=90, frame=fr); f.add(ball(1, -q * .006, 0, .028, (.022, .042, .018)), INK, 'gloss', h=.0028, hi=600, lo=50, frame=fr); f.add(ball(1, -.014, .022, .043, (.011, .013, .006)), 0xffffff, 'gloss', h=.002, hi=300, lo=20, frame=fr)
    for x, y, a in ((.17, .2, 12), (-.155, .28, -9)):
        # Sewn on: a square of the same shape as the sheet, a stitch's width proud of it.
        c = (0x8cc7b5, 0xe88a78)[x < 0]; R = rot(0, 0, a).astype(F); at = np.array([x, y, 0], F); sq = lambda p, R=R, at=at: np.abs((p - at) @ R)
        patch = S(lambda p, sq=sq: np.maximum(loose.f(p) - .005, np.maximum(sq(p)[:, :2].max(1) - .054, .1 - p[:, 2])), [x - .09, y - .09, .1], [x + .09, y + .09, .4]); f.add(both(patch, S(lambda p: -loose.f(p) - .012, [-1] * 3, [1] * 3), k=.002), c, 'cloth', h=.0036, hi=1100, lo=60, paint=lambda p, n, k, sq=sq: k + ((np.abs(sq(p)[:, :2].max(1) - .043) < .0035) & (np.sin(sq(p)[:, :2].sum(1) * 330) > -.2))[:, None] * (1 - k) * .8)
    return f


def astro():
    """Not cleared for launch."""
    f = Figure('astro'); fr = Frame((0, 0, 0), (0, .02, 0)); theo(f, fr, bell=False, whiskers=.66); hd = fr.then(*HEAD); w = 0xf3f1ec
    b = join(ball(1, 0, .2, -.03, (.228, .222, .212)), ball(1, 0, .38, .0, (.168, .15, .158)), *[tube([(q * .1, .42, .05), (q * .1, .22, .135), (q * .085, .085, .175)], [.082, .073, .073]) for q in sides], *[ball(1, q * .135, .1, .06, (.108, .115, .16)) for q in sides], k=.035)
    rings = lambda p: .006 * np.sin(p[:, 1] * 95) * np.exp(-((p[:, 1] - .24) / .05) ** 2) * sm(.02, .09, p[:, 2])
    f.add(cut(b.bump(rings, .006), S(lambda p: p[:, 1] - .068, [-9] * 3, [9] * 3), k=.01), w, 'satin', h=.0062, hi=10000, lo=700, frame=fr.t)
    f.add(join(*[ring(.074, .011).at(q * .085, .074, .175) for q in sides]), 0xe0663a, 'rubber', h=.0038, hi=1400, lo=110, frame=fr.t)
    f.add(ring(.185, .03, (1, .9, .98)).at(0, .475, .01, (10, 0, 0)), 0xb9bdc8, 'metal', h=.005, hi=2200, lo=160, frame=fr.t)
    # The helmet, made for somebody with ears.
    ears = lambda g: join(ball(1, 0, .015, -.01, (.312 + g, .275 + g, .285 + g)), *[tubes([(np.array([(q * .15, .17, -.02), (q * .2, .315, -.03)]), [.095 + g, .024 + g * .6])]) for q in sides], k=.07)
    door = lambda g: ball(1, 0, .0, .3, (.235 + g, .185 + g, .28)); f.add(cut(ears(0), ears(-.018), door(0), S(lambda p: p[:, 1] + .2, [-9] * 3, [9] * 3), k=.008), w, 'gloss', h=.0052, hi=13000, lo=900, frame=hd.t)
    f.add(both(cut(door(.022), door(-.004), k=.004), S(lambda p: np.abs(ears(0).f(p)) - .013, [-.4] * 3, [.4] * 3), k=.006), 0xe0663a, 'gloss', h=.0042, hi=4000, lo=260, frame=hd.t)
    f.add(tubes([(np.array([(.31, -.02, -.02), (.335, .02, -.02), (.345, .24, -.02)]), [.008, .006, .005])]), SILVER, 'metal', h=.003, hi=500, lo=40, frame=hd.t); f.add(join(ball(.022, .345, .25, -.02)), 0xf0b73f, 'gloss', h=.003, hi=500, lo=40, frame=hd.t); f.add(can(.045, .04, .03, .008).at(.302, -.02, -.02, (0, 0, -90)), 0xb9bdc8, 'metal', h=.0038, hi=700, lo=50, frame=hd.t)
    p = fr.then((-14, 0, 0), (0, .335, .165)); f.add(block(.15, .1, .03, .012), 0xd9dce2, 'gloss', h=.004, hi=1300, lo=70, frame=p.t); f.add(join(block(.05, .032, .012, .004, -.036, .02, .015)), 0x2f5f78, 'gloss', h=.003, hi=500, lo=30, frame=p.t)
    for i, c in enumerate((0xe03a24, 0xf0b73f, 0x5fae6a)): f.add(ball(1, -.045 + i * .03, -.022, .016, (.0095, .0095, .007)), c, 'gloss', h=.0024, hi=300, lo=24, frame=p.t)
    f.add(join(tubes([(curve([(.05, .02, .012), (.13, .03, .03), (.165, -.04, -.03), (.2, -.03, -.12)], 16), [.013])])), 0xe0663a, 'rubber', h=.0036, hi=900, lo=80, frame=p.t); f.add(block(.24, .26, .1, .035, 0, .31, -.2), 0xd9dce2, 'gloss', h=.0055, hi=2000, lo=110, frame=fr.t)
    return f


def cowboy():
    """There is a new cat in town."""
    f = Figure('cowboy'); fr = Frame(); theo(f, fr, bell=False); hd = fr.then(*HEAD); hat = hd.then((-10, 0, -7), (.0, .125, -.02)); c = 0xa8703f
    brim = lambda p: 1.55 * p[:, 0] ** 2 - .42 * p[:, 2] ** 2 * np.sign(p[:, 2]) * .6; flat = lathe([(.0, -.008), (.3, -.008), (.312, 0), (.3, .008), (0, .008)], .003).at(k=1); oval = S(lambda p: flat.f(np.column_stack([p[:, 0], p[:, 1] - brim(p), p[:, 2] * 1.12]).astype(F)) * .62, [-.33, -.05, -.3], [.33, .2, .3])
    crown = join(tubes([(np.array([(0, .02, 0), (0, .15, -.005)]), [.145, .118])])); crown = both(crown, S(lambda p: -p[:, 1], [-1, -.0, -1], [1, 1, 1])); crown = cut(crown, ball(1, 0, .3, -.01, (.042, .08, .2)), *[ball(1, q * .125, .235, .09, (.05, .07, .07)) for q in sides], k=.04)
    f.add(join(oval, crown, k=.025), c, 'cloth', h=.0052, hi=11000, lo=800, frame=hat.t, paint=lambda p, n, k: k * (.94 + .08 * np.sin(p[:, 0] * 31) * np.sin(p[:, 2] * 27 + p[:, 1] * 40))[:, None])
    f.add(cut(tubes([(np.array([(0, .03, 0), (0, .056, 0)]), [.1525, .1515])]), S(lambda p: np.abs(p[:, 1] - .043) * -1 + .017, [-9] * 3, [9] * 3), k=.002), 0x4a2c1c, 'leather', h=.004, hi=1700, lo=130, frame=hat.t); f.add(plate(star(.026), .01, .003).at(.0, .045, .154), BRASS, 'metal', h=.0024, hi=500, lo=30, frame=hat.t)
    # His good bandana, tied at the back.
    n = v3(0, .468, .02); spot = lambda p, m, k: k + ((np.sin(p[:, 0] * 115) * np.sin(p[:, 1] * 115 + 1.2) > .72)[:, None]) * (lin(0xfff3dd) - k)
    f.add(join(ring(.143, .024, (1, 1.1, .95)).at(0, .468, .012, (12, 0, 0)), S(lambda p: plate([(-.145, .02), (.145, .02), (.09, -.055), (0, -.15), (-.09, -.055)], .024, .01).f(np.column_stack([p[:, 0], p[:, 1] - .455, p[:, 2] - .168 + 1.7 * p[:, 0] ** 2 - .2 * (p[:, 1] - .455)]).astype(F)) * .8, [-.16, .28, .05], [.16, .5, .22]), k=.022).bump(lambda p: .0035 * np.sin(p[:, 0] * 60 + p[:, 1] * 25) * sm(.4, .47, p[:, 1]), .004), 0xc83c2a, 'cloth', h=.0046, hi=5000, lo=360, frame=fr.t, paint=spot)
    f.add(plate(star(.048), .014, .004), BRASS, 'metal', h=.003, hi=900, lo=50, frame=fr.then((-16, -14, 8), (.098, .265, .185)).t); f.add(join(*[ball(.0085, x, y, 0) for x, y in star(.05)[::2]]), BRASS, 'metal', h=.0022, hi=500, lo=40, frame=fr.then((-16, -14, 8), (.098, .265, .185)).t); return f


def boxed():
    """If it fits."""
    f = Figure('boxed'); W, H, D, t = .54, .34, .46, .022; fr = Frame((0, 0, 0), (0, .015, -.0), .98); theo(f, fr); c = 0xc99a62
    # Brown card, with the ribs showing through a little.
    card = lambda p, n, k: k * (.95 + .05 * np.sin(p[:, 0] * 210 + p[:, 2] * 210) + .03 * np.sin(p[:, 1] * 9 + p[:, 0] * 7))[:, None]
    f.add(cut(block(W, H, D, .008, 0, H / 2, 0), block(W - t * 2, H, D - t * 2, .004, 0, H / 2 + t, 0)), c, 'cloth', h=.0052, hi=5000, lo=220, paint=card)
    fl = lambda w, l, r, o: f.add(block(w, l, .013, .004, 0, l / 2, 0), c, 'cloth', h=.0044, hi=1200, lo=40, frame=(rot(*r), v3(*o)), paint=card)
    fl(W - .02, .17, (112, 0, 0), (0, H - .004, D / 2 - .006)); fl(W - .02, .17, (-68, 0, 0), (0, H - .004, -D / 2 + .006)); fl(D - .03, .17, (118, 90, 0), (W / 2 - .006, H - .004, 0)); fl(D - .03, .17, (104, -90, 0), (-W / 2 + .006, H - .004, 0))
    f.add(block(.07, .22, .016, .003, 0, .115, D / 2), 0xe5cfa0, 'gloss', h=.003, hi=700, lo=24)
    # This way up. He read it.
    ar = [(0, .07), (.045, .02), (.018, .02), (.018, -.06), (-.018, -.06), (-.018, .02), (-.045, .02)]; f.add(join(*[plate([(x * .9 + q * .06 + .15, y * .9 + .13) for x, y in ar], .005, .0015).at(0, 0, D / 2 + .002) for q in (0, 1)][:2]), 0x5a3a24, 'cloth', h=.0026, hi=900, lo=70)
    f.add(plate([(math.cos(a) * r - .16, math.sin(a) * r * .9 + .13) for a, r in ((i / 40 * 2 * pi, .062) for i in range(40))], .005, .0015).at(0, 0, D / 2 + .002), 0x5a3a24, 'cloth', h=.0028, hi=700, lo=60); f.add(join(ball(1, -.16, .118, D / 2 + .005, (.026, .021, .004)), *[ball(1, -.16 + (i - 1.5) * .021, .148 - abs(i - 1.5) * .006, D / 2 + .005, (.0085, .012, .004)) for i in range(4)]), 0xc99a62, 'cloth', h=.0024, hi=600, lo=40)
    # Paws over the edge.
    f.add(join(*[join(tube([(q * .1, H - .05, D / 2 - .07), (q * .1, H + .035, D / 2 - .02), (q * .1, H + .01, D / 2 + .035)], [.04, .046, .044], 14), ball(1, q * .1, H - .005, D / 2 + .035, (.05, .045, .04)), k=.02).bump(lambda p, q=q: -.006 * sum(np.exp(-((p[:, 0] - q * .1 - s * .017) / .004) ** 2) for s in sides) * sm(D / 2 + .04, D / 2 + .065, p[:, 2]), .003) for q in sides]), 0x241f29, 'vinyl', h=.0045, hi=2600, lo=200)
    return f


def crumb():
    """The one everybody trades for: Theo on the vacuum, going places."""
    f = Figure('crumb'); R = .4; f.add(lathe([(0, .035), (R - .02, .035), (R, .05), (R, .12), (R - .012, .138), (0, .138)], .006), 0x3a3b46, 'rubber', h=.005, hi=4000, lo=240); f.add(lathe([(0, .13), (R - .022, .13), (R - .012, .142), (R - .022, .156), (0, .16)], .003), 0xf6f2ea, 'gloss', h=.005, hi=4500, lo=260)
    f.add(join(*[can(.03, .03, .05, .008).at(x, .0, z) for x, z in ((.2, 0), (-.2, 0), (0, .25))]), INK, 'rubber', h=.004, hi=700, lo=60)
    for q in sides: f.add(ball(1, q * .085, .135, R - .012, (.056, .06, .032)), 0xffffff, 'gloss', h=.0036, hi=1200, lo=90); f.add(ball(1, q * .085 - q * .012, .122, R + .013, (.026, .028, .012)), INK, 'gloss', h=.0028, hi=500, lo=40)
    f.add(ball(1, .2, .158, .22, (.03, .008, .03)), 0x3fae9b, 'gloss', h=.003, hi=500, lo=40); fr = Frame((0, 0, 0), (0, .152, -.05), .82); theo(f, fr, 4)
    # A cape, for speed.
    o = [(-.1, 0), (.1, 0), (.2, -.36), (.07, -.33), (-.05, -.37), (-.2, -.35)]; s = plate(o, .014, .006); back = lambda y: -.15 - .55 * np.clip(-y, 0, 1) ** 1.2
    f.add(S(lambda p: s.f(np.column_stack([p[:, 0], p[:, 1], p[:, 2] - back(p[:, 1]) - .02 * np.sin(p[:, 0] * 34) * np.clip(-p[:, 1] * 4, 0, 1)]).astype(F)) * .6, [-.23, -.4, -.52], [.23, .02, -.1]), 0xc83c2a, 'satin', h=.0046, hi=5000, lo=360, frame=fr.then((0, 0, 0), (0, .47, 0)).t); return f


ALL = dict(toast=toast, ghost=ghost, astro=astro, cowboy=cowboy, boxed=boxed, crumb=crumb)
