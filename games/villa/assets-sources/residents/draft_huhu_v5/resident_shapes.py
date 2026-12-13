"""Shared shape builders for the two Villa resident characters.

Plain geometry only: displaced shells, lofts along a path and thin offset bands
for printed trim.  Every vertex carries a palette index, so two neighbouring
indices render as a gradient, while two rings a fraction of a millimetre apart
render as a crisp edge.
"""
import math

from mathutils import Vector

from resident_lib import AXIS_X, TAU

FRONT = Vector((0.0, -1.0, 0.0))
UP = Vector((0.0, 0.0, 1.0))


def add_part(mesh, verts, faces, colors, weights, matrix=None):
    """Mesh.add with one palette index per vertex, or one index for the part."""
    base = mesh.add(verts, faces, 0, weights, matrix)
    if isinstance(colors, int):
        for index in range(len(verts)):
            mesh.colors[base + index] = colors
    else:
        for index, value in enumerate(colors):
            mesh.colors[base + index] = value
    return base


def frames(path, ref=FRONT):
    """Tangent plus a normal that follows `ref` as closely as the path allows."""
    count = len(path)
    tangents = []
    for i in range(count):
        if i == 0:
            t = path[1] - path[0]
        elif i == count - 1:
            t = path[-1] - path[-2]
        else:
            t = path[i + 1] - path[i - 1]
        tangents.append(t.normalized() if t.length > 1e-9 else UP.copy())
    normals = []
    for t in tangents:
        n = ref - t * ref.dot(t)
        if n.length < 1e-6:
            n = AXIS_X - t * AXIS_X.dot(t)
        normals.append(n.normalized())
    return tangents, normals


def superellipse(th, a, b, power=2.0):
    """Cross section offset: `a` along the frame normal, `b` along its binormal."""
    c, s = math.cos(th), math.sin(th)
    return (a * math.copysign(abs(c) ** (2.0 / power), c),
            b * math.copysign(abs(s) ** (2.0 / power), s))


def loft(path, section, seg=16, theta0=0.0, theta1=TAU, cap_start=False,
         cap_end=False, ref=FRONT, scale=1.0, push=0.0, color=None,
         cap_color=None):
    """Loft a cross section along a path.

    `section(i, th)` returns the (normal, binormal) offset at path point `i` and
    angle `th`; `th` is 0 towards `ref`.  `theta0`/`theta1` may be callables of
    `i`, which turns the loft into an open strip that follows a curved band.
    `push` moves the surface outwards along its own radial direction, which is
    how printed trim sits just proud of the cloth it is printed on.
    """
    pts = [Vector(p) for p in path]
    tangents, normals = frames(pts, ref)
    moving = callable(theta0) or callable(theta1)
    closed = (not moving) and abs((theta1 - theta0) - TAU) < 1e-6
    per = seg if closed else seg + 1
    verts, faces, colors = [], [], []
    for i, p in enumerate(pts):
        n = normals[i]
        b = tangents[i].cross(n)
        a0 = theta0(i) if callable(theta0) else theta0
        a1 = theta1(i) if callable(theta1) else theta1
        for j in range(per):
            th = a0 + (a1 - a0) * (j / float(seg))
            x, y = section(i, th)
            radial = n * x + b * y
            if push and radial.length > 1e-9:
                radial = radial + radial.normalized() * push
            verts.append(p + radial * scale)
            colors.append(color(i, th) if color else 0)
    for i in range(len(pts) - 1):
        for j in range(seg):
            a = i * per + j
            b2 = i * per + ((j + 1) % per)
            c = (i + 1) * per + ((j + 1) % per)
            d = (i + 1) * per + j
            faces.append((a, b2, c, d))
    if closed:
        if cap_start:
            centre = len(verts)
            verts.append(pts[0].copy())
            colors.append(colors[0] if cap_color is None else cap_color)
            for j in range(seg):
                faces.append((centre, (j + 1) % seg, j))
        if cap_end:
            base = (len(pts) - 1) * per
            centre = len(verts)
            verts.append(pts[-1].copy())
            colors.append(colors[base] if cap_color is None else cap_color)
            for j in range(seg):
                faces.append((centre, base + j, base + (j + 1) % seg))
    return verts, faces, colors


def shell(center, radii, seg=28, rings=18, bump=(), color=None, tweak=None):
    """Displaced ellipsoid; `bump` is a list of (direction, sigma_deg, amount).

    Angle 0 points to the front (-Y), 90 degrees to the character's left (+X).
    """
    c = Vector(center)
    rx, ry, rz = radii
    bumps = [(Vector(d).normalized(), math.radians(s), a) for d, s, a in bump]

    def point(d):
        r = 1.0 / math.sqrt((d.x / rx) ** 2 + (d.y / ry) ** 2 + (d.z / rz) ** 2)
        for bd, sigma, amount in bumps:
            dot = max(-1.0, min(1.0, d.dot(bd)))
            r += amount * math.exp(-(math.acos(dot) / sigma) ** 2)
        p = c + d * r
        return tweak(d, p) if tweak is not None else p

    def paint(d, p):
        return color(d, p) if color else 0

    down = Vector((0.0, 0.0, -1.0))
    up = Vector((0.0, 0.0, 1.0))
    verts = [point(down)]
    colors = [paint(down, verts[0])]
    for i in range(1, rings):
        phi = -math.pi * 0.5 + math.pi * i / rings
        cp, sp = math.cos(phi), math.sin(phi)
        for j in range(seg):
            th = TAU * j / seg
            d = Vector((cp * math.sin(th), -cp * math.cos(th), sp))
            p = point(d)
            verts.append(p)
            colors.append(paint(d, p))
    top = point(up)
    verts.append(top)
    colors.append(paint(up, top))
    faces = []
    for j in range(seg):
        faces.append((0, 1 + (j + 1) % seg, 1 + j))
    for i in range(rings - 2):
        b0 = 1 + i * seg
        b1 = b0 + seg
        for j in range(seg):
            faces.append((b0 + j, b0 + (j + 1) % seg, b1 + (j + 1) % seg, b1 + j))
    last = len(verts) - 1
    base = 1 + (rings - 2) * seg
    for j in range(seg):
        faces.append((last, base + j, base + (j + 1) % seg))
    return verts, faces, colors


def cap_rings(center, axis, radius, spec, seg=16, up=UP, aspect=(1.0, 1.0)):
    """Concentric spherical cap; `spec` is [(polar_degrees, palette_index), ...].

    Two entries a fraction of a degree apart give a hard colour edge, which is
    how an iris and a pupil stay round instead of bleeding into each other.
    `aspect` scales the cap along its up axis and across it.
    """
    c = Vector(center)
    a = Vector(axis).normalized()
    ref = up if abs(a.dot(up)) < 0.9 else AXIS_X
    u = (ref - a * ref.dot(a)).normalized()
    v = a.cross(u)
    verts = [c + a * radius]
    colors = [spec[0][1]]
    rings = []
    for deg, col in spec:
        if deg <= 0.0:
            continue
        t = math.radians(deg)
        rr, zz = radius * math.sin(t), radius * math.cos(t)
        rings.append(len(verts))
        for j in range(seg):
            th = TAU * j / seg
            verts.append(c + a * zz + u * (math.cos(th) * rr * aspect[0])
                         + v * (math.sin(th) * rr * aspect[1]))
            colors.append(col)
    faces = []
    for j in range(seg):
        faces.append((0, rings[0] + j, rings[0] + (j + 1) % seg))
    for k in range(len(rings) - 1):
        b0 = rings[k]
        b1 = rings[k + 1]
        for j in range(seg):
            faces.append((b0 + j, b1 + j, b1 + (j + 1) % seg, b0 + (j + 1) % seg))
    return verts, faces, colors


def torus(center, radii, tube, seg_major=24, seg_minor=8, color=0, squash=1.0):
    """Ring around the vertical axis; `radii` is the (x, y) radius of the ring."""
    c = Vector(center)
    verts, faces, colors = [], [], []
    for i in range(seg_major):
        a = TAU * i / seg_major
        radial = Vector((math.cos(a) * radii[0], math.sin(a) * radii[1], 0.0))
        out = radial.normalized() if radial.length > 1e-9 else Vector((1.0, 0.0, 0.0))
        for j in range(seg_minor):
            b = TAU * j / seg_minor
            verts.append(c + radial + out * (math.cos(b) * tube)
                         + Vector((0.0, 0.0, math.sin(b) * tube * squash)))
            colors.append(color)
    for i in range(seg_major):
        for j in range(seg_minor):
            a0 = i * seg_minor + j
            a1 = i * seg_minor + ((j + 1) % seg_minor)
            b0 = ((i + 1) % seg_major) * seg_minor + j
            b1 = ((i + 1) % seg_major) * seg_minor + ((j + 1) % seg_minor)
            faces.append((a0, b0, b1, a1))
    return verts, faces, colors


def tuft(base, tip, radius, seg=6, color=0, base_color=None):
    """Small cone, used for fur tufts that break the silhouette."""
    b = Vector(base)
    t = Vector(tip)
    axis = (t - b).normalized()
    ref = UP if abs(axis.z) < 0.9 else AXIS_X
    u = (ref - axis * ref.dot(axis)).normalized()
    v = axis.cross(u)
    verts = [b + (u * math.cos(TAU * j / seg) + v * math.sin(TAU * j / seg)) * radius
             for j in range(seg)]
    verts.append(t)
    faces = [(j, (j + 1) % seg, seg) for j in range(seg)]
    colors = [color if base_color is None else base_color] * seg + [color]
    return verts, faces, colors
