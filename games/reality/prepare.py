"""Regenerate the subdistrict from whole.osm and boundary.osm (OSM relation 9281969), districtCM.json, district3d.json and Che et al. grid 2265.
Usage: python prepare.py <input directory> [geojson output]
Requires numpy, shapely >=2, pyproj, mapbox-earcut and pyshp.
No downloads at runtime. WGS84 east and south are the scene X/Z axes, in metres.
"""
import xml.etree.ElementTree as et,collections,sys,math,struct,zipfile,json,re
from pathlib import Path
from pyproj import Transformer,CRS
from shapely import STRtree,transform
from shapely.geometry import Polygon,box,LineString,Point,mapping

from shapely.geometry.polygon import orient
from shapely.ops import polygonize,linemerge,unary_union
import numpy as np, mapbox_earcut,shapefile
base=Path(sys.argv[1])
# OSM extracts bounding 114.044,22.593,114.090,22.680
root=et.parse(base/'whole.osm')
def tags(n):return {k.get('k'):k.get('v') for k in n.findall('tag')}
nodes={n.get('id'):(float(n.get('lon')),float(n.get('lat')),tags(n)) for n in root.findall('node')}
ways={w.get('id'):([k.get('ref') for k in w.findall('nd')],tags(w)) for w in root.findall('way')}
proj=Transformer.from_crs('EPSG:4326',CRS.from_proj4('+proj=tmerc +lon_0=114.0656 +lat_0=22.6302 +k=1 +ellps=WGS84 +units=m'),always_xy=True)
def p(lon,lat):
 x,y=proj.transform(lon,lat)
 return round(x,3),round(-y,3)
def to_geo(x,z):
 return proj.transform(x,-np.asarray(z),direction='INVERSE')
pts={k:p(x,y) for k,(x,y,t) in nodes.items()}
a=et.parse(base/'boundary.osm')
v={n.get('id'):p(float(n.get('lon')),float(n.get('lat')))for n in a.findall('node')}
edge=list(polygonize(linemerge([[v[i.get('ref')]for i in w.findall('nd')]for w in a.findall('way')])))[0]
bounds=[-2260,-5490,2550,4100]
area=edge.buffer(140,quad_segs=3).union(box(-1700,-1180,425,1080))
print('boundary',edge.area,area.area,flush=True)

def xy(nd):return [pts[k] for k in nd]
def chains(g):
 if g.geom_type=='LineString' and not g.is_empty:yield g
 elif hasattr(g,'geoms'):
  for d in g.geoms:yield from chains(d)
def short(pt):return [round(x,3) for x in pt]
def coords(g):return [short(c) for c in g.coords]
def ix(q):return int(q) if str(q).isdigit() else 0
def num(q):
 m=re.match('^([0-9.]+)',str(q or ''));return float(m[1]) if m else 0
def triangulate(g):
 a=coords(orient(g,sign=-1).exterior)[:-1]
 idx=mapbox_earcut.triangulate_float64(np.array(a),np.array([len(a)],dtype=np.uint32)).tolist()
 if len(idx)==0:return [],[]
 return a,idx
def parts(g):
 if g.geom_type=='Polygon' and g.area>0:yield g
 elif hasattr(g,'geoms'):
  for a in g.geoms:yield from parts(a)
def dump(d):return json.dumps(d,ensure_ascii=False,separators=(',',':'),allow_nan=False)
features=[]
def add(g,**attrs):
 if len(sys.argv)>2:
  features.append(dict(type='Feature',geometry=mapping(transform(g,to_geo,interleaved=False)),properties=attrs))
def label(t):return t.get('name:zh',t.get('name','')).split(' Bǎn')[0]
add(edge,kind='boundary',source='OpenStreetMap relation 9281969',area_m2=edge.area)
paths=[]
bridges=[];roads=[];routes={};objects=[];closures=[];zones=[];signalpts={};crossings=collections.defaultdict(list);observed=0
# Lane counts are from OSM when present. Widths are drawing parameters, not surveyed.
sizes={'trunk':(3,3.5),'trunk_link':(1,4.6),'motorway':(3,3.68),'motorway_link':(1,4.72),'living_street':(1,4.46),'tertiary_link':(1,4.15),'primary':(4,3.08),'primary_link':(1,4.3),'secondary':(2,3.22),'secondary_link':(1,4.15),'tertiary':(2,3.3),'unclassified':(2,3.12),'residential':(2,2.86),'service':(1,4.4)}
for k,(nd,t) in ways.items():
 if len(nd)<2:continue
 kind=t.get('highway','')
 if kind=='construction' or t.get('location')=='underground':continue
 if kind in ('footway','steps') and t.get('bridge')=='yes':
  for g in chains(LineString(xy(nd)).intersection(area)):
   bridges.append({'id':int(k),'p':coords(g)})
   add(g,kind='footbridge',osm_way=k)
  continue
 if kind in ('footway','path','pedestrian','steps','cycleway'):
  if t.get('tunnel')!='yes':
   for g in chains(LineString(xy(nd)).intersection(area)):
    if g.length<2:continue
    paths.append(dict(id=int(k),p=coords(g),k=kind,n=label(t)))
    add(g,kind='path',osm_way=k,street=label(t),path=kind)
  continue
 if kind not in sizes or t.get('area')=='yes':continue
 if t.get('oneway')=='-1':nd=nd[::-1]
 one=t.get('oneway') in ('yes','1','-1') or kind=='motorway' and t.get('oneway')!='no'
 n,width=sizes[kind];name=label(t)
 if '辅路' in name:n=2
 if kind=='primary' and name=='工业路':n=2
 if one and kind=='residential':n=1;width=3.7
 lanes=ix(t.get('lanes')) or n
 hw=round(num(t.get('width'))/2 or (lanes*width+.32)/2,3)
 for g in chains(LineString(xy(nd)).intersection(area)):
  if g.length<.6:continue
  road={'id':int(k),'p':coords(g),'n':name,'w':hw,'l':lanes,'o':int(one),'k':kind,'tag':int('lanes' in t)}
  if t.get('bridge') and t.get('bridge')!='no':road['deck']=max(1,int(t.get('layer') or 1))
  elif t.get('tunnel')=='yes':road['deck']=-1
  if t.get('access') in ('private','no'):road['restricted']=1
  roads.append(road);routes.setdefault(k,g)
  observed+=road['tag']
  for i in nd:
   z=Point(pts[i])
   if not area.contains(z):continue
   if nodes[i][2].get('highway')=='traffic_signals':signalpts[i]=pts[i]
   crossings[i].append((1 if i in (nd[0],nd[-1]) else 2,hw,k))
  add(g,kind='street',osm_way=k,street=name,road_class=kind,layer=road.get('deck',0),oneway=one,lanes_tag=t.get('lanes'),rendered_lanes=lanes,estimated_width_m=2*hw)
roadpoly=[LineString(d['p']).buffer(d['w'],quad_segs=4) for d in roads]
rindex=STRtree(roadpoly)
junctions=[]
for key,entries in crossings.items():
 if sum(e[0] for e in entries)>2:
  junctions.append([*pts[key],max(e[1] for e in entries)+2.6])
for k,(nd,t) in ways.items():
 if len(nd)<4 or nd[0]!=nd[-1]:continue
 pol=Polygon(xy(nd)).buffer(0)
 if not area.intersects(pol):continue
 if t.get('landuse')=='construction' or k=='1425709991':closures.append(pol)
 if 'landuse' in t or t.get('leisure') in ('park','sport_park','sports_centre','nature_reserve','pitch') or t.get('amenity')=='school' or t.get('natural') in ('wood','water','scrub','grassland'):

  for g in parts(pol.intersection(area)):
   if g.area<200:continue
   a,ii=triangulate(g)
   if len(a)<3:continue
   add(g,kind='land',osm_way=k,landuse=t.get('natural',t.get('landuse',t.get('leisure','school'))),name=label(t))
   zones.append(dict(p=a,i=ii,n=label(t),k=t.get('natural',t.get('landuse',t.get('leisure','school'))),id=int(k)))
 if t.get('building') in [None,'roof','construction','no'] or t.get('location')=='underground' or t.get('layer','0').startswith('-'):continue
 for g in parts(pol):
  if g.area>6 and area.intersects(g):objects.append((int(k),g,t))
# 3D-GloBFP grid 2265. https://doi.org/10.6084/m9.figshare.28904453.v4
# Original ZIP https://ndownloader.figshare.com/files/57131525 , MD5 90588c1dab8e88cccedd98464155d41c
def grid():
 src=base/'district3d.json'
 if src.exists():return json.loads(src.read_text())
 z=zipfile.ZipFile(base/'buildings.zip')
 name=next(i.filename[:-4] for i in z.infolist() if i.filename.endswith('.shp'))
 for ext in ['.shp','.shx','.dbf']:z.extract(name+ext,base)
 shp=shapefile.Reader(str(base/(name+'.shp')));raw=[]
 with open(base/(name+'.shp'),'rb') as f:
  f.seek(100)
  while header:=f.read(8):
   recno,length=struct.unpack('>ii',header)
   if length<18:f.seek(2*length,1);continue
   ty,left,bottom,right,top=struct.unpack('<idddd',f.read(36));f.seek(2*length-36,1)
   if left<114.071 and right>114.047 and bottom<22.643 and top>22.618:
    raw.append([recno,shp.record(recno-1).as_dict(),list(shp.shape(recno-1).points)])
 src.write_text(dump(raw));return raw
sat=[]
for i,fields,arr in grid():
 poly=Polygon([p(*q) for q in arr]).buffer(0)
 if not poly.intersects(area):continue
 for g in parts(poly):
  if g.area>=9:sat.append((i,g,round(fields['Height'],3)))
# Extra height matches from Zhang, Zhao & Long, CMAB v5, CC BY 4.0, 10.17632/b4t2wxhn2y.5.
# Source zhusanjiaoyi20220302, WGS 84 / Pseudo-Mercator. Do not displace OSM geometry.
def cmgrid():
 src=base/'districtCM.json'
 if src.exists():return json.loads(src.read_text())
 name=base/'zhusanjiaoyi20220302.shp'
 reader=shapefile.Reader(str(name),encoding='latin1')
 trans=Transformer.from_crs('EPSG:3857','EPSG:4326',always_xy=True)
 raw=[]
 for sh in reader.iterShapes(bbox=[12695500,2585950,12698500,2588800]):
  record=reader.record(sh.oid).as_dict()
  raw.append([sh.oid+1,{'pred_h_r':record['pred_h_r']},[trans.transform(x,y) for x,y in sh.points]])
 return raw
cm=[]
for rid,fields,arr in cmgrid():
 if fields['pred_h_r'] is None or not 2.3<fields['pred_h_r']<300:continue
 poly=Polygon([p(*q) for q in arr]).buffer(0)
 for g in parts(poly):
  if g.area>9 and area.intersects(g):cm.append((rid,g,round(fields['pred_h_r'],3)))
ctree=STRtree([q[1] for q in cm])
def cm_match(g):
 best=.30;match=None
 for i in ctree.query(g,predicate='intersects'):
  rid,q,h=cm[i]
  intr=q.intersection(g).area;iou=intr/(g.area+q.area-intr)
  if iou>best and intr/min(g.area,q.area)>.55:best=iou;match=(rid,h)
 return match
sindex=STRtree([e[1] for e in sat])
oindex=STRtree([e[1] for e in objects]);cindex=STRtree(closures)
rejected=collections.Counter(); buildings=[];used=set()
# 龙岗区 2024-04-01 屋顶总平面图 G03309-0037. H and roof relative elevations are different.
design={1450163521:(206.43,46),1450163520:(180.21,40),1450163519:(181.98,55),1450163518:(179.45,54),1425709990:(35.03,6)}
lane_lines=[LineString(d['p'])for d in roads if not d.get('deck') or d['id']==543802362]
street_idx=STRtree(lane_lines)
def emit(bid,g,tag,h,source,f=0,match=0):
 kind=tag.get('building','');name=label(tag)
 a,ii=triangulate(g)
 if not h:h=0
 if not a:return
 entry={'id':bid,'p':a,'i':ii,'h':h,'s':source,'f':f,'k':kind,'n':name}
 if bid>0:
  cuts=[lane_lines[x].buffer(3.64 if bid==543420839 else 1.47,quad_segs=3) for x in street_idx.query(g.buffer(1.12),predicate='intersects')]
  if cuts and h>5:
   entry['basePolys']=[coords(q.exterior)[:-1] for q in parts(g.difference(unary_union(cuts))) if q.area>.06]
 if match:entry['ref']=match
 buildings.append(entry)
 add(g,kind='building',name=name,osm_way=bid if bid>0 else None,cmab_record=match if source=="cmab" else None,grid2265_record=-bid if bid<0 else (None if source=="cmab" else match or None),lower_floor_cutout='basePolys' in entry,height_m=h or None,height_basis=source,building=kind,levels=f or None,osm_levels=tag.get('building:levels'),osm_height=tag.get('height'))
for bid,g,tag in objects:
 if bid==1450163520:
  # High & low roof split digitised at the transition shown on the plan.
  a,b,c,d=list(g.exterior.coords)[:-1]; north=sorted([a,b,c,d],key=lambda i:i[1])
  a,d=sorted(north[:2]);b,c=sorted(north[2:])
  lerp=lambda u,v:tuple(round(.6*x+.4*y,3) for x,y in zip(u,v))
  left,right=lerp(a,b),lerp(d,c)
  emit(bid,Polygon([a,d,right,left]),tag,176.01,'plan',39)
  emit(bid,Polygon([left,right,c,b]),tag,180.21,'plan',40)
 elif bid in design:
  h,f=design[bid]
  emit(bid,g,tag,h,'plan' if bid!=1425709990 else 'roof',f)
 elif bid in (1425710959,1425710958):
  # Longgang Commerce Bureau (post_1488642 & post_1488647), storeys occupied by the retail podium only.
  f=4 if bid==1425710959 else 6
  emit(bid,g,tag,4.8*f,'retail',f)
 elif num(tag.get('height')):emit(bid,g,tag,num(tag['height']),'osm',num(tag.get('building:levels')))
 elif num(tag.get('building:levels')):
  f=num(tag['building:levels']);emit(bid,g,tag,round(f*(3.12 if tag.get('building') not in ('industrial','commercial','retail') else 3.9),2),'floors',f)
 else:
  best=.24;ref=None
  for j in sindex.query(g,predicate='intersects'):
   rec,q,h=sat[j];overlap=g.intersection(q).area;iou=overlap/(q.area+g.area-overlap)
   if iou>=best and rec not in used:ref=(rec,h);best=iou
  if ref:used.add(ref[0]);emit(bid,g,tag,ref[1],'match',match=ref[0])
  elif (cmh:=cm_match(g)):
   emit(bid,g,tag,cmh[1],'cmab',match=cmh[0])
  else:
   # A complex represented by several old sub-polygons: use only well-covered,
   # internally consistent groups, flagged separately from direct footprint matches.
   samples=[]
   for j in sindex.query(g,predicate='intersects'):
    rec,q,h=sat[j];intr=g.intersection(q).area
    if intr>q.area*.54 and intr>g.area*.03:samples.append((rec,intr,h))
   if len(samples)>1 and sum(q[1] for q in samples)>.5*g.area and max(q[2] for q in samples)/min(q[2] for q in samples)<1.9:
    h=round(sum(b*c for a,b,c in samples)/sum(b for a,b,c in samples),2)
    emit(bid,g,tag,h,'group',match=','.join(str(q[0]) for q in samples))
   else:
    local=[hh for j in sindex.query(g.buffer(130)) for _,geom,hh in [sat[j]] if .27*g.area<geom.area<g.area*3.7 and 3<=hh<120]
    estimate=float(np.median(local)) if len(local)>=3 else (6.5 if g.area<170 else 13.2)
    emit(bid,g,tag,round(estimate,1),'nearby' if len(local)>=3 else 'proxy')
for rec,g,h in sat:
 if rec in used:rejected['matched']+=1;continue
 if len(cindex.query(g,predicate='intersects')):rejected['change']+=1;continue
 if len(oindex.query(g,predicate='intersects')):rejected['duplicate']+=1;continue
 if len(rindex.query(g,predicate='intersects')):rejected['road']+=1;continue
 emit(-rec,g,{},h,'remote')
stations=[('坂田','9327070285'),('五和','9062180231'),('坂田北','7828966421'),('杨美','9328198579'),('贝尔路','7828966420'),('华为','7828966419'),('岗头','7828966418'),('雪象','7828966417'),('光雅园','7828966423'),('南坑','7828966424'),('雅宝','7828966425')]
stationData=[[n,nodes[i][2].get('name:en',n),*pts[i]]for n,i in stations]
exits=[]
for k,(lng,lat,t) in nodes.items():
 if t.get('railway')!='subway_entrance':continue
 x,z=pts[k]
 if not area.contains(Point(x,z)):continue
 idx=min(range(len(stations)),key=lambda i:math.dist(pts[stations[i][1]],pts[k]))
 name=stations[idx][0]
 code=t.get('ref') or (re.findall('[A-Z][0-9]?',t.get('name',''))or [''])[0]
 exits.append([x,z,idx,code,int(k)])
 add(Point(x,z),kind='metro_exit',station=name,exit=code,osm_node=k)
def car(way,near,off=0):
 g=min([LineString(k['p']) for k in roads if k['id']==way],key=lambda r:r.distance(Point(*near)));d=max(.101,min(g.length-.101,g.project(Point(*near))));u=g.interpolate(d-.1);v=g.interpolate(d+.1)
 h=math.atan2(v.x-u.x,u.y-v.y);q=g.interpolate(d)
 return [round(q.x+off*math.cos(h),3),round(q.y+off*math.sin(h),3),round(h,6)]
def center(k):return short(Polygon(xy(ways[str(k)][0])).centroid.coords[0])
places=[
 ['坂田万科广场',*center(1425709990),*car(1245151899,(-17,-14),1.52),'布龙路西行'],
 ['坂田站',*pts['9327070285'],*car(797641303,(35,125),1.52),'坂雪岗大道'],
 ['五和站',*pts['9062180231'],*car(1268709984,(-1023,207),1.52),'五和大道'],
 ['万科四季花城',*center(404703617),*car(776892279,(-1036,184),1.52),'北区 · 五和大道'],
 ['天虹商场',*center(1425710959),*car(388700656,(-1250,-670),1.52),'吉华路东行'],
 ['坂田北站',*pts['7828966421'],*car(727096128,(-916,-716),1.52),'吉华路东行']]
def spawn(label,x,z):
 pt=Point(x,z)
 opts=[]
 for r in roads:
  if r['k'] not in ['primary','tertiary','secondary','residential','unclassified'] or 'deck' in r or not r['n'] or r.get('restricted') or not edge.contains(pt) and False:continue
  line=LineString(r['p'])
  if line.length<65 or line.distance(pt)>630:continue
  d0=line.project(pt)
  for offset in (0,-50,44,-120,108,-174,185):
   d=max(24,min(line.length-31,d0+offset));q=line.interpolate(d)
   if not area.contains(q):continue
   pos=car(r['id'],q.coords[0],min(1.6,r['w']*.4))
   score=q.distance(pt)+90*(r['k'] not in ('primary','secondary'))+300*(any(math.dist([a,b],pos[:2])<13 for a,b,d1 in junctions))
   opts.append((score,[label,x,z,*pos,r['n']]))
 if opts:places.append(min(opts,key=lambda v:v[0])[1])
 else:print('no spawn',label)
for n,i in stations[3:]:spawn(n+'站',*pts[i])
for title,w in [('天安云谷',1068798210),('雪竹径公园',1287423300),('岗头水库',175566516),('雅宝水库',221900172),('南坑水库',221900169),('正坑水库',248635638),('极创公园',1560810216),('岗头公园',705653220)]:
 spawn(title,*center(w))
for title,i in [('第五园社区',13307643406),('马安堂社区',11422540550),('新龙',11422506894),('大发埔社区',13298717514),('上雪竹径',11422543124)]:
 spawn(title,*pts[str(i)])
tally=collections.Counter(b['s'] for b in buildings)
stats=dict(outlineArea=round(edge.area/1e6,3),totalArea=round(area.area/1e6,3),paths=len(paths),driveInside=round(sum(LineString(r['p']).intersection(edge).length for r in roads),1),interiorCount=sum(edge.intersects(Polygon(b['p'])) for b in buildings),roadSegments=len(roads),taggedLanes=observed,driveLength=round(sum(LineString(r['p']).length for r in roads),1),osm=len(objects),remote=tally['remote'],heights=tally,exits=len(exits),bridges=len(bridges),excluded=rejected)
print(stats,places)
data=dict(bounds=bounds,stationData=stationData,paths=paths,outline=coords(edge.exterior),coverage=coords(area.exterior),roads=roads,buildings=buildings,land=zones,crossings=junctions,bridges=bridges,signals=list(signalpts.values()),entrances=exits,pois=places,stats=stats)
notice='''// Extracted and modified data © OpenStreetMap contributors, ODbL 1.0 https://openstreetmap.org/copyright
// Supplemented with Che et al. (2024) 3D-GloBFP, 2265. https://doi.org/10.6084/m9.figshare.28904453.v4
// Additional matched heights from CMAB, Zhang, Zhao & Long (2025), CC BY 4.0. https://doi.org/10.17632/b4t2wxhn2y.5
// Selected design heights from Longgang public notice G03309-0037, 2024-04-01.
// Local TM (114.0656°E,22.6302°N), WGS 84. Points in metres, X east, Z south.
'''
Path('dist/geodata.js').write_text(notice+'\n'.join('export const '+k+'='+dump(v)+';' for k,v in data.items()))
if len(sys.argv)>2:Path(sys.argv[2]).write_text(dump(dict(type='FeatureCollection',name='Bantian',attribution=notice,features=features)))
