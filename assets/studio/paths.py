"""Where the lab pictures are worked on, and where the finished ones go."""

import os
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
WORK = Path(os.environ.get("LAB_WORK", "/tmp/lab"))
OUT_DIR = Path(os.environ.get("LAB_OUT", REPO / "public/images/lab"))
CUTOUTS = Path(os.environ.get("LAB_OUT", REPO / "public/images/cutouts"))

for name in ("tex", "pip", "final"):
    (WORK / name).mkdir(parents=True, exist_ok=True)
OUT_DIR.mkdir(parents=True, exist_ok=True)
