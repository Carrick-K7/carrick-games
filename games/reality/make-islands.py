"""Rebuild raised safety islands from the actual, profiled carriageways (Shapely 2)."""
import json,subprocess
from shapely.geometry import Point, LineString, Polygon, mapping
from shapely.ops import unary_union
from shapely import constrained_delaunay_triangles
from pathlib import Path
network=json.loads(subprocess.check_output(['node','--input-type=module','--eval',"""
import {createCanvas} from '@napi-rs/canvas'
globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {corners}=await import('./dist/city.js')
const {roads}=await import('./dist/geodata.js')
console.log(JSON.stringify({roads:roads.filter(w=>!w.deck).map(({p,w,k})=>[p,w,k]),corners:corners.map(b=>b.p)}))
"""]))
# If a flight of turns and the two main roads form an enclosed, car-free cell,
# keep its interior. Offsets and radius are simulation parameters, in metres.
zones=[(5,-6),(-311,-970),(-451,-1564),(-370,-2528),(-382,-3440),(170,-3330),(-1034,-6),(-1048,-650),(-1165,-1580),(-840,-1572),(835,-2560),(-863,-3743),(150,812)]
area=unary_union([Point(x,z).buffer(80) for x,z in zones])
links=[];floor=[]
for p,w,k in network['roads']:
 line=LineString(p)
 if not line.intersects(area.buffer(10)):continue
 floor.append(line.buffer(w+.27))
 if k.endswith('_link'):links.append(line.buffer(w+.6))
floor+= [Polygon(c).buffer(.25) for c in network['corners'] if area.intersects(Polygon(c))]
floor=unary_union(floor)
out=[]
for s in area.difference(floor).geoms:
 if s.area<24 or s.area>700 or s.intersects(area.boundary) or not any(s.intersects(t) for t in links):continue
 a=s.buffer(-1.15).buffer(.96,quad_segs=4).simplify(.069)
 if a.geom_type!='Polygon' or a.is_empty or a.area<16 or a.intersects(floor):continue
 verts=list(a.exterior.coords)[:-1]
 points=[[round(v,3) for v in p] for p in verts]
 ix=[verts.index(q) for t in constrained_delaunay_triangles(a).geoms for q in list(t.exterior.coords)[:3]]
 if abs(sum(Polygon([points[i] for i in ix[k:k+3]]).area for k in range(0,len(ix),3))-a.area)>.8:continue
 out.append([points,ix,[round(q,2) for q in a.representative_point().coords[0]]])
Path('dist/islands.js').write_text('// Derived from the model footprint. Run make-islands.py after road edits.\nexport const islands='+json.dumps(out,separators=(',',':'))+'\n')
print(len(out),'islands', [o[2] for o in out])
