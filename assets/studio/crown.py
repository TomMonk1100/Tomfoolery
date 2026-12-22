"""Grows the homestead tree past the top of its painting, so tall windows never show it cut off flat."""

import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom

X0, X1, H, LAP = 1130, 1672, 260, 60
W = X1 - X0
rng = np.random.default_rng(11)


def field(sig, seed):
    r = np.random.default_rng(seed).standard_normal((H + 80, W + 80)).astype(np.float32)
    g = gaussian_filter(r, sig)[40:-40, 40:-40]
    return g / g.std()


def spray(src, x, y, deg, flip, size):
    """One leafy end of a branch, turned to point outwards."""
    s = src.transpose(Image.FLIP_LEFT_RIGHT) if flip else src
    s = s.resize((int(s.width * size), int(s.height * size)), Image.LANCZOS).rotate(
        deg, expand=True, resample=Image.BICUBIC
    )
    return s, (int(x - s.width / 2), int(y - s.height / 2))


xs = np.linspace(0, 1, W, dtype=np.float32)
# how tall the crown stands above the painting, left to right
dome = np.interp(xs, [0, 0.12, 0.24, 0.42, 0.6, 0.8, 1], [0, 8, 62, 128, 168, 176, 150])
n1, n2, n3 = field(26, 1), field(9, 2), field(3.2, 3)
yy = (H - 1 - np.arange(H, dtype=np.float32))[:, None]
inside = dome[None] - yy + n1 * 11 + n2 * 9 + n3 * 5
keep = np.clip(inside / 5 + 0.5, 0, 1)
for t in ("day", "dusk", "night"):
    im = Image.open(f"public/images/places/homestead-{t}.webp").convert("RGBA")
    a = np.asarray(im)
    m = a[:H, X0:X1][::-1].copy()
    m[..., 3] = (m[..., 3] * keep).astype(np.uint8)
    out = Image.fromarray(m, "RGBA")
    # real sprays from the edge of the same tree, laid along the new outline
    src = im.crop((916, 118, 1112, 250))
    sa = np.asarray(src).copy()
    h, w = sa.shape[:2]
    fx = np.clip((w - np.arange(w)) / 60, 0, 1)[None]
    fy = np.clip((h - np.arange(h)) / 40, 0, 1)[:, None]
    nn = field(7, 9)[:h, :w] * 0.16
    sa[..., 3] = (sa[..., 3] * np.clip((np.minimum(fx, fy) + nn - 0.3) * 5, 0, 1)).astype(np.uint8)
    src = Image.fromarray(sa, "RGBA")
    src2 = im.crop((1066, 30, 1240, 150))
    sb = np.asarray(src2).copy()
    h, w = sb.shape[:2]
    fx = np.clip((w - np.arange(w)) / 60, 0, 1)[None]
    fy = np.clip((h - np.arange(h)) / 40, 0, 1)[:, None]
    nn = field(7, 10)[:h, :w] * 0.16
    sb[..., 3] = (sb[..., 3] * np.clip((np.minimum(fx, fy) + nn - 0.3) * 5, 0, 1)).astype(np.uint8)
    src2 = Image.fromarray(sb, "RGBA")
    for s, fx_, deg, flip, size in (
        (src2, 0.13, -8, 0, 0.8),
        (src, 0.24, -22, 0, 0.85),
        (src2, 0.35, -34, 0, 0.95),
        (src, 0.46, -48, 0, 0.8),
        (src2, 0.57, -60, 0, 0.9),
        (src, 0.68, 62, 1, 0.85),
        (src2, 0.78, 58, 1, 0.95),
        (src, 0.89, 48, 1, 0.85),
        (src2, 0.99, 44, 1, 0.9),
    ):
        i = int(fx_ * (W - 1))
        s2, at = spray(s, i, H - dome[i] + 4, deg, flip, size)
        layer = Image.new("RGBA", out.size)
        layer.paste(s2, at)
        out = Image.alpha_composite(out, layer)
    # leaf clumps over the fold, so the mirrored part never shows
    tall = Image.new("RGBA", (W, H + LAP))
    tall.paste(out, (0, 0))
    out = tall
    r = np.random.default_rng(4)
    for k in range(26):
        sx, sy = int(r.integers(1180, 1500)), int(r.integers(40, 190))
        cw, ch = 96, 74
        p = np.asarray(im.crop((sx, sy, sx + cw, sy + ch))).copy()
        gy, gx = np.mgrid[0:ch, 0:cw]
        d = (
            1
            - np.hypot((gx - cw / 2) / (cw / 2), (gy - ch / 2) / (ch / 2))
            + field(6, 40 + k)[:ch, :cw] * 0.13
        )
        p[..., 3] = (p[..., 3] * np.clip((d - 0.22) * 6, 0, 1)).astype(np.uint8)
        c = Image.fromarray(p, "RGBA").rotate(float(r.uniform(-40, 40)), resample=Image.BICUBIC)
        x = int(np.interp(k / 25, [0, 1], [0.2, 1]) * W)
        y = H + int(r.integers(-14, 16))
        layer = Image.new("RGBA", out.size)
        layer.paste(c, (x - cw // 2, y - ch // 2))
        out = Image.alpha_composite(out, layer)
    out.save(f"/tmp/work/crown/homestead-{t}-crown.png")
    out.save(f"public/images/places/homestead-{t}-crown.webp", quality=80, method=6, alpha_quality=80)
    big = Image.new(
        "RGBA",
        (1672, 940 + H),
        {"day": (74, 130, 196, 255), "dusk": (214, 140, 150, 255), "night": (20, 26, 66, 255)}[t],
    )
    big.alpha_composite(im, (0, H))
    big.alpha_composite(out, (X0, 0))
    big.crop((820, 0, 1672, 700)).convert("RGB").save(f"/tmp/work/crown/look-{t}.jpg", quality=88)
