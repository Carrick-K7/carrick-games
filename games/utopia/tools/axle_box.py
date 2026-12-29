"""Front bearing cover of the electric multiple unit, +Z = outboard."""
from math import cos, sin, tau
from build123d import Axis, Cylinder, Pos, fillet
from cad_mesh import write_part


def cover():
    # Mounting land, tapered-looking round shoulder and inspection boss.
    flange = Pos(Z=17) * Cylinder(170, 34)
    flange = fillet(flange.edges().filter_by_position(Axis.Z, 33.9, 34.1), 6)
    part = flange + Pos(Z=46) * Cylinder(99, 28)
    part = fillet(part.edges().filter_by_position(Axis.Z, 59.9, 60.1), 11)
    part = fillet([e for e in part.edges().filter_by_position(Axis.Z, 33.9, 34.1)
                   if 620 < e.length < 625], 8)
    part += Pos(Z=62) * Cylinder(52, 8)
    part = fillet(part.edges().filter_by_position(Axis.Z, 65.9, 66.1), 3)
    part -= Cylinder(24, 160)
    part -= Pos(Z=66) * Cylinder(36, 18)
    # Bore is 18 mm. 38 mm counterbore clears a 30 mm hex head.
    for i in range(6):
        x, y = 132*cos(tau*i/6), 132*sin(tau*i/6)
        part -= Pos(x, y, 0) * Cylinder(9, 80)
        part -= Pos(x, y, 34) * Cylinder(19, 20)
    return part


if __name__ == '__main__':
    for key in ('axleBox', 'axleBoxFar'):
        write_part(key, cover())
