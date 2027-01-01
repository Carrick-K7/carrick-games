"""South Bay Eye hub. Mounting face at Z=0. All dimensions in mm."""
from math import cos, sin, tau
from build123d import Axis, Cylinder, GeomType, Plane, Polygon, Pos, fillet, revolve
from cad_mesh import write_part


def thrust_cover():
    # The return on the outer lip shields the nuts. Seating lands are
    # machined after the foundry fillets, not recessed into a bevel.
    profile = Plane.XZ * Polygon(
        (460, 0), (1496, 0), (1496, 273), (1380, 273), (1353, 212),
        (1014, 212), (802, 445), (792, 567), (744, 610), (460, 610),
        align=None,
    )
    part = revolve(profile, axis=Axis.Z)
    circles = part.edges().filter_by(GeomType.CIRCLE)
    part = fillet([e for e in circles if e.center().Z > 1], 24)
    for j in range(16):
        a = (j + .5) * tau / 16
        mount = Pos(1184 * cos(a), 1184 * sin(a), 0)
        part -= mount * Pos(Z=96) * Cylinder(55, 266)
        part -= mount * Pos(Z=225) * Cylinder(110, 162)
    return part


if __name__ == '__main__':
    for key in ('eyeHub', 'eyeHubFar'):
        write_part(key, thrust_cover())
