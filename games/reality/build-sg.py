"""Pack SG rows into gzip blocks. Input is the raw directory described in DATA.md."""
import os,sys,pickle,math,json,csv,gzip,re,collections,time
import numpy as np,shapely as sh, mapbox_earcut as ear,polyline
from shapely.geometry import shape,LineString,Polygon,Point,box
from shapely.ops import transform,polygonize
from shapely.affinity import affine_transform
from pathlib import Path
import argparse
cli=argparse.ArgumentParser()
cli.add_argument('source',type=Path)
cli.add_argument('--lineage',type=Path,help='Only compare the current road/building files and write their origin indices here.')
opts=cli.parse_args()
lineage=opts.lineage.resolve() if opts.lineage else None
block_refs=[];road_refs=[]
path=Path(__file__).parent/'dist'/'sg'
path.mkdir(exist_ok=True)
os.chdir(opts.source)
whole=Path("whole")
def save(k,d):
 b=json.dumps(d,ensure_ascii=False,separators=(',',':')).encode()
 (path/(k+'.bin')).write_bytes(gzip.compress(b,compresslevel=6,mtime=0))
 print(k,len(d),len(b),(path/(k+'.bin')).stat().st_size,flush=True)
X,Z=111290,110575
def meter(a,b):return [(a-103.82)*X,(1.35-b)*Z]
def aff(s):return affine_transform(s,[X,0,0,-Z,-103.82*X,1.35*Z])
def flat(l):return [round(x*10)for p in l for x in p[:2]]
def read():
 with open(whole/'features.dat','rb')as f:
  while True:
   try:yield pickle.load(f)
   except EOFError:return
def polys(g):
 if g.geom_type=='Polygon':
  if not g.is_empty:yield g
 elif hasattr(g,'geoms'):
  for d in g.geoms:yield from polys(d)
def mesh(g):
 for pg in polys(g):
  if pg.area<2:continue
  a=[];e=[]
  for ring in [pg.exterior,*pg.interiors]:
   a.extend(list(ring.coords)[:-1]);e.append(len(a))
  tri=ear.triangulate_float64(np.array(a),np.array(e,np.uint32)).tolist()
  if tri:yield flat(a),tri
zones=json.load(open('zones.geojson'))['features']
zlist=[(z['properties']['SUBZONE_N'],z['properties']['PLN_AREA_N'],aff(shape(z['geometry'])).buffer(0))for z in zones]
gov=sh.union_all([p for _,_,p in zlist],grid_size=.05).buffer(0)
sh.prepare(gov)
coasts=[LineString(a)for k,i,t,a in read() if k=='coast' and len(a)>1]
raw=list(polygonize(coasts))
land=[]
for pol in raw:
 pg=aff(pol)
 if pg.area>200 and gov.contains(pg.representative_point()):land.append(pg)
print('OSM land',len(raw),len(land),sum(p.area for p in land)/1e6,flush=True)
if not land or max(p.area for p in land)<5e8:land=list(polys(gov))
land=sh.union_all(land).buffer(0).simplify(.86)
extra,ways=pickle.load(open(whole/'extra.dat','rb'))
multi=[];dupe=set()
for i,t,refs in extra:
 if not any(r in ways for r,_ in refs) or i==536780:continue
 out=list(polygonize([LineString(ways[r])for r,k in refs if k!='inner' and r in ways and len(ways[r])>=2]))
 if not out:continue
 holes=list(polygonize([LineString(ways[r]) for r,k in refs if k=='inner' and r in ways and len(ways[r])>=2]))
 for pg in out:
  if pg.area<1e-12:continue
  p=aff(pg).buffer(0)
  for h in holes:
   hole=aff(h).buffer(0)
   if p.contains(hole):p=p.difference(hole)
  if p.is_empty:continue
  multi.append(('b' if 'building' in t else 'park',-i,t,p))
  dupe.update(r for r,k in refs if k!='inner')
sg=land.buffer(24);sh.prepare(sg)
sgr=sg.buffer(240);sh.prepare(sgr)
def touches(p,area=sg):
 return bool(sh.contains_xy(area,p[0],p[1]))
hdb={}
def street(s):
 table=dict(zip('ROAD STREET AVENUE CRESCENT CLOSE DRIVE TERRACE LANE UPPER LOWER NORTH SOUTH CENTRAL HEIGHTS PLACE JALAN LORONG MARKET BUKIT BOULEVARD PARK COURT SQUARE COMMONWEALTH GARDENS MOUNT TAMAN'.split(),'RD ST AVE CRES CL DR TER LANE UPP LOWER NTH STH CTRL HTS PL JLN LOR MKT BT BLVD PK CT SQ C\'WEALTH GDNS MT TMN'.split()))
 return ' '.join(table.get(a,a)for a in s.upper().split())
for r in csv.DictReader(open('hdb.csv')):hdb[r['blk_no'],street(r['street'])]=int(r['max_floor_lvl'])
cnt=collections.Counter()
bld=[];roads=[];parks=[];water=[];poi=[];sigs=[];names={'':0};routes=[];runways=[]
def val(s,d=0):
 if not s:return d
 m=re.search(r'-?[0-9]+(?:\.[0-9]+)?',s)
 return float(m[0]) if m else d
def nm(s):return names.setdefault(s,len(names))
def pl(t,q):
 n=t.get('name:en',t.get('name',''))
 if not n or len(n)>89 or n.isdigit():return
 cat=t.get('tourism') or t.get('amenity') or t.get('shop') or t.get('railway') or t.get('building') or t.get('leisure') or t.get('place')
 if cat in ('parking','toilets','bench','bicycle_parking','yes','shelter','apartments','gate','vending_machine','recycling',None):return
 poi.append([n,t.get('name:zh',''),cat,*map(round,q)])
def feature(k,i,t,p):
 m=p.centroid
 if m.is_empty:return
 q=(m.x,m.y)
 if not touches(q,sgr):return
 if k=='b':
  if not touches(q):return
  b=t.get('building','yes')
  if b in ('roof','carport','construction','ruins','no','proposed','bridge','greenhouse','tent','hut')or t.get('location')=='underground' or val(t.get('layer'))<0 or p.area<12:return
  pl(t,q)
  if i==116800998:return
  lv=val(t.get('building:levels'))
  hh=hdb.get((t.get('addr:housenumber','').upper(),street(t.get('addr:street',''))))
  h=val(t.get('height'))
  use=1 if hh or b in ('apartments','residential','dormitory') else 2 if b in ('commercial','office','retail','hotel','bank','hospital','mall') else 3 if b in ('industrial','warehouse','factory','hangar','parking') else 4 if b in ('school','college','university','kindergarten') else 0
  if h>0:origin='taggedHeight'
  elif hh:h=hh*3.05+.9;origin='hdbFloors'
  elif lv:h=lv*(3.15 if use==1 else 3.62)+.6;origin='osmFloors'
  else:
   origin='estimated'
   h=[(6.8+abs(i)%3) if p.area<330 else 11.6+abs(i)%6,27+3.05*(i%7),18+4*(i%6),9+i%7,12+i%4][use]
  cnt[origin]+=1
  h=max(2.5,min(310,h))
  base=max(0,val(t.get('min_height')) or val(t.get('building:min_level'))*3.18)
  if base>=h:base=0
  if h>35 and use==0:use=1
  for a,tri in mesh(p.simplify(.28)):
   bld.append([use,round(h*10),round(base*10),a,tri])
   if lineage:block_refs.append((i,origin))
 else:
  nature=t.get('natural');u=t.get('landuse');l=t.get('leisure')
  if nature in ('water','bay')or t.get('water') or t.get('waterway')=='riverbank' or u in ('reservoir','basin'):
   if p.area>=46 and p.area<90000000:water.append(p.buffer(0))
   return
  c=1 if nature in ('wood','scrub','wetland','tree_row')or u=='forest' else 2 if l in ('park','pitch','garden','golf_course','recreation_ground','nature_reserve')or nature in ('grassland','heath')or u in ('meadow','grass','recreation_ground','village_green','orchard')else 3 if nature in ('beach','sand') else 4 if u in ('industrial','port','construction','quarry')or t.get('aeroway')in ('apron','taxiway','terminal')else 0
  if not c or p.area<35 or not sg.intersects(p):return
  if l:pl(t,q)
  parks.append((c,p.buffer(0).simplify(.68)))
def road(i,t,a):
 h=t['highway'];base=h.replace('_link','')
 if h in ('construction','steps','cycleway','footway','track','corridor','crossing','bus_stop','platform','elevator','path','proposed'):return
 if t.get('access')=='no' or t.get('service')in ('parking_aisle','drive-through','emergency_access')or t.get('location') in ('indoor','underground') and h=='service':return
 if not any(touches(a[j],sgr)for j in (0,-1)):return
 if not any(touches(a[j],sg)for j in (0,-1,len(a)//2)) and not t.get('bridge') and not t.get('tunnel'):return
 cls={'motorway':0,'trunk':1,'primary':2,'secondary':3,'tertiary':4,'residential':5,'living_street':5,'unclassified':5,'busway':6,'service':6,'pedestrian':7}.get(base,6)
 if t.get('oneway')=='-1':a.reverse()
 one=int(t.get('oneway') in('yes','true','-1','1') or t.get('junction')=='roundabout' or h=='motorway')
 bridge=int(t.get('bridge','no')!='no')
 tunnel=int(t.get('tunnel','no')!='no' and t.get('tunnel')!='building_passage')
 link=int('_link' in h)
 n=max(1,min(8,int(val(t.get('lanes'),1 if link or cls>=6 else ([4,3,3,2,2,1][cls] if one else [6,6,4,4,2,2][cls])))))
 w=val(t.get('width'),max(4.4 if cls>=6 else 3.75,n*(3.54 if cls<2 else 3.27 if cls<5 else 2.98)))
 name=t.get('name:en',t.get('name',''))
 x=flat(a)
 if len(x)<4:return
 roads.append([cls,round(min(36,max(2.2,w))*10),n,one+2*bridge+4*tunnel+8*link+16*int(t.get('access')in ('private','restricted','customers')),nm(name),x,int(val(t.get('layer')))])
 if lineage:road_refs.append(i)
for k,i,t,coords in read():
 a=[meter(*q) for q in coords]
 if k=='r':road(i,t,a)
 elif k=='poi':
  if touches(a[0]):pl(t,a[0])
 elif k=='signal':
  if touches(a[0]):sigs.append(flat(a))
 elif k in ('b','park') and i not in dupe:
  if t.get('aeroway') in ('runway','taxiway') and coords[0]!=coords[-1] and touches(a[0],sgr):
   runways.append([int(t['aeroway']=='runway'),flat(a)]);continue
  if len(a)<4 or a[0]!=a[-1]:continue
  feature(k,i,t,Polygon(a))
for f in multi:feature(*f)
print('Bld',dict(cnt),'Rds',len(roads),'water',len(water),'parks',len(parks),'access',len(poi),flush=True)
if lineage:
 # The old data files lack source IDs. Prove the geometry, floor and height
 # of every entry match the original snapshot before assigning any ID.
 source_blocks=json.loads(gzip.decompress((path/'blocks.bin').read_bytes()))
 source_names,source_roads,_,_=json.loads(gzip.decompress((path/'roads.bin').read_bytes()))
 assert list(names)==source_names and len(source_roads)==len(roads)
 assert len(source_blocks)==len(bld),(len(source_blocks),len(bld))
 mismatched=[i for i,(a,b) in enumerate(zip(roads,source_roads)) if a!=b]
 assert not mismatched,('roads',len(mismatched),mismatched[:10])
 mismatched=[i for i,(a,b) in enumerate(zip(bld,source_blocks)) if a[:4]!=b[:4]]
 assert not mismatched,('blocks',len(mismatched),mismatched[:10])
 kinds=['estimated','taggedHeight','hdbFloors','osmFloors']
 origins=dict(roads=road_refs,blocks=[i for i,_ in block_refs],kinds=kinds,
              heights=''.join(str(kinds.index(k)) for _,k in block_refs))
 lineage.write_bytes(gzip.compress(json.dumps(origins,separators=(',',':')).encode(),compresslevel=9,mtime=0))
 print('Verified road IDs and height sources',len(road_refs),len(block_refs),flush=True)
 sys.exit(0)
save('roads',[list(names),roads,sigs,runways])
save('blocks',bld)
save('places',poi)
lake=sh.union_all(water,grid_size=.1).buffer(0).intersection(land).simplify(.64)
def cells(g,c,sz):
 for p in polys(g):
  if p.area<2:continue
  l,t,r,b=p.bounds
  for x in range(math.floor(l/sz)*sz,math.ceil(r/sz)*sz,sz):
   for z in range(math.floor(t/sz)*sz,math.ceil(b/sz)*sz,sz):
    part=p if l>=x and t>=z and r<=x+sz and b<=z+sz else sh.clip_by_rect(p,x,z,x+sz,z+sz)
    for a,tri in mesh(part):yield [c,a,tri]
ground=list(cells(land,0,600))+list(cells(lake,5,480))
for c,p in parks:
 ground.extend(cells(p,c,430))
def rings(g):
 return [[flat(p.exterior.coords)]+[flat(r.coords)for r in p.interiors]for p in polys(g) if p.area>160]
save('land',[ground,rings(land.simplify(3)),rings(lake.simplify(2)),[[n,a,*map(round,p.representative_point().coords[0])]for n,a,p in zlist]])
stops=json.load(open('stops.json'));services=json.load(open('services.json'));lines=json.load(open('routes.json'))
for k,p in stops.items():stops[k]=[*flat([meter(*p[:2])]),p[2],p[3]]
for no,d in services.items():
 for j,ids in enumerate(d['routes']):
  if no not in lines or len(lines[no])<=j or not lines[no][j] or len(ids)<2:continue
  pts=[meter(b,a)for a,b in polyline.decode(lines[no][j])]
  if len(pts)<2 or any(k not in stops for k in ids):continue
  routes.append([no,j,d['name'],ids,flat(pts)])
save('transit',[stops,routes])
stats=dict(cnt,roads=len(roads),buildings=len(bld),roadNames=len(names)-1,stops=len(stops),directions=len(routes),lines=len(set(r[0]for r in routes)),signals=len(sigs),pois=len(poi),zones=len(zlist),islands=len(list(polys(land))),area=round(land.area/1e6,1))
print(stats)
(path/'stats.json').write_text(json.dumps(stats))

