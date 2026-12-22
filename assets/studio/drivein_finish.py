"""Painted finish for the drive-in: cars, speaker post, screen frame and the timber under it."""

import numpy as np
import scipy.ndimage as nd
from PIL import Image

from look import load, rgb, tone
from paths import REPO, WORK

OUT = REPO / "public/images/drivein"
OUT.mkdir(parents=True, exist_ok=True)

for name, gain in (
    ("truck", 1.45),
    ("wagon", 1.35),
    ("coupe", 1.35),
    ("speaker", 1.3),
    ("frameA", 1.15),
    ("frameB", 1.15),
    ("legs", 1.2),
):
    c = rgb(load(f"{WORK}/drivein-{name}.exr"), "Combined")
    a = np.clip(c[..., 3], 0, 1)
    q = np.where(a[..., None] > 1e-3, c[..., :3] / np.maximum(a[..., None], 1e-3), 0)
    edge = nd.distance_transform_edt(a < 0.5, return_distances=False, return_indices=True)
    s = tone(q * gain)
    s = np.where((a < 0.5)[..., None], s[edge[0], edge[1]], s)
    im = Image.fromarray((np.dstack([s, a]) * 255).round().astype(np.uint8), "RGBA")
    if name.startswith("frame"):  # the picture goes where the middle is
        n = im.width
        hole = round(n * 0.13)
        im.paste((0, 0, 0, 0), (hole, hole, n - hole, n - hole))
    else:
        im = im.crop(im.getbbox())
    im.save(
        OUT / f"{name.replace('frameA', 'frame-a').replace('frameB', 'frame-b')}.webp", quality=88, method=6
    )
    print(name, im.size)
