"""Build one A22 wheel centre in millimetres. Run offline with build123d 0.15."""
from math import cos, sin, tau, hypot
from pathlib import Path
from sys import argv
import json
import build123d as cad

out = Path(argv[1])
out.mkdir(parents=True, exist_ok=True)

# CAD Z is the axle pointing out of the bus. Keep the slab behind the dish
# so the ten through cuts really expose a separate, dark brake backplate.
def spun(profile):
    section = cad.Face(cad.Wire.make_polygon([(r, 0, z) for r, z in profile]))
    return cad.Solid.revolve(section, 360, cad.Axis.Z)

def radial(i, radius):
    angle = i * tau / 10
    return (radius * cos(angle), radius * sin(angle))

def hexagon(r, z):
    return cad.Wire.make_polygon([(r*cos(tau*i/6),r*sin(tau*i/6),z) for i in range(6)])

# Rolled lip, dished web, projecting centre. The outer seat matches the
# last 0.68 R tyre ring. The maximum projection matches the old hub cover.
seat = 498 * .68
rim = spun([(0,172), (498*.105,172), (78,151), (145,151), (181,106), (272,106),
            (302,152), (seat,142), (seat,132), (307,139), (278,94),
            (175,94), (139,139), (0,139)])
punches = [cad.Solid.make_cylinder(37, 30, cad.Plane(origin=(*radial(i,226),84)))
           for i in range(10)]
rim = rim.cut(*punches)
backplate = cad.Solid.make_cylinder(272, 6, cad.Plane(origin=(0,0,72)))
nut = cad.Solid.loft([hexagon(19,151),hexagon(19,166),hexagon(15,170)],ruled=True)
nuts = [nut.translate((*radial(i+.5,114),0)) for i in range(10)]
assembly = cad.Compound(children=[rim, backplate, *nuts])
assert assembly.is_valid and len(assembly.solids()) == 12
assert abs(assembly.bounding_box().max.Z - 172) < 1e-5
cad.export_step(assembly, out/'centre.step')

# Read the silhouette and machining features from the final BREP. Planar
# front projection is enough for the bolt bevels. Leave the brake plate
# behind the perforations in 3D so their interiors shift as the wheel turns.
def clean(value):
    return round(value, 3) or 0

rings, holes = [], []
for edge in rim.edges():
    if edge.geom_type != cad.GeomType.CIRCLE:
        continue
    x,y,z = edge.arc_center
    r = edge.radius
    if hypot(x,y) < .001 and (z > 141 or abs(z-106)<.001):
        rings.append([clean(r),clean(z)])
    elif hypot(x,y)>0.01 and abs(z-106)<.001:
        holes.append([clean(x),clean(y),clean(r)])

rings.sort(reverse=True)
holes.sort()
assert len(rings)==7 and len(holes)==10 and rings[0]==[clean(seat),142],(rings,holes)
assert len({tuple(h) for h in holes})==10
top = nut.faces().sort_by(cad.Axis.Z)[-1]
hex_radius = max(v.X for v in top.vertices())
caps = sorted([[clean(item.center().X),clean(item.center().Y)] for item in nuts])
# Collapse only the shallow shoulder beneath the nuts to a frustum. The
# omitted station remains in the surface map as a chamfer boundary.
shoulder = rings.pop(-2)
data = dict(profile=rings,shoulder=shoulder[0],vents=holes,
            plate=[clean(backplate.bounding_box().max.X),clean(backplate.bounding_box().max.Z)],
            nuts=caps,hex=[clean(nut.bounding_box().max.X),clean(hex_radius)])
print(data)
with (out/'sg-a22-centre.js').open('w', encoding='utf-8') as f:
    f.write('// Generated from qa/wheel-pilot/build.py. Wheel-centred millimetres.\n')
    for key, values in data.items():
        f.write(f'export const {key}='+json.dumps(values,separators=(',',':'))+'\n')
