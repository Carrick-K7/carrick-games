"""Five-clock cabriolet. Original tool paths in radial mm and depth from the dial."""
from argparse import ArgumentParser
from math import cos, pi
from pathlib import Path

import build123d as cad


def profiles():
    # The rolled outer return and dished pin use arc-length samples. The inner
    # burnished edge and its black relief are straight single-tool cuts.
    def xyz(r, depth):
        return r, 0, depth

    def toolpath(a, b, c):
        edge = cad.Bezier(xyz(*a), xyz(*b), xyz(*c))
        p = edge.position_at(.5)
        return [a, (round(p.X, 2), round(p.Z, 2)), c]

    well = [(0, 0), (43.9, 0), (45.45, -5.65)]
    inner = [well[-1], (46.9, -8.25)]
    channel = [inner[-1], (49.15, -6.85)]
    lip = toolpath(channel[-1], (51.65, -9.35), (51.75, -4.85))
    casing = [lip[-1], (48, 48), (0, 48)]
    pin = toolpath((0, -8.5), (5.55, -8.5), (5.55, .5))

    def revolve(points):
        wire = cad.Polyline(*(xyz(*p) for p in points), close=True)
        solid = cad.Solid.revolve(cad.Face(wire), 360, cad.Axis.Z)
        if not solid.is_valid:
            raise ValueError("Invalid turned housing")
        return solid

    # Check the actual exported meridians. Close only the embedded pin socket.
    body = revolve(well + inner[1:] + channel[1:] + lip[1:] + casing[1:])
    pivot = revolve(pin + [(0, .5)])
    if (body.bounding_box().size - cad.Vector(103.5, 103.5, 56.25)).length > .0001:
        raise ValueError("The 104 mm spacing or 48 mm rear envelope changed")
    if pivot.bounding_box().max.Z <= 0 or well[1][0] * cos(pi/28) <= 42.53:
        raise ValueError("Pin contact or clearance for the long graduation was lost")

    cuts = [(well, "shell", 28), (inner, "metal", 28), (channel, "shell", 28),
            (lip, "metal", 28), (casing, "shell", 28), (pin, "metal", 12)]
    faces = sum(n * (1 if not r or not s else 2) for line, _, n in cuts
                for (r, _), (s, _) in zip(line, line[1:]))
    if faces > 448:
        raise ValueError("Exceeded the original cylinder and rolled trim budget")
    return cuts


def metres(mm):
    text = f"{mm / 1000:.5f}".rstrip("0").rstrip(".")
    return text.replace("0.", ".")


def web():
    for points, stock, sides in profiles():
        rings = ",".join(f"[{metres(r)},{metres(z)}]" for r, z in points)
        yield f"    spin([{rings}], {stock}, {sides});"


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--check", type=Path, help="Check villaCollectionDials.ts")
    args = parser.parse_args()
    sample = "\n".join(web())
    print(sample)
    if args.check and "".join(sample.split()) not in "".join(args.check.read_text().split()):
        raise SystemExit("Dial tool path no longer matches the game")
