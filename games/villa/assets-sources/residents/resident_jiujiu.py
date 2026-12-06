"""啾啾 (jiujiu) - offline geometry for the Villa resident character.

Chibi proportions: a large head about 0.43 m tall, 1.48 m to the crown with the
long ears reaching about 1.83 m.  Cream fur, a dusty rose pinafore dress with a
cream collar, gold trim and small bows over a cream blouse with puffed sleeves,
cream stockings, pink Mary Jane shoes and a leather book held in the left hand.
No textures: every vertex carries a palette index.
"""
import math

from mathutils import Matrix, Vector

from resident_lib import (AXIS_X, AXIS_Y, AXIS_Z, Mesh, Palette, box, ellipsoid,
                          leaf_emblem, ribbon, sphere_cap, sweep, w_blend, w_const)

PALETTE = Palette([
    ("fur", "#F7EFE4"),
    ("furShade", "#EBDDCB"),
    ("furLight", "#FFF9F0"),
    ("earInner", "#EBA79E"),
    ("nose", "#E29A96"),
    ("blush", "#F4B7AF"),
    ("eyeWhite", "#FDF8F2"),
    ("iris", "#8A5A46"),
    ("pupil", "#2A1C18"),
    ("glint", "#FFFFFF"),
    ("brow", "#B99A86"),
    ("dress", "#C07A7C"),
    ("dressDeep", "#A85F63"),
    ("cream", "#F6EEE1"),
    ("frill", "#F1E5D2"),
    ("gold", "#C9A24A"),
    ("bow", "#9A6B5A"),
    ("book", "#8A5236"),
    ("bookGold", "#C9A24A"),
    ("shoe", "#C98A87"),
    ("shoeDeep", "#A9696A"),
])

# Rest pose landmarks, character facing -Y with +X to the characters own left.
SHOULDER = (0.140, 0.000, 1.000)
ELBOW_L = (0.152, 0.015, 0.838)
WRIST_L = (0.140, -0.075, 0.700)
HAND_L = (0.132, -0.105, 0.655)
ELBOW_R = (-0.150, 0.010, 0.848)
WRIST_R = (-0.136, -0.045, 0.720)
HAND_R = (-0.130, -0.075, 0.675)
HIP = (0.062, 0.000, 0.780)
KNEE = (0.064, 0.000, 0.440)
ANKLE = (0.062, 0.000, 0.100)
TOE = (0.062, -0.115, 0.055)
EYE = (0.062, -0.120, 1.262)

BONES = [
    ("root", (0.0, 0.0, 0.0), (0.0, 0.0, 0.12), None),
    ("hips", (0.0, 0.0, 0.780), (0.0, 0.0, 0.850), "root"),
    ("spine", (0.0, 0.0, 0.850), (0.0, 0.0, 0.930), "hips"),
    ("chest", (0.0, 0.0, 0.930), (0.0, 0.0, 1.020), "spine"),
    ("neck", (0.0, 0.0, 1.020), (0.0, 0.0, 1.070), "chest"),
    ("head", (0.0, 0.0, 1.070), (0.0, 0.0, 1.200), "neck"),
    ("earL", (0.055, 0.010, 1.330), (0.068, 0.020, 1.520), "head"),
    ("earR", (-0.055, 0.010, 1.330), (-0.068, 0.020, 1.520), "head"),
    ("lidL", (0.062, -0.112, 1.255), (0.062, -0.112, 1.300), "head"),
    ("lidR", (-0.062, -0.112, 1.255), (-0.062, -0.112, 1.300), "head"),
    ("upperArmL", SHOULDER, ELBOW_L, "chest"),
    ("upperArmR", (-SHOULDER[0], SHOULDER[1], SHOULDER[2]), ELBOW_R, "chest"),
    ("foreArmL", ELBOW_L, WRIST_L, "upperArmL"),
    ("foreArmR", ELBOW_R, WRIST_R, "upperArmR"),
    ("handL", WRIST_L, HAND_L, "foreArmL"),
    ("handR", WRIST_R, HAND_R, "foreArmR"),
    ("cupR", (-0.116, -0.085, 0.640), (-0.116, -0.085, 0.700), "handR"),
    ("bookL", (0.126, -0.095, 0.640), (0.126, -0.095, 0.700), "handL"),
    ("thighL", HIP, KNEE, "hips"),
    ("thighR", (-HIP[0], HIP[1], HIP[2]), (-KNEE[0], KNEE[1], KNEE[2]), "hips"),
    ("shinL", KNEE, ANKLE, "thighL"),
    ("shinR", (-KNEE[0], KNEE[1], KNEE[2]), (-ANKLE[0], ANKLE[1], ANKLE[2]), "thighR"),
    ("footL", ANKLE, TOE, "shinL"),
    ("footR", (-ANKLE[0], ANKLE[1], ANKLE[2]), (-TOE[0], TOE[1], TOE[2]), "shinR"),
]

SKULL_RINGS = [
    (1.050, 0.092, 0.088),
    (1.090, 0.132, 0.126),
    (1.135, 0.157, 0.147),
    (1.185, 0.167, 0.156),
    (1.240, 0.171, 0.159),
    (1.300, 0.165, 0.153),
    (1.355, 0.152, 0.142),
    (1.405, 0.128, 0.121),
    (1.448, 0.082, 0.078),
    (1.472, 0.034, 0.032),
]

EAR_RINGS = [
    (1.330, 0.038, 0.021),
    (1.415, 0.044, 0.019),
    (1.530, 0.043, 0.017),
    (1.645, 0.036, 0.014),
    (1.740, 0.024, 0.010),
    (1.800, 0.009, 0.006),
]

DRESS_RINGS = [
    (0.500, 0.215, 0.155),
    (0.600, 0.196, 0.141),
    (0.700, 0.174, 0.125),
    (0.780, 0.158, 0.113),
    (0.860, 0.157, 0.112),
    (0.930, 0.161, 0.112),
    (1.000, 0.158, 0.108),
    (1.038, 0.124, 0.092),
]

BLOUSE_RINGS = [
    (0.930, 0.150, 0.106),
    (0.990, 0.156, 0.110),
    (1.045, 0.140, 0.100),
    (1.080, 0.095, 0.080),
]

SHOE_UPPER = [
    (0.000, 0.050, 0.036, 0.044),
    (0.045, 0.048, 0.042, 0.042),
    (0.105, 0.040, 0.044, 0.034),
    (0.160, 0.032, 0.040, 0.026),
    (0.195, 0.024, 0.028, 0.017),
    (0.212, 0.016, 0.013, 0.009),
]

SHOE_SOLE = [
    (0.000, 0.013, 0.038, 0.013),
    (0.050, 0.013, 0.046, 0.013),
    (0.120, 0.012, 0.046, 0.012),
    (0.185, 0.010, 0.034, 0.010),
    (0.214, 0.009, 0.014, 0.009),
]


def _dress_weights():
    return w_blend(2, [
        (0.480, {"hips": 1.0}),
        (0.870, {"hips": 1.0}),
        (0.950, {"hips": 0.45, "spine": 0.55}),
        (1.020, {"spine": 0.40, "chest": 0.60}),
        (1.060, {"chest": 1.0}),
    ])


def _blouse_weights():
    return w_blend(2, [
        (0.920, {"spine": 1.0}),
        (0.990, {"spine": 0.40, "chest": 0.60}),
        (1.100, {"chest": 1.0}),
    ])


def _arm_weights(side):
    upper = "upperArmL" if side > 0 else "upperArmR"
    fore = "foreArmL" if side > 0 else "foreArmR"
    hand = "handL" if side > 0 else "handR"
    return w_blend(2, [
        (0.630, {hand: 1.0}),
        (0.700, {fore: 0.60, hand: 0.40}),
        (0.815, {fore: 1.0}),
        (0.885, {upper: 0.50, fore: 0.50}),
        (1.010, {upper: 1.0}),
    ])


def _sleeve_weights(side):
    upper = "upperArmL" if side > 0 else "upperArmR"
    return w_blend(2, [
        (0.930, {"chest": 1.0}),
        (0.990, {"chest": 0.40, upper: 0.60}),
        (1.010, {upper: 1.0}),
    ])


def _leg_weights(side):
    foot = "footL" if side > 0 else "footR"
    shin = "shinL" if side > 0 else "shinR"
    thigh = "thighL" if side > 0 else "thighR"
    return w_blend(2, [
        (0.085, {foot: 1.0}),
        (0.135, {shin: 0.50, foot: 0.50}),
        (0.450, {shin: 1.0}),
        (0.500, {thigh: 0.50, shin: 0.50}),
        (0.790, {thigh: 1.0}),
    ])


def _thigh_weights(side):
    thigh = "thighL" if side > 0 else "thighR"
    shin = "shinL" if side > 0 else "shinR"
    return w_blend(2, [
        (0.430, {shin: 1.0}),
        (0.500, {thigh: 0.50, shin: 0.50}),
        (0.790, {thigh: 1.0}),
    ])


def _ear_weights(side):
    ear = "earL" if side > 0 else "earR"
    return w_blend(2, [
        (1.320, {"head": 1.0}),
        (1.400, {"head": 0.35, ear: 0.65}),
        (1.480, {ear: 1.0}),
    ])


def _torus(center, major, minor, seg_major=18, seg_minor=6):
    """Flat ring used for the gold wreath on the book cover."""
    path = []
    for i in range(seg_major + 1):
        t = math.tau * i / seg_major
        path.append(Vector(center) + Vector((math.cos(t) * major, 0.0, math.sin(t) * major)))
    rad = [(minor, minor)] * len(path)
    return sweep(path, rad, seg=seg_minor, power=2.0)


def _bow(mesh, P, center, size, color):
    """Two lobes, a knot and two short tails."""
    cx, cy, cz = center
    sx, sy, sz = size
    for side in (1, -1):
        verts, faces = ellipsoid((cx + side * sx, cy, cz), (sx, sy * 0.9, sz * 0.62),
                                 seg=12, rings=7, power=2.2)
        mesh.add(verts, faces, P[color], w_const(head=1.0))
    verts, faces = ellipsoid((cx, cy - sy * 0.35, cz), (sx * 0.34, sy, sz * 0.42),
                             seg=10, rings=6, power=2.2)
    mesh.add(verts, faces, P["gold"], w_const(head=1.0))


def build():
    """Return (mesh, bones, palette, meta) for 啾啾."""
    mesh = Mesh()
    P = PALETTE

    # ---- dress -------------------------------------------------------------
    path = [Vector((0.0, 0.0, z)) for z, _rx, _ry in DRESS_RINGS]
    rad = [(rx, ry) for _z, rx, ry in DRESS_RINGS]
    verts, faces = sweep(path, rad, seg=24, power=2.4)
    mesh.add(verts, faces, P["dress"], _dress_weights())

    # cream petticoat frill below the hem
    fr = [Vector((0.0, 0.0, z)) for z in (0.440, 0.480, 0.520)]
    frad = [(0.196, 0.140), (0.214, 0.153), (0.220, 0.158)]
    verts, faces = sweep(fr, frad, seg=24, power=2.4)
    mesh.add(verts, faces, P["frill"], _dress_weights())

    # gold hem trim
    gt = [Vector((0.0, 0.0, z)) for z in (0.494, 0.516)]
    gtr = [(0.221, 0.159), (0.219, 0.157)]
    verts, faces = sweep(gt, gtr, seg=24, power=2.4)
    mesh.add(verts, faces, P["gold"], _dress_weights())

    # shoulder straps
    for side in (1, -1):
        s = float(side)
        spath = [Vector((s * 0.088, -0.058, 1.030)),
                 Vector((s * 0.092, -0.010, 1.060)),
                 Vector((s * 0.090, 0.038, 1.040)),
                 Vector((s * 0.084, 0.050, 0.995))]
        srad = [(0.016, 0.010)] * len(spath)
        verts, faces = sweep(spath, srad, seg=8, power=2.2)
        mesh.add(verts, faces, P["dressDeep"], _dress_weights())

    # small bows at the sides of the hem
    for side in (1, -1):
        s = float(side)
        _bow(mesh, P, (s * 0.196, -0.028, 0.556), (0.030, 0.018, 0.030), "bow")

    # gold buttons down the bib
    for z in (0.972, 0.918, 0.864):
        verts, faces = ellipsoid((0.0, -0.114, z), (0.011, 0.008, 0.011), seg=10,
                                 rings=6)
        mesh.add(verts, faces, P["gold"], _dress_weights())

    # ---- blouse, collar and sleeves ---------------------------------------
    path = [Vector((0.0, 0.0, z)) for z, _rx, _ry in BLOUSE_RINGS]
    rad = [(rx, ry) for _z, rx, ry in BLOUSE_RINGS]
    verts, faces = sweep(path, rad, seg=20, power=2.4)
    mesh.add(verts, faces, P["cream"], _blouse_weights())

    col = [Vector((0.0, -0.004, z)) for z in (1.040, 1.078, 1.112)]
    crad = [(0.104, 0.088), (0.096, 0.082), (0.078, 0.068)]
    verts, faces = sweep(col, crad, seg=20, power=2.4)
    mesh.add(verts, faces, P["cream"], w_const(chest=1.0))

    for side in (1, -1):
        s = float(side)
        # puffed sleeve
        verts, faces = ellipsoid((s * 0.148, 0.004, 0.958), (0.064, 0.064, 0.072),
                                 seg=16, rings=9, power=2.2)
        mesh.add(verts, faces, P["cream"], _sleeve_weights(side))
        if side > 0:
            elbow, wrist = ELBOW_L, WRIST_L
        else:
            elbow, wrist = ELBOW_R, WRIST_R
        spath = [Vector((s * 0.148, 0.004, 0.902)),
                 Vector((s * elbow[0], elbow[1], elbow[2])),
                 Vector((s * wrist[0], wrist[1], wrist[2]))]
        srad = [(0.046, 0.046), (0.038, 0.038), (0.030, 0.030)]
        verts, faces = sweep(spath, srad, seg=12, power=2.2)
        mesh.add(verts, faces, P["cream"], _arm_weights(side))
        # frilled cuff
        cpath = [Vector((s * wrist[0], wrist[1], wrist[2] + 0.012)),
                 Vector((s * wrist[0], wrist[1], wrist[2] - 0.012))]
        crad2 = [(0.036, 0.036), (0.034, 0.034)]
        verts, faces = sweep(cpath, crad2, seg=12, power=2.2)
        mesh.add(verts, faces, P["frill"], _arm_weights(side))

    # collar bow tie
    _bow(mesh, P, (0.0, -0.090, 1.028), (0.026, 0.016, 0.022), "bow")

    # ---- neck and head ------------------------------------------------------
    npath = [Vector((0.0, -0.004, z)) for z in (0.990, 1.040, 1.080)]
    nrad = [(0.060, 0.056), (0.052, 0.050), (0.050, 0.048)]
    verts, faces = sweep(npath, nrad, seg=14, power=2.2)
    mesh.add(verts, faces, P["fur"], w_const(neck=1.0))

    path = [Vector((0.0, 0.0, z)) for z, _rx, _ry in SKULL_RINGS]
    rad = [(rx, ry) for _z, rx, ry in SKULL_RINGS]
    verts, faces = sweep(path, rad, seg=24, power=2.6)
    mesh.add(verts, faces, P["fur"], w_const(head=1.0))

    verts, faces = ellipsoid((0.0, -0.110, 1.196), (0.062, 0.050, 0.039), seg=18,
                             rings=9, power=2.4)
    mesh.add(verts, faces, P["furLight"], w_const(head=1.0))
    verts, faces = ellipsoid((0.0, -0.148, 1.226), (0.017, 0.013, 0.011), seg=10,
                             rings=6, power=2.2)
    mesh.add(verts, faces, P["nose"], w_const(head=1.0))

    for side in (1, -1):
        s = float(side)
        verts, faces = ellipsoid((s * 0.098, -0.104, 1.196), (0.030, 0.017, 0.019),
                                 seg=12, rings=7)
        mesh.add(verts, faces, P["blush"], w_const(head=1.0))

    for side in (1, -1):
        s = float(side)
        brow = [Vector((s * 0.034, -0.108, 1.322)),
                Vector((s * 0.064, -0.112, 1.330)),
                Vector((s * 0.094, -0.100, 1.320))]
        verts, faces = ribbon(brow, 0.010, up=AXIS_Z)
        mesh.add(verts, faces, P["brow"], w_const(head=1.0))

    for side in (1, -1):
        s = float(side)
        ex = s * EYE[0]
        verts, faces = ellipsoid((ex, EYE[1], EYE[2]), (0.043, 0.043, 0.044), seg=18,
                                 rings=10)
        mesh.add(verts, faces, P["eyeWhite"], w_const(head=1.0))
        verts, faces = ellipsoid((ex, EYE[1] - 0.020, EYE[2]), (0.033, 0.020, 0.034),
                                 seg=18, rings=10)
        mesh.add(verts, faces, P["iris"], w_const(head=1.0))
        verts, faces = ellipsoid((ex, EYE[1] - 0.040, EYE[2] - 0.002),
                                 (0.0155, 0.016, 0.0155), seg=10, rings=6)
        mesh.add(verts, faces, P["pupil"], w_const(head=1.0))
        verts, faces = ellipsoid((ex - s * 0.012, EYE[1] - 0.051, EYE[2] + 0.019),
                                 (0.008, 0.009, 0.008), seg=8, rings=5)
        mesh.add(verts, faces, P["glint"], w_const(head=1.0))
        lid = "lidL" if side > 0 else "lidR"
        verts, faces = sphere_cap((ex, EYE[1], EYE[2]), 0.0475, AXIS_Z,
                                  math.radians(90.0), seg=18, rings=6)
        mesh.add(verts, faces, P["furLight"], w_const(**{lid: 1.0}))

    # ---- ears ---------------------------------------------------------------
    for side in (1, -1):
        s = float(side)
        epath = []
        erad = []
        for z, rx, ry in EAR_RINGS:
            u = (z - 1.330) / (1.800 - 1.330)
            epath.append(Vector((s * (0.055 + 0.019 * u), 0.010 + 0.022 * u, z)))
            erad.append((rx, ry))
        verts, faces = sweep(epath, erad, seg=16, power=2.2)
        mesh.add(verts, faces, P["fur"], _ear_weights(side))
        ipath = []
        irad = []
        for z, rx, ry in EAR_RINGS:
            u = (z - 1.330) / (1.800 - 1.330)
            ipath.append(Vector((s * (0.055 + 0.019 * u), 0.010 + 0.022 * u, z)))
            irad.append((rx * 0.74, ry * 1.34))
        verts, faces = sweep(ipath, irad, seg=12, power=2.2,
                             theta0=math.radians(212.0), theta1=math.radians(328.0),
                             cap_start=False, cap_end=False)
        mesh.add(verts, faces, P["earInner"], _ear_weights(side))

    # bow on the left ear
    _bow(mesh, P, (0.068, -0.006, 1.362), (0.044, 0.024, 0.038), "bow")

    # ---- arms and hands ------------------------------------------------------
    for side in (1, -1):
        s = float(side)
        if side > 0:
            elbow, wrist, hand = ELBOW_L, WRIST_L, HAND_L
        else:
            elbow, wrist, hand = ELBOW_R, WRIST_R, HAND_R
        upath = [Vector((s * SHOULDER[0], SHOULDER[1], SHOULDER[2])),
                 Vector((s * 0.150, 0.008, 0.915)),
                 Vector((s * elbow[0], elbow[1], elbow[2]))]
        urad = [(0.048, 0.048), (0.042, 0.042), (0.036, 0.036)]
        verts, faces = sweep(upath, urad, seg=12, power=2.2)
        mesh.add(verts, faces, P["fur"], _arm_weights(side))
        fpath = [Vector((s * elbow[0], elbow[1], elbow[2])),
                 Vector((s * 0.146, -0.030, 0.770)),
                 Vector((s * wrist[0], wrist[1], wrist[2]))]
        frad = [(0.036, 0.036), (0.032, 0.032), (0.029, 0.029)]
        verts, faces = sweep(fpath, frad, seg=12, power=2.2)
        mesh.add(verts, faces, P["fur"], _arm_weights(side))
        verts, faces = ellipsoid((s * hand[0], hand[1] - 0.004, hand[2] - 0.026),
                                 (0.030, 0.040, 0.042), seg=12, rings=7, power=2.2)
        mesh.add(verts, faces, P["fur"], w_const(**{_hand_name(side): 1.0}))

    # ---- legs, stockings and shoes -------------------------------------------
    for side in (1, -1):
        s = float(side)
        tpath = [Vector((s * HIP[0], 0.0, HIP[2])),
                 Vector((s * 0.063, 0.0, 0.610)),
                 Vector((s * KNEE[0], 0.0, KNEE[2]))]
        trad = [(0.062, 0.062), (0.056, 0.056), (0.049, 0.049)]
        verts, faces = sweep(tpath, trad, seg=12, power=2.2)
        mesh.add(verts, faces, P["cream"], _thigh_weights(side))
        spath = [Vector((s * KNEE[0], 0.0, KNEE[2])),
                 Vector((s * 0.063, 0.0, 0.270)),
                 Vector((s * ANKLE[0], 0.0, ANKLE[2]))]
        srad = [(0.049, 0.049), (0.041, 0.041), (0.035, 0.035)]
        verts, faces = sweep(spath, srad, seg=12, power=2.2)
        mesh.add(verts, faces, P["cream"], _leg_weights(side))
        _shoe(mesh, P, s, _leg_weights(side))

    # ---- props ---------------------------------------------------------------
    _cup(mesh, P)
    _book(mesh, P)

    meta = {"id": "jiujiu", "name": "啾啾", "nameEn": "Jiujiu",
            "height": 1.470, "alwaysProps": ["bookL"]}
    return mesh, BONES, PALETTE, meta


def _hand_name(side):
    return "handL" if side > 0 else "handR"


def _shoe(mesh, P, s, weights):
    """Mary Jane shoe: dusty pink upper, deeper strap and a small bow."""
    rot = Matrix.Rotation(math.radians(90.0), 4, "X")
    place = Matrix.Translation(Vector((s * ANKLE[0], 0.048, 0.0)))
    upath = []
    urad = []
    for z, y, rx, ry in SHOE_UPPER:
        upath.append(Vector((0.0, y, z)))
        urad.append((rx, ry))
    verts, faces = sweep(upath, urad, seg=16, power=2.6)
    mesh.add(verts, faces, P["shoe"], weights, place @ rot)
    sol = []
    srad = []
    for z, y, rx, ry in SHOE_SOLE:
        sol.append(Vector((0.0, y, z)))
        srad.append((rx, ry))
    verts, faces = sweep(sol, srad, seg=16, power=2.6)
    mesh.add(verts, faces, P["shoeDeep"], weights, place @ rot)
    # instep strap
    strap = [Vector((0.0, 0.040, 0.070)), Vector((0.0, 0.032, 0.098))]
    srad2 = [(0.044, 0.008), (0.043, 0.008)]
    verts, faces = sweep(strap, srad2, seg=10, power=2.6)
    mesh.add(verts, faces, P["shoeDeep"], weights, place @ rot)
    # toe bow
    for side in (1, -1):
        verts, faces = ellipsoid((side * 0.012, 0.030, 0.160), (0.014, 0.010, 0.012),
                                 seg=10, rings=6, power=2.2)
        mesh.add(verts, faces, P["shoeDeep"], weights, place @ rot)


def _cup(mesh, P):
    """Small pink teacup carried in the right hand."""
    base = Vector((-0.116, -0.085, 0.638))
    cpath = [base, base + Vector((0.0, 0.0, 0.026)), base + Vector((0.0, 0.0, 0.052))]
    crad = [(0.026, 0.026), (0.030, 0.030), (0.033, 0.033)]
    verts, faces = sweep(cpath, crad, seg=14, power=2.0)
    mesh.add(verts, faces, P["cream"], w_const(cupR=1.0))
    bpath = [base + Vector((0.0, 0.0, 0.028)), base + Vector((0.0, 0.0, 0.038))]
    brad = [(0.0315, 0.0315), (0.0335, 0.0335)]
    verts, faces = sweep(bpath, brad, seg=14, power=2.0)
    mesh.add(verts, faces, P["dress"], w_const(cupR=1.0))


def _book(mesh, P):
    """Leather book with a gold wreath emblem, held against the chest."""
    verts, faces = box((0.118, -0.132, 0.716), (0.122, 0.030, 0.168))
    mesh.add(verts, faces, P["book"], w_const(bookL=1.0))
    verts, faces = box((0.118, -0.117, 0.716), (0.108, 0.006, 0.152))
    mesh.add(verts, faces, P["bookGold"], w_const(bookL=1.0))
    verts, faces = _torus((0.118, -0.114, 0.726), 0.031, 0.005, seg_major=18,
                          seg_minor=5)
    mesh.add(verts, faces, P["bookGold"], w_const(bookL=1.0))
    verts, faces = ellipsoid((0.118, -0.116, 0.726), (0.013, 0.006, 0.015), seg=10,
                             rings=6)
    mesh.add(verts, faces, P["bookGold"], w_const(bookL=1.0))
