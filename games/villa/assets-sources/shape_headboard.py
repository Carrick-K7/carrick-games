"""Full-size bed joinery dies. Dimensions in mm, build123d 0.15.
The beds retain their real overall widths and the line of the resting eye.
Drawing +Z goes behind the upholstery. Positions on the perimeter are
half profiles, starting at the straight upright and finishing on the crown.
"""
from argparse import ArgumentParser
from json import dumps
from math import pi, hypot

from pathlib import Path

import build123d as b


def curve_rows(path, pieces):
    for i in range(1, pieces+1):
        p = path.position_at(i/pieces)
        t = path.tangent_at(i/pieces)
        yield [round(p.X, 5), round(p.Y, 5), round(t.Y, 9), round(-t.X, 9), int(i % 4 == 0)]


def crown(width):
    half = width/2+150
    a = b.Bezier((-half, 1454), (-half, 1577), (153-half, 1591), (240-half, 1637))
    c = b.Bezier((240-half, 1637), (327-half, 1683), (-half*.492, 1790), (0, 1790))
    rows = [[-half, 1454, 1, 0, 1]]+list(curve_rows(a, 48))+list(curve_rows(c, 76))
    # Offset both edges on the normal. The 57 mm cutter must fit even
    # inside the shoulder. The binding follows a second 60 mm offset.
    for d in [0, 57, 60, 68]:
        x = [u+d*nx for u, _, nx, _, _ in rows]
        assert all(b > a for a, b in zip(x, x[1:]))
    assert abs(rows[-1][0]) < 1e-5 and abs(rows[-1][2]) < 1e-5
    print('crown', width, round(a.length+c.length, 3), 'mm', len(rows), 'stations')
    return rows


def cutter(name, recipe, revolve=False):
    rows = [[*recipe[0], 1]]
    current = recipe[0]
    edges = []
    for stop in recipe[1:]+[recipe[0]]:
        arc = isinstance(stop[0], tuple)
        part = b.Bezier(current, *stop) if arc else b.Line(current, stop)
        n = 16 if arc else 1
        for i in range(1, n+1):
            q = part.position_at(i/n)
            rows.append([round(q.X, 5), round(q.Y, 5), int(n == 1 or i % 4 == 0)])
        edges.extend(part.edges())
        current = stop[-1] if arc else stop
    face = b.Face(b.Wire(edges))
    assert face.is_valid and len(face.wires()) == 1
    solid = b.Solid.revolve(face, 360, b.Axis.Y) if revolve else b.Solid.extrude(face,(0,0,500))
    assert solid.is_valid and len(solid.solids()) == 1
    def volume(p):
        return sum((x*v-u*y)*((x+u)*pi/3 if revolve else 250)
                   for (x, y, _), (u, v, _) in zip(p, p[1:]))
    errors = [round(100*abs(volume(p)/solid.volume-1), 6)
              for p in [rows, [r for r in rows if r[-1]]]]
    print(name, round(solid.volume/1000, 5), 'cm³', len(rows), 'stations', errors)
    assert errors[0] < .1 and errors[1] < 1.5
    return rows


def workshop():
    # A 2.4 mm brass key is rebated into the oak, then planed flush
    # with the flat between the outer roll and the soft inner return.
    outer = [(0, 17), ((0, 7), (4, 0), (15, 0)), (29, 0), (29, 3), (31.4, 3), (31.4, 0),
             (36, 0), ((44, 0), (42, 5), (48, 5)), (52, 5),
             ((55.6, 5), (57, 7), (57, 10)), (57, 107), (55, 109),
             (6, 109), ((2, 109), (0, 106), (0, 103))]
    metal = [(29, .24), (29.23, .04), (31.17, .04), (31.4, .24), (31.4, 3), (29, 3)]
    # Recessed lip against the bed linen and a bead above the dark shoe.
    rail = [(0, 19), ((0, 9), (5, 3), (11, 3)), (11, 0), (13.5, 0), (13.5, 3),
            (22, 3), ((28, 3), (28, 8), (31, 8)), (32.8, 8), (37, 5),
            (39, 5), ((41, 5), (42, 7), (48, 7)), (187, 7),
            ((204, 7), (210, 13), (210, 25)), (210, 106), (0, 106)]
    ankle = [(5, 17), (49, 17), (54, 24), (54, 29),
             ((54, 77), (86, 92), (86, 119)), ((86, 129), (74, 133), (74, 141)),
             (74, 148), (79, 151), (79, 179), (5, 179)]
    band = [(5, 4), (45, 4), ((49, 4), (54, 8), (54, 12)), (54, 16), (49, 17), (5, 17)]
    return dict(master=crown(2550), guest=crown(2100), brow=cutter('brow', outer),
                key=cutter('key', metal), rail=cutter('rail', rail),
                ankle=cutter('ankle', ankle, True), band=cutter('band', band, True))


if __name__ == '__main__':
    cli = ArgumentParser(description=__doc__)
    mode = cli.add_mutually_exclusive_group(required=True)
    mode.add_argument('--check', type=Path)
    mode.add_argument('--write', type=Path)
    args = cli.parse_args()
    data = '// From assets-sources/shape_headboard.py. All distances in mm.\nexport const BED_CUTS={\n'
    for name, points in workshop().items():
        data += '  '+name+':[\n'
        data += ''.join('    '+dumps(row, separators=(',', ':'))+',\n' for row in points)
        data += '  ],\n'
    data += '} as const;\n'
    if args.check:
        assert args.check.read_text() == data
    else:
        args.write.write_text(data)
