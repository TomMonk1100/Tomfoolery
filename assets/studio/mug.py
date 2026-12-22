"""The mug as big as the house, on the homepage at sunrise.

python mug.py -- what=mug|coffee w=1100 spp=40     coffee renders where the drink shows, in white
"""

import math
import random
import sys

import bpy
import kit
from kit import *
from paths import WORK

opt = dict(a.split("=") for a in sys.argv[sys.argv.index("--") + 1 :])
WHAT = opt.get("what", "mug")
W = int(opt.get("w", 1100))
SPP = int(opt.get("spp", 40))
P = math.pi
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(4)
kit.GROUP = "warm"
MASK = WHAT == "coffee"


def ceramic(name, bands=()):
    """Thick diner china, with hand-painted bands."""
    t = NT(name)
    co = t.n("TexCoord").outputs["Object"]
    z = t.n("SeparateXYZ", {0: co}).outputs[2]
    wob = t.n("TexNoise", {"Vector": co, "Scale": 5.0, "Detail": 3.0}).outputs[0]
    z = t.math("ADD", z, t.math("MULTIPLY", t.math("SUBTRACT", wob, 0.5), 0.012))
    n = t.n("TexNoise", {"Vector": co, "Scale": 3.4, "Detail": 5.0, "Roughness": 0.6}).outputs[0]
    c = t.ramp(n, [(0.3, lin("#EFDFC2")), (0.55, lin("#FBF3E1")), (0.75, lin("#FFFBF0"))])
    red = t.ramp(n, [(0.3, lin("#A93422")), (0.6, lin("#CF4A33"))])

    def band(lo, hi):
        soft = 0.004
        a = t.math("DIVIDE", t.math("SUBTRACT", z, lo), soft, True)
        b = t.math("DIVIDE", t.math("SUBTRACT", hi, z), soft, True)
        return t.math("MULTIPLY", a, b)

    for lo, hi in bands:
        c = t.mix(band(lo, hi), c, red)
    return t.done(kit._bsdf(t, c, 0.24, 0, None, Coat_Weight=0.7, Coat_Roughness=0.08))


black = NT("black")
black = black.done(black.n("Holdout").outputs[0])
white = NT("white")
white = white.done(white.n("Emission", {0: (1, 1, 1, 1), 1: 1.0}).outputs[0])
china = black if MASK else ceramic("china", ((0.70, 0.775), (0.645, 0.668)))
plain = black if MASK else ceramic("plain")
crema = white if MASK else paint("crema", "#7A4322", 0.3, 0, 0.25, 6, None, 0.3)

body = [
    (0.0, 0.0), (0.36, 0.0), (0.385, 0.012), (0.39, 0.04), (0.40, 0.065), (0.47, 0.10), (0.515, 0.17), (0.54, 0.30),
    (0.55, 0.50), (0.553, 0.75), (0.558, 0.90), (0.572, 0.965), (0.574, 0.985), (0.565, 1.004), (0.545, 1.010),
    (0.520, 1.004), (0.507, 0.985), (0.500, 0.95), (0.492, 0.80), (0.47, 0.5), (0.40, 0.2), (0.0, 0.16),
]  # fmt: skip
lathe("mug", china, body, 128)
FULL, INNER = 0.948, 0.4995  # how high the coffee stands, and how wide it is there
lathe("coffee", crema, [(0, FULL), (0.30, FULL), (INNER, FULL)], 128)
loop = [
    (0.46, 0, 0.80), (0.62, 0, 0.845), (0.80, 0, 0.82), (0.90, 0, 0.68), (0.90, 0, 0.50),
    (0.82, 0, 0.34), (0.68, 0, 0.245), (0.48, 0, 0.215),
]  # fmt: skip
handle = tube("handle", plain, loop, 0.082, res=14)
handle.scale = (1, 0.92, 1)
handle.rotation_euler = (0, 0, math.radians(-24))

if not MASK:
    # The sun is just up, behind and to the right. Everything facing us is lit by the rest of the sky.
    light("SUN", (6, 4.4, 2.2), 10.0, "#FFAE5E", "warm", 0.03, target=(0, 0, 0.4))
    light("AREA", (-3.4, -5.0, 4.2), 300, "#FFE3CF", "warm", 5.0, target=(0, 0, 0.5))
    light("AREA", (4.5, -3.0, 3.4), 120, "#FFC9A0", "warm", 3.0, target=(0, 0, 0.6))
    light("AREA", (0, -3, -1.6), 70, "#D99A62", "warm", 5.0, target=(0, 0, 0.6))
    w = bpy.data.worlds.new("w")
    bpy.context.scene.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = lin("#B9A6C9")
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.42

H = int(W * 0.86)
cam = setup((0, -9, 6), W, H, 24 if MASK else SPP, f"{WORK}/mug-{WHAT}.exr", lens=175, bounces=6)
target = Vector((0.10, 0, 0.47))
pitch = math.radians(33)
d = 9.6
cam.location = target + Vector((0, -math.cos(pitch) * d, math.sin(pitch) * d))
cam.rotation_euler = (P / 2 - pitch, 0, 0)

# Where the surface of the coffee lands in the picture, for the page to lay a latte over it.
from bpy_extras.object_utils import world_to_camera_view

bpy.context.view_layer.update()
at = lambda x, y: world_to_camera_view(bpy.context.scene, cam, Vector((x, y, FULL)))
r = INNER
c, e, n, s = at(0, 0), at(r, 0), at(0, r), at(0, -r)
print("COFFEE centre %.4f %.4f  rx %.4f  ry %.4f of the width" % (c.x, 1 - (n.y + s.y) / 2, e.x - c.x, (n.y - s.y) / 2 * H / W))
bpy.ops.render.render(write_still=True)
