"""Ice cream bar. Machine the three-aperture serving rack in millimetres."""
from build123d import Box, Cylinder, Pos, Axis, fillet
from cad_mesh import write_part


def head():
    blank = Box(1440,480,36)
    blank = fillet(blank.edges().filter_by(Axis.Z),68)
    blank = fillet(blank.edges().filter_by(Axis.Z, reverse=True),7)
    for x in [-444,0,444]:
        blank -= Pos(X=x)*Cylinder(105,102)
    # Break both edges where the shell of the waffle cone meets the plate.
    bores = [edge for edge in blank.edges() if 658 < edge.length < 661]
    assert len(bores) == 6
    blank = fillet(bores,4)
    for x in [-630,630]:
        for y in [-138,138]:
            blank -= Pos(x,y)*Cylinder(14,104)
            blank -= Pos(x,y,17)*Cylinder(22,14)
    assert blank.is_valid and len(blank.solids()) == 1
    return Pos(Z=18)*blank


if __name__ == '__main__':
    for label in ('coneStand','coneStandFar'):
        write_part(label,head())
