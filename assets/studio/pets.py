"""Theo and Scout, cut out of their painting so they can look in the lab window."""

import cv2, numpy as np
from paths import CUTOUTS, REPO
from PIL import Image

im = cv2.imread(f"{REPO}/assets/sunroom/scout-theo.png", cv2.IMREAD_COLOR)
S = 3
big = cv2.resize(im, None, fx=S, fy=S, interpolation=cv2.INTER_CUBIC)


def cut(poly, sure, name, feather=1.2, add=(), sub=()):
    m = np.full(big.shape[:2], cv2.GC_BGD, np.uint8)
    cv2.fillPoly(m, [np.int32(np.array(poly) * S)], cv2.GC_PR_FGD)
    for q in sure:
        cv2.fillPoly(m, [np.int32(np.array(q) * S)], cv2.GC_FGD)
    a = np.zeros((1, 65))
    b = np.zeros((1, 65))
    cv2.grabCut(big, m, None, a, b, 6, cv2.GC_INIT_WITH_MASK)
    k = ((m == 1) | (m == 3)).astype(np.uint8)
    n, l, st, _ = cv2.connectedComponentsWithStats(k)
    k = (l == 1 + np.argmax(st[1:, 4])).astype(np.uint8)
    k = cv2.morphologyEx(k, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    [cv2.fillPoly(k, [np.int32(np.array(q) * S)], 1) for q in add]
    [cv2.fillPoly(k, [np.int32(np.array(q) * S)], 0) for q in sub]
    al = cv2.GaussianBlur(k.astype(np.float32), (0, 0), feather)
    al = np.clip((al - 0.5) * 1.6 + 0.5, 0, 1)
    ys, xs = np.where(al > 0.05)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    o = np.dstack([big[..., ::-1], (al * 255)]).astype(np.uint8)[y0:y1, x0:x1]
    Image.fromarray(o, "RGBA").save(name, quality=88, method=6)
    return o


theo = cut(
    [
        (104, 190),
        (112, 180),
        (140, 172),
        (166, 172),
        (176, 150),
        (190, 156),
        (204, 158),
        (218, 152),
        (222, 192),
        (222, 226),
        (190, 234),
        (140, 238),
        (104, 226),
    ],
    [
        [
            (115, 195),
            (150, 182),
            (178, 180),
            (182, 165),
            (208, 166),
            (212, 190),
            (205, 215),
            (150, 226),
            (118, 218),
        ]
    ],
    f"{CUTOUTS}/pet-theo.webp",
)
scout = cut(
    [
        (200, 66),
        (206, 40),
        (222, 30),
        (252, 28),
        (285, 34),
        (306, 42),
        (304, 66),
        (312, 84),
        (330, 96),
        (420, 84),
        (462, 106),
        (540, 170),
        (536, 186),
        (500, 176),
        (470, 150),
        (478, 262),
        (454, 268),
        (436, 250),
        (404, 254),
        (396, 242),
        (410, 200),
        (330, 196),
        (328, 268),
        (322, 280),
        (294, 278),
        (300, 250),
        (292, 196),
        (270, 176),
        (244, 130),
        (238, 104),
        (214, 102),
    ],
    [
        [
            (214, 70),
            (222, 48),
            (250, 42),
            (280, 52),
            (292, 80),
            (300, 100),
            (420, 96),
            (460, 120),
            (462, 170),
            (420, 186),
            (320, 180),
            (290, 170),
            (262, 140),
            (250, 104),
            (222, 96),
        ]
    ],
    f"{CUTOUTS}/pet-scout.webp",
    add=[
        [
            (265.5, 168),
            (269, 179),
            (272.5, 205),
            (274.5, 234),
            (279, 243),
            (284.5, 250),
            (287.5, 245),
            (291.5, 239),
            (291.8, 215),
            (293, 190),
            (292, 175),
        ]
    ],
    sub=[
        [
            (340, 196),
            (372, 181),
            (391.2, 170.5),
            (394, 180.5),
            (402, 195),
            (404, 215),
            (380, 215),
            (340, 210),
        ],
        [(209, 60), (212.5, 52), (216.5, 47.5), (218.2, 50), (216, 58), (213, 62)],
    ],
)
