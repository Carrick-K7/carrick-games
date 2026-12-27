"""Sample the Villa two-tier domestic fixture. Millimetres in CAD, metres in Three."""
from argparse import ArgumentParser
from math import cos, pi
from pathlib import Path

import build123d as cad


def profile():
    # The electrical datum (fixture origin) lies 65 mm above the bulb centre.
    # The source stays in the cavity between the lower globe and upper bell.
    def curve(*points):
        return cad.Bezier(*[(r, 0, z) for r, z in points])

    # (existing batch, CAD meridian, number of intervals in the web model).
    # Adjacent finishes share their end ring and have no overlapping skins.
    sections = [
        ("opal", curve((0, -132), (70, -132), (127, -130), (166, -106)), 3),
        ("satin", curve((166, -106), (181, -106), (188, -103), (188, -95)), 2),
        ("metal", cad.Line((188, 0, -95), (198, 0, -73)), 1),
        ("opal", curve((198, -73), (236, -73), (258, -42), (258, 5)), 4),
        ("enamel", curve((258, 5), (277, -6), (290, -19), (312, -25)), 2),
        ("metal", curve((312, -25), (322, -28), (332, -25), (342, -25)), 2),
        ("satin", cad.ThreePointArc((342, 0, -25), (354, 0, -13), (342, 0, -1)), 2),
        ("satin", curve((342, -1), (254, -1), (212, 102), (50, 102)), 4),
    ]
    # Close at the ferrule for the CAD size check only. The game renders the
    # visible skin, so the part hidden behind the socket has no end cap.
    cap = cad.Polyline((50, 0, 102), (0, 0, 102), (0, 0, -132))
    outline = cad.Wire([edge for _, edge, _ in sections] + list(cap.edges()))
    solid = cad.Solid.revolve(cad.Face(outline), 360, cad.Axis.Z)
    if not solid.is_valid or (solid.bounding_box().size - cad.Vector(708, 708, 234)).length > 1e-4:
        raise ValueError("Invalid fixture envelope")

    rows = []
    for finish, edge, intervals in sections:
        points = [edge.position_at(i / intervals) for i in range(intervals + 1)]
        rings = [(round(p.X, 2), round(p.Z, 2)) for p in points]
        if rows and rows[-1][1][-1] != rings[0]:
            raise ValueError("Open joint")
        if rows and rows[-1][0] == finish:
            rows[-1][1].extend(rings[1:])
        else:
            rows.append((finish, rings))

    check(rows)
    return solid, rows


def check(rows):
    # Compare the actual sampled, spun skin, including the single centre pole.
    triangles = 0
    for _, points in rows:
        for (r, y), (s, z) in zip(points, points[1:]):
            if (r, y) == (s, z) or min(r, s) < 0:
                raise ValueError("Degenerate fixture strip")
            triangles += 28 if min(r, s) == 0 else 56
    if triangles != 1092:
        raise ValueError("Changed web triangle count")
    lens = rows[3][1]
    shade = rows[4][1]
    if lens[-1] != (258, 5) or lens[-1] != shade[0]:
        raise ValueError("The existing opal seat must be preserved")
    # From the living room, the 300 mm upward probe should hit enamel on
    # both a meridian and the midpoint of a segment of the 28-sided shade.
    for x in (300, 300 / cos(pi / 28)):
        height = next(y+(z-y)*(x-r)/(s-r) for (r, y), (s, z) in zip(shade, shade[1:]) if r <= x <= s)
        if height - rows[0][1][0][1] <= 75:
            raise ValueError("Hidden or shallow opal lens")


def metres(mm):
    value = f"{mm / 1000:.5f}".rstrip("0").rstrip(".")
    if value.startswith("0."):
        return value[1:]
    return value.replace("-0.", "-.")


def web(rows):
    for finish, points in rows:
        samples = ",".join(f"[{metres(r)},{metres(h)}]" for r, h in points)
        yield f"      spin([{samples}],{finish},28);"


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--glb", type=Path, help="Optional unlit CAD envelope in GLB")
    parser.add_argument("--check", type=Path, help="Compare with the installed villaLightFixtures.ts")
    options = parser.parse_args()
    body, meridians = profile()
    snippet = "\n".join(web(meridians))
    print(snippet)
    if options.glb:
        cad.export_gltf(body, str(options.glb), binary=True, linear_deflection=.06)
    if options.check and "".join(snippet.split()) not in "".join(options.check.read_text().split()):
        raise SystemExit("Domestic luminaire profile has changed")
