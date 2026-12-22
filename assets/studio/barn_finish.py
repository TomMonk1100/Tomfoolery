"""Finishes the barn renders: tone, painted wash, an inked outline, and clean edges for the browser."""

import sys, os, numpy as np, cv2
from PIL import Image
import scipy.ndimage as nd
from look import load, rgb, tone, wash

src, out, pat = sys.argv[1], sys.argv[2], sys.argv[3]
GAIN = dict(day=1.0, dusk=1.15, night=1.6)


for t in ("day", "dusk", "night"):
    f = f"{src}/{pat}{t}.exr"
    if not os.path.exists(f):
        continue
    c = rgb(load(f), "Combined")
    a = np.clip(c[..., 3], 0, 1)
    q = np.where(a[..., None] > 1e-3, c[..., :3] / np.maximum(a[..., None], 1e-3), 0)
    s = (tone(q * GAIN[t]) * 255).astype(np.float32)
    idx = nd.distance_transform_edt(a < 0.6, return_distances=False, return_indices=True)
    s = np.where((a < 0.6)[..., None], s[idx[0], idx[1]], s).astype(np.float32)
    s = wash(s)
    K = s.shape[1] / 1500
    inn = cv2.GaussianBlur(a.astype(np.float32), (0, 0), max(0.6, 1.7 * K))
    edge = np.clip((1 - inn) * 2.1, 0, 1) * (a > 0.05)
    s = s * (1 - 0.62 * edge[..., None]) + np.array((26, 14, 22), np.float32) * 0.62 * edge[..., None]
    im = Image.fromarray(np.dstack([np.clip(s, 0, 255), a * 255]).round().astype(np.uint8), "RGBA")
    for w, tag, ql in ((min(1500, im.width), "", 84), (min(900, im.width), "-m", 82)):
        g = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS) if w != im.width else im
        p = f"{out}/barn-{t}{tag}.webp"
        g.save(p, quality=ql, alpha_quality=92, method=6)
        print(p, g.size, os.path.getsize(p) // 1024, "KB")
