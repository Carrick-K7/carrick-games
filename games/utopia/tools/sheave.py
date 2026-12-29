"""Grooved hold-down roller, axle on local +Z. All dimensions in mm."""
from math import cos, sin, tau
from build123d import Axis, Cylinder, Plane, Polygon, Torus, Pos, revolve, fillet
from cad_mesh import write_part


def roller():
    # The 122 mm rope rests against a 66 mm radius channel. Flanges
    # finish before the rope equator, leaving room for the travelling jaw.
    profile = [(36, 0), (72, 0), (72, 53), (158, 53), (158, 0),
               (232, 0), (232, 168), (158, 168), (158, 115), (72, 115), (72, 168), (36, 168)]
    solid = revolve(Plane.XZ * Polygon(*profile, align=None), axis=Axis.Z)
    solid -= Pos(Z=84) * Torus(251, 66)
    for z in (0, 168):
        solid = fillet(solid.edges().filter_by_position(Axis.Z,z-.01,z+.01), 5)
    for i in range(6):
        a = i*tau/6
        solid -= Pos(114*cos(a),114*sin(a),84) * Cylinder(23, 204)
    return solid


if __name__ == '__main__':
    for key in ('sheave', 'sheaveFar'):
        write_part(key, roller())
