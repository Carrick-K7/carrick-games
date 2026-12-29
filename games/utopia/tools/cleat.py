"""Double horn for the lake and the marina. Millimetres, Z up. Seat on Z=0."""
from build123d import Axis, Box, Cylinder, Pos, fillet
from cad_mesh import write_part


def casting():
    foot = Pos(Z=19) * Box(544, 244, 38)
    foot = fillet(foot.edges().filter_by(Axis.Z), 51)
    foot = fillet(foot.edges().filter_by_position(Axis.Z, 37.9, 38.1), 8)
    horn = Pos(Z=206) * Box(798, 164, 76)
    horn = fillet(horn.edges().filter_by(Axis.Z), 71)
    horn = fillet(horn.edges().filter_by(Axis.Z, reverse=True), 24)
    for x in (-116, 116):
        web = Pos(x, 0, 103) * Box(79, 96, 158)
        foot += fillet(web.edges().filter_by(Axis.Z), 29)
    foot += horn
    for z in (38, 168):
        edges = [e for e in foot.edges().filter_by_position(Axis.Z, z-.1, z+.1)
                 if abs(e.center().X) < 165 and abs(e.center().Y) <= 48.1]
        assert len(edges) == 16, (z, len(edges))
        foot = fillet(edges, 12 if z == 38 else 6)
    for x in (-207, 207):
        for y in (-73, 73):
            foot -= Pos(x, y, 21) * Cylinder(13, 72)
            foot -= Pos(x, y, 39) * Cylinder(23, 32)
    return foot


if __name__ == '__main__':
    for name in ('cleat', 'cleatFar'):
        write_part(name, casting())
