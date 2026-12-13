"""呼呼 (huhu) - offline geometry for the Villa resident character.

Adult male rabbit, 1.79 m to the crown with ears reaching 1.99 m: warm cream
fur, big round green eyes under soft arched brows, a small pink nose and a
short muzzle, a green athletic tee with a white ribbed crew collar, a white
side panel, three shoulder stripes and a leaf logo, matching shorts with side
stripes, a dark green wristwatch and green and white sneakers.  No textures:
every vertex carries a palette index.
"""
import math

from mathutils import Matrix, Vector

from resident_lib import (AXIS_Y, Mesh, Palette, TAU, box, ribbon, w_blend)
from .resident_shapes import (FRONT, UP, add_part, cap_rings, loft, shell,
                              superellipse, torus)

PALETTE = Palette([
    ("fur", "#E8C9A0"),
    ("furLight", "#F7E5C9"),
    ("furPale", "#FCF2E2"),
    ("furShade", "#D3AE85"),
    ("furDeep", "#BC9269"),
    ("earInner", "#E8A697"),
    ("earInnerDeep", "#D18179"),
    ("nose", "#DC8F86"),
    ("noseDeep", "#C4716A"),
    ("mouth", "#7A4A40"),
    ("eyeWhite", "#F6F2EA"),
    ("eyeShade", "#D6CDBD"),
    ("iris", "#658C3A"),
    ("irisLight", "#9DC25C"),
    ("irisDark", "#395522"),
    ("pupil", "#161610"),
    ("glint", "#FFFFFF"),
    ("lash", "#2A1F18"),
    ("brow", "#4A3529"),
    ("blush", "#E8B79A"),
    ("kitGreen", "#3E6A3D"),
    ("kitGreenDeep", "#2E5230"),
    ("kitGreenLight", "#4C7C48"),
    ("panelWhite", "#F2F3EC"),
    ("trimWhite", "#FAFBF6"),
    ("ribWhite", "#E2E4DA"),
    ("shoeWhite", "#EEEDE6"),
    ("shoeGreen", "#2E5B32"),
    ("shoeGreenDeep", "#20402A"),
    ("sole", "#E6E2D4"),
    ("soleGreen", "#2A5230"),
    ("lace", "#F7F5EE"),
    ("watchBand", "#2F5B39"),
    ("watchFace", "#0E1613"),
    ("cup", "#F4F1E8"),
    ("tea", "#B8792F"),
    ("book", "#7A4B3A"),
    ("page", "#F2EBDC"),
    ("gold", "#D8B25C"),
])

# Rest pose landmarks: the character faces -Y, +X is its own left.
SHOULDER = (0.170, 0.000, 1.408)
ELBOW = (0.203, -0.012, 1.135)
WRIST = (0.196, -0.048, 0.948)
HAND_TIP = (0.188, -0.070, 0.860)
HIP = (0.100, 0.000, 0.900)
KNEE = (0.104, 0.000, 0.540)
ANKLE = (0.104, 0.000, 0.128)
TOE = (0.104, -0.170, 0.068)

HEAD_C = Vector((0.0, -0.004, 1.656))
HEAD_R = (0.121, 0.127, 0.134)

# The eye looks out and forward; the cap of the eyeball is sunk a little into
# the skull so the eye reads as a rounded bulge and not as a stuck-on disc.
EYE_DIR = Vector((0.44, -1.0, 0.03))
EYE_R = 0.086
EYE_SPAN = 28.0
EYE_SINK = 0.005

# Face landmarks, as directions from the head centre.
MUZZLE_DIR = Vector((0.0, -0.966, -0.259))
NOSE_DIR = Vector((0.0, -0.945, -0.327))
MOUTH_DIR = Vector((0.0, -0.857, -0.515))

HEAD_BUMPS = (
    (Vector((0.0, -0.60, 0.80)), 28.0, 0.011),
    (Vector((0.0, -0.966, -0.259)), 26.0, 0.030),
    (Vector((0.0, -0.80, -0.60)), 18.0, 0.018),
    (Vector((0.66, -0.70, -0.28)), 26.0, 0.032),
    (Vector((-0.66, -0.70, -0.28)), 26.0, 0.032),
    (Vector((0.93, -0.26, 0.22)), 22.0, 0.011),
    (Vector((-0.93, -0.26, 0.22)), 22.0, 0.011),
    (Vector((0.0, 1.0, 0.05)), 40.0, 0.013),
)

EYE_AXES = tuple(Vector((side * EYE_DIR.x, EYE_DIR.y, EYE_DIR.z)).normalized()
                 for side in (1, -1))
CHEEK_AXES = tuple(Vector((side * 0.66, -0.70, -0.28)).normalized()
                    for side in (1, -1))


def clamp(value, low, high):
    return low if value < low else (high if value > high else value)


def head_dir(yaw, pitch):
    """Direction on the head: yaw from the front towards the left, pitch up."""
    y, p = math.radians(yaw), math.radians(pitch)
    return Vector((math.sin(y) * math.cos(p), -math.cos(y) * math.cos(p),
                   math.sin(p)))


def head_point(d, scale=1.0):
    """Point on the head surface in direction `d`."""
    d = Vector(d).normalized()
    rx, ry, rz = HEAD_R
    r = 1.0 / math.sqrt((d.x / rx) ** 2 + (d.y / ry) ** 2 + (d.z / rz) ** 2)
    for bd, sigma, amount in HEAD_BUMPS + CHEEK_LOBES:
        dot = clamp(d.dot(bd.normalized()), -1.0, 1.0)
        r += amount * math.exp(-(math.acos(dot) / math.radians(sigma)) ** 2)
    return HEAD_C + d * (r * scale)


# Small lobes along the cheek edge: a scalloped outline reads as fur clumps.
CHEEK_LOBES = tuple(
    (head_dir(side * yaw, pitch), 8.0, 0.010)
    for side in (1, -1) for yaw, pitch in ((74.0, -12.0), (86.0, -28.0),
                                          (70.0, -44.0), (52.0, -58.0))
)


def eye_frame(side):
    """Eye centre and outward axis; the rim of the eye cap sits on the face."""
    axis = Vector((side * EYE_DIR.x, EYE_DIR.y, EYE_DIR.z)).normalized()
    centre = (head_point(axis)
              - axis * (EYE_R * math.cos(math.radians(EYE_SPAN)) + EYE_SINK))
    return centre, axis


def tapered(points, widths, up=AXIS_Y):
    """Quad strip with one width per point, facing away from `up`."""
    pts = [Vector(p) for p in points]
    side = Vector(up).normalized()
    verts, faces = [], []
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        lateral = t.cross(side).normalized()
        verts.append(p - lateral * widths[i] * 0.5)
        verts.append(p + lateral * widths[i] * 0.5)
    for i in range(len(pts) - 1):
        a = i * 2
        faces.append((a, a + 2, a + 3, a + 1))
    return verts, faces


def band(points, normals, width, offset=0.0016):
    """A printed band that follows a path across a surface.

    `normals` is the outward surface normal at every point; the band is
    laid on the surface and keeps its outward side facing out.
    """
    verts, faces = [], []
    for i, point in enumerate(points):
        point = Vector(point)
        n_out = Vector(normals[i]).normalized()
        if i == 0:
            tangent = (Vector(points[1]) - point).normalized()
        elif i == len(points) - 1:
            tangent = (point - Vector(points[-2])).normalized()
        else:
            tangent = (Vector(points[i + 1]) - Vector(points[i - 1])).normalized()
        across = n_out.cross(tangent).normalized()
        centre = point + n_out * offset
        verts.append(centre - across * width * 0.5)
        verts.append(centre + across * width * 0.5)
    for i in range(len(points) - 1):
        a = i * 2
        faces.append((a, a + 2, a + 3, a + 1))
    return verts, faces


def tuft(base, tip, radius, seg=4, color=0, base_color=None):
    """A small cone of fur; the base ring keeps the body colour."""
    b = Vector(base)
    t = Vector(tip)
    axis = (t - b).normalized()
    ref = UP if abs(axis.z) < 0.9 else Vector((1.0, 0.0, 0.0))
    u = (ref - axis * ref.dot(axis)).normalized()
    v = axis.cross(u)
    verts = [b + (u * math.cos(TAU * j / seg) + v * math.sin(TAU * j / seg)) * radius
             for j in range(seg)]
    verts.append(t)
    faces = [(j, (j + 1) % seg, seg) for j in range(seg)]
    colors = [color if base_color is None else base_color] * seg + [color]
    return verts, faces, colors


def lerp_table(table, key):
    """Linear interpolation in a table of (key, value) pairs."""
    if key <= table[0][0]:
        return table[0][1]
    if key >= table[-1][0]:
        return table[-1][1]
    for i in range(len(table) - 1):
        k0, v0 = table[i]
        k1, v1 = table[i + 1]
        if k0 <= key <= k1:
            u = 0.0 if k1 == k0 else (key - k0) / (k1 - k0)
            return v0 + (v1 - v0) * u
    return table[-1][1]


BONES = [
    ("root", (0.0, 0.0, 0.0), (0.0, 0.0, 0.15), None),
    ("hips", (0.0, 0.0, 0.900), (0.0, 0.0, 1.010), "root"),
    ("spine", (0.0, 0.0, 1.010), (0.0, 0.0, 1.130), "hips"),
    ("chest", (0.0, 0.0, 1.130), (0.0, 0.0, 1.360), "spine"),
    ("neck", (0.0, 0.0, 1.360), (0.0, 0.0, 1.500), "chest"),
    ("head", (0.0, 0.0, 1.500), (0.0, 0.0, 1.640), "neck"),
    ("earL", (0.058, 0.012, 1.745), (0.100, 0.040, 1.995), "head"),
    ("earR", (-0.058, 0.012, 1.745), (-0.100, 0.040, 1.995), "head"),
    ("lidL", tuple(eye_frame(1)[0]), tuple(eye_frame(1)[0] + Vector((0.0, 0.0, 0.04))), "head"),
    ("lidR", tuple(eye_frame(-1)[0]), tuple(eye_frame(-1)[0] + Vector((0.0, 0.0, 0.04))), "head"),
    ("upperArmL", SHOULDER, ELBOW, "chest"),
    ("upperArmR", (-SHOULDER[0], SHOULDER[1], SHOULDER[2]),
     (-ELBOW[0], ELBOW[1], ELBOW[2]), "chest"),
    ("foreArmL", ELBOW, WRIST, "upperArmL"),
    ("foreArmR", (-ELBOW[0], ELBOW[1], ELBOW[2]),
     (-WRIST[0], WRIST[1], WRIST[2]), "upperArmR"),
    ("handL", WRIST, HAND_TIP, "foreArmL"),
    ("handR", (-WRIST[0], WRIST[1], WRIST[2]),
     (-HAND_TIP[0], HAND_TIP[1], HAND_TIP[2]), "foreArmR"),
    ("cupR", (-0.186, -0.084, 0.836), (-0.186, -0.084, 0.896), "handR"),
    ("bookL", (0.174, -0.078, 0.860), (0.174, -0.078, 0.900), "handL"),
    ("thighL", HIP, KNEE, "hips"),
    ("thighR", (-HIP[0], HIP[1], HIP[2]), (-KNEE[0], KNEE[1], KNEE[2]), "hips"),
    ("shinL", KNEE, ANKLE, "thighL"),
    ("shinR", (-KNEE[0], KNEE[1], KNEE[2]), (-ANKLE[0], ANKLE[1], ANKLE[2]), "thighR"),
    ("footL", ANKLE, TOE, "shinL"),
    ("footR", (-ANKLE[0], ANKLE[1], ANKLE[2]), (-TOE[0], TOE[1], TOE[2]), "shinR"),
]

# Shirt: (height, left-right radius, front-back radius).
SHIRT = [
    (0.930, 0.196, 0.128), (1.000, 0.188, 0.124), (1.080, 0.182, 0.122),
    (1.160, 0.190, 0.127), (1.240, 0.206, 0.135), (1.310, 0.222, 0.140),
    (1.375, 0.233, 0.136), (1.420, 0.226, 0.124), (1.455, 0.170, 0.103),
    (1.462, 0.118, 0.098),
]

# White side panel: (height, left-right radius, front-back radius).
PANEL = [
    (0.930, 0.196, 0.128), (1.000, 0.188, 0.124), (1.080, 0.182, 0.122),
    (1.160, 0.190, 0.127), (1.240, 0.206, 0.135), (1.310, 0.222, 0.140),
]

# Sleeve: (centre x, centre y, height) with its radius in SLEEVE_R.
SLEEVE = [
    (0.207, -0.026, 1.215), (0.207, -0.022, 1.245), (0.205, -0.014, 1.290),
    (0.201, -0.005, 1.335), (0.195, 0.001, 1.375), (0.187, 0.002, 1.400),
    (0.178, 0.001, 1.420), (0.170, 0.000, 1.432),
]
SLEEVE_R = [0.0600, 0.0620, 0.0630, 0.0610, 0.0560, 0.0460, 0.0300, 0.0100]

# Three printed stripes run from the collar over the shoulder and down the
# sleeve: (collar angle, sleeve angle).
STRIPES = ((62.0, 70.0), (72.0, 88.0), (82.0, 106.0))
STRIPE_WIDTH = 0.0095
SEAM_Z = 1.402

ARM = [
    (0.196, -0.048, 0.948), (0.200, -0.038, 0.995), (0.207, -0.026, 1.050),
    (0.212, -0.014, 1.105), (0.206, -0.012, 1.135), (0.205, -0.006, 1.185),
    (0.200, 0.000, 1.260), (0.190, 0.002, 1.340), (0.178, 0.002, 1.390),
    (0.170, 0.000, 1.412),
]
ARM_R = [0.0360, 0.0410, 0.0480, 0.0500, 0.0450, 0.0490, 0.0570, 0.0620,
         0.0600, 0.0500]

SHORTS_BLOCK = [
    (0.760, 0.176, 0.120), (0.820, 0.182, 0.123), (0.880, 0.186, 0.125),
    (0.940, 0.188, 0.126),
]

# Shorts leg: (height, radius).
SHORTS_LEG = [
    (0.605, 0.1060), (0.618, 0.1070), (0.622, 0.1070), (0.700, 0.1040),
    (0.750, 0.1010), (0.790, 0.0980),
]

LEG = [
    (0.104, 0.000, 0.120), (0.104, 0.000, 0.170), (0.105, 0.000, 0.250),
    (0.106, 0.004, 0.330), (0.108, 0.008, 0.410), (0.108, 0.003, 0.480),
    (0.108, 0.000, 0.540), (0.107, 0.000, 0.600), (0.106, 0.000, 0.680),
    (0.105, 0.000, 0.780), (0.102, 0.000, 0.880),
]
LEG_R = [0.0540, 0.0570, 0.0660, 0.0780, 0.0840, 0.0740, 0.0680, 0.0780,
         0.0920, 0.0980, 0.0980]

# Shoe upper: (distance along the foot, half width, half height).
SHOE = [
    (0.072, 0.0400, 0.0360), (0.048, 0.0460, 0.0560), (0.010, 0.0480, 0.0660),
    (-0.030, 0.0490, 0.0690), (-0.070, 0.0500, 0.0660), (-0.105, 0.0490, 0.0590),
    (-0.135, 0.0450, 0.0490), (-0.160, 0.0380, 0.0370), (-0.180, 0.0270, 0.0230),
]


def _torso_weights():
    return w_blend(2, [(0.93, {"hips": 1.0}), (1.03, {"hips": 0.5, "spine": 0.5}),
                       (1.15, {"spine": 0.5, "chest": 0.5}), (1.30, {"chest": 1.0}),
                       (1.46, {"chest": 0.7, "neck": 0.3})])


def _arm_weights(side):
    s = "L" if side > 0 else "R"
    return w_blend(2, [(0.945, {"hand" + s: 1.0}), (0.985, {"hand" + s: 0.4, "foreArm" + s: 0.6}),
                       (1.11, {"foreArm" + s: 1.0}), (1.17, {"foreArm" + s: 0.5, "upperArm" + s: 0.5}),
                       (1.23, {"upperArm" + s: 1.0}), (1.40, {"upperArm" + s: 0.8, "chest": 0.2}),
                       (1.46, {"upperArm" + s: 0.4, "chest": 0.6})])


def _sleeve_weights(side):
    s = "L" if side > 0 else "R"
    return w_blend(2, [(1.23, {"upperArm" + s: 1.0}), (1.40, {"upperArm" + s: 0.8, "chest": 0.2}),
                       (1.46, {"upperArm" + s: 0.4, "chest": 0.6})])


def _leg_weights(side):
    s = "L" if side > 0 else "R"
    return w_blend(2, [(0.12, {"foot" + s: 0.5, "shin" + s: 0.5}), (0.17, {"shin" + s: 1.0}),
                       (0.50, {"shin" + s: 1.0}), (0.58, {"shin" + s: 0.5, "thigh" + s: 0.5}),
                       (0.64, {"thigh" + s: 1.0}), (0.86, {"thigh" + s: 0.7, "hips": 0.3}),
                       (0.93, {"hips": 1.0})])


def _shorts_weights(side):
    s = "L" if side > 0 else "R"
    return w_blend(2, [(0.61, {"thigh" + s: 1.0}), (0.76, {"thigh" + s: 0.6, "hips": 0.4}),
                       (0.84, {"hips": 1.0})])


def _sprout_logo(mesh, centre, height, width, color, weights, yaw=0.0):
    """Two leaf sprout with a short stem, lying flat against the front."""
    verts, faces = [], []

    def blade(base, tip, w, bow=0.0):
        b = Vector(base)
        t = Vector(tip)
        d = t - b
        d = Vector((d.x, 0.0, d.z)).normalized()
        side = Vector((-d.z, 0.0, d.x))
        start = len(verts)
        steps = 5
        for i in range(steps + 1):
            u = i / steps
            m = b.lerp(t, u) + Vector((0.0, -bow * math.sin(math.pi * u), 0.0))
            h = w * 0.5 * (math.sin(math.pi * u) ** 0.65)
            verts.append(m - side * h)
            verts.append(m + side * h)
        for i in range(steps):
            a = start + i * 2
            faces.append((a, a + 2, a + 3, a + 1))

    blade((0.0, 0.0, -height * 0.34), (0.0, 0.0, height * 0.04), width * 0.14)
    blade((0.0, 0.0, -height * 0.12), (-width * 0.38, 0.0, height * 0.44),
          width * 0.30, 0.004)
    blade((0.0, 0.0, -height * 0.06), (width * 0.32, 0.0, height * 0.26),
          width * 0.24, 0.004)
    matrix = (Matrix.Translation(Vector(centre))
              @ Matrix.Rotation(math.radians(yaw), 4, "Z"))
    add_part(mesh, verts, faces, color, weights, matrix)


# --------------------------------------------------------------------- head ---

def _head_colour(d, p, P):
    """Fur colour on the head: pale muzzle, warm cheeks, shadowed sockets."""
    if d.z < -0.52 or d.y > 0.72:
        return P["furShade"]
    for axis in EYE_AXES:
        if math.degrees(math.acos(clamp(d.dot(axis), -1.0, 1.0))) < 23.0:
            return P["furShade"]
    for axis in CHEEK_AXES:
        if math.degrees(math.acos(clamp(d.dot(axis), -1.0, 1.0))) < 15.0:
            return P["blush"]
    if d.y < -0.70 and -0.55 < d.z < 0.05:
        return P["furPale"]
    if d.y < -0.34 and d.z < 0.26:
        return P["furLight"]
    return P["fur"]


def _head(mesh, P):
    head = {"head": 1.0}
    add_part(mesh, *shell(HEAD_C, HEAD_R, seg=36, rings=24,
                          bump=HEAD_BUMPS + CHEEK_LOBES,
                          color=lambda d, p: _head_colour(d, p, P)), head)
    # Small pink nose, flat against the muzzle.
    nose_c = head_point(NOSE_DIR) + NOSE_DIR * 0.001
    add_part(mesh, *shell(nose_c, (0.0130, 0.0088, 0.0080), seg=14, rings=8,
                          color=lambda d, p: P["noseDeep"] if d.z < -0.30 else P["nose"]),
             head)
    # A quiet closed smile, no philtrum line.
    smile = []
    for yaw in (-9.0, -4.5, 0.0, 4.5, 9.0):
        k = abs(yaw) / 9.0
        smile.append(head_dir(yaw, -30.0 + 3.5 * (k ** 1.4)))
    verts, faces = ribbon([head_point(d, 1.014) for d in smile], 0.0034, up=AXIS_Y)
    add_part(mesh, verts, faces, P["mouth"], head)


def _brow(mesh, P, side):
    """Soft arched brow sitting above the eye."""
    head = {"head": 1.0}
    eye_yaw = math.degrees(math.atan2(EYE_DIR.x, -EYE_DIR.y))
    eye_pitch = math.degrees(math.asin(EYE_DIR.z / EYE_DIR.length))
    points, widths = [], []
    for i in range(9):
        u = i / 8.0
        t = -1.0 + 2.0 * u
        yaw = eye_yaw + t * 19.0
        pitch = eye_pitch + 24.0 + 6.0 * math.cos(t * math.pi * 0.5)
        points.append(head_point(head_dir(side * yaw, pitch), 1.020))
        widths.append(0.0046 + 0.0084 * math.sin(math.pi * u) ** 0.8)
    if side < 0:
        points.reverse()
        widths.reverse()
    verts, faces = tapered(points, widths, up=AXIS_Y)
    add_part(mesh, verts, faces, P["brow"], head)


def _eye(mesh, P, side):
    centre, axis = eye_frame(side)
    up = (UP - axis * UP.dot(axis)).normalized()
    head = {"head": 1.0}
    lid = {("lidL" if side > 0 else "lidR"): 1.0}

    # Sclera: a wide, round opening that catches the light.
    add_part(mesh, *cap_rings(centre, axis, EYE_R, [
        (0.0, P["eyeWhite"]), (20.0, P["eyeWhite"]), (26.0, P["eyeWhite"]),
        (EYE_SPAN, P["eyeShade"])], seg=20), head)
    # Iris and pupil: the pupil is large, the way a stylised eye reads.
    add_part(mesh, *cap_rings(centre, axis, EYE_R + 0.0007, [
        (0.0, P["pupil"]), (10.5, P["pupil"]), (11.1, P["irisDark"]),
        (12.5, P["iris"]), (19.0, P["iris"]), (20.5, P["irisLight"]),
        (22.0, P["irisDark"])], seg=20), head)
    glint = (axis + up * 0.26 + axis.cross(up) * 0.22).normalized()
    add_part(mesh, *cap_rings(centre, glint, EYE_R + 0.0014, [
        (0.0, P["glint"]), (3.4, P["glint"])], seg=10), head)
    glint2 = (axis + up * 0.06 - axis.cross(up) * 0.24).normalized()
    add_part(mesh, *cap_rings(centre, glint2, EYE_R + 0.0014, [
        (0.0, P["glint"]), (1.8, P["glint"])], seg=8), head)
    # Upper lid: a shallow hood with a heavy lash line at its rim.  The rings
    # every 12 degrees keep the lid from sagging inside the eyeball.
    add_part(mesh, *cap_rings(centre, up, EYE_R * 1.045, [
        (0.0, P["fur"]), (12.0, P["fur"]), (24.0, P["fur"]), (36.0, P["fur"]),
        (48.0, P["fur"]), (56.0, P["fur"]), (61.0, P["fur"]), (61.6, P["lash"]),
        (66.0, P["lash"])], seg=20), lid)
    # Lower lid: a pale crescent under the eye.
    add_part(mesh, *cap_rings(centre, -up, EYE_R * 1.030, [
        (0.0, P["furLight"]), (24.0, P["furLight"]), (36.0, P["furLight"]),
        (44.0, P["fur"]), (52.0, P["fur"])], seg=16), head)
    _brow(mesh, P, side)


# --------------------------------------------------------------------- ears ---

def _ear(mesh, P, side):
    name = "earL" if side > 0 else "earR"
    path = []
    for i in range(9):
        u = i / 8.0
        path.append(Vector((side * (0.060 + 0.050 * u ** 1.25),
                            0.014 + 0.026 * u ** 1.5, 1.742 + 0.252 * u)))
    half_w = [0.030, 0.044, 0.054, 0.057, 0.056, 0.049, 0.038, 0.024, 0.006]
    half_t = [0.016, 0.019, 0.019, 0.018, 0.016, 0.014, 0.011, 0.008, 0.003]

    def section(i, th):
        s, c = math.sin(th), math.cos(th)
        front = half_t[i] * c
        if c > 0.0:
            front -= 0.50 * half_t[i] * (c * c) * (1.0 - s * s)
        return front, half_w[i] * s

    def color(i, th):
        if 0 < i < 8 and math.cos(th) > 0.62:
            return P["earInner"] if math.cos(th) < 0.90 else P["earInnerDeep"]
        return P["fur"]

    weights = w_blend(2, [(1.748, {"head": 1.0}), (1.790, {name: 0.6, "head": 0.4}),
                          (1.840, {name: 1.0})])
    add_part(mesh, *loft(path, section, seg=18, cap_end=True, color=color), weights)


# --------------------------------------------------------------------- neck ---

def _neck(mesh, P):
    path = [Vector((0.0, 0.004, 1.430 + 0.110 * i / 3.0)) for i in range(4)]
    radii = [0.088, 0.080, 0.077, 0.075]
    add_part(mesh, *loft(path, lambda i, th: superellipse(th, radii[i], radii[i] * 1.02),
                         seg=16, color=lambda i, th: P["furShade"] if i == 0 else P["fur"]),
             w_blend(2, [(1.430, {"chest": 1.0}), (1.470, {"neck": 1.0}),
                         (1.540, {"head": 1.0})]))


# -------------------------------------------------------------------- shirt ---

def _shirt_section(z, ry, rx, th):
    """Torso cross section: the chest pushes forward, the waist stays flat."""
    a, b = superellipse(th, ry, rx, 2.4)
    if 1.10 < z < 1.40:
        a += 0.013 * math.sin(math.pi * (z - 1.10) / 0.30) * max(0.0, math.cos(th)) ** 2
    return a, b


def _shirt_profile(z):
    rx = lerp_table([(row[0], row[1]) for row in SHIRT], z)
    ry = lerp_table([(row[0], row[2]) for row in SHIRT], z)
    return rx, ry


def _shirt_at_x(z, x):
    """Point on the shirt whose left-right coordinate is `x`."""
    rx, ry = _shirt_profile(z)
    ratio = clamp(x / rx, 0.0, 1.0)
    sin_t = ratio ** 1.2
    cos_t = math.sqrt(max(0.0, 1.0 - sin_t * sin_t))
    sin_t = math.sqrt(max(0.0, 1.0 - cos_t * cos_t))
    a, b = _shirt_section(z, ry, rx, math.asin(min(1.0, sin_t)))
    return Vector((b, -a, z))


def _sleeve_frame(theta, z):
    """Centre, radius and surface point of the left sleeve at height `z`."""
    zs = [row[2] for row in SLEEVE]
    index = len(zs) - 2
    for i in range(len(zs) - 1):
        if zs[i] <= z <= zs[i + 1]:
            index = i
            break
    z0, z1 = zs[index], zs[index + 1]
    u = 0.0 if z1 == z0 else (z - z0) / (z1 - z0)
    cx = SLEEVE[index][0] + (SLEEVE[index + 1][0] - SLEEVE[index][0]) * u
    cy = SLEEVE[index][1] + (SLEEVE[index + 1][1] - SLEEVE[index][1]) * u
    r = SLEEVE_R[index] + (SLEEVE_R[index + 1] - SLEEVE_R[index]) * u
    t = math.radians(theta)
    centre = Vector((cx, cy, z))
    point = centre + Vector((r * math.sin(t), -r * math.cos(t), 0.0))
    return centre, point


def _shirt(mesh, P):
    path = [Vector((0.0, 0.0, z)) for z, _, _ in SHIRT]

    def section(i, th):
        return _shirt_section(SHIRT[i][0], SHIRT[i][2], SHIRT[i][1], th)

    weights = _torso_weights()
    add_part(mesh, *loft(path, section, seg=28, cap_start=True,
                         color=lambda i, th: P["kitGreen"]), weights)

    # White side panel: a crescent from the armpit down to the hem.
    def span(i):
        u = clamp((1.310 - PANEL[i][0]) / (1.310 - 0.930), 0.0, 1.0)
        centre = 86.0 - 26.0 * u
        half = 11.0 + 20.0 * u
        return math.radians(centre - half), math.radians(centre + half)

    add_part(mesh, *loft([Vector((0.0, 0.0, z)) for z, _, _ in PANEL],
                         lambda i, th: _shirt_section(PANEL[i][0], PANEL[i][2], PANEL[i][1], th),
                         seg=10, theta0=lambda i: span(i)[0],
                         theta1=lambda i: span(i)[1],
                         push=0.002, color=lambda i, th: P["panelWhite"]), weights)
    _collar(mesh, P, weights)
    _sprout_logo(mesh, (0.072, -0.144, 1.286), 0.082, 0.070, P["trimWhite"], weights)


def _collar(mesh, P, weights):
    """White ribbed crew collar lying flat around the neck."""
    rings = [(1.462, 0.118, 0.098), (1.478, 0.096, 0.081), (1.492, 0.081, 0.070)]
    ribs = 40

    def section(i, th):
        rx, ry = rings[i][1], rings[i][2]
        rib = 1.0 + 0.008 * math.cos(ribs * th)
        return superellipse(th, ry * rib, rx * rib, 2.2)

    def color(i, th):
        return P["trimWhite"] if math.cos(ribs * th) > -0.15 else P["ribWhite"]

    add_part(mesh, *loft([Vector((0.0, 0.0, rings[i][0])) for i in range(3)],
                         section, seg=ribs * 2, color=color), weights)


# ------------------------------------------------------------------- sleeve ---

def _sleeve(mesh, P, side):
    path = [Vector((side * x, y, z)) for x, y, z in SLEEVE]
    section = lambda i, th: superellipse(th, SLEEVE_R[i], SLEEVE_R[i], 2.0)
    weights = _sleeve_weights(side)
    add_part(mesh, *loft(path, section, seg=20, cap_end=True,
                         color=lambda i, th: P["trimWhite"] if i < 2 else P["kitGreen"]),
             weights)
    if side < 0:
        return
    # The three stripes are printed on the sleeve and carried over the
    # shoulder, so they read as one continuous band from collar to cuff.
    for collar_theta, sleeve_theta in STRIPES:
        points, normals = [], []
        rx_top, _ = _shirt_profile(1.462)
        x_top = rx_top * (math.sin(math.radians(collar_theta)) ** 0.8333)
        centre, seam = _sleeve_frame(sleeve_theta, SEAM_Z)
        for i in range(4):
            u = i / 3.0
            z = 1.462 + (SEAM_Z - 1.462) * u
            x = x_top + (seam.x - x_top) * u
            point = _shirt_at_x(z, x)
            points.append(point)
            normals.append(Vector((point.x, point.y, 0.0)).normalized())
        for z in (1.390, 1.360, 1.320, 1.280, 1.240, 1.215):
            centre, point = _sleeve_frame(sleeve_theta, z)
            points.append(point)
            normals.append((point - centre).normalized())
        verts, faces = band(points, normals, STRIPE_WIDTH)
        add_part(mesh, verts, faces, P["trimWhite"], weights)


# --------------------------------------------------------------------- arm ---

def _arm(mesh, P, side):
    path = [Vector((side * x, y, z)) for x, y, z in ARM]
    add_part(mesh, *loft(path, lambda i, th: superellipse(th, ARM_R[i], ARM_R[i], 2.1),
                         seg=14, cap_end=True,
                         color=lambda i, th: P["furShade"] if math.sin(th) > 0.75 else P["fur"]),
             _arm_weights(side))


def _hand(mesh, P, side):
    s = "L" if side > 0 else "R"
    wrist = Vector((side * WRIST[0], WRIST[1], WRIST[2]))
    tip = Vector((side * HAND_TIP[0], HAND_TIP[1], HAND_TIP[2]))
    axis = (tip - wrist).normalized()
    weights = {"hand" + s: 1.0}
    fur = lambda d, p: P["fur"]
    add_part(mesh, *shell(wrist + axis * 0.046, (0.035, 0.043, 0.055), seg=12, rings=8,
                          color=fur), weights)
    add_part(mesh, *shell(wrist + axis * 0.100, (0.030, 0.038, 0.044), seg=10, rings=6,
                          color=fur), weights)
    thumb = wrist + axis * 0.038 + Vector((-side * 0.018, -0.038, 0.0))
    add_part(mesh, *shell(thumb, (0.015, 0.020, 0.034), seg=8, rings=5, color=fur), weights)


def _watch(mesh, P):
    """Dark green strap and a square black face on the left wrist."""
    weights = _arm_weights(1)
    path = [Vector((0.1965, -0.047, 0.958 + 0.036 * i / 3.0)) for i in range(4)]
    add_part(mesh, *loft(path, lambda i, th: superellipse(th, 0.0405, 0.0405, 2.1), seg=16,
                         color=lambda i, th: P["watchBand"]), weights)
    verts, faces = box((0.2345, -0.047, 0.978), (0.012, 0.042, 0.046))
    add_part(mesh, verts, faces, P["watchFace"], weights)
    verts, faces = box((0.2290, -0.047, 0.978), (0.010, 0.046, 0.050))
    add_part(mesh, verts, faces, P["watchBand"], weights)


# ------------------------------------------------------------------ shorts ---

def _shorts(mesh, P):
    hips = w_blend(2, [(0.79, {"hips": 0.6, "thighL": 0.2, "thighR": 0.2}),
                       (0.88, {"hips": 1.0})])
    path = [Vector((0.0, 0.0, z)) for z, _, _ in SHORTS_BLOCK]
    add_part(mesh, *loft(path, lambda i, th: superellipse(th, SHORTS_BLOCK[i][2],
                                                          SHORTS_BLOCK[i][1], 2.4),
                         seg=24, cap_start=True, cap_end=True,
                         color=lambda i, th: P["kitGreen"]), hips)
    for side in (1, -1):
        weights = _shorts_weights(side)
        path = [Vector((side * (0.098 - 0.004 * (i / 5.0)), 0.0, z))
                for i, (z, _) in enumerate(SHORTS_LEG)]
        radii = [r for _, r in SHORTS_LEG]
        section = lambda i, th: superellipse(th, radii[i], radii[i], 2.4)
        add_part(mesh, *loft(path, section, seg=20, cap_start=True,
                             color=lambda i, th: P["trimWhite"] if i < 2 else P["kitGreen"]),
                 weights)
        centre = 84.0 if side > 0 else 276.0
        for offset in (-5.0, 5.0):
            add_part(mesh, *loft(path[2:], section, seg=1,
                                 theta0=math.radians(centre + offset - 1.5),
                                 theta1=math.radians(centre + offset + 1.5), push=0.002,
                                 color=lambda i, th: P["trimWhite"]), weights)
    _sprout_logo(mesh, (0.122, -0.0985, 0.676), 0.064, 0.055, P["trimWhite"],
                 _shorts_weights(1), yaw=24.0)


# --------------------------------------------------------------------- leg ---

def _leg(mesh, P, side):
    path = [Vector((side * x, y, z)) for x, y, z in LEG]
    add_part(mesh, *loft(path, lambda i, th: superellipse(th, LEG_R[i], LEG_R[i], 2.1),
                         seg=14, cap_end=True,
                         color=lambda i, th: P["furShade"] if math.sin(th) > 0.75 else P["fur"]),
             _leg_weights(side))


# -------------------------------------------------------------------- shoe ---

def _shoe(mesh, P, side):
    s = "L" if side > 0 else "R"
    cx = side * ANKLE[0]
    weights = {"foot" + s: 1.0}
    # Sole: a rounded slab under the whole foot, green at the bottom.
    path = [Vector((cx, row[0], 0.0)) for row in SHOE]
    add_part(mesh, *loft(path, lambda i, th: superellipse(th, 0.020, SHOE[i][1] * 1.04, 3.0),
                         seg=16, cap_start=True, cap_end=True, ref=UP,
                         color=lambda i, th: P["soleGreen"] if math.cos(th) < -0.55 else P["sole"]),
             weights)
    # Midsole stripe.
    path = [Vector((cx, row[0], 0.014)) for row in SHOE]
    add_part(mesh, *loft(path, lambda i, th: superellipse(th, 0.011, SHOE[i][1] * 1.05, 3.0),
                         seg=16, cap_start=True, cap_end=True, ref=UP,
                         color=lambda i, th: P["trimWhite"]), weights)
    # Upper: white toe cap, green body, white saddle over the instep.
    path = [Vector((cx, row[0], 0.028 + row[2] * 0.5)) for row in SHOE]

    def upper(i, th):
        a, b = superellipse(th, SHOE[i][2], SHOE[i][1], 2.4)
        return a, b

    def upper_color(i, th):
        y = SHOE[i][0]
        s = math.sin(th)
        if y < -0.118:
            return P["shoeWhite"]
        if -0.118 < y < -0.026 and abs(s) < 0.45:
            return P["shoeWhite"]
        if abs(s) > 0.93:
            return P["shoeGreenDeep"]
        return P["shoeGreen"]

    add_part(mesh, *loft(path, upper, seg=18, cap_start=True, cap_end=True,
                         color=upper_color), weights)
    # Collar around the ankle.
    collar = [Vector((cx, 0.010, 0.092)), Vector((cx, 0.008, 0.118)),
              Vector((cx, 0.004, 0.142))]
    add_part(mesh, *loft(collar, lambda i, th: superellipse(th, 0.052, 0.048, 2.0), seg=16,
                         color=lambda i, th: P["shoeWhite"]), weights)
    # Tongue with the leaf logo.
    tongue = [Vector((cx, -0.034, 0.086)), Vector((cx, -0.046, 0.102)),
              Vector((cx, -0.058, 0.114))]
    add_part(mesh, *loft(tongue, lambda i, th: superellipse(th, 0.028, 0.024, 2.0), seg=12,
                         color=lambda i, th: P["shoeWhite"]), weights)
    _sprout_logo(mesh, (cx, -0.0565, 0.106), 0.032, 0.028, P["shoeGreenDeep"], weights)
    # Laces across the instep.
    for k in range(4):
        y = -0.050 - 0.026 * k
        pts = []
        for j in range(5):
            dx = -0.028 + 0.014 * j
            z = 0.092 + 0.016 * math.sin(math.pi * (j / 4.0)) - 0.011 * k
            pts.append(Vector((cx + dx, y, z)))
        verts, faces = ribbon(pts, 0.010, up=Vector((0.0, 0.0, -1.0)))
        add_part(mesh, verts, faces, P["lace"], weights)


# --------------------------------------------------------------------- fur ---

def _fur_tufts(mesh, P, weights, anchors, length, radius, root, tip, tilt=0.0):
    """Small cones of fur that break the silhouette."""
    for base, direction in anchors:
        d = Vector(direction).normalized()
        if tilt:
            d = (d + Vector(direction).normalized().cross(Vector((0.0, 0.0, 1.0))).normalized() * tilt).normalized()
        b = Vector(base) - d * length * 0.30
        t = Vector(base) + d * length
        verts, faces, colors = tuft(b, t, radius, seg=4, color=tip, base_color=root)
        add_part(mesh, verts, faces, colors, weights)


def _head_fur(mesh, P):
    head = {"head": 1.0}
    anchors = []
    for side in (1, -1):
        for yaw, pitch in ((46.0, 8.0), (56.0, -2.0), (66.0, -12.0),
                           (74.0, -22.0), (80.0, -32.0), (80.0, -43.0),
                           (72.0, -53.0), (58.0, -62.0), (42.0, -68.0),
                           (26.0, -71.0)):
            d = head_dir(side * yaw, pitch)
            anchors.append((head_point(d), d))
        for yaw, pitch in ((38.0, 22.0), (32.0, 36.0), (58.0, 28.0),
                           (92.0, 8.0), (98.0, -6.0)):
            d = head_dir(side * yaw, pitch)
            anchors.append((head_point(d), d))
    for yaw, pitch in ((146.0, 6.0), (162.0, -8.0), (150.0, -24.0),
                       (134.0, -36.0), (180.0, 18.0), (180.0, -12.0)):
        d = head_dir(yaw, pitch)
        anchors.append((head_point(d), d))
    _fur_tufts(mesh, P, head, anchors, 0.0105, 0.0030, P["fur"], P["furLight"])


def _ear_fur(mesh, P, side):
    name = "earL" if side > 0 else "earR"
    weights = w_blend(2, [(1.748, {"head": 1.0}), (1.790, {name: 0.6, "head": 0.4}),
                          (1.840, {name: 1.0})])
    anchors = []
    for i in range(4):
        u = i / 4.0
        base = Vector((side * (0.066 + 0.030 * u), 0.016 + 0.016 * u,
                       1.748 + 0.090 * u))
        anchors.append((base, Vector((side * 0.75, 0.30, 0.35)).normalized()))
    _fur_tufts(mesh, P, weights, anchors, 0.013, 0.0035, P["fur"], P["furLight"])


def _limb_fur(mesh, P, side, table, radii, weights, spots, length, radius):
    """Fur tufts along the outside of a limb."""
    anchors = []
    for z, theta in spots:
        cx = lerp_table([(row[2], row[0]) for row in table], z)
        cy = lerp_table([(row[2], row[1]) for row in table], z)
        r = lerp_table([(row[2], rad) for row, rad in zip(table, radii)], z)
        t = math.radians(theta)
        point = Vector((side * (cx + r * math.sin(t)), cy - r * math.cos(t), z))
        outward = (point - Vector((side * cx, cy, z))).normalized()
        anchors.append((point, outward))
    _fur_tufts(mesh, P, weights, anchors, length, radius, P["fur"], P["furLight"])


def _tail(mesh, P):
    weights = {"hips": 1.0}
    centre = Vector((0.0, 0.150, 0.812))
    add_part(mesh, *shell(centre, (0.056, 0.052, 0.050), seg=16, rings=10,
                          color=lambda d, p: P["furLight"]), weights)
    anchors = []
    for i in range(12):
        a = TAU * i / 12.0
        d = Vector((math.cos(a) * 0.9, math.sin(a) * 0.8, 0.35)).normalized()
        anchors.append((centre + d * 0.042, d))
    _fur_tufts(mesh, P, weights, anchors, 0.016, 0.0035, P["furLight"], P["furPale"])


# ------------------------------------------------------------------ props ---

def _cup(mesh, P):
    weights = {"cupR": 1.0}
    base = Vector((-0.186, -0.084, 0.836))
    radii = [0.028, 0.032, 0.035, 0.037, 0.038]
    path = [base + Vector((0.0, 0.0, 0.062 * i / 4.0)) for i in range(5)]
    add_part(mesh, *loft(path, lambda i, th: superellipse(th, radii[i], radii[i]), seg=12,
                         cap_start=True, cap_end=True, color=lambda i, th: P["cup"],
                         cap_color=P["tea"]), weights)


def _book(mesh, P):
    weights = {"bookL": 1.0}
    verts, faces = box((0.174, -0.078, 0.886), (0.115, 0.032, 0.160))
    add_part(mesh, verts, faces, P["book"], weights)
    verts, faces = box((0.174, -0.078, 0.886), (0.108, 0.036, 0.152))
    add_part(mesh, verts, faces, P["page"], weights)
    _sprout_logo(mesh, (0.174, -0.0975, 0.886), 0.048, 0.040, P["gold"], weights)


def build():
    mesh = Mesh()
    P = PALETTE
    _head(mesh, P)
    for side in (1, -1):
        _eye(mesh, P, side)
        _ear(mesh, P, side)
        _sleeve(mesh, P, side)
        _arm(mesh, P, side)
        _hand(mesh, P, side)
        _leg(mesh, P, side)
        _shoe(mesh, P, side)
    _neck(mesh, P)
    _shirt(mesh, P)
    _watch(mesh, P)
    _shorts(mesh, P)
    _tail(mesh, P)
    _cup(mesh, P)
    _book(mesh, P)
    _head_fur(mesh, P)
    for side in (1, -1):
        _ear_fur(mesh, P, side)
        _limb_fur(mesh, P, side, ARM, ARM_R, _arm_weights(side),
                  [(1.020, 100.0), (1.075, 84.0), (1.115, 74.0),
                   (0.985, 96.0), (1.045, 110.0)], 0.0095, 0.0030)
        _limb_fur(mesh, P, side, LEG, LEG_R, _leg_weights(side),
                  [(0.760, 96.0), (0.700, 80.0), (0.640, 70.0),
                   (0.380, 84.0), (0.320, 70.0), (0.250, 80.0)],
                  0.0095, 0.0030)
    meta = {"id": "huhu", "name": "呼呼", "nameEn": "Huhu", "height": 1.79,
            "alwaysProps": []}
    return mesh, BONES, PALETTE, meta
