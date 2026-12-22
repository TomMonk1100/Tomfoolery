"""The barricade and the cone on the page that isn't there.

python roadwork.py -- what=barricade|cone w=1100 spp=32
"""

import math
import random
import sys

import bpy
import kit
from kit import *
from mathutils import Vector
from paths import WORK
from PIL import Image, ImageDraw, ImageFont

opt = dict(a.split("=") for a in sys.argv[sys.argv.index("--") + 1 :])
WHAT = opt.get("what", "barricade")
W = int(opt.get("w", 1100))
SPP = int(opt.get("spp", 32))
P = math.pi
kit.TEX = f"{WORK}/tex/"
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(4)
kit.GROUP = "warm"


def stripes(name):
    im = Image.new("RGB", (1600, 160), (250, 246, 236))
    d = ImageDraw.Draw(im)
    for k in range(-2, 12):
        x = k * 230
        d.polygon([(x, 160), (x + 160, 0), (x + 275, 0), (x + 115, 160)], fill=(255, 104, 10))
    im.save(f"{WORK}/tex/{name}.png")
    return picture(name, f"{name}.png", 0.55)


def face():
    im = Image.new("RGB", (1500, 760), (250, 247, 238))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((22, 22, 1477, 737), 60, outline=(22, 22, 30), width=18)

    def line(text, size, weight, y):
        f = ImageFont.truetype(f"{WORK}/tex/road.ttf", size)
        f.set_variation_by_axes([weight])
        d.text((750, y), text, font=f, fill=(22, 22, 30), anchor="mm")

    line("BRIDGE OUT", 212, 800, 232)
    line("404 FEET AHEAD", 158, 750, 446)
    line("LOCAL TRAFFIC ONLY", 98, 700, 612)
    im.save(f"{WORK}/tex/out.png")
    return picture("out", "out.png", 0.45)


steel = brass("steel", "#AEB9C6", 0.35, "#4A5468")
timber = wood("skid", "#4A3A2E", "#7B6047", "#A5876A", 0.8, 0.2)
amber = glow("amber", "#FFB02E", 2.2, "warm")


def barricade():
    for x in (-0.82, 0.82):
        b = Boards("post", steel)
        b.box((x, 0.05, 0.86), (0.07, 0.07, 1.72), bev=0.008)
        b.box((x, 0.05, 0.05), (0.09, 1.0, 0.10), bev=0.012)
        b.beam((x, 0.48, 0.08), (x, 0.06, 0.62), 0.05, 0.05)
        b.beam((x, -0.38, 0.08), (x, 0.04, 0.50), 0.05, 0.05)
        b.done()
    for k, z in enumerate((0.36, 0.70, 1.04)):
        b = Boards("board", paint("back", "#EDE6D8", 0.6))
        b.box((0, 0, z), (2.36, 0.035, 0.235), (0, random.uniform(-0.008, 0.008), 0), 0.006)
        b.done()
        plane("stripe", stripes(f"stripe{k}"), (0, -0.0195, z), 2.35, 0.23)
    b = Boards("signback", steel)
    b.box((0, -0.01, 1.60), (1.60, 0.03, 0.80), bev=0.05, seg=6)
    b.done(True)
    plane("sign", face(), (0, -0.027, 1.60), 1.56, 0.78)
    for x in (-1.02, 1.02):
        cyl("stem", steel, (x, 0.0, 1.14), (x, 0.0, 1.24), 0.022, 20)
        b = Boards("lampbox", paint("lampbox", "#F2B21C", 0.4, 0, 0.15, 5, None, 0.3))
        b.box((x, 0.0, 1.29), (0.15, 0.09, 0.11), bev=0.016, seg=3)
        b.done(True)
        torus("rim", steel, (x, -0.02, 1.43), 0.092, 0.014, (P / 2, 0, 0), 48, 12)
        ball("lamp", amber, (x, -0.02, 1.43), 0.088, (1, 0.55, 1), seg=32)
    for x, y in ((-0.82, -0.36), (0.82, -0.36), (-0.82, 0.40), (0.82, 0.40)):
        ball(
            "sandbag",
            paint("sand", "#B99C6C", 0.95, 0, 0.3, 9),
            (x, y, 0.13),
            1.0,
            (0.21, 0.13, 0.075),
            seg=28,
        )


def cone():
    orange = paint("orange", "#F2641A", 0.45, 0, 0.12, 4, None, 0.3)
    white = paint("white", "#F6F2E8", 0.4, 0, 0.1, 5)
    b = Boards("foot", orange)
    b.box((0, 0, 0.025), (0.40, 0.40, 0.05), (0, 0, 0.35), 0.02, 4)
    b.done(True)
    r = lambda z: 0.150 - (0.150 - 0.030) * (z - 0.05) / 0.66
    for mat, z0, z1, fat in ((orange, 0.05, 0.71, 0), (white, 0.34, 0.50, 0.004), (white, 0.56, 0.62, 0.004)):
        lathe("cone", mat, [(r(z0) + fat, z0), (r(z1) + fat, z1), (r(z1) - 0.01, z1 + 0.002)], 64, (0, 0, 0))


world = bpy.data.worlds.new("w")
world.use_nodes = True
bpy.context.scene.world = world
bg = world.node_tree.nodes["Background"].inputs
bg[0].default_value, bg[1].default_value = lin("#A9C4E4"), 0.9
dict(barricade=barricade, cone=cone)[WHAT]()
wide, tall = (2.6, 2.26) if WHAT == "barricade" else (0.6, 0.8)
light("AREA", (-5.5, -7, 7.5), 1150, "#FFF0D2", "warm", 1.4, target=(0, 0, 0.8))
light("AREA", (5, -7, 3), 160, "#BBD2FF", "warm", 5, target=(0, 0, 0.8))
cam = setup(
    (1.6, -15, 2.2), W, int(W * tall / wide), SPP, f"{WORK}/roadwork-{WHAT}.exr", 0, 36 * 15 / wide, True, 5
)
cam.rotation_euler = (
    (Vector((0, 0.0, tall / 2 - 0.13)) - Vector(cam.location)).to_track_quat("-Z", "Y").to_euler()
)
bpy.data.cameras[0].sensor_fit = "HORIZONTAL"
bpy.ops.render.render(write_still=True)
print("DONE", WHAT)
