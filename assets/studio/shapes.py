"""The outline of each place, for cutting a title along its skyline while the Sky Window paints the
place itself. Where a tree is woven through the letters, only the parts that come in front count."""

from PIL import Image, ImageChops

from paths import REPO

PLACES = REPO / "public/images/places"
SIZE = (1254, 705)


def alpha(name):
    return Image.open(PLACES / f"{name}.webp").convert("RGBA").getchannel("A").resize(SIZE, Image.LANCZOS)


for place in ("homestead", "ranch", "town", "lake"):
    shape = alpha(f"{place}-day")
    if (PLACES / f"{place}-front.webp").exists():
        shape = ImageChops.multiply(shape, alpha(f"{place}-front"))
    empty = Image.new("L", SIZE, 0)
    out = PLACES / f"{place}-shape.webp"
    Image.merge("RGBA", (empty, empty, empty, shape)).save(out, quality=60, alpha_quality=82, method=6)
    print(place, out.stat().st_size // 1024, "KB")
