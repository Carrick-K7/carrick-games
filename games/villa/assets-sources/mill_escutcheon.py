"""Measure the four flush plates in millimetres. build123d 0.15, Z out."""
from argparse import ArgumentParser
from pathlib import Path
from json import dumps
import build123d as b


def block(rings):
    wires = [b.RectangleRounded(w, h, r).wire().translate((0, 0, z))
             for w, h, r, z in rings]
    solid = b.Solid.loft(wires, ruled=True)
    assert solid.is_valid and solid.volume > 0
    return solid


def measure():
    # Tie the manufactured ring stations to the existing 86 mm pattress.
    outer = [(84.6, 84.6, 8, -.4), (85.8, 85.8, 8.6, .3), (86, 86, 8.7, .8),
             (86, 86, 8.7, 2.9), (85.84, 85.84, 8.62, 3.7), (85.35, 85.35, 8.38, 4.32),
             (84.7, 84.7, 8.05, 4.78), (83.5, 83.5, 7.45, 5.19), (81.6, 81.6, 6.5, 5.4),
             (80, 80, 5.7, 5.45)]
    ring = [(54, 54, 5.3, 3.97), (54.28, 54.28, 5.44, 4.58), (54.92, 54.92, 5.76, 5.1),
            (55.92, 55.92, 6.26, 5.35), (57.03, 57.03, 6.82, 5.45)]
    # The cut extends above and below the casting. Do not bevel a decal.
    opening = [(54, 54, 5.3, -1)] + ring + [(*ring[-1][:3], 6.2)]
    plate = block(outer) - block(opening)
    assert plate.is_valid and len(plate.solids()) == 1
    assert (plate.bounding_box().size - b.Vector(86, 86, 5.85)).length < .00001
    key = [(49.6, 44.6, 3.8, -3.70), (50.6, 45.6, 4.3, -3.19),
           (51, 46, 4.5, -2.70), (51, 46, 4.5, 2.08),
           (50.92, 45.92, 4.46, 2.61), (50.57, 45.57, 4.29, 3.08),
           (49.9, 44.9, 3.95, 3.47), (48.6, 43.6, 3.3, 3.82),
           (46.8, 41.8, 2.4, 4)]
    switch = block(key)
    for angle in [-4, 0, 4]:
        position = switch.rotate(b.Axis.X, angle).translate((0, -1, 6.7))
        assert position.bounding_box().max.Z < 12.35
        assert not plate.intersect(position)
    print("Rim and porcelain volumes in mm³", round(plate.volume, 3), round(switch.volume, 3))
    return {'rim': outer + ring[::-1] + [(54, 54, 5.3, -.4), outer[0]], 'rocker': key}


def serialize():
    text = '// Generated from the 86 mm plate in assets-sources/mill_escutcheon.py. Millimetres.\n'
    for name, points in measure().items():
        text += 'export const ' + name + ' = [\n'
        for p in points:
            text += '  ' + dumps(p, separators=(',', ':')) + ',\n'
        text += '] as const;\n'
    return text


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group(required=True)
    modes.add_argument('--write', type=Path)
    modes.add_argument('--check', type=Path)
    args = parser.parse_args()
    source = serialize()
    if args.write:
        args.write.write_text(source)
    else:
        assert args.check.read_text() == source
