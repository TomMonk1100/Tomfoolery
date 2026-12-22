"""A tumbleweed for high noon: a few hundred dry twigs curling around a ball, lit from the upper left."""

import numpy as np
from PIL import Image, ImageDraw

from paths import REPO

SIZE, SS = 260, 4
N = SIZE * SS
rng = np.random.default_rng(12)
light = np.array((-0.45, 0.72, 0.52))
light /= np.linalg.norm(light)


def turn(v, axis, angle):
    """Rodrigues' rotation"""
    axis = axis / np.linalg.norm(axis)
    return v * np.cos(angle) + np.cross(axis, v) * np.sin(angle) + axis * (axis @ v) * (1 - np.cos(angle))


lumps = rng.normal(size=(5, 3)) * 1.7


def edge(v):
    """How far out the ball reaches this way: it has been rolled around, so not evenly."""
    d = v / np.linalg.norm(v)
    return 0.86 + 0.07 * np.sin(lumps @ d + np.arange(5)).sum() / 2.2


twigs = []
for i in range(430):
    p = rng.normal(size=3)
    p *= (0.35 + 0.65 * rng.random() ** 0.35) / np.linalg.norm(p)
    heading = np.cross(p, rng.normal(size=3))
    heading /= np.linalg.norm(heading)
    axis = p + rng.normal(size=3) * 0.35
    bend = rng.uniform(0.05, 0.13)
    points = [p]
    for _ in range(int(rng.integers(16, 34))):
        heading = turn(heading, axis, bend) + rng.normal(size=3) * 0.07
        heading /= np.linalg.norm(heading)
        p = p + heading * 0.052
        r, reach = np.linalg.norm(p), edge(p) + (0.12 if i % 9 == 0 else 0)
        if r > reach:
            p = p * reach / r
        points.append(p)
    twigs.append((np.array(points), rng.uniform(0.8, 1.25), rng.uniform(1.4, 3.1)))

canvas = Image.new("RGBA", (N, N))
draw = ImageDraw.Draw(canvas)
dark, mid, pale = (np.array(c, float) for c in ((66, 34, 30), (168, 108, 58), (246, 212, 146)))
pieces = []
for points, tone, width in twigs:
    for a, b in zip(points, points[1:]):
        pieces.append(((a[2] + b[2]) / 2, a, b, tone, width))
for z, a, b, tone, width in sorted(pieces, key=lambda t: t[0]):
    c = (a + b) / 2
    lit = np.clip((c @ light) * 0.5 + 0.42 + 0.22 * z, 0, 1) * tone
    colour = dark + (mid - dark) * min(1, lit * 2) + (pale - mid) * np.clip(lit * 2 - 1, 0, 1)
    at = lambda v: (N / 2 + v[0] * N * 0.475, N / 2 - v[1] * N * 0.475)
    draw.line(
        [at(a), at(b)],
        fill=(*np.clip(colour, 0, 255).astype(int), 255),
        width=int(width * SS * (0.75 + 0.35 * z)),
    )

out = REPO / "public/images/home/tumbleweed.webp"
canvas.resize((SIZE, SIZE), Image.LANCZOS).save(out, quality=66, alpha_quality=70, method=6)
print("tumbleweed", out.stat().st_size // 1024, "KB")
