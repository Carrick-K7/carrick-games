"""Offline geometry, rig and export helpers for the Villa resident characters.

Runs inside Blender's bundled Python (3.13). Coordinates are Blender space:
Z up, the character faces -Y, +X is the character's own left.

The three.js conversion used on export is R = Rx(-90 deg): (x, y, z) -> (x, z, -y).
"""
import math
import os
import struct

from mathutils import Matrix, Quaternion, Vector

try:
    import numpy as _np
except Exception:  # pragma: no cover - numpy ships with Blender
    _np = None

TAU = math.tau
AXIS_X = Vector((1.0, 0.0, 0.0))
AXIS_Y = Vector((0.0, 1.0, 0.0))
AXIS_Z = Vector((0.0, 0.0, 1.0))


def clamp(value, low, high):
    return low if value < low else (high if value > high else value)


def smoothstep(t):
    t = clamp(t, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


class Palette(object):
    """Ordered colour table; a vertex stores the index of its colour."""

    def __init__(self, entries):
        self.names = []
        self.colors = []
        self._index = {}
        for name, hex_color in entries:
            self._index[name] = len(self.names)
            self.names.append(name)
            self.colors.append(hex_color)

    def __getitem__(self, name):
        return self._index[name]


class Mesh(object):
    """Vertex/face accumulator with a per-vertex palette index and skin weights."""

    def __init__(self):
        self.verts = []
        self.faces = []
        self.colors = []
        self.weights = []

    def add(self, verts, faces, color, weights, matrix=None):
        base = len(self.verts)
        for v in verts:
            p = Vector(v)
            if matrix is not None:
                p = matrix @ p
            self.verts.append(p)
            self.colors.append(color)
            self.weights.append(weights(p) if callable(weights) else dict(weights))
        for f in faces:
            self.faces.append(tuple(base + i for i in f))
        return base

    def triangles(self):
        tris = []
        for f in self.faces:
            if len(f) == 3:
                tris.append(f)
            elif len(f) == 4:
                tris.append((f[0], f[1], f[2]))
                tris.append((f[0], f[2], f[3]))
            else:
                raise ValueError("unsupported face size %d" % len(f))
        return tris


def _frames(path):
    """Tangent plus parallel transported normal for every point of a path."""
    count = len(path)
    tangents = []
    for i in range(count):
        if i == 0:
            t = path[1] - path[0]
        elif i == count - 1:
            t = path[-1] - path[-2]
        else:
            t = path[i + 1] - path[i - 1]
        if t.length < 1e-9:
            t = Vector((0.0, 0.0, 1.0))
        tangents.append(t.normalized())
    ref = AXIS_Z if abs(tangents[0].z) < 0.9 else AXIS_X
    normal = (ref - tangents[0] * ref.dot(tangents[0])).normalized()
    normals = [normal]
    for i in range(1, count):
        a, b = tangents[i - 1], tangents[i]
        axis = a.cross(b)
        if axis.length < 1e-9:
            normals.append(normals[-1].copy())
        else:
            q = Quaternion(axis.normalized(), math.atan2(axis.length, a.dot(b)))
            normals.append((q @ normals[-1]).normalized())
    return tangents, normals


def sweep(path, radii, seg=16, power=2.0, theta0=0.0, theta1=TAU,
          cap_start=True, cap_end=True, twist=0.0):
    """Sweep a super-ellipse cross section along a path.

    radii holds one (rx, ry) pair per path point.  A full turn produces a
    closed tube, a partial turn an open strip (used for printed panels).
    """
    count = len(path)
    tangents, normals = _frames(path)
    closed = abs((theta1 - theta0) - TAU) < 1e-6
    per = seg if closed else seg + 1
    verts = []
    faces = []
    for i in range(count):
        t = tangents[i]
        nrm = normals[i]
        bino = t.cross(nrm)
        rx, ry = radii[i]
        turn = twist * (i / float(count - 1)) if count > 1 else 0.0
        for j in range(per):
            th = theta0 + (theta1 - theta0) * (j / float(seg)) + turn
            c, s = math.cos(th), math.sin(th)
            px = rx * math.copysign(abs(c) ** (2.0 / power), c)
            py = ry * math.copysign(abs(s) ** (2.0 / power), s)
            verts.append(path[i] + nrm * px + bino * py)
    for i in range(count - 1):
        for j in range(seg):
            a = i * per + j
            b = i * per + ((j + 1) % per)
            c = (i + 1) * per + ((j + 1) % per)
            d = (i + 1) * per + j
            faces.append((a, b, c, d))
    if closed:
        if cap_start:
            centre = len(verts)
            verts.append(path[0].copy())
            for j in range(seg):
                faces.append((centre, (j + 1) % seg, j))
        if cap_end:
            base = (count - 1) * per
            centre = len(verts)
            verts.append(path[-1].copy())
            for j in range(seg):
                faces.append((centre, base + j, base + (j + 1) % seg))
    return verts, faces


def ellipsoid(center, radii, seg=16, rings=8, power=2.0):
    """Closed super-ellipsoid built as a capped sweep along local Z."""
    center = Vector(center)
    rx, ry, rz = radii
    path = []
    rad = []
    for i in range(rings):
        t = -math.pi * 0.5 + math.pi * (i + 0.5) / rings
        path.append(center + Vector((0.0, 0.0, math.sin(t) * rz)))
        shrink = math.cos(t)
        rad.append((rx * shrink, ry * shrink))
    return sweep(path, rad, seg=seg, power=power, cap_start=True, cap_end=True)


def tube(start, end, r0, r1, seg=16, power=2.0, bulge=0.0, rings=4):
    """Straight tapered tube between two points."""
    start = Vector(start)
    end = Vector(end)
    path = []
    rad = []
    for i in range(rings):
        u = i / float(rings - 1)
        path.append(start.lerp(end, u))
        r = r0 + (r1 - r0) * u
        if bulge:
            r *= 1.0 + bulge * math.sin(math.pi * u)
        rad.append((r, r))
    return sweep(path, rad, seg=seg, power=power, cap_start=True, cap_end=True)


def box(center, size):
    """Axis aligned box with flat faces (each face owns its vertices)."""
    cx, cy, cz = center
    hx, hy, hz = size[0] * 0.5, size[1] * 0.5, size[2] * 0.5
    corners = [
        (-hx, -hy, -hz), (hx, -hy, -hz), (hx, hy, -hz), (-hx, hy, -hz),
        (-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz),
    ]
    quads = [
        (0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4),
        (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7),
    ]
    verts = []
    faces = []
    for q in quads:
        base = len(verts)
        for idx in q:
            verts.append(Vector((corners[idx][0] + cx,
                                 corners[idx][1] + cy,
                                 corners[idx][2] + cz)))
        faces.append((base, base + 1, base + 2, base + 3))
    return verts, faces


def ribbon(points, width, up=AXIS_Y):
    """Flat quad strip through a list of points (used for trim and emblems)."""
    pts = [Vector(p) for p in points]
    verts = []
    faces = []
    side = Vector(up).normalized()
    for i, p in enumerate(pts):
        if i == 0:
            tangent = (pts[1] - pts[0])
        elif i == len(pts) - 1:
            tangent = (pts[-1] - pts[-2])
        else:
            tangent = (pts[i + 1] - pts[i - 1])
        tangent.normalize()
        lateral = tangent.cross(side)
        if lateral.length < 1e-6:
            lateral = tangent.cross(AXIS_X)
        lateral.normalize()
        verts.append(p - lateral * width * 0.5)
        verts.append(p + lateral * width * 0.5)
    for i in range(len(pts) - 1):
        a = i * 2
        faces.append((a, a + 2, a + 3, a + 1))
    return verts, faces


def leaf_emblem(center, height, width, forward=-1.0):
    """Small stylised leaf logo: two lobes plus a stem."""
    cx, cy, cz = center
    verts = []
    faces = []
    steps = 6
    for i in range(steps + 1):
        u = i / float(steps)
        z = cz + height * (u - 0.5)
        w = width * math.sin(math.pi * u) * 0.5
        bend = forward * 0.012 * math.sin(math.pi * u)
        verts.append(Vector((cx - w, cy + bend, z)))
        verts.append(Vector((cx + w, cy + bend, z)))
    for i in range(steps):
        a = i * 2
        faces.append((a, a + 2, a + 3, a + 1))
    base = len(verts)
    for i in range(steps + 1):
        u = i / float(steps)
        z = cz + height * (u - 0.5)
        bend = forward * 0.0135 * math.sin(math.pi * u)
        verts.append(Vector((cx, cy + bend, z)))
    for i in range(steps):
        a = base + i
        b = base + i + 1
        faces.append((i * 2, b, a))
        faces.append((i * 2 + 1, a, b))
    return verts, faces


def vertex_normals(verts, tris):
    """Area weighted smooth vertex normals."""
    acc = [Vector((0.0, 0.0, 0.0)) for _ in verts]
    for tri in tris:
        a = verts[tri[0]]
        b = verts[tri[1]]
        c = verts[tri[2]]
        n = (b - a).cross(c - a)
        acc[tri[0]] += n
        acc[tri[1]] += n
        acc[tri[2]] += n
    out = []
    for i, n in enumerate(acc):
        if n.length < 1e-12:
            out.append(Vector((0.0, 0.0, 1.0)))
        else:
            out.append(n.normalized())
    return out


def normalize_weights(weight_dict):
    total = float(sum(weight_dict.values()))
    if total <= 0.0:
        return {}
    out = {}
    for name, value in weight_dict.items():
        if value > 0.0:
            out[name] = value / total
    return out


def w_const(**weights):
    return dict(weights)


def w_blend(axis, stops):
    """Blend weight dictionaries along one axis.

    stops is a list of (coordinate, weight dict) sorted by coordinate.
    """
    def fn(point):
        t = point[axis]
        if t <= stops[0][0]:
            return dict(stops[0][1])
        if t >= stops[-1][0]:
            return dict(stops[-1][1])
        for i in range(len(stops) - 1):
            t0, w0 = stops[i]
            t1, w1 = stops[i + 1]
            if t0 <= t <= t1:
                u = 0.0 if t1 == t0 else (t - t0) / (t1 - t0)
                u = smoothstep(u)
                names = set(w0) | set(w1)
                return dict((n, w0.get(n, 0.0) * (1.0 - u) + w1.get(n, 0.0) * u)
                            for n in names)
        return dict(stops[-1][1])
    return fn


def w_axis(axis, low, high, low_bone, high_bone, extra=None):
    """Two bone blend along an axis, optionally mixed with a constant map."""
    def fn(point):
        t = point[axis]
        u = 0.0 if high == low else (t - low) / (high - low)
        u = smoothstep(u)
        out = {low_bone: 1.0 - u, high_bone: u}
        if extra:
            for k, v in extra.items():
                out[k] = out.get(k, 0.0) + v
        return out
    return fn


# ---------------------------------------------------------------- three.js ---

BLENDER_TO_THREE = Matrix.Rotation(math.radians(-90.0), 4, 'X')


def to_three_vector(v):
    return Vector((v.x, v.z, -v.y))


def to_three_quaternion(q):
    rot = BLENDER_TO_THREE.to_quaternion()
    return rot @ q @ rot.conjugated()


def to_three_matrix(m):
    return BLENDER_TO_THREE @ m @ BLENDER_TO_THREE.conjugated()


# ------------------------------------------------------------ quantisation ---

POSITION_SCALE = 8000
NORMAL_SCALE = 127
QUATERNION_SCALE = 32767


def _normal_lattice():
    """Int8 triples whose decoded length is within 1e-3 of one."""
    target = NORMAL_SCALE * NORMAL_SCALE
    rows = []
    for a in range(-NORMAL_SCALE, NORMAL_SCALE + 1):
        aa = a * a
        for b in range(-NORMAL_SCALE, NORMAL_SCALE + 1):
            rest = target - aa - b * b
            if rest < 0:
                continue
            c = int(round(math.sqrt(rest)))
            for cc in (c - 1, c, c + 1):
                if -NORMAL_SCALE <= cc <= NORMAL_SCALE:
                    total = aa + b * b + cc * cc
                    if abs(math.sqrt(total) - NORMAL_SCALE) <= 0.06:
                        rows.append((a, b, cc))
    return rows


_LATTICE = None


def quantize_normals(normals):
    """Snap unit normals to the int8 lattice, keeping the decoded length unit.

    The plain round(v * 127) grid can decode to a length up to 1.2e-2 away
    from one; this picks, for every normal, the closest lattice point that is
    still unit length to within 1e-3.
    """
    global _LATTICE
    if _np is None:
        raise RuntimeError("numpy is required to quantize normals")
    if _LATTICE is None:
        _LATTICE = _np.array(_normal_lattice(), dtype=_np.float64)
    lattice = _LATTICE
    out = []
    chunk = 128
    for start in range(0, len(normals), chunk):
        block = normals[start:start + chunk]
        arr = _np.array([[n.x, n.y, n.z] for n in block], dtype=_np.float64)
        dots = arr @ lattice.T
        best = _np.argmax(dots, axis=1)
        for index in best:
            triple = lattice[index]
            out.append((int(round(triple[0])), int(round(triple[1])),
                        int(round(triple[2]))))
    return out


def quantize_weights(weights, bone_index, limit=4):
    """Round skin weights to bytes that sum to exactly 255."""
    items = [(bone_index[name], w) for name, w in weights.items()
             if name in bone_index and w > 0.0]
    if not items:
        return (0, 0, 0, 0), (255, 0, 0, 0)
    items.sort(key=lambda item: (-item[1], item[0]))
    items = items[:limit]
    total = sum(w for _, w in items)
    scaled = [int(round(255.0 * w / total)) for _, w in items]
    drift = 255 - sum(scaled)
    if drift:
        target = max(range(len(items)), key=lambda i: (scaled[i], -items[i][0]))
        scaled[target] += drift
    joints = [j for j, _ in items]
    values = scaled
    while len(joints) < 4:
        joints.append(joints[-1] if joints else 0)
        values.append(0)
    return tuple(joints), tuple(values)


# ------------------------------------------------------------------ binary ---

def pack_mesh(verts, normals, colors, weights, bone_index):
    """18 bytes per vertex: int16 xyz, int8 normal, uint8 palette, joints, weights."""
    out = bytearray()
    three_normals = [to_three_vector(n).normalized() for n in normals]
    snapped = quantize_normals(three_normals)
    for i, v in enumerate(verts):
        p = to_three_vector(v)
        out += struct.pack('<hhh', _clamp_i16(p.x * POSITION_SCALE),
                            _clamp_i16(p.y * POSITION_SCALE),
                            _clamp_i16(p.z * POSITION_SCALE))
        out += struct.pack('<bbb', snapped[i][0], snapped[i][1], snapped[i][2])
        out += struct.pack('<B', colors[i] & 0xFF)
        joints, values = quantize_weights(weights[i], bone_index)
        out += struct.pack('<BBBB', joints[0], joints[1], joints[2], joints[3])
        out += struct.pack('<BBBB', values[0], values[1], values[2], values[3])
    return bytes(out)


def pack_indices(tris):
    out = bytearray()
    for tri in tris:
        for idx in tri:
            out += struct.pack('<H', idx)
    return bytes(out)


def pack_clip(frames, bone_count, position_bones):
    """Per frame: int16 quaternions for every bone, then int16 positions."""
    out = bytearray()
    for frame in frames:
        for i in range(bone_count):
            q = frame['quats'][i]
            out += struct.pack('<hhhh', _clamp_i16(q.x * QUATERNION_SCALE),
                               _clamp_i16(q.y * QUATERNION_SCALE),
                               _clamp_i16(q.z * QUATERNION_SCALE),
                               _clamp_i16(q.w * QUATERNION_SCALE))
        for index in position_bones:
            p = frame['positions'][index]
            out += struct.pack('<hhh', _clamp_i16(p.x * POSITION_SCALE),
                               _clamp_i16(p.y * POSITION_SCALE),
                               _clamp_i16(p.z * POSITION_SCALE))
    return bytes(out)


def _clamp_i16(value):
    v = int(round(value))
    if v > 32767:
        return 32767
    if v < -32768:
        return -32768
    return v


def sphere_cap(center, radius, axis, half_angle, seg=16, rings=6):
    """Cap of a sphere around an axis, used for eyelids and iris discs."""
    c = Vector(center)
    a = Vector(axis).normalized()
    ref = AXIS_Z if abs(a.z) < 0.9 else AXIS_X
    u = (ref - a * ref.dot(a)).normalized()
    v = a.cross(u)
    verts = []
    faces = []
    for i in range(rings):
        t = half_angle * (i + 0.5) / rings
        rr = radius * math.sin(t)
        zz = radius * math.cos(t)
        for j in range(seg):
            th = TAU * j / seg
            verts.append(c + a * zz + (u * math.cos(th) + v * math.sin(th)) * rr)
    for i in range(rings - 1):
        for j in range(seg):
            a0 = i * seg + j
            b0 = i * seg + (j + 1) % seg
            c0 = (i + 1) * seg + (j + 1) % seg
            d0 = (i + 1) * seg + j
            faces.append((a0, d0, c0, b0))
    return verts, faces


def _clamp_i8(value):
    v = int(round(value))
    if v > 127:
        return 127
    if v < -127:
        return -127
    return v