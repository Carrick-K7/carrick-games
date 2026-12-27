"""Rebuild Villa's porcelain in millimetres. Only the sampled profile ships."""
from argparse import ArgumentParser
from math import atan, pi
from pathlib import Path

import build123d as cad


def point(radius, height):
    return (radius, 0, height)


def profile():
    # Contact with the linen at 10.2, flat food well at 22. Both coordinates
    # measure from the bottom of the existing service tray.
    foot = cad.Polyline(point(0, 15.2), point(65, 15.2), point(67, 10.2),
                        point(72, 10.2), point(76, 16))
    belly = cad.Bezier(point(76, 16), point(97, 16), point(113, 20.3), point(127, 30.8))
    # 2.5 mm rolled lip, tangent to both Beziers (slope 3/4).
    lip = cad.ThreePointArc(point(127, 30.8), point(128, 32.8), point(124, 34.8))
    glaze = cad.Bezier(point(124, 34.8), point(114, 27.3), point(104, 22), point(86, 22))
    well = cad.Polyline(point(86, 22), point(0, 22), point(0, 15.2))
    outline = cad.Wire([*foot.edges(), belly, lip, glaze, *well.edges()])
    plate = cad.Solid.revolve(cad.Face(outline), 360, cad.Axis.Z)
    if not plate.is_valid or (plate.bounding_box().size - cad.Vector(256, 256, 25.1)).length > 1e-4:
        raise ValueError("Invalid service plate")
    # Keep both extrema of the rolled edge. The two inlay stations are arc
    # length fractions of the inner surface, not overlays above the glaze.
    outside = atan(4 / 3) / pi
    rings = [edge.end_point() for edge in foot.edges()]
    rings.extend([belly.position_at(.65), lip.position_at(outside),
                  lip.position_at(outside + .5), glaze.position_at(.18),
                  glaze.position_at(.43), glaze.end_point()])
    return plate, [(round(p.X, 2), round(p.Z, 2)) for p in rings]


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--glb", type=Path, help="Optional high resolution CAD inspection copy")
    args = parser.parse_args()
    model, points = profile()
    if args.glb:
        cad.export_gltf(model, str(args.glb), binary=True, linear_deflection=.025)
    # Each web station belongs to a continuous, closed surface of revolution.
    # Divide millimetre radii by 500 to obtain metre diameters.
    output = "[" + ",".join(f"[{r:g},{h:g}]" for r, h in points) + "]"
    print(output)
    source = (Path(__file__).resolve().parents[1] / "src/villaG700ServiceTable.ts").read_text()
    if output not in "".join(source.split()):
        raise SystemExit("Update the coupe profile in villaG700ServiceTable.ts")
