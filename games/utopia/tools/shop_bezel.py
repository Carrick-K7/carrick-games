"""Build the double-sided shop sign frame with build123d 0.15, offline.

Dimensions in mm. CAD +X points along the bracket, +Y up, +Z faces
the viewer. A city unit is 2000 mm. Enamel and motifs share Kit assets.
"""
import json
from pathlib import Path

from build123d import Axis, Box, Cylinder, GeomType, Pos, fillet


def frame():
    bezel = Cylinder(612, 158) - Cylinder(550, 240)
    bezel = fillet(bezel.edges().filter_by(GeomType.CIRCLE), 16)
    # Two integral, drilled eyes for the hanger pins.
    for s in [-1, 1]:
        tab = Box(106, 152, 74)
        tab = fillet(tab.faces().sort_by(Axis.Y)[-1].edges().filter_by(Axis.Z), 26)
        bezel += Pos(s * 236, 608, 0) * tab
        bezel -= Pos(s * 236, 631, 0) * Cylinder(21, 114)
    assert bezel.is_valid and len(bezel.solids()) == 1
    return bezel


def export():
    pts, triangles, normals, _ = frame().tessellate_with_uvs(2, 0.56, atlas_packing=False)
    vertices, indices = {}, []
    for triangle in triangles:
        face = []
        for i in triangle:
            x, y, z = pts[i]
            nx, ny, nz = normals[i]
            # Store in 1/10 mm and signed normalized 16-bit normals.
            key = tuple(round(v * 10) for v in (-z, y, x)) + tuple(
                round(v * 32767) for v in (-nz, ny, nx))
            face.append(vertices.setdefault(key, len(vertices)))
        if len(set(face)) == 3:
            indices.extend(face)

    data = dict(position=[v for p in vertices for v in p[:3]],
                normal=[v for p in vertices for v in p[3:]], index=indices)
    dest = Path(__file__).resolve().parents[1] / "src" / "shopBezel.json"
    dest.write_text(json.dumps(data, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{dest.name}: {len(vertices)} vertices, {len(indices)//3} triangles")


if __name__ == "__main__":
    export()
