"""Clock-tower casting, in millimetres. XY face, Z points to the street."""
from math import sqrt
from build123d import Cylinder, GeomType, Pos, fillet
from cad_mesh import write_part


def bezel():
    blank = Cylinder(1392, 152) - Cylinder(1224, 240)
    front = [e for e in blank.edges().filter_by(GeomType.CIRCLE) if e.center().Z > 75]
    assert len(front) == 2
    blank = fillet(front, 23)
    back = [e for e in blank.edges().filter_by(GeomType.CIRCLE) if e.center().Z < -75]
    blank = fillet(back, 8)
    # Four countersunk sockets at 45 degrees sit outside the minute track.
    d = 1308 / sqrt(2)
    for x in (-d, d):
        for y in (-d, d):
            blank -= Pos(x, y, 0) * Cylinder(36, 260)
            blank -= Pos(x, y, 65) * Cylinder(54, 62)
    rims = [e for e in blank.edges() if 339 < e.length < 340 and e.center().Z > 75]
    assert len(rims) == 4
    return Pos(Z=76) * fillet(rims, 4)


if __name__ == '__main__':
    for name in ('clockCase', 'clockCaseFar'):
        write_part(name, bezel())
