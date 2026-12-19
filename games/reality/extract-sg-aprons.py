"""Triangulate on-grade bus exchange aprons for the matching Singapore map.pbf.
Use pyosmium, Shapely 2.1 and GEOS 3.10 or newer. The geometry cache in
argument 2 is optional. Only pass an extract of the same OSM snapshot.
"""
import sys,json,math,gzip
from pathlib import Path
import shapely as sh
import osmium as osm
path=Path(__file__).parent/'dist'
class Yards(osm.SimpleHandler):
 def __init__(self):super().__init__();self.ways={}
 def way(self,w):
  if w.tags.get('amenity')!='bus_station' or not w.is_closed():return
  self.ways[str(w.id)]=[dict(w.tags),[[round((q.lon-103.82)*1112900),round((1.35-q.lat)*1105750)] for q in w.nodes if q.location.valid()]]
if len(sys.argv)>2:ways=json.loads(Path(sys.argv[2]).read_text())
else:
 data=Yards()
 data.apply_file(str(Path(sys.argv[1])/'map.pbf'),locations=True,idx='flex_mem')
 ways=data.ways
st,ls=json.load(gzip.open(path/'sg/transit.bin'))
terminal={k for o in ls for k in (o[3][0],o[3][-1]) if st[k][2].endswith((' Int',' Ter'))}
out=[]
for no,(t,a) in sorted(ways.items()):
 if t.get('amenity')!='bus_station' or len(a)<4 or t.get('layer','0')!='0':continue
 p=sh.Polygon(a).buffer(0)
 if p.area<42000 or p.geom_type!='Polygon':continue
 dist,code=min((p.distance(sh.Point(st[k][:2])),k)for k in terminal)
 if dist>320:continue
 p=p.simplify(1)
 coords=[];indices=[];ids={}
 for piece in sh.constrained_delaunay_triangles(p).geoms:
  for x,z in list(piece.exterior.coords)[:3]:
   q=round(x),round(z)
   if q not in ids:ids[q]=len(coords)//2;coords.extend(q)
   indices.append(ids[q])
 assert len(indices)%3==0 and len(coords)>5
 out.append([code,int(no),coords,indices])
print(len(out),[o[0]for o in out])
(path/'sg-aprons.js').write_text('// © OpenStreetMap contributors, ODbL. [station, way, decimetre coordinates, triangles]\nexport const aprons='+json.dumps(out,separators=(',',':'))+'\n')
