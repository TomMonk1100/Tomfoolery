"""Painted finish for the round props."""

import numpy as np
import scipy.ndimage as nd
from PIL import Image

from look import load, rgb, tone
from paths import REPO, WORK

OUT = REPO / "public/images/rounds"
OUT.mkdir(parents=True, exist_ok=True)
for name in ("tire", "stone", "clock", "car"):
    c = rgb(load(f"{WORK}/round-{name}.exr"), "Combined")
    a = np.clip(c[..., 3], 0, 1)
    if name == "car":  # the wheel arches stop where the body does
        a[int(a.shape[0] * 0.875) :] = 0
    q = np.where(a[..., None] > 1e-3, c[..., :3] / np.maximum(a[..., None], 1e-3), 0)
    edge = nd.distance_transform_edt(a < 0.5, return_distances=False, return_indices=True)
    s = tone(q * 1.12)
    s = np.where((a < 0.5)[..., None], s[edge[0], edge[1]], s)
    im = Image.fromarray((np.dstack([s, a]) * 255).round().astype(np.uint8), "RGBA")
    im.save(OUT / f"{name}.webp", quality=88, method=6)
    print(name, im.size)
