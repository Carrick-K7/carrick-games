"""Offline sections for Yungu 3B. Millimetres, X right, Y up, Z to the doors."""
from base64 import b64encode
from pathlib import Path
from struct import pack
from sys import argv

import build123d as cad


def slab(w, d, y, h, radius, edge):
    body = cad.Box(w, h, d)
    body = cad.fillet(body.edges().filter_by(cad.Axis.Y), radius)
    if edge:
        for k in [0, -1]:
            ring = body.faces().sort_by(cad.Axis.Y)[k]
            body = cad.chamfer(ring.edges(), edge)
    return cad.Pos(0, y + h / 2, 0) * body


# All the reveals have a return, including the underside of the lip.
stack = [
    ("toe", 3440, 710, 109, 204, 5),
    ("foot", 3456, 726, 17, 212, 1.5),
    ("sill", 3616, 886, 42, 292, 4),
    ("body", 3600, 870, 716, 284, 5),
    ("shadow", 3570, 840, 18, 269, 0),
    ("light", 3578, 848, 12, 273, 0),
    ("lip", 3664, 926, 31, 312, 3),
    ("cap", 3680, 942, 78, 320, 6),
]


def encode(body):
    assert body.is_valid and body.volume > 0
    vertices, faces = body.tessellate(.28, angular_tolerance=.315)
    points = {}
    remap = []
    for v in vertices:
        p = tuple(round(q * 10) for q in v)
        remap.append(points.setdefault(p, len(points)))
    edges = set()
    indices = []
    for a, b, c in faces:
        ids = [remap[k] for k in (a, b, c)]
        assert len(set(ids)) == 3
        for i in range(3):
            assert (ids[i - 1], ids[i]) not in edges
            edges.add((ids[i - 1], ids[i]))
        indices.append(ids)
    assert all((b, a) in edges for a, b in edges)
    assert len(points) - len(edges) // 2 + len(faces) == 2
    data = pack("<HH", len(points), len(faces))
    data += b"".join(pack("<hhh", *p) for p in points)
    data += b"".join(pack("<HHH", *p) for p in indices)
    print(len(points), len(faces), round(body.volume))
    return b64encode(data).decode("ascii")


result = "// qa/visual/reception.py · build123d " + cad.__version__ + " · 0.1 mm, Y up, +Z to glass.\n"
result += "export const counter={\n"
height = 0
for name, width, depth, step, fillet, chamfer in stack:
    encoded = encode(slab(width, depth, height, step, fillet, chamfer))
    height += step
    lines = ["  '" + encoded[i:i + 112] + "'" for i in range(0, len(encoded), 112)]
    result += " " + name + ":\n" + "+\n".join(lines) + ",\n"
assert height == 1023
with Path(argv[1]).open("x", encoding="utf-8", newline="\n") as output:
    output.write(result + "}\n")
