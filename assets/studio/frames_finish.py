"""Cuts the picture frames out and saves them for the browser to stretch (CSS border-image)."""

import numpy as np
from PIL import Image

from look import load, rgb, tone
from paths import REPO, WORK

OUT = REPO / "public/images/frames"
SLICE = 119  # where the corners of the gold frame end; the side between them is exactly 24 beads


def even(p):
    """The lamp is brighter at one end, which would show where one length of moulding meets the next."""
    n, s = len(p), SLICE
    out = p.copy()
    for turn in range(4):
        q = np.rot90(out, turn)
        side = q[:s, s : n - s]
        row = side.mean(axis=2)
        a, b = row[:, :20].mean(axis=1), row[:, -20:].mean(axis=1)
        mid = (a + b) / 2 + 1e-3
        ga, gb = mid / (a + 1e-3), mid / (b + 1e-3)
        t = np.linspace(0, 1, n - 2 * s)[None]
        side *= (mid[:, None] / (a[:, None] * (1 - t) + b[:, None] * t + 1e-3))[..., None]
        # ease the change out across the mitred corners
        yy, xx = np.mgrid[0:s, 0:s]
        f = np.where(xx >= yy, xx / (s - 1), 0)
        q[:s, :s] *= (1 + (ga[:, None] - 1) * f)[..., None]
        q[:s, n - s :] *= (1 + (gb[:, None] - 1) * f[:, ::-1])[..., None]
        out = np.rot90(q, -turn)
    return out.copy()


OUT.mkdir(parents=True, exist_ok=True)
for name in ("gold", "walnut", "black"):
    c = rgb(load(f"{WORK}/frame-{name}.exr"), "Combined")
    a = np.clip(c[..., 3], 0, 1)
    q = np.where(a[..., None] > 1e-3, c[..., :3] / np.maximum(a[..., None], 1e-3), 0)
    if name == "gold":
        q = even(q)
    im = Image.fromarray(
        (np.dstack([tone(q * (0.72 if name == "black" else 1.06)), a]) * 255).round().astype(np.uint8), "RGBA"
    )
    im.save(OUT / f"{name}.webp", quality=84, method=6)
    print(name, im.size, (OUT / f"{name}.webp").stat().st_size // 1024, "KB")
