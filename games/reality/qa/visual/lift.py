"""Offline lift call panel. X right, Y up, Z out from the wall, millimetres."""
from pathlib import Path
from sys import argv
import json
import build123d as cad


def ring(profile):
    section = cad.Face(cad.Wire.make_polygon([(r, 0, z) for r, z in profile]))
    return cad.Solid.revolve(section, 360, cad.Axis.Z)


# Shallow, rolled aluminium cover with a pierced, counterbored centre and
# separate dark insulator, turned bezel, lens and thumb-piece.
body = cad.Box(136, 308, 23)
body = cad.fillet(body.edges().filter_by(cad.Axis.Z), 14)
body = cad.chamfer(body.faces().sort_by(cad.Axis.Z)[-1].edges(), 4)
body = cad.Pos(0, 0, 11.5) * body - cad.Cylinder(34, 52)
ledge = ring([(0, 2), (34, 2), (34, 21), (31, 24), (31, 20), (0, 20)])
rim = ring([(28, 20), (31, 20), (31, 24), (29, 27), (28, 27)])
lens = ring([(24, 20), (28, 20), (28, 26), (24, 26)])
switch = ring([(0, 20), (22, 20), (22, 26), (20, 29), (0, 29)])
items = [('plate', body), ('seat', ledge), ('ring', rim), ('lamp', lens), ('button', switch)]
for i, (_, a) in enumerate(items):
    assert a.is_valid and a.volume > 0
    for _, b in items[:i]:
        assert (a & b).volume < 1e-5, (i, a.volume, b.volume)


def mesh(part):
    points, triangles = part.tessellate(.35, angular_tolerance=.76)
    positions, indices, faces = [], {}, []
    for v in points:
        p = tuple(round(t, 2) or 0 for t in v)
        if p not in indices:
            indices[p] = len(indices)
        positions.append(indices[p])
    for a, b, c in triangles:
        n = (points[b] - points[a]).cross(points[c] - points[a]).normalized()
        shade = round(0.71 + .32*n.Y + .22*n.Z - .14*n.X, 3)
        face = [positions[a], positions[b], positions[c], shade]
        assert len(set(face[:3])) == 3
        faces.append(face)
    return list(indices), faces


data = {name: mesh(part) for name, part in items}
print(cad.__version__, {k: len(v[1]) for k, v in data.items()})
source = '// Generated from qa/visual/lift.py. Local X right, Y up, Z out, mm.\n'
source += 'export const callPanel={\n'
for name, (points, faces) in data.items():
    source += ' '+name+': [\n'
    for component in (points, faces):
        rows = [json.dumps(component[i:i+6], separators=(',', ':'))[1:-1] for i in range(0, len(component), 6)]
        source += '  ['+',\n   '.join(rows)+'],\n'
    source += ' ],\n'
Path(argv[1]).write_text(source+'}\n', encoding='utf-8')
