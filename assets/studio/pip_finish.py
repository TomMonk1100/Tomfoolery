"""Turns the eight renders of Pip into cut-out layers that share one frame."""

import numpy as np
import scipy.ndimage as nd
from PIL import Image

from look import load, rgb, tone
from paths import OUT_DIR, WORK

NAMES = {
    "footL": "foot-l", "foot": "foot-r", "leafL": "leaf-l", "leafR": "leaf-r",
    "armL": "arm-l", "arm": "arm-r", "body": "body", "eyes": "eyes",
}  # fmt: skip
for part, name in NAMES.items():
    c = rgb(load(f"{WORK}/pip/{part}.exr"), "Combined")
    a = np.clip(c[..., 3], 0, 1)
    q = np.where(a[..., None] > 1e-3, c[..., :3] / np.maximum(a[..., None], 1e-3), 0)
    s = tone(q * 1.55)
    # let the colour run a little past the edge so nothing goes dark when the browser resizes it
    idx = nd.distance_transform_edt(a < 0.5, return_distances=False, return_indices=True)
    s = np.where((a < 0.5)[..., None], s[idx[0], idx[1]], s)
    im = Image.fromarray((np.dstack([s, a]) * 255).astype(np.uint8), "RGBA")
    im.save(OUT_DIR / f"pip-{name}.webp", quality=88, method=6)
    print(name, im.size)
