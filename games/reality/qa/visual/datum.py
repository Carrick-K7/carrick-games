"""One metre reference. CAD millimetres, X right, Y forward, Z up."""
import json
from pathlib import Path
from sys import argv
import build123d as cad

# Asymmetric registration features prevent an axis swap or reflection from
# passing a test that checks only the longest side of a bounding box.
bar = cad.Box(1000, 180, 44, align=(cad.Align.CENTER, cad.Align.CENTER, cad.Align.MIN))
bar = cad.fillet(bar.edges().filter_by(cad.Axis.Z), 14)
bar = cad.chamfer(bar.faces().sort_by(cad.Axis.Z)[-1].edges(), 3)
for x in (-414, -338):
    bar -= cad.Pos(x, -35, 20) * cad.Cylinder(13, 80)
forward = cad.Pos(80, 62, 70) * cad.Box(93, 38, 52)
right = cad.Pos(410, -55, 90) * cad.Cylinder(24, 92)
up = cad.Pos(-197, -23, 233) * cad.Box(28, 27, 378)
parts = dict(bar=bar, forward=forward, right=right, up=up)
out = Path(argv[1])
data = {}
for label, part in parts.items():
    assert part.is_valid and part.volume > 0
    vertices, indices = part.tessellate(.05, angular_tolerance=.24)
    corners = [[round(v, 6) for v in point] for point in vertices]
    data[label] = dict(vertices=corners, triangles=indices, volume=round(part.volume, 5))
with (out / "datum-cad.json").open("x", encoding="utf-8") as file:
    json.dump(dict(unit="mm", version=cad.__version__, parts=data), file, separators=(",", ":"))
print(cad.__version__, {k: len(r["triangles"]) for k, r in data.items()})
