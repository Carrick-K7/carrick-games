"""Detailed rolling gear for SG A22. Build123d 0.15.0, millimetres.

The axle is local Z. The game revolves the extracted analytic stations
with different segment counts on screen. No STEP or CAD runtime is needed.
"""
from math import cos, sin, hypot, tau
import json
from pathlib import Path
from sys import argv
import build123d as cad

target = Path(argv[1])
target.mkdir(exist_ok=True, parents=True)
centre = 498 * .68

def turn(section):
    face = cad.Face(cad.Wire.make_polygon([(r, 0, z) for r,z in section]))
    result = cad.Solid.revolve(face, 360, cad.Axis.Z)
    assert result.is_valid
    return result

def radial(i, radius, count=10):
    angle = i * tau / count
    return (radius*cos(angle), radius*sin(angle), 0)

def ring(radius, z, n=6):
    return cad.Wire.make_polygon([(r[0],r[1],z) for r in (radial(i,radius,n) for i in range(n))])

def fastener(z):
    base = cad.Solid.make_cylinder(21, 2, cad.Plane(origin=(0,0,z)))
    # A projection of 20.4 mm at this bolt circle would exceed the
    # original wheel's swept envelope at small steering angles.
    hexagon = cad.Solid.loft([ring(19,z+2),ring(19,z+12),ring(15,z+15)], ruled=True)
    thread = cad.Solid.make_cylinder(9, .75, cad.Plane(origin=(0,0,z+15)))
    return cad.Compound(children=[base,hexagon,thread])

def clean(value):
    return round(value, 4) or 0

def circles(body):
    out = {}
    for e in body.edges():
        if e.geom_type == cad.GeomType.CIRCLE:
            x,y,z = e.arc_center
            if hypot(x,y)<.00001:
                out[(clean(e.radius),clean(z))] = True
    return out

def stations(section,body):
    saved = circles(body)
    points = [(clean(r),clean(z)) for r,z in section if r>0]
    assert all(k in saved for k in points), (points,saved)
    return points

def validate(parts):
    for i,a in enumerate(parts):
        assert a.is_valid and a.volume>0
        for b in parts[:i]:
            assert (a & b).volume<.00001

# Four continuous rain channels lie between five bearing strips. The
# outside shoulder stays inside the old 498 / 460.65 mm tangent.
tread = [
    (centre,-142),(445,-142),(460.65,-142),(482,-117),(495,-103.66),
    (498,-95.5)
]
for axial in (-64,-22,22,64):
    tread += [(498,axial-5.9),(487,axial-3.8),(487,axial+3.8),(498,axial+5.9)]
tread += [(498,95.5),(495,103.66),(482,117),(460.65,139),
          (447,142),(430,141),(428,142),(419,141),(371,141),
          (367,142),(361,142),(358,140),(351,142),(centre,142)]
tyre = turn(tread)
assert abs(tyre.bounding_box().size.Z-284)<.00001
out = dict(tread=stations(tread,tyre))
def build(drive):
    axle = 'drive' if drive else 'front'
    web = 58 if drive else 106
    seat = 75 if drive else 151
    face = [(centre,142),(322,146.12),(311,149.65),(304,152),(302,152),
            (296,148),(276,web+6),(272,web),(181,web),
            (177,web+4),(145,seat),(78,seat)]
    if drive:
        face += [(75,97),(72,107),(61,107),(58,126),(53,133),(43,133),(42,134),(0,134)]
    else:
        face += [(52.29,172),(0,172)]
    back = [(0,seat-12),(139,seat-12),(175,web-12),(278,web-12),
            (307,139),(centre,132)]
    blank = turn(face+back)
    # Each hole has a true 2 x 2 mm chamfer on the visible side.
    punch = turn([(0,web-14),(37,web-14),(37,web-2),(41,web+2),(0,web+2)])
    wheel = blank.cut(*[punch.translate(radial(i,226)) for i in range(10)])
    backs = cad.Solid.make_cylinder(272, 6, cad.Plane(origin=(0,0,web-34)))
    stud = fastener(seat)
    nuts = [stud.translate(radial(i+.5,114)) for i in range(10)]
    parts = [tyre,wheel,backs,*nuts]
    validate(parts)
    assembly = cad.Compound(children=parts)
    assert assembly.is_valid and len(assembly.solids())==33
    extent = assembly.bounding_box()
    assert abs(extent.max.Z - (142+10 if drive else 172))<.00001
    assert abs(extent.min.Z+142)<.00001
    vents={}
    for edge in wheel.edges():
        if edge.geom_type!=cad.GeomType.CIRCLE:
            continue
        x,y,z=edge.arc_center
        if abs(hypot(x,y)-226)>.0001:
            continue
        vents.setdefault((clean(x),clean(y)),[]).append((clean(edge.radius),clean(z)))
    assert len(vents)==10
    for profile in vents.values():
        assert sorted(set(profile))==[(37,web-12),(37,web-2),(39,web)]
    out[axle] = dict(rings=stations(face,wheel),
        punch=sorted(set(profile),key=lambda pair:-pair[1]),
        plate=[clean(backs.bounding_box().max.X),clean(backs.bounding_box().max.Z)],
        cap=[clean(top.bounding_box().max.Z) for top in stud.solids()],
        hex=[clean(max(v.X for v in f.vertices())) for f in [stud.solids()[1].faces().sort_by(cad.Axis.Z)[i] for i in (0,-1)]])
    if drive:
        out['vents']=sorted(vents)
        out['nuts']=sorted((clean(n.bounding_box().center().X),clean(n.bounding_box().center().Y)) for n in nuts)
    else:
        assert out['vents']==sorted(vents)
    print(axle,len(assembly.solids()),'solids',len(vents),'holes',extent)
    if '--step' in argv:
        cad.export_step(assembly,target/(axle+'.step'))

build(True)
build(False)
with (target/'sg-a22-press.js').open('x',encoding='utf8') as f:
    f.write('// qa/wheel-pilot/press.py, build123d. Units are millimetres.\n')
    for name,values in out.items():
        f.write('export const '+name+'='+json.dumps(values,separators=(',',':'))+'\n')
