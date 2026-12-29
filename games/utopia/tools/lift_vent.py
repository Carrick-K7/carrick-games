"""Lift motor louvre frame. Width, height and distance from the panel in mm."""
from build123d import Axis, Box, Cylinder, Pos, fillet
from cad_mesh import write_part


def housing():
    body = Pos(Z=24) * Box(1096, 476, 48)
    body = fillet(body.edges().filter_by(Axis.Z), 45)
    body = fillet(body.edges().filter_by_position(Axis.Z, 47.9, 48.1), 9)
    for y in (-138, -46, 46, 138):
        opening = Pos(0, y, 24) * Box(902, 61, 68)
        opening = fillet(opening.edges().filter_by(Axis.Z), 28)
        body -= opening
    lips = [e for e in body.edges().filter_by_position(Axis.Z, 47.9, 48.1)
            if abs(e.center().X) <= 452 and abs(e.center().Y) < 169]
    assert len(lips) == 32
    body = fillet(lips, 5)
    for x in (-494, 494):
        for y in (-181, 181):
            body -= Pos(x, y, 24) * Cylinder(15, 88)
            body -= Pos(x, y, 50) * Cylinder(27, 38)
    return body


if __name__ == '__main__':
    for name in ('liftVent', 'liftVentFar'):
        write_part(name, housing())
