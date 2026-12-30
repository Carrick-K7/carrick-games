"""Bedside cabinet, book-matched leaves and a solid brass pull.
Dimensions in millimetres, datum at the centre of the top in plan.
The drawing looks down the cabinet, with positive Y towards the room.
The gripping surface follows the tangent of the two swept returns.
"""
from argparse import ArgumentParser
from json import dumps
from math import pi
from pathlib import Path
import build123d as b


def rows(line, count):
    ans = []
    for j in range(count+1):
        point, tangent = line.position_at(j/count), line.tangent_at(j/count)
        ans.append([round(point.X, 6), round(point.Y, 6),
                    round(tangent.X, 9), round(tangent.Y, 9), int(j % 3 == 0)])
    return ans


def make():
    # A matched pair of bent leaves. Cut the reverse straight for the
    # dovetailed drawer sides. Measure the whole piece before edge routing.
    cheek = b.Bezier((-308, 272), (-121, 290), (121, 290), (308, 272))
    rear = b.Polyline((308, 272), (308, 248), (-308, 248), (-308, 272))
    drawer = b.extrude(b.Face(b.Wire([cheek, *rear.edges()])), amount=186)
    # Connected G1 curves. The mouth of each mounting socket penetrates
    # the bronze button, leaving a continuous section through the joint.
    a = b.Bezier((-87, 290), (-87, 312), (-69, 315), (-51, 316))
    c = b.Bezier((-51, 316), (-33, 317), (33, 317), (51, 316))
    e = b.Bezier((51, 316), (69, 315), (87, 312), (87, 290))
    circle = b.Plane(origin=(-87, 290, 0), x_dir=(1, 0, 0), z_dir=(0, 1, 0)) * b.Circle(5.8)
    bar = b.sweep(circle, path=b.Wire([a, c, e]))
    for solid in (drawer, bar):
        assert solid.is_valid and len(solid.solids()) == 1 and solid.volume > 0
    assert abs(bar.volume/pi/5.8**2-(a.length+c.length+e.length)) < .01
    return dict(blade=rows(cheek, 96), bow=rows(a, 27)+rows(c, 24)[1:]+rows(e, 27)[1:],
                rawVolume=round(drawer.volume, 3), pullVolume=round(bar.volume, 3))


def output():
    data = make()
    print('Front blank and single pull mm3', data['rawVolume'], data['pullVolume'])
    return ('// build123d 0.15.0, mm. Rebuild with assets-sources/sweep_stand.py.\n'
            + 'export const standCuts=' + dumps(data, separators=(',', ':')) + ' as const;\n')


if __name__ == '__main__':
    cli = ArgumentParser()
    mode = cli.add_mutually_exclusive_group(required=True)
    for op in ['--write', '--check']:
        mode.add_argument(op, type=Path)
    args = cli.parse_args()
    content = output()
    if args.write:
        args.write.write_text(content, encoding='utf-8')
    elif args.check.read_text(encoding='utf-8') != content:
        raise SystemExit('Cabinet section table differs')
