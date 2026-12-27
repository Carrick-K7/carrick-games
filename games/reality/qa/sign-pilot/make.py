"""27111 mast-head prototype. Offline only. Millimetres in the shelter's XYZ axes."""
import json
import sys
from pathlib import Path

import build123d as cad

# Local origin at the centre of the rectangular housing. X faces along the
# service, Y up, Z to the road. The existing printed surfaces sit at X = ±55.
parts = []
positions = []
indices = {}


def add(name, solid, colour):
    assert solid.is_valid and solid.volume > 0
    vertices, triangles = solid.tessellate(0.4, angular_tolerance=0.86)
    ids = []
    for v in vertices:
        p = tuple(round(t, 2) for t in v)
        x, y, z = p
        if y < -474:
            assert y >= -630 and x*x + z*z <= 66.01**2
        else:
            assert abs(x) <= 51 and abs(y) <= 474 and abs(z) <= 624
        if p not in indices:
            indices[p] = len(positions)
            positions.append(p)
        ids.append(indices[p])
    faces = []
    for a, b, c in triangles:
        # Match the baked flat shading of the existing geo.box and geo.pole.
        n = (vertices[b]-vertices[a]).cross(vertices[c]-vertices[a]).normalized()
        shade = round(0.85 + 0.18*n.Y + 0.10*n.Z - 0.05*n.X, 3)
        assert len({ids[a], ids[b], ids[c]}) == 3
        faces.append([ids[a], ids[c], ids[b], shade])
    parts.append(dict(name=name, colour=colour, faces=faces))


def rounded(depth, height, width, radius):
    block = cad.Box(depth, height, width)
    return cad.fillet(block.edges().filter_by(cad.Axis.X), radius)


# Continuous dark weather seal visible in the central groove between the
# two rolled lips. Both metal frames have a real opening and chamfered rim.
add('seal', rounded(14, 938, 1238, 35), 0x183435)
rim = rounded(44, 948, 1248, 40)
rim = cad.chamfer(rim.faces().filter_by(cad.Axis.X).edges(), 7)
rim = rim - rounded(50, 902, 1202, 17)
for side in (-1, 1):
    add('bezel ' + str(side), cad.Pos(side*29, 0, 0) * rim, 0x8DA5A6)

# Replace just the upper 230 mm of the pole, which used to protrude into
# the printed face. A recessed collar and a slim tenon stay inside it.
def ferrule(name, lo, hi, radius, colour):
    part = cad.Cylinder(radius, hi-lo, rotation=(-90, 0, 0))
    part = cad.chamfer(part.edges().filter_by(cad.GeomType.CIRCLE), 3)
    add(name, cad.Pos(0, (hi+lo)/2, 0)*part, colour)


ferrule('socket', -630, -502, 63, 0x25494B)
ferrule('neck', -502, -474, 48, 0xA8B6B6)
out = dict(version=cad.__version__, positions=positions, parts=parts)
Path(sys.argv[1]).write_text(json.dumps(out, separators=(',', ':')) + '\n')
print(cad.__version__, len(positions), 'vertices', sum(len(p['faces']) for p in parts), 'triangles')
