"""Profile knife and inlay for the eight low and occasional tables, in mm.
Run with build123d 0.15.0. X measures inwards from the eased edge, Y up.
Check the complete solid, then emit only the curved section used by the mill.
"""
from argparse import ArgumentParser
from pathlib import Path
from json import dumps
import build123d as b

# The inner stile and brass sit flush with the floating centre. The line
# cut into the fascia and the sweep beneath it belong to the same blank.
square = [(56, -.95), (55.36, -.95), (54.64, 0), (41.4, 0),
          (41.4, -2.8), (39.6, -2.8), (39.6, 0), (5.2, 0)]
rim = b.ThreePointArc((5.2, 0), (1.52304474, -1.52304474), (0, -5.2))
bead = [(0, -5.2), (0, -13.4), (1.35, -14.4), (1.35, -15.65),
        (0, -16.55), (0, -19.1)]
slope = b.Bezier((0, -19.1), (0, -27.2), (19.55, -28.8), (24.1, -34.7))
heel = b.Bezier((24.1, -34.7), (27.8, -39.5), (24, -46), (32.2, -46))
sole = [(32.2, -46), (56, -46)]
wire = b.Wire([*b.Polyline(square).edges(), *rim.edges(), *b.Polyline(bead).edges(),
               *slope.edges(), *heel.edges(), *b.Polyline(sole + [square[0]]).edges()])
blank = b.extrude(b.Face(wire), amount=520, dir=(0,0,1))
line = b.Box(1.8, 2.8, 520).translate((40.5, -1.4, 260))
assert blank.is_valid and len(blank.solids()) == 1
finished = blank + line
assert finished.is_valid and len(finished.solids()) == 1
assert abs(finished.volume - blank.volume - line.volume) < .0001
assert (finished.bounding_box().size-b.Vector(56,46,520)).length < .00001

def sample(curve, n):
    return [(round(p.X, 5), round(p.Y, 5)) for p in
            (curve.position_at(i/n) for i in range(1,n))]

def emit():
    out = ['// From assets-sources/plane_salon.py. Inset and height relative to the finished top, mm.']
    for name, n in [('FINE',12), ('ROOM',3)]:
        points = (square+sample(rim,n)+bead+sample(slope,n)+[(24.1,-34.7)]
                  +sample(heel,n)+sole)
        measured = b.Polygon(*points, align=None).area
        error = abs(1-520*measured/blank.volume)
        print(name, 'profile mm²', round(measured,4), 'area error', round(100*error,5),'%')
        assert error < (.00042 if n == 12 else .006)
        out.append('export const '+name+'_CUT = '+dumps(points,separators=(',',':'))+' as const;')
    return '\n'.join(out)+'\n'

if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--write', type=Path)
    mode.add_argument('--check', type=Path)
    args = parser.parse_args()
    section = emit()
    if args.write:
        args.write.write_text(section)
    else:
        assert args.check.read_text() == section
