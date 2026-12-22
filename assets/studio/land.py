"""Cuts the land out of the plates from plates.mjs, so a title can stand between it and the sky."""

import os
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

from paths import REPO, WORK

PLATES = WORK / "plates"
WINDOWS = REPO / "public/images/sunroom/windows"
OUT = Path(os.environ.get("LAB_OUT", REPO / "public/images/places"))
# Left edge of the part a phone sees. Keep in step with src/data/places.ts.
PHONE = {"homestead": 190, "ranch": 520, "lake": 90, "town": 930}
PHONE_WIDTH = 740
VIEW = {"lake": "bridge-study"}


def plate(name, layer, mode="RGB"):
    return np.asarray(Image.open(PLATES / f"{name}-{layer}.png").convert(mode), dtype=np.float32)


def cut(job):
    place, light = job
    name = f"{place}-{light}"
    painted = Image.open(WINDOWS / f"{VIEW.get(place, place)}.webp").convert("RGBA").getchannel("A")
    alpha = np.asarray(painted, dtype=np.float32)[..., None] / 255
    scene, behind = plate(name, "scene"), plate(name, "behind")
    # Take the sky back out of the soft edges, or they keep a halo of it.
    solid = np.maximum(alpha, 0.04)
    land = np.clip(np.where(alpha > 0.04, (scene - (1 - alpha) * behind) / solid, scene), 0, 255)
    # Then lay the moving parts, the windmill and the neon B, back on top.
    living = plate(name, "living", "RGBA")
    over = living[..., 3:] / 255
    full = over + alpha * (1 - over)
    color = np.where(
        full > 0, (living[..., :3] * over + land * alpha * (1 - over)) / np.maximum(full, 1e-4), land
    )
    picture = Image.fromarray(np.dstack([np.clip(color, 0, 255), full * 255]).round().astype(np.uint8))
    picture.save(OUT / f"{name}.webp", quality=74, method=5, alpha_quality=88)
    left = PHONE[place]
    phone = picture.crop((left, 0, left + PHONE_WIDTH, picture.height))
    phone.save(OUT / f"{name}-m.webp", quality=72, method=5, alpha_quality=85)
    sky = Image.open(PLATES / f"{name}-sky.png").convert("RGB")
    sky.save(OUT / f"{name}-sky.webp", quality=80, method=5)
    return name


if __name__ == "__main__":
    places = sys.argv[1:] or list(PHONE)
    with ProcessPoolExecutor(4) as pool:
        for done in pool.map(cut, [(place, light) for place in places for light in ("day", "dusk", "night")]):
            print(done)
