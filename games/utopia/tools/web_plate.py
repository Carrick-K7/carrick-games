"""Flanged end plate on the exterior diagrid. Rear datum at local Z=0."""
from build123d import Axis, Box, Cylinder, Pos, fillet
from cad_mesh import write_part


def node():
    plate = Box(680, 920, 104)
    plate = fillet(plate.edges().filter_by(Axis.Z), 99)
    plate = fillet(plate.edges().filter_by(Axis.Z, reverse=True), 12)
    # Seat an inserted centre bearing with a broad, gently rolled shoulder.
    plate -= Cylinder(139, 240)
    plate -= Pos(Z=48)*Cylinder(186, 68)
    rim = [e for e in plate.edges() if 1167 < e.length < 1170 and e.center().Z > 51]
    assert len(rim) == 1
    plate = fillet(rim, 9)
    for x in (-222, 222):
        for y in (-333, 333):
            plate -= Pos(x, y)*Cylinder(34, 222)
            plate -= Pos(x, y, 38)*Cylinder(60, 64)
    assert plate.is_valid and len(plate.solids()) == 1
    return Pos(Z=52)*plate


if __name__ == '__main__':
    for name in ('webPlate', 'webPlateFar'):
        write_part(name, node())
