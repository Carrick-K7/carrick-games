"""Generate the pilot espresso casting with build123d 0.15.0, offline only.

Dimensions in mm. The front is -Y in CAD and +Z in Kit. Kit's instance
scales a unit box to (0.777, 0.176, 0.488) using 2000 mm per city unit.
"""
from cad_mesh import write_part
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


if __name__ == "__main__":
    write_part("espressoShell", casting())
