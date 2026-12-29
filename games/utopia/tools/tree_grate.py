"""One of twelve identical slotted castings around a cherry tree, in mm.
The origin is the tree centre at the underside of the casting. One bolt
on the centre rib sits below the standing face of each section.
"""
from build123d import Align, Axis, Box, Cylinder, Pos, Rot, fillet
from cad_mesh import write_part


def sector():
    # Keep the arc centred on the common tree, not on the segment bounds.
    origin = (Align.NONE, Align.NONE, Align.MIN)
    piece = Rot(Z=-14.84) * Cylinder(928, 62, arc_size=29.68, align=origin)
    piece -= Pos(Z=31) * Cylinder(441, 86)
    piece = fillet(piece.edges().filter_by(Axis.Z), 6)
    for angle in (-7.5, 7.5):
        for centre, length, width in ((556, 146, 71), (781, 183, 98)):
            cutter = Pos(centre, 0, 31) * Box(length, width, 94)
            cutter = fillet(cutter.edges().filter_by(Axis.Z), (width - 11) / 2)
            piece -= Rot(Z=angle) * cutter
    # Radius on the upper perimeter includes each aperture's lip.
    piece = fillet(piece.edges().filter_by_position(Axis.Z, 61.999, 62.001), 4)
    piece -= Pos(661, 0, 31) * Cylinder(12, 82)
    piece -= Pos(661, 0, 64) * Cylinder(24, 32)
    return piece


if __name__ == '__main__':
    for name in ('treeGrate', 'treeGrateFar'):
        write_part(name, sector())
