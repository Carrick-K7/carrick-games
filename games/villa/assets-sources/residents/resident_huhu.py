"""呼呼 (huhu) - offline geometry for the Villa resident character.

Adult proportions, 1.72 m to the crown with long upright rabbit ears reaching
about 2.0 m.  Green athletic kit with white side panels and a small leaf logo,
white and green sneakers, a dark wristwatch and the hands resting in the
pockets.  No textures: every vertex carries a palette index.
"""
import math

from mathutils import Matrix, Vector

from resident_lib import (AXIS_X, AXIS_Y, AXIS_Z, Mesh, Palette, box, ellipsoid,
                          leaf_emblem, ribbon, sphere_cap, sweep, w_blend, w_const)

PALETTE = Palette([
    ("fur", "#E9D4B6"),
    ("furLight", "#F6EADA"),
    ("furShade", "#DCC3A2"),
    ("earInner", "#E3A196"),
    ("nose", "#D0837F"),
    ("eyeWhite", "#FBF7F0"),
    ("iris", "#7E9B4A"),
    ("pupil", "#23231C"),
    ("glint", "#FFFFFF"),
    ("brow", "#4A3A2A"),
    ("kitGreen", "#3F6B3E"),
    ("kitGreenDeep", "#2F5330"),
    ("panelWhite", "#F1F2EA"),
    ("trimWhite", "#FAFBF5"),
    ("shoeWhite", "#EEEDE6"),
    ("shoeGreen", "#2E5B32"),
    ("sole", "#E3DFD1"),
    ("watchBand", "#1F3327"),
    ("watchFace", "#0B1512"),
])

# Rest pose landmarks, character facing -Y with +X to the characters own left.
SHOULDER = (0.185, 0.000, 1.325)
ELBOW = (0.203, 0.012, 1.075)
WRIST = (0.178, -0.018, 0.865)
HAND_TIP = (0.166, -0.048, 0.780)
HIP = (0.093, 0.000, 0.930)
KNEE = (0.098, 0.000, 0.510)
ANKLE = (0.096, 0.000, 0.115)
TOE = (0.096, -0.160, 0.075)
EYE = (0.052, -0.086, 1.606)

BONES = [
    ("root", (0.0, 0.0, 0.0), (0.0, 0.0, 0.15), None),
    ("hips", (0.0, 0.0, 0.930), (0.0, 0.0, 1.030), "root"),
    ("spine", (0.0, 0.0, 1.030), (0.0, 0.0, 1.140), "hips"),
    ("chest", (0.0, 0.0, 1.140), (0.0, 0.0, 1.300), "spine"),
    ("neck", (0.0, 0.0, 1.300), (0.0, 0.0, 1.440), "chest"),
    ("head", (0.0, 0.0, 1.440), (0.0, 0.0, 1.580), "neck"),
    ("earL", (0.060, 0.008, 1.665), (0.076, 0.016, 1.800), "head"),
    ("earR", (-0.060, 0.008, 1.665), (-0.076, 0.016, 1.800), "head"),
    ("lidL", (0.055, -0.088, 1.610), (0.055, -0.088, 1.652), "head"),
    ("lidR", (-0.055, -0.088, 1.610), (-0.055, -0.088, 1.652), "head"),
    ("upperArmL", SHOULDER, ELBOW, "chest"),
    ("upperArmR", (-SHOULDER[0], SHOULDER[1], SHOULDER[2]),
     (-ELBOW[0], ELBOW[1], ELBOW[2]), "chest"),
    ("foreArmL", ELBOW, WRIST, "upperArmL"),
    ("foreArmR", (-ELBOW[0], ELBOW[1], ELBOW[2]),
     (-WRIST[0], WRIST[1], WRIST[2]), "upperArmR"),
    ("handL", WRIST, HAND_TIP, "foreArmL"),
    ("handR", (-WRIST[0], WRIST[1], WRIST[2]),
     (-HAND_TIP[0], HAND_TIP[1], HAND_TIP[2]), "foreArmR"),
    ("cupR", (-0.170, -0.060, 0.745), (-0.170, -0.060, 0.805), "handR"),
    ("bookL", (0.158, -0.072, 0.775), (0.158, -0.072, 0.810), "handL"),
    ("thighL", HIP, KNEE, "hips"),
    ("thighR", (-HIP[0], HIP[1], HIP[2]), (-KNEE[0], KNEE[1], KNEE[2]), "hips"),
    ("shinL", KNEE, ANKLE, "thighL"),
    ("shinR", (-KNEE[0], KNEE[1], KNEE[2]), (-ANKLE[0], ANKLE[1], ANKLE[2]), "thighR"),
    ("footL", ANKLE, TOE, "shinL"),
    ("footR", (-ANKLE[0], ANKLE[1], ANKLE[2]), (-TOE[0], TOE[1], TOE[2]), "shinR"),
]

SHIRT_RINGS = [
    (0.855, 0.162, 0.113),
    (0.930, 0.168, 0.116),
    (1.020, 0.176, 0.118),
    (1.120, 0.188, 0.122),
    (1.220, 0.203, 0.124),
    (1.310, 0.213, 0.122),
    (1.380, 0.196, 0.110),
    (1.425, 0.115, 0.082),
]

SHORTS_BLOCK = [
    (0.790, 0.170, 0.120),
    (0.860, 0.168, 0.118),
    (0.930, 0.162, 0.112),
    (1.005, 0.160, 0.112),
]

SKULL_RINGS = [
    (1.455, 0.068, 0.072),
    (1.495, 0.092, 0.094),
    (1.535, 0.106, 0.106),
    (1.580, 0.114, 0.111),
    (1.625, 0.115, 0.110),
    (1.665, 0.108, 0.104),
    (1.700, 0.090, 0.088),
    (1.728, 0.048, 0.047),
]

EAR_RINGS = [
    (1.665, 0.030, 0.017),
    (1.740, 0.032, 0.015),
    (1.830, 0.029, 0.013),
    (1.920, 0.023, 0.010),
    (1.975, 0.014, 0.007),
    (1.995, 0.006, 0.004),
]

SHOE_UPPER = [
    (0.000, 0.062, 0.042, 0.050),
    (0.050, 0.060, 0.050, 0.048),
    (0.120, 0.050, 0.052, 0.040),
    (0.190, 0.040, 0.048, 0.032),
    (0.235, 0.030, 0.036, 0.022),
    (0.255, 0.020, 0.018, 0.011),
]

SHOE_SOLE = [
    (0.000, 0.017, 0.044, 0.017),
    (0.060, 0.017, 0.055, 0.017),
    (0.140, 0.016, 0.054, 0.016),
    (0.215, 0.014, 0.044, 0.014),
    (0.258, 0.012, 0.020, 0.012),
]


def _shirt_weights():
    return w_blend(2, [
        (0.840, {"hips": 1.0}),
        (0.990, {"hips": 0.55, "spine": 0.45}),
        (1.100, {"spine": 1.0}),
        (1.180, {"spine": 0.40, "chest": 0.60}),
        (1.300, {"chest": 1.0}),
        (1.460, {"chest": 1.0}),
    ])


def _shorts_weights(side):
    thigh = "thighL" if side > 0 else "thighR"
    return w_blend(2, [
        (0.560, {thigh: 1.0}),
        (0.660, {thigh: 1.0}),
        (0.780, {thigh: 0.55, "hips": 0.45}),
        (0.880, {"hips": 1.0}),
    ])


def _arm_weights(side):
    upper = "upperArmL" if side > 0 else "upperArmR"
    fore = "foreArmL" if side > 0 else "foreArmR"
    hand = "handL" if side > 0 else "handR"
    return w_blend(2, [
        (0.840, {hand: 1.0}),
        (0.900, {fore: 0.60, hand: 0.40}),
        (1.000, {fore: 1.0}),
        (1.090, {upper: 0.50, fore: 0.50}),
        (1.340, {upper: 1.0}),
    ])


def _sleeve_weights(side):
    upper = "upperArmL" if side > 0 else "upperArmR"
    return w_blend(2, [
        (1.090, {"chest": 1.0}),
        (1.190, {"chest": 0.40, upper: 0.60}),
        (1.340, {upper: 1.0}),
    ])


def _leg_weights(side):
    foot = "footL" if side > 0 else "footR"
    shin = "shinL" if side > 0 else "shinR"
    thigh = "thighL" if side > 0 else "thighR"
    return w_blend(2, [
        (0.100, {foot: 1.0}),
        (0.160, {shin: 0.50, foot: 0.50}),
        (0.520, {shin: 1.0}),
        (0.580, {thigh: 0.50, shin: 0.50}),
        (0.950, {thigh: 1.0}),
    ])


def _thigh_weights(side):
    thigh = "thighL" if side > 0 else "thighR"
    shin = "shinL" if side > 0 else "shinR"
    return w_blend(2, [
        (0.480, {shin: 1.0}),
        (0.560, {thigh: 0.50, shin: 0.50}),
        (0.950, {thigh: 1.0}),
    ])


def _ear_weights(side):
    ear = "earL" if side > 0 else "earR"
    return w_blend(2, [
        (1.660, {"head": 1.0}),
        (1.740, {"head": 0.35, ear: 0.65}),
        (1.820, {ear: 1.0}),
    ])


def _hand_name(side):
    return "handL" if side > 0 else "handR"


def build():
    """Return (mesh, bones, palette, meta) for 呼呼."""
    mesh = Mesh()
    P = PALETTE

    # ---- torso: green athletic shirt -------------------------------------
    path = [Vector((0.0, 0.0, z)) for z, _rx, _ry in SHIRT_RINGS]
    rad = [(rx, ry) for _z, rx, ry in SHIRT_RINGS]
    verts, faces = sweep(path, rad, seg=24, power=2.5)
    mesh.add(verts, faces, P["kitGreen"], _shirt_weights())

    # white side panels printed onto the shirt
    for side in (1, -1):
        panel = []
        prad = []
        for z, rx, ry in SHIRT_RINGS:
            if z < 0.865 or z > 1.175:
                continue
            panel.append(Vector((0.0, 0.0, z)))
            prad.append((rx + 0.0028, ry + 0.0028))
        if side > 0:
            t0, t1 = math.radians(-50.0), math.radians(50.0)
        else:
            t0, t1 = math.radians(130.0), math.radians(230.0)
        verts, faces = sweep(panel, prad, seg=10, power=2.5, theta0=t0, theta1=t1,
                             cap_start=False, cap_end=False)
        mesh.add(verts, faces, P["panelWhite"], _shirt_weights())

    # crew collar
    collar = [Vector((0.0, 0.0, z)) for z in (1.395, 1.420, 1.445)]
    crad = [(0.132, 0.096), (0.126, 0.091), (0.114, 0.081)]
    verts, faces = sweep(collar, crad, seg=24, power=2.5)
    mesh.add(verts, faces, P["trimWhite"], w_const(chest=1.0))

    # ---- sleeves and cuffs ------------------------------------------------
    for side in (1, -1):
        s = float(side)
        spath = [Vector((s * SHOULDER[0], SHOULDER[1], SHOULDER[2])),
                 Vector((s * 0.196, 0.005, 1.220)),
                 Vector((s * ELBOW[0], ELBOW[1], 1.130))]
        srad = [(0.060, 0.060), (0.058, 0.058), (0.056, 0.056)]
        verts, faces = sweep(spath, srad, seg=16, power=2.2)
        mesh.add(verts, faces, P["kitGreen"], _sleeve_weights(side))
        # rounded deltoid so the shoulder reads as a shoulder, not a block
        verts, faces = ellipsoid((s * 0.172, 0.0, 1.302), (0.074, 0.078, 0.086),
                                 seg=16, rings=9, power=2.2)
        mesh.add(verts, faces, P["kitGreen"], _sleeve_weights(side))
        cpath = [Vector((s * ELBOW[0], ELBOW[1], 1.152)),
                 Vector((s * ELBOW[0], ELBOW[1], 1.122))]
        crad2 = [(0.061, 0.061), (0.059, 0.059)]
        verts, faces = sweep(cpath, crad2, seg=16, power=2.2)
        mesh.add(verts, faces, P["trimWhite"], _sleeve_weights(side))

    # ---- shorts ------------------------------------------------------------
    path = [Vector((0.0, 0.0, z)) for z, _rx, _ry in SHORTS_BLOCK]
    rad = [(rx, ry) for _z, rx, ry in SHORTS_BLOCK]
    verts, faces = sweep(path, rad, seg=24, power=2.4)
    mesh.add(verts, faces, P["kitGreen"], w_const(hips=1.0))

    for side in (1, -1):
        s = float(side)
        lpath = [Vector((s * HIP[0], 0.0, z)) for z in (0.575, 0.650, 0.740, 0.860)]
        lrad = [(0.106, 0.113), (0.105, 0.112), (0.101, 0.107), (0.095, 0.100)]
        verts, faces = sweep(lpath, lrad, seg=20, power=2.3)
        mesh.add(verts, faces, P["kitGreen"], _shorts_weights(side))
        if side > 0:
            t0, t1 = math.radians(-14.0), math.radians(14.0)
        else:
            t0, t1 = math.radians(166.0), math.radians(194.0)
        spath = [Vector((s * HIP[0], 0.0, z)) for z in (0.585, 0.650, 0.740, 0.855)]
        srad = [(0.109, 0.116), (0.108, 0.115), (0.104, 0.110), (0.098, 0.103)]
        verts, faces = sweep(spath, srad, seg=6, power=2.3, theta0=t0, theta1=t1,
                             cap_start=False, cap_end=False)
        mesh.add(verts, faces, P["panelWhite"], _shorts_weights(side))
        hpath = [Vector((s * HIP[0], 0.0, z)) for z in (0.570, 0.600)]
        hrad = [(0.111, 0.118), (0.109, 0.116)]
        # An open band: a capped hem shows as a solid white disc the moment the thigh points at the camera.
        verts, faces = sweep(hpath, hrad, seg=20, power=2.3, cap_start=False, cap_end=False)
        mesh.add(verts, faces, P["trimWhite"], _shorts_weights(side))

    # leaf logos
    verts, faces = leaf_emblem((0.0, -0.122, 1.190), 0.048, 0.034, forward=-1.0)
    mesh.add(verts, faces, P["trimWhite"], w_const(chest=1.0))
    verts, faces = leaf_emblem((0.096, -0.104, 0.720), 0.040, 0.028, forward=-1.0)
    mesh.add(verts, faces, P["trimWhite"], _shorts_weights(1))

    # ---- neck --------------------------------------------------------------
    npath = [Vector((0.0, -0.004, z)) for z in (1.340, 1.420, 1.500)]
    nrad = [(0.058, 0.056), (0.053, 0.052), (0.056, 0.054)]
    verts, faces = sweep(npath, nrad, seg=16, power=2.2)
    mesh.add(verts, faces, P["fur"], w_const(neck=1.0))

    # ---- head --------------------------------------------------------------
    path = [Vector((0.0, 0.0, z)) for z, _rx, _ry in SKULL_RINGS]
    rad = [(rx, ry) for _z, rx, ry in SKULL_RINGS]
    verts, faces = sweep(path, rad, seg=22, power=2.8)
    mesh.add(verts, faces, P["fur"], w_const(head=1.0))

    verts, faces = ellipsoid((0.0, -0.070, 1.522), (0.056, 0.050, 0.040), seg=18,
                             rings=9, power=2.3)
    mesh.add(verts, faces, P["furLight"], w_const(head=1.0))
    verts, faces = ellipsoid((0.0, -0.108, 1.556), (0.018, 0.014, 0.012), seg=10,
                             rings=6, power=2.2)
    mesh.add(verts, faces, P["nose"], w_const(head=1.0))

    mouth = [Vector((0.0, -0.122, 1.540)), Vector((0.0, -0.118, 1.530)),
             Vector((0.012, -0.112, 1.534)), Vector((0.024, -0.104, 1.540))]
    verts, faces = ribbon(mouth, 0.005, up=AXIS_Z)
    mesh.add(verts, faces, P["brow"], w_const(head=1.0))

    for side in (1, -1):
        s = float(side)
        brow = [Vector((s * 0.022, -0.098, 1.660)),
                Vector((s * 0.054, -0.104, 1.666)),
                Vector((s * 0.088, -0.090, 1.656))]
        verts, faces = ribbon(brow, 0.014, up=AXIS_Z)
        mesh.add(verts, faces, P["brow"], w_const(head=1.0))

    for side in (1, -1):
        s = float(side)
        ex = s * EYE[0]
        verts, faces = ellipsoid((ex, EYE[1], EYE[2]), (0.031, 0.031, 0.031), seg=16,
                                 rings=9)
        mesh.add(verts, faces, P["eyeWhite"], w_const(head=1.0))
        verts, faces = ellipsoid((ex, EYE[1] - 0.014, EYE[2]), (0.023, 0.015, 0.023),
                                 seg=16, rings=9)
        mesh.add(verts, faces, P["iris"], w_const(head=1.0))
        verts, faces = ellipsoid((ex, EYE[1] - 0.029, EYE[2] - 0.002),
                                 (0.0105, 0.011, 0.0105), seg=10, rings=6)
        mesh.add(verts, faces, P["pupil"], w_const(head=1.0))
        verts, faces = ellipsoid((ex - s * 0.007, EYE[1] - 0.035, EYE[2] + 0.013),
                                 (0.006, 0.007, 0.006), seg=8, rings=5)
        mesh.add(verts, faces, P["glint"], w_const(head=1.0))
        lid = "lidL" if side > 0 else "lidR"
        verts, faces = sphere_cap((ex, EYE[1], EYE[2]), 0.0348, AXIS_Z,
                                  math.radians(90.0), seg=16, rings=6)
        mesh.add(verts, faces, P["furLight"], w_const(**{lid: 1.0}))

    # ---- ears --------------------------------------------------------------
    for side in (1, -1):
        s = float(side)
        epath = []
        erad = []
        for z, rx, ry in EAR_RINGS:
            u = (z - 1.665) / (1.995 - 1.665)
            epath.append(Vector((s * (0.060 + 0.024 * u), 0.008 + 0.016 * u, z)))
            erad.append((rx, ry))
        verts, faces = sweep(epath, erad, seg=16, power=2.2)
        mesh.add(verts, faces, P["fur"], _ear_weights(side))
        ipath = []
        irad = []
        for z, rx, ry in EAR_RINGS:
            u = (z - 1.665) / (1.995 - 1.665)
            ipath.append(Vector((s * (0.060 + 0.024 * u), 0.008 + 0.016 * u, z)))
            irad.append((rx * 0.76, ry * 1.32))
        verts, faces = sweep(ipath, irad, seg=12, power=2.2,
                             theta0=math.radians(214.0), theta1=math.radians(326.0),
                             cap_start=False, cap_end=False)
        mesh.add(verts, faces, P["earInner"], _ear_weights(side))

    # ---- arms and hands ----------------------------------------------------
    for side in (1, -1):
        s = float(side)
        upath = [Vector((s * SHOULDER[0], SHOULDER[1], SHOULDER[2])),
                 Vector((s * 0.195, 0.005, 1.200)),
                 Vector((s * ELBOW[0], ELBOW[1], ELBOW[2]))]
        urad = [(0.058, 0.058), (0.052, 0.052), (0.046, 0.046)]
        verts, faces = sweep(upath, urad, seg=14, power=2.2)
        mesh.add(verts, faces, P["fur"], _arm_weights(side))
        fpath = [Vector((s * ELBOW[0], ELBOW[1], ELBOW[2])),
                 Vector((s * 0.192, 0.000, 0.970)),
                 Vector((s * WRIST[0], WRIST[1], WRIST[2]))]
        frad = [(0.046, 0.046), (0.040, 0.040), (0.033, 0.033)]
        verts, faces = sweep(fpath, frad, seg=14, power=2.2)
        mesh.add(verts, faces, P["fur"], _arm_weights(side))
        verts, faces = ellipsoid((s * HAND_TIP[0], HAND_TIP[1] - 0.004, 0.798),
                                 (0.036, 0.050, 0.060), seg=12, rings=7, power=2.2)
        mesh.add(verts, faces, P["fur"], w_const(**{_hand_name(side): 1.0}))
        verts, faces = ellipsoid((s * (HAND_TIP[0] - 0.026), HAND_TIP[1] - 0.014, 0.822),
                                 (0.017, 0.021, 0.026), seg=10, rings=6, power=2.2)
        mesh.add(verts, faces, P["fur"], w_const(**{_hand_name(side): 1.0}))

    # wristwatch on the left wrist
    verts, faces = ellipsoid((WRIST[0] + 0.030, WRIST[1] - 0.002, WRIST[2]),
                             (0.010, 0.017, 0.015), seg=10, rings=6)
    mesh.add(verts, faces, P["watchFace"], w_const(handL=1.0))
    verts, faces = ellipsoid((WRIST[0], WRIST[1], WRIST[2]),
                             (0.040, 0.038, 0.026), seg=12, rings=7)
    mesh.add(verts, faces, P["watchBand"], w_const(handL=1.0))

    # ---- legs and shoes ----------------------------------------------------
    for side in (1, -1):
        s = float(side)
        # Only the knee end is modelled: the shorts cover the rest, and a full thigh pokes
        # through the bent leg tube the moment the resident sits down.
        tpath = [Vector((s * 0.0970, 0.0, 0.620)),
                 Vector((s * 0.0975, 0.0, 0.560)),
                 Vector((s * KNEE[0], 0.0, KNEE[2]))]
        trad = [(0.0743, 0.0743), (0.0703, 0.0703), (0.067, 0.067)]
        verts, faces = sweep(tpath, trad, seg=14, power=2.2)
        mesh.add(verts, faces, P["fur"], _thigh_weights(side))
        spath = [Vector((s * KNEE[0], 0.0, KNEE[2])),
                 Vector((s * 0.097, 0.0, 0.310)),
                 Vector((s * ANKLE[0], 0.0, ANKLE[2]))]
        srad = [(0.067, 0.067), (0.055, 0.055), (0.044, 0.044)]
        verts, faces = sweep(spath, srad, seg=14, power=2.2)
        mesh.add(verts, faces, P["fur"], _leg_weights(side))
        _shoe(mesh, P, s, _leg_weights(side))

    # ---- props -------------------------------------------------------------
    _cup(mesh, P)
    _book(mesh, P)

    meta = {"id": "huhu", "name": "呼呼", "nameEn": "Huhu",
            "height": 1.728, "alwaysProps": []}
    return mesh, BONES, PALETTE, meta


def _shoe(mesh, P, s, weights):
    """Sneaker: white upper, green toe cap and heel, cream sole."""
    rot = Matrix.Rotation(math.radians(90.0), 4, "X")
    place = Matrix.Translation(Vector((s * ANKLE[0], 0.058, 0.0)))
    upath = []
    urad = []
    for z, y, rx, ry in SHOE_UPPER:
        upath.append(Vector((0.0, y, z)))
        urad.append((rx, ry))
    verts, faces = sweep(upath, urad, seg=16, power=2.6)
    mesh.add(verts, faces, P["shoeWhite"], weights, place @ rot)
    sol = []
    srad = []
    for z, y, rx, ry in SHOE_SOLE:
        sol.append(Vector((0.0, y, z)))
        srad.append((rx, ry))
    verts, faces = sweep(sol, srad, seg=16, power=2.6)
    mesh.add(verts, faces, P["sole"], weights, place @ rot)
    tpath = []
    trad = []
    for z, y, rx, ry in SHOE_UPPER:
        if z < 0.180:
            continue
        tpath.append(Vector((0.0, y, z)))
        trad.append((rx + 0.003, ry + 0.003))
    verts, faces = sweep(tpath, trad, seg=16, power=2.6)
    mesh.add(verts, faces, P["shoeGreen"], weights, place @ rot)
    hpath = []
    hrad = []
    for z, y, rx, ry in SHOE_UPPER:
        if z > 0.062:
            continue
        hpath.append(Vector((0.0, y, z)))
        hrad.append((rx + 0.003, ry + 0.003))
    verts, faces = sweep(hpath, hrad, seg=16, power=2.6)
    mesh.add(verts, faces, P["shoeGreen"], weights, place @ rot)


def _cup(mesh, P):
    """Small tea cup carried in the right hand."""
    base = Vector((-0.170, -0.060, 0.742))
    cpath = [base, base + Vector((0.0, 0.0, 0.030)), base + Vector((0.0, 0.0, 0.062))]
    crad = [(0.028, 0.028), (0.033, 0.033), (0.036, 0.036)]
    verts, faces = sweep(cpath, crad, seg=14, power=2.0)
    mesh.add(verts, faces, P["trimWhite"], w_const(cupR=1.0))
    bpath = [base + Vector((0.0, 0.0, 0.034)), base + Vector((0.0, 0.0, 0.046))]
    brad = [(0.0345, 0.0345), (0.0365, 0.0365)]
    verts, faces = sweep(bpath, brad, seg=14, power=2.0)
    mesh.add(verts, faces, P["kitGreen"], w_const(cupR=1.0))


def _book(mesh, P):
    """Notebook carried in the left hand."""
    verts, faces = box((0.150, -0.090, 0.802), (0.112, 0.026, 0.150))
    mesh.add(verts, faces, P["kitGreenDeep"], w_const(bookL=1.0))
    verts, faces = box((0.150, -0.076, 0.802), (0.100, 0.008, 0.138))
    mesh.add(verts, faces, P["trimWhite"], w_const(bookL=1.0))
