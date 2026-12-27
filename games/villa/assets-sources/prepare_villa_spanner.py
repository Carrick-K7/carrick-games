"""Original combination wrench blank in millimetres for the motor gallery.
Run offline with build123d 0.15.0. The socket is a pair of superposed hexagons.
"""
from argparse import ArgumentParser
from math import cos, pi, sin
from pathlib import Path

import build123d as cad


def mill():
    # Ring at the origin. In the garage a peg goes through this eye. The
    # handle is plumb; only the two flats of the open end turn through 15°.
    def fork(x, y):
        a = pi / 12
        return x * cos(a) - y * sin(a), -274 + y * cos(a) + x * sin(a)

    def sample(p, q, r, steps=4):
        curve = cad.Bezier((*p, 0), (*q, 0), (*r, 0))
        return [(v.X, v.Y) for v in (curve.position_at(i / steps) for i in range(1, steps + 1))]

    def polar(r, a):
        return r * cos(a), r * sin(a)

    def mm(pts):
        return [[round(x, 2) or 0, round(y, 2) or 0] for x, y in pts]

    socket = mm([polar(15.2 / cos(pi / (6 if i % 2 == 0 else 12)), i * pi / 12)
                 for i in range(24)])
    out = [polar(25, i * pi / 12) for i in range(-3, 16)]
    out += sample(out[-1], (-10, -24), (-10, -42), 3) + [(-11, -225)]
    out += sample(out[-1], (-11, -236), fork(-25, 19), 3)
    out += sample(out[-1], fork(-43, -7), fork(-19, -27), 5)
    out += [fork(x, y) for x, y in [(-15.2, -26), (-15.2, 5), (-10, 11), (9, 11),
                                    (15.2, 5), (15.2, -25), (18, -27)]]
    out += sample(out[-1], fork(42, -13), fork(30, 11), 5)
    out += sample(out[-1], (10, -239), (11, -225), 3) + [(10, -42)]
    out += sample(out[-1], (10, -24), out[0], 3)[:-1]
    out = mm(out)
    wire = lambda pts: cad.Polyline(*pts, close=True)
    face = cad.Face(wire(out), [wire(socket)])
    body = cad.Solid.extrude(face, (0, 0, 11))
    if not body.is_valid or not 328 < body.bounding_box().size.Y < 334:
        raise ValueError("Invalid blank or length")
    if body.is_inside((0, 0, 5)) or body.is_inside((0, -274, 5)):
        raise ValueError("Socket or jaw obstructed")
    # All three sizes must accept the same 8 mm hardened hanger.
    for flats in (19, 24, 30):
        scale = flats / 30
        if 15 * scale < 8:
            raise ValueError("Peg interferes with the 12-point socket")
    return out, socket


def web():
    for name, points in zip(('wrench', 'socket'), mill()):
        pairs = [f"[{x:g},{y:g}]" for x, y in points]
        yield f"const {name}: P2[] = ["
        for i in range(0, len(pairs), 6):
            yield "  " + ", ".join(pairs[i:i+6]) + ("," if i+6 < len(pairs) else "")
        yield "];"


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--check", type=Path, help="Compare the dies with villaMotorWorkshop.ts")
    args = parser.parse_args()
    sample = "\n".join(web())
    print(sample)
    if args.check and "".join(sample.split()) not in "".join(args.check.read_text().split()):
        raise SystemExit("Garage die and game profiles differ")
