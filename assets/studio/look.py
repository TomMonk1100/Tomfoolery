import sys, cv2, numpy as np, OpenEXR
import scipy.ndimage as nd
from PIL import Image


def load(p):
    f = OpenEXR.File(p)
    ch = {}
    for part in f.parts:
        for k, c in part.channels.items():
            ch[k] = np.asarray(c.pixels)
    return ch


def rgb(ch, name):
    for k in ch:
        if k.endswith(name) and ch[k].ndim == 3:
            return ch[k]
    ks = [k for k in ch if name in k]
    pick = lambda s: next(ch[k] for k in ks if k.endswith("." + s))
    try:
        return np.stack([pick("R"), pick("G"), pick("B")], -1)
    except StopIteration:
        return np.stack([pick("X"), pick("Y"), pick("Z")], -1)


def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(x, 1 / 2.4) - 0.055)


def tone(x):
    return srgb(1 - np.exp(-x * 1.0))


def wash(o, seed=3):
    """A small brush drag, a watery wash and a little ink in the creases. Takes and returns 0 to 255."""
    H, W = o.shape[:2]
    K = W / 1500
    l = o.mean(2).astype(np.float32)
    a = max(3, int(3 * K) | 1)
    m = cv2.blur(o, (a, a))
    v = np.maximum(cv2.blur(l * l, (a, a)) - cv2.blur(l, (a, a)) ** 2, 0)
    num = 0
    den = 0
    rad = max(1.2, 2.6 * K)
    for q in range(8):
        dy, dx = int(round(rad * np.sin(q * np.pi / 4))), int(round(rad * np.cos(q * np.pi / 4)))
        w = 1 / (1 + np.roll(v, (dy, dx), (0, 1))) ** 2.2
        num = num + np.roll(m, (dy, dx), (0, 1)) * w[..., None]
        den = den + w
    p = (num / den[..., None]) * 0.66 + o * 0.34
    g = nd.gaussian_filter(np.random.default_rng(seed).normal(size=(H, W)).astype(np.float32), 9 * K)
    g /= g.std()
    b = max(3, int(5 * K) | 1)
    e = np.clip((cv2.blur(l, (b, b)) - l - 3) / 26, 0, 1)[..., None]
    return np.clip(p * (1 + 0.022 * g[..., None]) * (1 - 0.26 * e), 0, 255)


if __name__ == "__main__":
    ch = load(sys.argv[1])
    if len(sys.argv) < 3:
        print({k: (v.shape, float(np.nanmax(v[np.isfinite(v)]))) for k, v in ch.items()})
        sys.exit()
    c = rgb(ch, "Combined")
    g = float(sys.argv[3]) if len(sys.argv) > 3 else 1
    print("pct", np.percentile(c, [50, 90, 99, 99.9]).round(3))
    Image.fromarray((tone(c[..., :3] * g) * 255).astype(np.uint8)).save(sys.argv[2], quality=90)
