"""The Earth, painted: the O's in the title on the Moon. Coastlines are Natural Earth's, from the world-atlas package.

One picture per face, with a small light left on in Breckenridge.
"""

import json

import cv2
import numpy as np
from PIL import Image, ImageDraw

from paths import REPO

OUT = REPO / "public/images/rounds"
N = 960
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
x, y = (xx + 0.5) / N * 2 - 1, 1 - (yy + 0.5) / N * 2
r = np.hypot(x, y) / 0.985
x, y = x / 0.985, y / 0.985
z = np.sqrt(np.clip(1 - r * r, 0, 1))
inside = np.clip((1 - r) * N * 0.5, 0, 1)


def coastlines(w=4096):
    """Decodes the TopoJSON file into a black and white map, twice as wide as it is tall."""
    topo = json.load(open("land-110m.json"))
    (sx, sy), (tx, ty) = topo["transform"]["scale"], topo["transform"]["translate"]
    arcs = []
    for arc in topo["arcs"]:
        p = np.cumsum(np.array(arc, float), 0)
        arcs.append(p * (sx, sy) + (tx, ty))
    im = Image.new("L", (w, w // 2), 0)
    d = ImageDraw.Draw(im)
    for shape in topo["objects"]["land"]["geometries"]:
        for polygon in shape["arcs"]:
            for k, ring in enumerate(polygon):
                pts = [arcs[a] if a >= 0 else arcs[~a][::-1] for a in ring]
                pts = np.concatenate([p if j == 0 else p[1:] for j, p in enumerate(pts)])
                if np.ptp(pts[:, 0]) > 300 and np.ptp(pts[:, 1]) < 5:
                    continue  # Fiji sits on the date line and would be drawn right around the world
                xy = [((lon + 180) / 360 * w, (90 - lat) / 180 * w / 2) for lon, lat in pts]
                d.polygon(xy, fill=0 if k else 255)
    return np.asarray(im, np.float32) / 255


def field(shape, blur, seed):
    g = np.random.default_rng(seed).normal(size=shape).astype(np.float32)
    g = cv2.GaussianBlur(np.tile(g, (1, 3)), (0, 0), blur)[:, shape[1] : 2 * shape[1]]
    return (g - g.mean()) / g.std()


LAND = coastlines()
S = (512, 1024)
rough = sum(k * field(S, b, i) for i, (k, b) in enumerate(((0.55, 34), (0.35, 12), (0.2, 4))))
# Cloud bands, dragged sideways and curled.
cy, cx = np.mgrid[0 : S[0], 0 : S[1]].astype(np.float32)
bend = field(S, 60, 9) * 46
clouds = 0.6 * field(S, 9, 21) + 0.5 * field(S, 22, 22) + 0.35 * field(S, 3.2, 23)
clouds = cv2.remap(clouds, (cx + bend) % S[1], np.clip(cy + field(S, 48, 10) * 22, 0, S[0] - 1), cv2.INTER_LINEAR)
band = np.cos((cy / S[0] - 0.5) * np.pi * 6.0) * 0.34 - 0.12


def look(lon0, lat0):
    """Longitude and latitude under every pixel of a globe facing (lon0, lat0)."""
    a, b = np.radians(lat0), np.radians(lon0)
    Y = y * np.cos(a) + z * np.sin(a)
    Z = z * np.cos(a) - y * np.sin(a)
    lat = np.arcsin(np.clip(Y, -1, 1))
    lon = np.arctan2(x, Z) + b
    return np.degrees(lon), np.degrees(lat)


def at(image, lon, lat):
    h, w = image.shape
    u = ((lon + 180) % 360) / 360 * w
    v = (90 - lat) / 180 * h
    return cv2.remap(image, u.astype(np.float32), v.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)


def ramp(t, stops):
    xs = [s[0] for s in stops]
    return np.stack([np.interp(t, xs, [s[1][k] for s in stops]) for k in range(3)], -1)


def strokes(angle, length=22, seed=3):
    n = cv2.GaussianBlur(np.random.default_rng(seed).normal(size=(N, N)).astype(np.float32), (0, 0), 1.6)
    out = np.zeros_like(n)
    for s in (1, -1):
        px, py = xx.copy(), yy.copy()
        for _ in range(length):
            a = cv2.remap(angle, px, py, cv2.INTER_NEAREST, borderMode=cv2.BORDER_REPLICATE)
            px += np.cos(a) * s * 1.4
            py += np.sin(a) * s * 1.4
            out += cv2.remap(n, px, py, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return out / out.std()


def paint(name, lon0, lat0, lamp=None):
    lon, lat = look(lon0, lat0)
    land = np.clip((cv2.GaussianBlur(at(LAND, lon, lat), (0, 0), 1.6) - 0.5) * 4 + 0.5, 0, 1)[..., None]
    n = at(rough, lon, lat)
    dry = np.clip(1.25 - np.abs(np.abs(lat) - 24) / 14, 0, 1) + 0.35 * n
    green = ramp(0.5 + 0.28 * n, [(0, (38, 92, 74)), (0.5, (92, 134, 78)), (1, (168, 176, 98))])
    sand = ramp(0.5 + 0.28 * n, [(0, (170, 112, 66)), (0.5, (214, 164, 96)), (1, (243, 210, 142))])
    ground = green + (sand - green) * np.clip(dry, 0, 1)[..., None]
    ice = np.clip((np.abs(lat) - 66 + 5 * n) / 8, 0, 1)[..., None]
    ground = ground + (np.array((240, 244, 250.0)) - ground) * ice
    shallow = cv2.GaussianBlur(land[..., 0], (0, 0), 15)
    sea = ramp(np.clip(shallow * 1.7 + 0.14 * n, 0, 1), [(0, (22, 62, 134)), (0.5, (36, 108, 178)), (1, (96, 178, 206))])
    im = sea + (ground - sea) * land
    edge = np.clip(1 - np.abs(land[..., 0] - 0.5) * 2, 0, 1)[..., None]
    im = im * (1 - 0.32 * edge)
    c = np.clip((at(clouds + band, lon, lat) - 0.46) / 0.75, 0, 1)
    shade = np.roll(c, (7, 7), (0, 1))[..., None]
    im = im * (1 - 0.30 * np.clip(shade - c[..., None], 0, 1))
    im = im + (np.array((255, 252, 244.0)) - im) * (c**0.8 * 0.94)[..., None]
    light = np.array((-0.50, 0.52, 0.69))
    lit = np.clip(x * light[0] + y * light[1] + z * light[2], 0, 1)[..., None]
    im = im * (0.20 + 0.92 * lit**0.75) + np.array((14, 12, 44.0)) * (1 - lit)
    rim = np.clip((r - 0.80) / 0.2, 0, 1)[..., None] ** 2
    im = im + (np.array((176, 222, 255.0)) * (0.25 + 0.75 * lit) - im) * rim * 0.62
    ang = (np.radians(12) + 0.5 * at(field(S, 40, 4), lon, lat)).astype(np.float32)
    im = im * (1 + 0.035 * strokes(ang)[..., None])
    m = cv2.blur(im.astype(np.float32), (7, 7))
    lum = im.mean(2).astype(np.float32)
    v = np.maximum(cv2.blur(lum * lum, (7, 7)) - cv2.blur(lum, (7, 7)) ** 2, 0)
    num = den = 0
    for q in range(8):
        dy, dx = int(round(5 * np.sin(q * np.pi / 4))), int(round(5 * np.cos(q * np.pi / 4)))
        w = 1 / (1 + np.roll(v, (dy, dx), (0, 1))) ** 2.2
        num = num + np.roll(m, (dy, dx), (0, 1)) * w[..., None]
        den = den + w
    im = num / den[..., None] * 0.7 + im * 0.3
    if lamp:
        u, w = np.radians(lamp[0] - lon0), np.radians(lamp[1])
        a = np.radians(lat0)
        px = np.cos(w) * np.sin(u)
        py = np.sin(w) * np.cos(a) - np.cos(w) * np.cos(u) * np.sin(a)
        d = np.hypot(x - px, y - py)
        im = im + (np.array((255, 214, 92.0)) - im) * np.clip(np.exp(-((d / 0.05) ** 2)) * 0.75, 0, 1)[..., None]
        im = im + (np.array((255, 252, 226.0)) - im) * np.clip((0.022 - d) / 0.006, 0, 1)[..., None]
    a = (inside * 255)[..., None]
    p = Image.fromarray(np.dstack([np.clip(im, 0, 255), a]).round().astype(np.uint8), "RGBA")
    p.resize((480, 480), Image.LANCZOS).save(OUT / f"{name}.webp", quality=86, method=6)
    return p


paint("earth-texas", -96, 22, (-98.9, 32.76))
paint("earth-africa", 22, 12)
paint("earth-asia", 118, 8)
