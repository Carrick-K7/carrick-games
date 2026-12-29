"""Steam-bent chair backs. build123d 0.15.0. All dimensions in mm.

Map the shoulder of every rail onto the tangent of its two rear posts.
Rounded sections sweep in wind so the visible grain can be unrolled along
the full member. The last 6 mm turn back over the end grain.
"""
from argparse import ArgumentParser
from pathlib import Path
from math import cos, pi, sin
from json import dumps
import build123d as b

# Half length, neutral elevation, mid height, wing height, forward sweep,
# rise at middle, depth, rolling radius. The top rails lift over each post.
rails = {
    'spindle': (284, 924, 117, 141, 80, 23, 31, 7.2),
    'ladderLow': (247, 642, 43, 54, 46, 12, 23, 6),
    'ladderMid': (256, 774, 58, 69, 54, 16, 24, 6),
    'ladder': (268, 925, 100, 112, 64, 19, 30, 7.2),
    'desk': (271, 963, 99, 117, 76, 16, 33, 8.3),
    'reading': (294, 913, 131, 150, 88, 28, 35, 8.0)
}


def section(profile, s, back):
    length, y, h, end, bow, lift, thick, edge = profile
    u = min(1, abs(s))
    ease = 1 - cos(max(0, u - 0.85) / .15 * pi / 2)
    yc = y + lift*(1-u*u) + 3*ease
    ht = h + (end-h)*u*u - 8*ease
    reach = 221 + (yc-442)*.053
    depth = thick*(.944+.113*u*u)
    z = 218+(yc-442)*.110+bow*((reach/length)**2 - u*u)
    rounding = 6*(1-cos(back))
    x = (1 if s > 0 else -1) * ((length-6)*u + 6*sin(back))
    return [round(v, 5) for v in (x, yc, z, ht-2*rounding, depth-2*rounding,
                                   min(edge-.63*rounding, (depth-2*rounding)*.47))]


def measure(row):
    x, y, z, h, t, r = row
    plane = b.Plane((x, y, z), x_dir=(0, 0, 1), z_dir=(-1, 0, 0))
    return plane * b.RectangleRounded(t, h, r)


def profile(name, spec):
    rows = [section(spec, i/20, 0) for i in range(-20, 21)]
    for i in range(1, 6):
        rows.insert(0, section(spec, -1, i*pi/10))
        rows.append(section(spec, 1, i*pi/10))
    cuts = list(map(measure, rows))
    solid = b.loft(cuts, ruled=True)
    assert solid.is_valid and len(solid.solids()) == 1
    assert abs(solid.bounding_box().size.X-2*spec[0]) < .001
    assert min(min(h, t)-2*r for _, _, _, h, t, r in rows) > 0
    # Finite clear section through both tenon centres even on the low rail.
    for side in (-1, 1):
        y = spec[1]
        point = (side*(221+(y-442)*.053), y, 218+(y-442)*.110)
        assert solid.is_inside(point)
    print(name, round(solid.volume/1000, 3), 'cm³', len(rows), 'stations', flush=True)
    return rows


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--write', type=Path)
    group.add_argument('--check', type=Path)
    args = parser.parse_args()
    lines = ['// Bent by assets-sources/bend_yokes.py. X Y Z height depth arris (mm).',
             'export const YOKES={']
    for name, spec in rails.items():
        rows = profile(name, spec)
        lines.append('  '+name+':[')
        lines.extend('    '+dumps(row, separators=(',', ':'))+',' for row in rows)
        lines.append('  ],')
    source = '\n'.join(lines)+'\n} as const;\n'
    if args.write:
        args.write.write_text(source)
    else:
        assert args.check.read_text() == source
