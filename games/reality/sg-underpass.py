"""Open ground floor passages under buildings serving the affected interchanges.
Use the original outer ring, reserve space around access roads and bus paths.
All input is the compiled SG snapshot. Output is a JSON-compatible JS module.
"""
import re,gzip,json,math
from pathlib import Path
from shapely import STRtree
from shapely.geometry import LineString,Polygon,Point
from shapely.ops import substring,unary_union
root=Path(__file__).parent
d=root/'dist'
load=lambda key:json.load(gzip.open(d/'sg'/f'{key}.bin'))
blocks=load('blocks')
stops,lines=load('transit')
links=load('links')
names,ways,*_=load('roads')
ways.extend(json.loads((d/'sg-priority.js').read_text().split('()=>')[1]))
audit=json.loads((root/'sg-bays-audit.json').read_text())
def points(p):return list(zip(p[::2],p[1::2]))
def flat(curve):return [round(x)/10 for p in curve.coords for x in p]
codes={113074:'69009',118733:'69009',124020:'24009',123909:'22009',19996:'22609',86884:'84009',20118:'75009',88350:'59009',122515:'53009',8663:'43009',95076:'14009',121857:'67009',121856:'67009',121858:'67009',102491:'',81967:'46009',37843:'47009',77970:'46009',16472:''}
paths=[]
for e in audit:
 if e['action']=='retain' or e['key']in ('123/0/39','14519-14521'):continue
 p=LineString(points(links[e['key']]))
 if e['action']=='terminal':
  p=substring(p,0,10*e['span']) if e['first']else substring(p,max(0,p.length-10*e['span']),p.length)
 paths.append(p)
roads=[LineString(points(w[5]))for w in ways]
tree=STRtree(roads)
result={}
for idx,code in codes.items():
 block=blocks[idx]
 ring=Polygon(points(block[3])).buffer(0)
 reserve=[p.buffer(48)for p in paths if p.intersects(ring)]
 if not reserve:continue
 for j in tree.query(ring.buffer(44)):
  w=ways[j]
  if w[0]>6 or w[3]&2 or w[6]<-2:continue
  reserve.append(roads[j].buffer(max(37,w[1]/2+15)))
 openSpace=unary_union(reserve)
 spare=ring.difference(openSpace).simplify(4)
 shop=[]
 for p in getattr(spare,'geoms',[spare]):
  if p.area<1100 or p.is_empty:continue
  shop.append([flat(p.exterior),*[flat(r) for r in p.interiors]])
 # Columns and strip lighting in the inset ceiling, clear of wheel paths.
 columns=[];lighting=[]
 x,z,u,v=map(int,ring.bounds)
 for X in range(x+54,u,130):
  for Z in range(z+48,v,110):
   p=Point(X,Z)
   if not ring.contains(p):continue
   if spare.contains(p):continue
   lighting.append([X/10,Z/10])
   if openSpace.distance(p)==0 and min([p.distance(a)for a in paths])>51 and not any(roads[j].distance(p)<max(39,ways[j][1]/2+9) for j in tree.query(p.buffer(195))if ways[j][0]<=6):columns.append([X/10,Z/10])
 label=stops[code][2] if code else ''
 result[idx]=[label,shop,columns,lighting]
print(len(result),'ground-floor openings',sum(len(a[3]) for a in result.values()),'ceiling fixtures')
(d/'sg-passages.js').write_text('// OSM footprints and inferred ground-floor openings. See sg-underpass.py.\nexport const passages='+json.dumps(result,separators=(',',':'))+'\n')

