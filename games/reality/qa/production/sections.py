"""Carrick Reality section library. mm, X right, Y forward, Z up.

These are art dimensions, not engineering drawings. No installed add-on,
tessellation library or CAD object is needed by the web client.
"""
from math import sin, cos, pi, tau
from pathlib import Path
import json
import sys
import build123d as cad


def turn(rz):
    profile = cad.Face(cad.Wire.make_polygon([(r, 0, z) for r, z in rz]))
    return cad.Solid.revolve(profile, 360, cad.Axis.Z)


def tube(diameter, wall, length, bevel):
    r = diameter / 2
    assert 0 < bevel < min(wall / 2, length / 2) and wall < r
    b, t, i = bevel, length, r - wall
    return turn([(r-b, 0), (r, b), (r, t-b), (r-b, t),
                 (i+b, t), (i, t-b), (i, b), (i+b, 0)])


def channel(width, depth, wall, length, radius):
    # Open C section with rolled outer lips and radiused roots.
    assert width > 2*wall and depth > wall and 0 < 2*radius < wall
    points = [(0,0), (width,0), (width,depth), (width-wall,depth),
              (width-wall,wall), (wall,wall), (wall,depth), (0,depth)]
    profile = cad.Face(cad.Wire.make_polygon([(x-width/2,y,0) for x,y in points]))
    section = cad.Solid.extrude(profile,(0,0,length))
    return cad.fillet(section.edges().filter_by(cad.Axis.Z),radius)


def nut(flat, bore, height, bevel):
    assert 0 < bore < flat-4*bevel and 0 < 2*bevel < height
    def ring(z, w):
        radius = w / (2*cos(pi/6))
        p = [(radius*cos(i*tau/6), radius*sin(i*tau/6), z) for i in range(6)]
        return cad.Wire.make_polygon(p)
    shell = cad.Solid.loft([ring(0,flat-2*bevel),ring(bevel,flat),
                           ring(height-bevel,flat),ring(height,flat-2*bevel)],ruled=True)
    r = bore/2
    cut = turn([(0,-1),(r+bevel,-1),(r+bevel,0),(r,bevel),(r,height-bevel),
                (r+bevel,height),(r+bevel,height+1),(0,height+1)])
    return shell-cut


def hub(radius, thickness, bore, pitch, hole, count, bevel):
    # Turned outer returns, central boss, pilot and bolt circle.
    assert 3 <= count <= 16 and 0 < 2*bevel < thickness
    assert bore/2+2*thickness < pitch-hole/2 and pitch+hole/2+2*thickness < radius
    assert 2*pitch*sin(pi/count) > hole+2*bevel
    s, t, r, i = bevel, thickness, radius, bore/2
    body = turn([(i+s,0),(r-s,0),(r,s),(r,t*1.6-s),(r-s,t*1.6),
                 (r-t+s,t*1.6),(r-t,t*1.6-s),(r-t,t+s),(r-t-s,t),
                 (i+t+s,t),(i+t,t+s),(i+t,t*2-s),(i+t-s,t*2),(i+s,t*2),
                 (i,t*2-s),(i,s)])
    q = hole/2
    tool = turn([(0,-1),(q+s,-1),(q+s,0),(q,s),(q,t-s),(q+s,t),(q+s,t+1),(0,t+1)])
    for k in range(count):
        a = k*tau/count
        body -= cad.Pos(pitch*cos(a), pitch*sin(a), 0) * tool
    return body


def hinge(length, leaf, pin, gauge, clearance):
    assert pin > gauge > clearance > 0 and leaf > 4*pin
    outer = pin+2*(gauge+clearance)
    height = (length-2*clearance)/3
    def knuckle(i):
        # Pivot deliberately at x=y=0, not at the panel's centre.
        side = -1 if i % 2 == 0 else 1
        h = height - 2*clearance
        lug = tube(outer,gauge,height,clearance/2)
        tab = cad.Pos(side*(leaf+outer/2-gauge/2)/2,0,height/2)*cad.Box(
            leaf-outer/2+gauge/2,gauge,h)
        tab = cad.fillet(tab.edges().filter_by(cad.Axis.Y),gauge*.35)
        tab -= cad.Pos(side*(leaf-2*gauge),0,height/2)*cad.Rot(90,0,0)*cad.Cylinder(.91*gauge,3*gauge)
        return cad.Pos(0,0,i*(height+clearance))*(lug+tab)
    stem = turn([(0,-gauge*.5),(pin/2+gauge/2,-gauge*.5),(pin/2+gauge*.65,-gauge*.35),
                 (pin/2+gauge*.65,-clearance/2),(pin/2,-clearance/2),(pin/2,length),
                 (pin/2-clearance,length+clearance),(0,length+clearance)])
    return dict(lower=knuckle(0), moving=knuckle(1), upper=knuckle(2), pin=stem)


def clamp(bore, wall, depth, gap, eye):
    assert bore > 2*wall > eye > gap > 0 and depth > 2*eye
    # Full split and a drilled ear on both sides of the split.
    # Even where the corner rounds away, keep the complete bore clear.
    start = bore/2+eye*.5+wall*.28
    body = tube(bore+2*wall,wall,depth,wall*.11)
    ear = cad.Pos(start+1.5*eye,0,depth/2)*cad.Box(4*eye,2*wall+gap,depth*.91)
    ear = cad.fillet(ear.edges().filter_by(cad.Axis.Y),eye*.75)
    body += ear
    body -= cad.Pos(bore,0,depth/2)*cad.Box(2*bore,gap,2*depth)
    body -= cad.Pos(start+2*eye,0,depth/2)*cad.Rot(90,0,0)*cad.Cylinder(eye/2,6*wall)
    return body


def railing(span, height, diameter, wall, offset):
    assert span > 4*diameter and height > 3*diameter and 0 < 2*offset < span
    rail = tube(diameter,wall,span,.55)
    post = tube(diameter*.8,wall,height+diameter*.25,.55)
    # Keep the saddle under the uninterrupted top tube, including the
    # curved underside. Offset the tool 0.08 mm to avoid coincident faces.
    post -= cad.Pos(0,0,height)*cad.Rot(0,90,0)*cad.Cylinder(diameter/2+.08,diameter*2)
    return dict(left=cad.Pos(-span/2+offset,0,0)*post,
                right=cad.Pos(span/2-offset,0,0)*post,
                top=cad.Pos(-span/2,0,height)*cad.Rot(0,90,0)*rail)


def generate(spec):
    catalog = dict(tube=tube,channel=channel,nut=nut,hub=hub,hinge=hinge,clamp=clamp,railing=railing)
    for name, parameters in spec.items():
        body = catalog[name](**parameters)
        for tag,solid in (body if isinstance(body,dict) else {'body':body}).items():
            yield name+'.'+tag,solid


def pack(solid):
    assert solid.is_valid and len(solid.solids()) == 1 and solid.volume > 0
    verts, triangles = solid.tessellate(.016,angular_tolerance=.076)
    points, remap = {}, []
    for p in verts:
        v = tuple(round(float(x),6) or 0 for x in p)
        remap.append(points.setdefault(v,len(points)))
    faces = [[remap[k] for k in tri] for tri in triangles]
    return dict(xyz=list(points),tri=faces,volume=round(solid.volume,6))


if __name__ == '__main__':
    recipe = Path(sys.argv[1])
    out = Path(sys.argv[2])
    settings = json.loads(recipe.read_text(encoding="utf-8"))
    rows = {}
    for label, solid in generate(settings):
        rows[label]=pack(solid)
        print(label,len(rows[label]["tri"]),rows[label]["volume"])
        if '--step' in sys.argv:
            path=out.with_name(label+'.step')
            if path.exists():
                raise FileExistsError(path)
            cad.export_step(solid,str(path))
    with out.open('x',encoding='utf-8') as fp:
        json.dump(dict(version=cad.__version__,unit='mm',parts=rows),fp,separators=(',',':'))
