"""Turned shades, feet and stems, in millimetres. The through bore and
annular shoulders are preserved all the way from the shoe to the socket.
build123d 0.15.0. Revolve about +Z on the lathe; the web model stands on Y.
"""
from argparse import ArgumentParser
from json import dumps
from pathlib import Path

import build123d as b

# Each tuple is the end of a straight cut, or control polygon (including
# the end point) of a smooth return. Keep every stop in the distant die.
shapes = {
    'shoe': [(7, 4), (172, 4), (175, 4.5), (184, 4.5),
             ((190, 4.5), (196, 8.8), (196, 13)), (196, 19), (194.5, 20.3), (194.5, 22),
             (196, 22.7), (196, 24), ((196, 28), (190, 31), (186, 31)),
             (174, 31), (173, 34), (7, 34)],
    'walnut': [(7, 34), (173, 34), ((173, 40), (171, 48), (152, 52)),
               ((109, 60), (72, 73), (60, 91)), ((51, 104), (52, 108), (52, 118)),
               (50, 120), (48, 121), (48, 125), (49, 127), (49, 135),
               ((49, 200), (31, 203), (30, 270)),
               ((28, 537), (17, 912), (17, 1134)),
               ((17, 1220), (29, 1285), (29, 1317)),
               (28, 1320), (24, 1321), (24, 1330), (7, 1330)],
    'plinth': [(6, 0), (80, 0), ((85, 0), (88, 3), (88, 8)), (88, 14),
               ((88, 18), (83, 22), (79, 22)), (6, 22)],
    'celadon': [(6, 22), (74, 22), (76, 24), (76, 30),
                ((76, 39), (114, 58), (114, 94)),
                ((114, 144), (80, 169), (57, 181)),
                ((34, 193), (27.5, 216), (27.5, 238)), (27.5, 249),
                ((27.5, 256), (35, 261), (35, 266)), (35, 268), (22, 268),
                (20, 266), (20, 238),
                ((20, 215), (27, 190), (53, 174)),
                ((78, 161), (106, 136), (106, 94)),
                ((106, 61), (69, 50), (68, 33)), (66, 31), (6, 31)],
    'paperFoot': [(7, 0), (144, 0), ((160, 0), (167, 11), (167, 33)), (167, 37),
                  ((167, 67), (72, 55), (41, 74)), (7, 74)],
    'readingShoe': [(7, 4), (177, 4), (179, 6), (185, 6),
                    ((194, 6), (198, 10), (198, 17)),
                    ((198, 24), (195, 30), (187, 32)),
                    (186, 30), (182, 31), (182, 33),
                    ((156, 39), (67, 43), (49, 51)),
                    (43, 55), (7, 55)],
    # Vitreous coating has its own return just inside the rolled lip.
    'enamel': [(193, -7), ((197, -7), (198, -4), (198, -3)),
               ((198, 0), (196, 1), (195, 3)),
               ((187, 18), (156, 64), (92, 79)),
               ((47, 91), (54, 126), (51, 160)),
               ((51, 180), (36, 192), (27, 192)), (18, 192), (18, 189),
               (27, 189), ((35, 189), (48, 179), (48, 160)),
               ((51, 126), (44, 89), (91, 76)),
               ((152, 62), (185, 16), (192, 2)),
               (191, 0), (191, -5)]

}


def draw(name, recipe):
    def p(t):
        return b.Vector(t[0], 0, t[1])
    start = p(recipe[0])
    paths = []
    for item in recipe[1:]:
        curved = isinstance(item[0], tuple)
        path = b.Bezier(start, *map(p, item)) if curved else b.Line(start, p(item))
        paths.append((path, curved))
        start = path.end_point()
    wire = b.Wire([edge for curve, _ in paths for edge in curve.edges()]+[b.Line(start, p(recipe[0]))])
    solid = b.Solid.revolve(b.Face(wire), 360., b.Axis.Z)
    assert solid.is_valid and len(solid.solids()) == 1
    assert solid.distance_to(b.Edge.make_line((0, 0, -1), (0, 0, 1400))) >= (18 if name == 'enamel' else recipe[0][0]) - .0001
    stations = []
    for curve, curved in paths:
        n = (24 if name in ("paperFoot", "enamel") else 12) if curved else 1
        for i in range(n):
            v = curve.position_at(i/n)
            stations.append([round(v.X, 5), round(v.Z, 5), int(i % 4 == 0)])
    stations.append([*recipe[-1], 1])
    stations.append(stations[0])
    # Compare the volume of the two exported surfaces of revolution
    # with OCCT's measurement. Shoelace first moment includes the bore.
    def error(steps):
        first = sum((x1*y2-x2*y1)*(x1+x2)
                    for (x1, y1, _), (x2, y2, _) in zip(steps, steps[1:]))
        return 100*abs(first*3.141592653589793/3/solid.volume-1)
    errors = [round(error(rows), 6) for rows in
              (stations, [row for row in stations if row[2]])]
    print(name, round(solid.volume/1000, 5), 'cm³', len(stations), 'stations', errors)
    assert errors[0] < .09 and errors[1] < 1.83
    return '  '+name+':['+','.join(dumps(row, separators=(',', ':')) for row in stations)+'],'


if __name__ == '__main__':
    cli = ArgumentParser(description=__doc__)
    choice = cli.add_mutually_exclusive_group(required=True)
    choice.add_argument('--check', type=Path)
    choice.add_argument('--write', type=Path)
    args = cli.parse_args()
    lines = ['// From assets-sources/turn_lamps.py. Radius, height (mm), keep at distance.',
             'export const LAMP_CUTS={']
    for name, shape in shapes.items():
        lines.append(draw(name, shape))
    output = '\n'.join(lines)+'\n} as const;\n'
    if args.write:
        args.write.write_text(output)
    else:
        assert args.check.read_text() == output
