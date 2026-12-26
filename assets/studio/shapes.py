"""The open-sky mask of each place, for cutting a title behind its skyline while the Sky Window
paints the place itself. Opaque where the letters show, transparent where buildings or foreground
tree limbs stand in front, so CSS masking needs no exclude/xor composite and never fails open."""

from PIL import Image, ImageChops

from paths import REPO

PLACES = REPO / "public/images/places"
SIZE = (1254, 705)


def alpha(name):
    return Image.open(PLACES / f"{name}.webp").convert("RGBA").getchannel("A").resize(SIZE, Image.LANCZOS)


for place in ("homestead", "ranch", "town", "lake"):
    foreground = alpha(f"{place}-day")
    if (PLACES / f"{place}-front.webp").exists():
        foreground = ImageChops.multiply(foreground, alpha(f"{place}-front"))
    sky = ImageChops.invert(foreground)
    empty = Image.new("L", SIZE, 0)
    out = PLACES / f"{place}-sky-mask.webp"
    Image.merge("RGBA", (empty, empty, empty, sky)).save(out, quality=60, alpha_quality=82, method=6)
    print(place, out.stat().st_size // 1024, "KB")
