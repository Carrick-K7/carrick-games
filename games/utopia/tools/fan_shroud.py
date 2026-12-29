"""Fan cone mounting flange. Plane Z0 faces the fan disk, Z106 faces the nose."""
from math import cos, sin, tau
from build123d import Axis, Cylinder, Pos, fillet
from cad_mesh import write_part


def hub():
    flange = Pos(Z=22) * Cylinder(338, 44)
    flange = fillet(flange.edges().filter_by_position(Axis.Z, 43.9, 44.1), 12)
    part = flange + Pos(Z=73) * Cylinder(256, 66)
    part = fillet([e for e in part.edges().filter_by_position(Axis.Z, 43.9, 44.1)
                   if 1600 < e.length < 1615], 10)
    part = fillet(part.edges().filter_by_position(Axis.Z, 105.9, 106.1), 19)
    part -= Cylinder(184, 340)
    part -= Pos(Z=106) * Cylinder(211, 64)
    for i in range(10):
        r = tau*i/10
        x, y = 296*cos(r), 296*sin(r)
        part -= Pos(x, y, 0) * Cylinder(11, 140)
        part -= Pos(x, y, 44) * Cylinder(22, 26)
    return part


if __name__ == '__main__':
    for key in ('inletHub', 'inletHubFar'):
        write_part(key, hub())
