"""Pip the sprout, modelled in parts so the page can move the arms, leaves, feet and eyes. One metre is one Pip."""

import sys
import os
import math
import random
from paths import WORK

import bpy
import kit
from kit import *

A = sys.argv[sys.argv.index("--") + 1 :]
opt = dict(a.split("=") for a in A)
PART = opt.get("part", "all")
W = int(opt.get("w", 320))
SPP = int(opt.get("spp", 24))
OUT = opt.get("out", f"{WORK}/pip/{PART}.exr")
LOOK = float(opt.get("look", 0))
kit.TEX = f"{WORK}/tex/"
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(2)
P = math.pi


def skin():
    t = NT("skin")
    co = t.n("TexCoord").outputs["Object"]
    z = t.n("SeparateXYZ", {0: t.n("NewGeometry").outputs["Position"]}).outputs[2]
    c = t.ramp(z, [(0.05, lin("#E0A458")), (0.30, lin("#F6D592")), (0.62, lin("#FFEFC2"))])
    n = t.n("TexNoise", {"Vector": co, "Scale": 16.0, "Detail": 4.0}).outputs[0]
    c = t.mix(0.35, c, t.ramp(n, [(0.35, (0.86, 0.80, 0.74, 1)), (0.62, (1, 1, 1, 1))]), "MULTIPLY")
    q = t.n("BsdfPrincipled")
    t.t.links.new(c, q.inputs["Base Color"])
    q.inputs["Roughness"].default_value = 0.42
    q.inputs["Subsurface Weight"].default_value = 0.35
    q.inputs["Subsurface Radius"].default_value = (0.12, 0.05, 0.025)
    q.inputs["Subsurface Scale"].default_value = 0.35
    q.inputs["Coat Weight"].default_value = 0.18
    return t.done(q.outputs[0])


SK = skin()
foot = paint("foot", "#8A5A34", 0.55, 0, 0.25, 12)
dark = paint("eye", "#241822", 0.12, 0, 0.05, 5, None, 0.8)
lf = paint("leafp", "#6FA02E", 0.38, 0, 0.28, 9, "#C4E262", 0.25)


def body():
    prof = []
    for i in range(41):
        a = i / 40 * P
        r = math.sin(a)
        z = -math.cos(a)
        r *= 0.268 * (1 + 0.10 * (-z) * (1 - z * z) + 0.02)
        prof.append((max(0, r), 0.345 + z * 0.292))
    return lathe("body", SK, prof, 72)


def face():
    for s in (-1, 1):
        ball(
            "cheek",
            paint("cheek", "#F08468", 0.6, 0, 0.05),
            (s * 0.170, -0.196, 0.268),
            0.046,
            (1, 0.26, 0.62),
            (0, 0, s * 0.62),
        )
    pts = [
        (0.060 * math.sin(q), -0.262 - 0.004 * math.cos(q), 0.262 - 0.034 * math.cos(q))
        for q in [(-1.05 + k / 12 * 2.1) for k in range(13)]
    ]
    tube("smile", paint("mouth", "#3A1E22", 0.7, 0, 0.05), pts, 0.0078)


def eyes():
    for s in (-1, 1):
        ball("eye", dark, (s * 0.094 + LOOK, -0.250, 0.345), 0.035, (1, 0.50, 1.12), (0, 0, s * 0.30))
        ball(
            "gl",
            glow("shine", "#FFFFFF", 6, "warm"),
            (s * 0.094 + LOOK + 0.011, -0.2705, 0.361),
            0.0098,
            seg=14,
        )
        ball(
            "gl",
            glow("shine", "#FFFFFF", 6, "warm"),
            (s * 0.094 + LOOK - 0.011, -0.2690, 0.330),
            0.0048,
            seg=12,
        )


def arm(side):  # hangs straight down from the shoulder at the origin of its own picture
    tube("arm", SK, [(0, 0, 0), (side * 0.030, -0.006, -0.055), (side * 0.036, -0.012, -0.115)], 0.030)
    ball("hand", SK, (side * 0.037, -0.014, -0.125), 0.037)


def feet():
    ball("foot", foot, (0, -0.03, 0.034), 0.060, (1, 1.42, 0.58))


def leaves(which):
    if which == "stem":
        tube("stem", lf, [(0, 0, 0.62), (0.006, 0, 0.67), (-0.006, 0, 0.72)], 0.0135)
    if which == "L":
        leaf("L", lf, (-0.006, 0, 0.712), 0.270, 0.084, P - 0.10, 0.78, 1.0, 0.22, 18, -0.95)
    if which == "R":
        leaf("R", lf, (-0.006, 0, 0.712), 0.245, 0.080, 0.08, 0.98, 1.05, 0.22, 18, 0.95)


if PART in ("all", "body"):
    body()
    face()
    leaves("stem")
if PART in ("all", "eyes"):
    eyes()
if PART in ("all", "leafL"):
    leaves("L")
if PART in ("all", "leafR"):
    leaves("R")


def place(fn, off):
    before = set(bpy.data.objects)
    fn()
    for o in set(bpy.data.objects) - before:
        o.location = Vector(o.location) + Vector(off) if o.type != "CURVE" else Vector(off)


if PART in ("all", "arm"):
    place(lambda: arm(1), (0.232, -0.03, 0.375))
if PART in ("all", "armL"):
    place(lambda: arm(-1), (-0.232, -0.03, 0.375))
if PART in ("all", "foot"):
    place(feet, (0.108, 0, 0))
if PART in ("all", "footL"):
    place(feet, (-0.108, 0, 0))
if PART not in ("all", "body", "arm", "armL"):  # an unseen body still casts its shadow and bounce on the part
    b = body()
    b.visible_camera = False
cam = setup((0, -4.2, 0.48), W, int(W * 1.25), SPP, OUT, 0, 36 * 4.2 / 0.92 * 0.92 / 0.92, True, 6)
bpy.data.cameras[0].sensor_fit = "HORIZONTAL"
bpy.data.cameras[0].lens = 36 * 4.2 / 0.84  # the frame is .84 wide, 1.05 tall
light("AREA", (-1.5, -2.2, 2.3), 120, "#FFE0B4", "warm", 1.2, target=(0, 0, 0.4))
light("AREA", (1.7, 0.9, 1.5), 85, "#C58BFF", "warm", 0.9, target=(0, 0, 0.45))
light("AREA", (-1.5, 1.2, 1.0), 26, "#FFB060", "warm", 0.8, target=(0, 0, 0.4))
light("AREA", (0.6, -2.6, 0.3), 22, "#FFC9A0", "warm", 1.8, target=(0, 0, 0.4))
wd = bpy.data.worlds.new("w")
bpy.context.scene.world = wd
bg = next((n for n in wd.node_tree.nodes if n.type == "BACKGROUND"), None) if wd.node_tree else None
if bg:
    bg.inputs[0].default_value = lin("#6A5FA8")
    bg.inputs[1].default_value = 0.35
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.render.render(write_still=True)
print("DONE", PART)
