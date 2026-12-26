"""Real bodies and clothes for the height page, from MakeHuman's own data.

The data is CC0 and stays out of this repo. `people.sh` puts it in $LAB_WORK/people:
the base body, its shape sliders, clothes and textures, all as plain arrays.
A body is shaped, posed and dressed here in numpy, then handed to Blender.
"""

import gzip
import json
import math
import struct

import bpy
import numpy as np
from paths import WORK

DATA = WORK / "people/package/assets"


def load(name):
    """A header in JSON, then the arrays it lists, one after the other."""
    raw = gzip.decompress((DATA / f"{name}.pack").read_bytes())
    size = struct.unpack("<I", raw[4:8])[0]
    head = json.loads(raw[8 : 8 + size])
    start = (8 + size + 3) // 4 * 4
    kind = lambda a: np.dtype(a["type"].replace("Array", "").lower())
    return head["meta"], {a["name"]: np.frombuffer(raw, kind(a), a["length"], start + a["offset"]) for a in head["arrays"]}


BASE, ARRAYS = load("base")
SLIDERS, DELTAS = load("targets")
REST = ARRAYS["positions"].reshape(-1, 3).astype(float)
BONES = {b["name"]: b for b in BASE["bones"]}
SKIN = 13380  # vertices past this only carry joints and clothes

weights = np.zeros((len(REST), len(BONES)))
for v in range(len(REST)):
    a, b = ARRAYS["wOff"][v], ARRAYS["wOff"][v + 1]
    weights[v, ARRAYS["wBone"][a:b]] = ARRAYS["wVal"][a:b]
weights /= np.maximum(weights.sum(1, keepdims=True), 1e-6)


def shape(gender=1.0, age=0.5, muscle=0.5, weight=0.5, height=0.5, ideal=0.7, more=None):
    """Every slider goes from 0 to 1. `more` names single sliders, which may go past 1."""
    body = REST.copy()

    def slide(name, amount):
        if abs(amount) < 1e-4:
            return
        start, count, step = SLIDERS["targets"][name]
        part = lambda k: DELTAS[k][start : start + count].astype(np.uint16)
        moves = np.stack([(part(a + "lo") | (part(a + "hi") << 8)).astype(np.int16) for a in "xyz"], -1)
        spots = np.cumsum(DELTAS["idx"][start : start + count].astype(int))
        body[spots] += np.cumsum(moves.astype(int), 0).astype(np.int16) * step * amount

    three = lambda v, low, mid, high: ((low, max(0, 1 - 2 * v)), (mid, 1 - abs(2 * v - 1)), (high, max(0, 2 * v - 1)))
    for g, gw in (("male", gender), ("female", 1 - gender)):
        for y, yw in three(age, "child", "young", "old"):
            for r in ("caucasian", "african", "asian"):
                slide(f"macrodetails/{r}-{g}-{y}", gw * yw / 3)
            for m, mw in three(muscle, "minmuscle", "averagemuscle", "maxmuscle"):
                for x, xw in three(weight, "minweight", "averageweight", "maxweight"):
                    w, who = gw * yw * mw * xw, f"{g}-{y}-{m}-{x}"
                    slide(f"macrodetails/universal-{who}", w)
                    slide(f"macrodetails/height/{who}-{'max' if height > 0.5 else 'min'}height", w * abs(2 * height - 1))
                    slide(f"macrodetails/proportions/{who}-{'ideal' if ideal > 0.5 else 'uncommon'}proportions", w * abs(2 * ideal - 1))
    for name, amount in (more or {}).items():
        slide(name, amount)
    return body


def turn(axis, angle):
    x, y, z = np.array(axis, float) / np.linalg.norm(axis)
    c, s = math.cos(angle), math.sin(angle)
    k = 1 - c
    return np.array([[c + x * x * k, x * y * k - z * s, x * z * k + y * s], [y * x * k + z * s, c + y * y * k, y * z * k - x * s], [z * x * k - y * s, z * y * k + x * s, c + z * z * k]])


def pose(body, turns):
    """How each vertex moves when bones turn about their own heads. `turns` maps a bone to a rotation."""
    at = {name: body[ring].mean(0) for name, ring in BASE["joints"].items()}
    done = {}

    def matrix(name):
        if name not in done:
            bone, m = BONES[name], np.eye(4)
            if name in turns:
                head = at[bone["head"]]
                m[:3, :3] = turns[name]
                m[:3, 3] = head - turns[name] @ head
            done[name] = (matrix(bone["parent"]) if bone.get("parent") else np.eye(4)) @ m
        return done[name]

    return np.einsum("vb,bij->vij", weights, np.stack([matrix(n) for n in BONES]))


move = lambda m, p: np.einsum("vij,vj->vi", m[:, :3, :3], p) + m[:, :3, 3]


def joint(body, name):
    return body[BASE["joints"][name]].mean(0)


def hand(body, side, roll, curl, spread=0.0):
    """Turns for one hand: `roll` about the forearm, then fingers closing toward the palm."""
    s = 1 if side == "L" else -1
    elbow, wrist = (joint(body, f"{b}.{side}____head") for b in ("lowerarm01", "wrist"))
    out = {f"lowerarm02.{side}": turn(wrist - elbow, s * roll * 0.5), f"wrist.{side}": turn(wrist - elbow, s * roll * 0.5)}
    first, last = (joint(body, f"finger{f}-1.{side}____head") for f in (2, 5))
    back = np.cross(first - wrist, last - wrist) * s
    for f in range(2, 6):
        for j in range(1, 4):
            a, b = (joint(body, f"finger{f}-{j}.{side}____{end}") for end in ("head", "tail"))
            m = turn(np.cross(b - a, back), -(curl + 0.045 * f * (curl > 0.05)) * (1.25 if j == 2 else 0.9))
            if j == 1 and spread:
                m = turn(back, s * spread * (f - 3.4)) @ m
            out[f"finger{f}-{j}.{side}"] = m
    if not spread:  # a resting thumb lies along the hand
        out[f"finger1-1.{side}"] = turn(back, s * 0.45)
    return out


def at_ease(body, arm=0.60, elbow=0.12, step=0.045, roll=0.8, curl=0.24, drop=0.14):
    """From the data's A shape to somebody just standing there."""
    out = {}
    for s, side in ((1, "L"), (-1, "R")):
        out[f"clavicle.{side}"] = turn((0, 0, 1), -s * drop)
        out[f"upperarm01.{side}"] = turn((0, 0, 1), -s * (arm - drop))
        out[f"lowerarm01.{side}"] = turn((1, 0, 0), -elbow) @ turn((0, 0, 1), -s * 0.05)
        out[f"upperleg01.{side}"] = turn((0, 0, 1), -s * step)
        out[f"foot.{side}"] = turn((0, 0, 1), s * step)
        out |= hand(body, side, roll, curl)
    return out


def held(who, names):
    """How much of each vertex of the skin follows these bones."""
    return weights[:, [i for i, n in enumerate(BONES) if any(n.startswith(k) for k in names)]].sum(1)


def polygons(a):
    ends = np.cumsum(a["faceSizes"]) if "faceSizes" in a else np.arange(4, len(a["faceVerts"]) + 1, 4)
    return np.split(a["faceVerts"], ends[:-1]), np.split(a["faceUVs"], ends[:-1])


class Person:
    """`dress` puts clothes on, `parts` makes Blender objects. Feet on the ground, facing the camera, `tall` metres."""

    def __init__(s, body, turns, tall):
        s.body, s.moved, s.tall, s.worn = body, pose(body, turns), tall, {}
        s.skin = move(s.moved, body)

    def dress(s, name, puff=0.0):
        meta, a = load(f"proxies/{name}")
        rings, w = a["refs"].reshape(-1, 3), a["weights"].reshape(-1, 3)
        off = a["offsets"].reshape(-1, 3).astype(float)
        if meta.get("scale"):
            off = off * [abs(s.body[i][k] - s.body[j][k]) / d for k, (i, j, d) in enumerate(meta["scale"])]
        spots = np.einsum("vk,vkj->vj", w, s.body[rings]) + off * (1 + puff)
        s.worn[name] = (meta, a, move(np.einsum("vk,vkij->vij", w, s.moved[rings]), spots))
        return s

    def stand(s):
        """From the data's space to ours: metres, z up, soles at zero."""
        s.low = min([s.skin[:SKIN, 1].min(), *(p[:, 1].min() for _, _, p in s.worn.values())])
        s.k = s.tall / (s.skin[:SKIN, 1].max() - s.low)

    def place(s, p):
        return np.stack([p[:, 0], -p[:, 2], p[:, 1] - s.low], 1) * s.k

    def spot(s, name):
        """Where a joint has ended up."""
        return s.place(s.skin)[BASE["joints"][name]].mean(0)

    def shell(s, name, mat, on, out=0.012, thick=0.006):
        """A copy of part of the skin, lifted off it: a greave, a boot, a cuff."""
        spots = s.place(s.skin)
        faces, uvs = polygons(ARRAYS)
        ok = [i for i, f in enumerate(faces) if (f < SKIN).all() and on[f].all()]
        ob = mesh(name, spots, [faces[i] for i in ok], [uvs[i] for i in ok], ARRAYS["uvs"], mat, 0)
        m = ob.modifiers.new("lift", "DISPLACE")
        m.strength, m.mid_level = out, 0
        ob.modifiers.new("even", "SMOOTH").iterations = 3
        ob.modifiers.new("round", "SUBSURF").render_levels = 2
        m = ob.modifiers.new("thick", "SOLIDIFY")
        m.thickness, m.offset = thick, 1
        return ob

    def parts(s, skin, cloth, keep=None, hide=True):
        """`skin` and each of `cloth` (by name) is a material. `keep` says which places on the skin stay."""
        s.stand()
        out = {}
        gone = np.zeros(len(REST), bool)
        for _, a, _ in s.worn.values():
            if hide and "deleteVerts" in a:
                gone[a["deleteVerts"]] = True
        spots = s.place(s.skin)
        if keep is not None:
            gone |= ~keep(spots)
        faces, uvs = polygons(ARRAYS)
        ok = [i for i, f in enumerate(faces) if (f < SKIN).all() and not gone[f].any()]
        out["skin"] = mesh("skin", spots, [faces[i] for i in ok], [uvs[i] for i in ok], ARRAYS["uvs"], skin)
        for name, (_, a, p) in s.worn.items():
            out[name] = mesh(name, s.place(p), *polygons(a), a["uvs"], cloth[name])
        return out


def mesh(name, spots, faces, uvs, uv, mat, smooth=2):
    me = bpy.data.meshes.new(name)
    me.from_pydata(spots.tolist(), [], [f.tolist() for f in faces])
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", uv.reshape(-1, 2)[np.concatenate(uvs)].astype(np.float32).ravel())
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if smooth:
        m = ob.modifiers.new("round", "SUBSURF")
        m.levels = m.render_levels = smooth
    return ob
