"""Two pieces of sanitary ware, in millimetres. Run with build123d 0.15.

Every station describes BOTH semi-axes and the shared elevation. Lofting
two independent arc-length parameterisations would twist the roll. We
sample one spatial Bezier instead, then measure both principal sections
against their own exact planar faces. The open annular bore is retained.
"""
from argparse import ArgumentParser
from json import dumps
from math import pi
from pathlib import Path
import build123d as cad


def course(east):
    # Steps, handles, end. Start inside the waste, follow the underside,
    # turn up at the foot, roll over the rim and return down the inside.
    bore = 28 if east else 24
    seat = 22 if east else 18
    a, b = (103, 89) if east else (122, 94)
    c, d = (119, 102) if east else (139, 107)
    slope = (d-b)/(c-a)
    heel = ((190-d-7)/(246-c-10)) if east else ((204-d-7)/(276-c-10))
    lead = (bore, 7, bore)
    underside = [
        (4, (bore, 5, bore), (bore+1, 4, bore+1), (bore+3, 4, bore+3)),
        (8, (bore+20, 4, bore+20), (a-16, 6, b-11), (a-6, 6, b-4)),
        (5, (a-2, 6, b-1.2), (a-4, 0, b-4*slope), (a, 0, b)),
        (1, (c, 0, d)),
        (5, (c+5, 0, d+5*slope), (c+4, 6, d+7-6*heel), (c+10, 6, d+7)),
    ]
    # East. A taller, slightly flared cup with a generous rolled edge.
    if east:
        wall = [
            (26, (246, 6, 190), (320, 143, 251), (320, 169, 251)),
            (9, (320, 174.52, 251), (316, 179, 247), (311, 179, 242)),
            (9, (306, 179, 237), (302, 175, 233), (302, 170, 233)),
            (26, (302, 153, 233), (240, 46, 189), (149, 40, 116)),
            (12, (103.5, 37, 79.5), (57, 22, 57), (38, 22, 38)),
        ]
    # Suite. Broad shallow body. The reflected light tightens into a
    # smaller radius along the lip of each of the pair.
    else:
        wall = [
            (26, (276, 6, 204), (320, 124, 231), (320, 153, 231)),
            (9, (320, 157, 231), (317, 160, 228), (313, 160, 224)),
            (9, (309.1, 160, 220.1), (306, 157, 217), (306, 153, 217)),
            (26, (306, 130, 217), (257, 40, 191), (164, 35, 120)),
            (12, (117.5, 32.5, 84.5), (55, 18, 55), (34, 18, 34)),
        ]
    throat = [
        (6, (bore+5, seat, bore+5), (bore, seat-2, bore), (bore, seat-6, bore)),
        (1, lead),
    ]
    return lead, underside + wall + throat


def die(east):
    lead, spans = course(east)
    faces = []
    for axis in (0, 2):
        here = lead
        edges = []
        for steps, *ends in spans:
            pts = [(p[axis], p[1]) for p in [here, *ends]]
            edges.append(cad.Edge.make_line(*pts) if steps == 1 else cad.Bezier(*pts))
            here = ends[-1]
        face = cad.Face(cad.Wire(edges))
        assert face.is_valid and face.area > 3000
        spun = cad.Solid.revolve(face, 360, cad.Axis.Y)
        assert spun.is_valid and spun.volume > 1e6
        faces.append(face.area)

    here = lead
    rings = []
    last = None
    for steps, *ends in spans:
        pts = (here, *ends)
        line = cad.Edge.make_line(*pts) if steps == 1 else cad.Bezier(*pts)
        start = line.tangent_at(0)
        if last is not None:
            assert start.dot(last) > .9999999, (here, last, start)
        for j in range(steps):
            p = line.position_at(j/steps)
            t = line.tangent_at(j/steps)
            rings.append([round(v, 6) for v in [*p, *t]])
        here = ends[-1]
        last = line.tangent_at(1)
    assert last.dot(cad.Vector(0, -1, 0)) > .9999999
    pairs = list(zip(rings, rings[1:]+rings[:1]))
    for axis, exact in zip((0, 2), faces):
        area = sum(p[axis]*q[1]-p[1]*q[axis] for p, q in pairs)*.5
        assert abs(area/exact-1) < .002, (axis, area, exact)
    # Integrate the area of the ruled elliptical sections.
    cubic = sum(pi*(p[0]*p[2]+(p[0]+q[0])*(p[2]+q[2])+q[0]*q[2])*(q[1]-p[1])/6 for p,q in pairs)
    assert 2e6 < cubic < 14e6
    print('east' if east else 'suite', len(rings), 'rings, clay volume', round(cubic/1e6, 3), 'litres')
    return rings


def main():
    cli = ArgumentParser()
    cli.add_argument('target', type=Path)
    cli.add_argument('--check', action='store_true')
    args = cli.parse_args()
    profiles = [die(side) for side in [False, True]]
    out = '// Generated with assets-sources/throw_basins.py. Radius X, height, radius Z (mm), unit tangent.\n'
    for name, rings in zip(('PEARL_RINGS','JADE_RINGS'), profiles):
        out += 'export const '+name+':readonly (readonly number[])[]=[\n'
        out += ''.join('  '+dumps(row, separators=(',', ':'))+',\n' for row in rings)+'];\n'
    if args.check:
        assert args.target.read_bytes() == out.encode()
    else:
        args.target.write_bytes(out.encode())


if __name__ == '__main__':
    main()
