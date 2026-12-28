"""Turn the recessed, drilled front-door key plate in mm, +Z out of leaf."""
from build123d import Box, Cylinder, Pos, Axis, fillet, chamfer
from cad_mesh import write_part


def key_plate():
    plate = Cylinder(73, 24)
    plate = fillet(plate.faces().sort_by(Axis.Z)[-1].edges(), 7)
    plate = chamfer(plate.faces().sort_by(Axis.Z)[0].edges(), 2)
    # A shallow bowl inside the rolled lip and a through keyway.
    plate -= Pos(Z=16) * Cylinder(57, 16)
    plate = fillet(plate.faces().sort_by(Axis.Z)[-1].edges().sort_by(lambda e: e.length)[0], 1.8)
    plate -= Pos(Y=12) * Cylinder(16, 46) + Pos(Y=-10) * Box(16, 48, 46)
    # Real seats for the two fixings. Leave a small gap around the heads.
    for x in [-43,43]:
        plate -= Pos(X=x) * Cylinder(4, 48)
        plate -= Pos(X=x, Z=11) * Cylinder(7.5, 12)
    assert plate.is_valid and len(plate.solids()) == 1
    return Pos(Z=12) * plate


if __name__ == '__main__':
    write_part("keyPlate", key_plate())
    write_part("keyPlateFar", key_plate())
