"""Painted finish for the props: the drive-in (drivein.py) and the road works (roadwork.py)."""

import numpy as np
import scipy.ndimage as nd
from PIL import Image

from look import load, rgb, tone
from paths import REPO, WORK

IMAGES = REPO / "public/images"
PROPS = {
    "drivein": (
        ("truck", 1.45),
        ("wagon", 1.35),
        ("coupe", 1.35),
        ("speaker", 1.3),
        ("frame-a", 1.15),
        ("frame-b", 1.15),
        ("legs", 1.2),
    ),
    "roadwork": (("barricade", 1.12), ("cone", 1.12)),
}

for scene, props in PROPS.items():
    out = IMAGES / scene
    out.mkdir(parents=True, exist_ok=True)
    for name, gain in props:
        c = rgb(load(f"{WORK}/{scene}-{name}.exr"), "Combined")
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
        im.save(out / f"{name}.webp", quality=88, method=6)
        print(scene, name, im.size)
