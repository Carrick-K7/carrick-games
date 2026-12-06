"""Animation clips for the Villa residents.

Every clip is a real Blender action: the poses below are turned into keyframes
by build_residents.py and the actions are sampled frame by frame on export.

Coordinate reminder: Blender is Z up, the character faces -Y, +X is the
characters own left.  Rotations are given about global axes: a rotation about X
swings a limb forward or back, about Y rolls it sideways, about Z yaws it.
"""
import math

from mathutils import Quaternion, Vector


def clamp01(value):
    return 0.0 if value < 0.0 else (1.0 if value > 1.0 else value)


def smoothstep(value):
    t = clamp01(value)
    return t * t * (3.0 - 2.0 * t)


def window(t, start, end, fade):
    """0 before start, 1 between start+fade and end-fade, 0 after end."""
    if t <= start or t >= end:
        return 0.0
    if t < start + fade:
        return smoothstep((t - start) / fade)
    if t > end - fade:
        return smoothstep((end - t) / fade)
    return 1.0


def profile(points, u):
    """Smoothly interpolate a control curve given as (phase, value) pairs."""
    if u <= points[0][0]:
        return points[0][1]
    if u >= points[-1][0]:
        return points[-1][1]
    for index in range(len(points) - 1):
        t0, v0 = points[index]
        t1, v1 = points[index + 1]
        if t0 <= u <= t1:
            w = 0.0 if t1 == t0 else (u - t0) / (t1 - t0)
            return v0 + (v1 - v0) * smoothstep(w)
    return points[-1][1]


def blend_pose(stand, sit, u):
    """Blend the standing pose into the seated pose."""
    out = {}
    names = set(stand) | set(sit)
    for name in names:
        a = stand.get(name) or {}
        b = sit.get(name) or {}
        entry = {}
        rel_a = a.get("rel", [])
        rel_b = b.get("rel", [])
        if rel_a or rel_b:
            merged = []
            for index in range(max(len(rel_a), len(rel_b))):
                if index < len(rel_a):
                    axis_a, deg_a = rel_a[index]
                else:
                    axis_a, deg_a = rel_b[index][0], 0.0
                if index < len(rel_b):
                    axis_b, deg_b = rel_b[index]
                else:
                    axis_b, deg_b = rel_a[index][0], 0.0
                merged.append((axis_b, deg_a * (1.0 - u) + deg_b * u))
            entry["rel"] = merged
        off_a = a.get("off", (0.0, 0.0, 0.0))
        off_b = b.get("off", (0.0, 0.0, 0.0))
        if "off" in a or "off" in b:
            entry["off"] = tuple(off_a[i] * (1.0 - u) + off_b[i] * u for i in range(3))
        if "world" in b:
            target = b["world"]
            if "world" in a:
                entry["world"] = a["world"].slerp(target, u)
            else:
                entry["world"] = target
        out[name] = entry
    return out


def standing_pose():
    return {}


def seated_pose(rest, spec):
    """The seated rest pose: thighs horizontal, shins vertical, feet flat."""
    return {
        "hips": {"off": (0.0, 0.030, -spec["seat_drop"])},
        "spine": {"rel": [("x", 4.0)]},
        "chest": {"rel": [("x", 3.0)]},
        "neck": {"rel": [("x", -2.0)]},
        "thighL": {"rel": [("x", -87.0)]},
        "thighR": {"rel": [("x", -87.0)]},
        "shinL": {"world": rest["shinL"]["rot"]},
        "shinR": {"world": rest["shinR"]["rot"]},
        "footL": {"world": rest["footL"]["rot"]},
        "footR": {"world": rest["footR"]["rot"]},
        "upperArmL": {"rel": [("x", -7.0)]},
        "upperArmR": {"rel": [("x", -7.0)]},
        "foreArmL": {"rel": [("x", -12.0)]},
        "foreArmR": {"rel": [("x", -12.0)]},
    }


def idle_pose(t):
    """Breathing, ear sway and one blink."""
    ph = math.tau * t
    breath = math.sin(ph)
    # There and back within one loop, eased at both ends: a half cycle would tick at the seam.
    sway = 0.5 - 0.5 * math.cos(ph)
    blink = window(t * 48.0, 27.0, 34.0, 2.0)
    return {
        "hips": {"rel": [("z", 1.2 * sway)],
                 "off": (0.004 * sway, 0.0, -0.005 * breath)},
        "spine": {"rel": [("x", 0.9 * breath)]},
        "chest": {"rel": [("x", -1.4 * breath)]},
        "neck": {"rel": [("x", -0.6 * breath)]},
        "head": {"rel": [("x", 1.2 * breath - 0.4), ("y", 1.1 * sway)]},
        "earL": {"rel": [("y", 2.8 * math.sin(ph - 0.6)), ("x", 1.4 * math.sin(ph - 1.0))]},
        "earR": {"rel": [("y", 2.8 * math.sin(ph - 0.8)), ("x", -1.4 * math.sin(ph - 1.2))]},
        "lidL": {"rel": [("x", 86.0 * blink)]},
        "lidR": {"rel": [("x", 86.0 * blink)]},
        "upperArmL": {"rel": [("x", 1.6 * breath)]},
        "upperArmR": {"rel": [("x", 1.6 * breath)]},
    }


# Knee bend and ankle flex over one leg cycle.  Phase 0 is mid stance, 0.25 is
# the heel strike, 0.5 is mid swing and 0.75 is the toe off.
KNEE_PROFILE = [
    (0.00, 3.0), (0.25, 4.0), (0.45, 40.0), (0.60, 36.0),
    (0.75, 24.0), (0.90, 8.0), (1.00, 3.0),
]

ANKLE_PROFILE = [
    (0.00, 0.0), (0.25, 3.0), (0.45, -14.0), (0.60, -10.0),
    (0.75, 16.0), (0.90, 4.0), (1.00, 0.0),
]


def walk_pose(t):
    """In place gait: hip sway, knee bend, counter arm swing."""
    ph = math.tau * t
    pose = {
        "hips": {"rel": [("z", 4.0 * math.sin(ph)), ("y", 2.5 * math.sin(ph))],
                 "off": (0.016 * math.sin(ph), 0.0, 0.012 * math.cos(2.0 * ph))},
        "spine": {"rel": [("z", -3.0 * math.sin(ph))]},
        "chest": {"rel": [("z", -5.0 * math.sin(ph)), ("x", 1.6)]},
        "neck": {"rel": [("x", -1.0)]},
        "head": {"rel": [("z", 2.2 * math.sin(ph)), ("x", -2.0)]},
        "earL": {"rel": [("y", 3.2 * math.sin(ph - 0.4))]},
        "earR": {"rel": [("y", 3.2 * math.sin(ph - 0.6))]},
        "upperArmL": {"rel": [("x", 16.0 * math.sin(ph))]},
        "upperArmR": {"rel": [("x", -16.0 * math.sin(ph))]},
        "foreArmL": {"rel": [("x", -9.0 - 7.0 * math.sin(ph))]},
        "foreArmR": {"rel": [("x", -9.0 + 7.0 * math.sin(ph))]},
    }
    for side, cycle in (("L", t), ("R", (t + 0.5) % 1.0)):
        pose["thigh" + side] = {"rel": [("x", -20.0 * math.sin(math.tau * cycle))]}
        pose["shin" + side] = {"rel": [("x", profile(KNEE_PROFILE, cycle))]}
        pose["foot" + side] = {"rel": [("x", profile(ANKLE_PROFILE, cycle))]}
    return pose


def turn_pose(t):
    """Turn in place with small stepping."""
    ph = math.tau * t
    s = smoothstep(t)
    pose = {
        "root": {"worldRel": [("z", 180.0 * s)]},
        "hips": {"rel": [("z", -10.0 * math.sin(math.pi * t))]},
        "chest": {"rel": [("z", 6.0 * math.sin(math.pi * t))]},
        "head": {"rel": [("z", -4.0 * math.sin(math.pi * t))]},
        "earL": {"rel": [("y", 2.0 * math.sin(ph))]},
        "earR": {"rel": [("y", 2.0 * math.sin(ph - 0.3))]},
        "upperArmL": {"rel": [("x", 7.0 * math.sin(math.pi * t))]},
        "upperArmR": {"rel": [("x", -7.0 * math.sin(math.pi * t))]},
    }
    for side, cycle in (("L", t), ("R", (t + 0.5) % 1.0)):
        pose["thigh" + side] = {"rel": [("x", 11.0 * math.sin(math.tau * cycle))]}
        pose["shin" + side] = {"rel": [("x", 18.0 * max(0.0, math.sin(math.tau * (cycle - 0.27))))]}
        pose["foot" + side] = {"rel": [("x", -6.0 + 8.0 * math.sin(math.tau * cycle))]}
    return pose


def wave_pose(t):
    """Stand and wave the right hand."""
    ph = math.tau * t
    amount = window(t, 0.0, 1.0, 0.28)
    swing = math.sin(ph * 3.0)
    return {
        "chest": {"rel": [("z", -4.0 * amount)]},
        "head": {"rel": [("z", 5.0 * amount), ("y", -3.0 * amount)]},
        "upperArmR": {"worldRel": [("y", 116.0 * amount)]},
        "foreArmR": {"worldRel": [("y", (162.0 + 16.0 * swing) * amount)]},
        "handR": {"worldRel": [("y", 14.0 * swing * amount)]},
        "earL": {"rel": [("y", 2.0 * math.sin(ph * 1.5))]},
        "earR": {"rel": [("y", 2.0 * math.sin(ph * 1.5 - 0.3))]},
    }


def tea_pose(t, rest, spec):
    """Seated, the right hand raises the cup to the mouth and back."""
    pose = seated_pose(rest, spec)
    ph = math.tau * t
    amount = window(t, 0.10, 0.78, 0.16)
    pose["upperArmR"] = {"rel": [("x", -7.0 - 40.0 * amount)]}
    pose["foreArmR"] = {"rel": [("x", -12.0 - 62.0 * amount)]}
    pose["cupR"] = {"rel": [("x", -26.0 * amount)]}
    pose["head"] = {"rel": [("x", 3.0 - 5.0 * amount), ("y", 1.2 * (0.5 - 0.5 * math.cos(ph)))]}
    pose["chest"] = {"rel": [("x", 3.0 - 2.0 * amount)]}
    return pose


def read_pose(t, rest, spec):
    """Seated, the book is held up with a little head motion."""
    pose = seated_pose(rest, spec)
    ph = math.tau * t
    pose["upperArmL"] = {"rel": [("x", -7.0 - 24.0)]}
    pose["foreArmL"] = {"rel": [("x", -12.0 - 38.0)]}
    # Whole cycles only: a fractional one never returns to where the loop started.
    pose["head"] = {"rel": [("x", 4.0 + 1.6 * (0.5 - 0.5 * math.cos(ph))),
                            ("y", 2.6 * math.sin(ph - 0.9))]}
    pose["chest"] = {"rel": [("x", 4.0)]}
    return pose


def make_clips(rest, spec):
    """Build the eight clips for one character."""
    stand = standing_pose()
    sit = seated_pose(rest, spec)
    clips = []

    def add(name, frames, loop, props, pose_fn):
        step = max(1, frames // 12)
        keys = list(range(0, frames + 1, step))
        if keys[-1] != frames:
            keys.append(frames)
        clips.append({
            "name": name,
            "fps": 24,
            "frames": frames,
            "loop": loop,
            "props": props,
            "positionBones": ["hips"],
            "keys": keys,
            "pose": pose_fn,
        })

    add("idle", 48, True, [], lambda t: idle_pose(t))
    add("walk", 24, True, [], lambda t: walk_pose(t))
    add("turn", 24, False, [], lambda t: turn_pose(t))
    add("sit", 29, False, [], lambda t: blend_pose(stand, sit, smoothstep(t)))
    add("stand", 29, False, [], lambda t: blend_pose(sit, stand, smoothstep(t)))
    add("tea", 72, True, spec["teaProps"], lambda t: tea_pose(t, rest, spec))
    add("read", 72, True, spec["readProps"], lambda t: read_pose(t, rest, spec))
    add("wave", 48, False, [], lambda t: wave_pose(t))
    return clips
