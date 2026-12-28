"""Build the double-sided shop sign frame with build123d 0.15, offline.

Dimensions in mm. CAD +X points along the bracket, +Y up, +Z faces
the viewer. A city unit is 2000 mm. Enamel and motifs share Kit assets.
"""
from cad_mesh import write_part
from build123d import Axis, Box, Cylinder, GeomType, Pos, fillet


def frame():
    bezel = Cylinder(612, 158) - Cylinder(550, 240)
    bezel = fillet(bezel.edges().filter_by(GeomType.CIRCLE), 16)
    # Two integral, drilled eyes for the hanger pins.
    for s in [-1, 1]:
        tab = Box(106, 152, 74)
        tab = fillet(tab.faces().sort_by(Axis.Y)[-1].edges().filter_by(Axis.Z), 26)
        bezel += Pos(s * 236, 608, 0) * tab
        bezel -= Pos(s * 236, 631, 0) * Cylinder(21, 114)
    assert bezel.is_valid and len(bezel.solids()) == 1
    return bezel


if __name__ == "__main__":
    write_part("shopBezel", frame())
    write_part("shopBezelFar", frame())
