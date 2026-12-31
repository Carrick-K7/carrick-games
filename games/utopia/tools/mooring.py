"""Hawse casting. Wall on Z=0, outside +Z. Dimensions in millimetres."""
from build123d import Axis, Box, Cylinder, GeomType, Pos, fillet
from cad_mesh import write_part


def saddle():
    plate = Pos(Z=15) * Box(336,230,30)
    plate = fillet(plate.edges().filter_by(Axis.Z),29)
    plate = fillet(plate.edges().filter_by_position(Axis.Z,29.9,30.1),5.5)
    # A tangent upper semicircle on a flat saddle leaves room for the
    # ring to swing. The horizontal pin bore passes through both faces.
    bridge = Pos(Z=55) * Box(76,102,62)
    bridge += Pos(Z=86) * Cylinder(51,76,rotation=(0,90,0))
    # Roll the two shoulders into the cheek faces. The returned arcs
    # continue tangentially down both sides of the casting.
    shoulders = [e for e in bridge.edges() if e.geom_type == GeomType.CIRCLE
                 and abs(e.radius - 51) < .001]
    assert len(shoulders) == 2
    bridge = fillet(shoulders, 4)
    bridge -= Pos(Z=86) * Cylinder(30,96,rotation=(0,90,0))
    lips = [e for e in bridge.edges() if e.geom_type == GeomType.CIRCLE
            and abs(e.radius - 30) < .001]
    assert len(lips) == 2
    bridge = fillet(lips, 1.8)
    part = plate + bridge
    root = [e for e in part.edges().filter_by_position(Axis.Z, 29.99, 30.01)
            if abs(e.center().X) < 40 and abs(e.center().Y) < 52]
    assert len(root) == 8
    part = fillet(root, 5)
    for x in (-122,122):
        for y in (-69,69):
            part -= Pos(x,y,15) * Cylinder(12,66)
            part -= Pos(x,y,33) * Cylinder(22,20)
    return part


if __name__ == '__main__':
    for key in ('mooring','mooringFar'):
        write_part(key,saddle())
