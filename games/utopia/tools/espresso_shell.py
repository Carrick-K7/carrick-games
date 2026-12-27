"""Generate the pilot espresso casting with build123d 0.15.0, offline only.

Dimensions in mm. The front is -Y in CAD and +Z in Kit. Kit's instance
scales a unit box to (0.777, 0.176, 0.488) using 2000 mm per city unit.
"""
import json
from math import sqrt
from pathlib import Path

from build123d import Axis, Box, Plane, Pos, RectangleRounded, SlotOverall, fillet, loft

WIDTH, DEPTH, HEIGHT = 1554, 976, 352


def casting():
    body = Box(WIDTH, DEPTH, HEIGHT)
    body = fillet(body.edges().filter_by(Axis.Z), 97)
    body = fillet(body.faces().sort_by(Axis.Z)[0].edges(), 30)
    body = fillet(body.faces().sort_by(Axis.Z)[-1].edges(), 48)

    # Rear pocket for the hand that reaches between the two group heads.
    relief = Box(214, 382, 96)
    relief = fillet(relief.edges().filter_by(Axis.Z), 38)
    body -= Pos(91, 386, -182) * relief

    # Pressed front returns. The two dials and status lights sit on the
    # original mounting plane, so retain that surface inside the reveal.
    def plate(y, w, h, r):
        return Pos(110, y, -13) * (Plane.XZ * RectangleRounded(w, h, r))

    outside = loft([plate(-494, 868, 262, 125), plate(-459, 824, 218, 103)])
    inside = loft([plate(-494, 793, 202, 95), plate(-458, 814, 212, 100)])
    body -= outside - inside

    # Three flared ventilation slots beside the instrument panel.
    for z, width in [(61, 278), (-7, 240), (-75, 202)]:
        outer = Pos(-476, -492, z) * (Plane.XZ * SlotOverall(width, 43))
        inner = Pos(-476, -430, z) * (Plane.XZ * SlotOverall(width - 32, 14))
        body -= loft([outer, inner])
    assert body.is_valid and len(body.solids()) == 1
    return body


def export():
    points, faces, normals, _ = casting().tessellate_with_uvs(0.1, 0.64, atlas_packing=False)
    # Weld only identical position/normal pairs. Preserve creases at the vents.
    unique = {}
    indices = []
    for face in faces:
        tri = []
        for i in face:
            x, y, z = points[i]
            xyz = tuple(round(v, 6) for v in (x / WIDTH, z / HEIGHT, -y / DEPTH))
            nx, ny, nz = normals[i]
            # Compensate for the nonuniform instance scale in the vertex shader.
            normal = nx * WIDTH, nz * HEIGHT, -ny * DEPTH
            length = sqrt(sum(v * v for v in normal))
            key = xyz + tuple(round(v * 32767 / length) for v in normal)
            tri.append(unique.setdefault(key, len(unique)))
        if len(set(tri)) == 3:
            indices.extend(tri)

    data = dict(position=[v for p in unique for v in p[:3]],
                normal=[v for p in unique for v in p[3:]], index=indices)
    dest = Path(__file__).resolve().parents[1] / "src" / "espressoShell.json"
    dest.write_text(json.dumps(data, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{dest.name}: {len(unique)} vertices, {len(indices)//3} triangles")


if __name__ == "__main__":
    export()
