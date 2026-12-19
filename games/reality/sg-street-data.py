"""Build the supplementary road and facade tags from a Geofabrik extract.
Run against the matching OSM edition used for build-sg.py. Indexes are only
accepted for matching shapes. Raw staging files remain in the data directory.
"""
from pathlib import Path
import os,sys,json,gzip,math,re,collections,pickle
import osmium as osm
import shapely as sh
folder=Path(sys.argv[1])
dst=Path(__file__).resolve().parent/'dist'/'sg'
staging=folder/'street-features.dat'
def xy(x,y):return round((x-103.82)*1112900),round((1.35-y)*1105750)
def read():
 path=str(folder/'map.pbf')
 print('extract',osm.io.Reader(path).header().get('osmosis_replication_timestamp'),flush=True)
 with staging.open('wb') as f:
  stream=osm.FileProcessor(path,osm.osm.NODE|osm.osm.WAY).with_locations().with_filter(osm.filter.KeyFilter('highway','building','traffic_sign','natural','crossing','barrier','man_made','amenity','railway'))
  for el in stream:
   if el.is_node():
    if not (103.56<el.lon<104.10 and 1.19<el.lat<1.475):continue
    t=el.tags
    if t.get('highway') in ('stop','give_way','traffic_signals','crossing','motorway_junction','mini_roundabout','street_lamp','speed_camera') or t.get('traffic_sign') or t.get('natural')=='tree' or t.get('amenity')=='fire_hydrant' or t.get('man_made')=='fire_hydrant':
     pickle.dump(('node',dict(t),xy(el.lon,el.lat)),f)
    continue
   if len(el.nodes)<2 or not el.nodes[0].location.valid():continue
   if not (103.54<el.nodes[0].lon<104.11 and 1.17<el.nodes[0].lat<1.49):continue
   t=el.tags
   kind='b' if 'building' in t else 'r' if t.get('highway') else 'rail' if t.get('railway') in ('rail','subway','light_rail','monorail') else None
   if kind is None:continue
   a=[xy(n.lon,n.lat) for n in el.nodes if n.location.valid()]
   if len(a)<2:continue
   if kind=='r' and t.get('oneway')=='-1':a.reverse()
   pickle.dump((kind,dict(t),a),f)
 print('extracted',flush=True)
if not staging.exists():read()
def features():
 with staging.open('rb')as f:
  while 1:
   try:yield pickle.load(f)
   except EOFError:break
def load(k):return json.loads(gzip.decompress((dst/(k+'.bin')).read_bytes()))
names,roads,signals,_=load('roads')
blocks=load('blocks')
index={tuple(w[5]):i for i,w in enumerate(roads)}
wmeta={};bmeta={};nodes=[];tags=collections.Counter();misc=collections.Counter()
match={}
for i,b in enumerate(blocks):
 a=b[3]
 x=sum(a[::2])/len(a)*2;y=sum(a[1::2])/len(a)*2
 match.setdefault((a[0],a[1]),[]).append([i,x,y])
def num(t):
 n=re.search(r'\d+',t or '')
 return int(n[0]) if n else 0
def compact(a):
 while a and not a[-1]:a.pop()
 return a
def first(t,k):return t.get(k,'') or t.get(k+':forward','')
def flat(a):return [x for p in a for x in p]
foot=[];rail=[];cells=set()
for w in roads:
 a=w[5]
 for j in range(0,len(a),2):cells.add((a[j]//1000,a[j+1]//1000))
for k,t,a in features():
 if k=='r':
  i=index.get(tuple(flat(a)))
  if i is None:
   if t.get('highway') in ('footway','cycleway') and (a[0][0]//1000,a[0][1]//1000)in cells and t.get('access') not in ('private','no') and t.get('indoor')!='yes' and not t.get('level') and t.get('tunnel','no')=='no':
    if t.get('footway')=='crossing':continue
    kind=3 if t.get('bridge','no')!='no' else 2 if t.get('covered')=='yes' else 1 if t.get('highway')=='cycleway' else 0
    if kind or t.get('footway')=='sidewalk':
     foot.append([kind,flat(a)])
   continue
  if roads[i][5]!=flat(a):continue
  tags.update(t.keys())
  turn=first(t,'turn:lanes')
  bus=first(t,'bus:lanes') or first(t,'lanes:bus') or t.get('busway') or t.get('busway:left') or first(t,'psv:lanes') or ''
  dest=first(t,'destination') or first(t,'destination:street') or first(t,'destination:lanes') or ''
  ref=first(t,'destination:ref') or t.get('ref','')
  meta=compact([num(first(t,'maxspeed')),turn,t.get('turn:lanes:backward',''),bus,t.get('bus:lanes:backward',''),dest,ref,t.get('junction:ref',''),t.get('junction',''),t.get('surface',''),t.get('sidewalk',''),t.get('lit',''),t.get('name:zh',''),t.get('bridge',''),t.get('tunnel',''),num(t.get('lanes:forward')),t.get('highway',''),t.get('smoothness',''),t.get('parking:condition:both',''),t.get('lanes:bus:conditional',''),t.get('busway:left',''),t.get('busway:right',''),t.get('sidewalk:left',t.get('sidewalk:both','')),t.get('sidewalk:right',t.get('sidewalk:both','')),t.get('lane_markings',''),t.get('parking:condition:left:vehicles',''),t.get('parking:condition:right:vehicles','')])
  wmeta[i]=meta
 elif k=='b' and len(a)>3 and a[0] in match:
  q=match[a[0]]
  item=next((i for i,x,y in q if tuple(blocks[i][3][2:4])in a and tuple(blocks[i][3][-2:])in a),None)
  if item==None:continue
  bmeta[item]=compact([t.get('building',''),t.get('name:en') or t.get('name',''),t.get('addr:housenumber',''),t.get('addr:street',''),num(t.get('building:levels')),t.get('roof:shape',''),t.get('building:colour','')])
 elif k=='rail':
  if (a[0][0]//1000,a[0][1]//1000) in cells and t.get('tunnel','no')=='no' and (t.get('bridge','no')!='no' or t.get('location')=='overground'):
   rail.append(flat(a))
 elif k=='node':
  if (a[0]//1000,a[1]//1000) not in cells:continue
  n=t.get('highway') or t.get('natural') or t.get('man_made') or t.get('amenity') or 'sign'
  misc[n]+=1
  nodes.append(compact([*a,n,t.get('ref',''),t.get('crossing',''),t.get('traffic_sign',''),t.get('name',''),t.get('direction','')]))
print('road',len(wmeta),'bldg',len(bmeta),'nodes',misc,'paths',len(foot),'rail',len(rail),flush=True)
print('tags',tags.most_common(70),flush=True)
def pack(o,length):
 x=[];d={};a=[-1]*length
 for k,v in o.items():
  key=tuple(v)
  if key not in d:d[key]=len(x);x.append(v)
  if k>=len(a):a.extend([-1]*(k+1-len(a)))
  a[k]=d[key]
 return [x,a]
def save():
 obj=[pack(wmeta,len(roads)),pack(bmeta,len(blocks)),nodes,foot,rail]
 data=gzip.compress(json.dumps(obj,ensure_ascii=False,separators=(',',':')).encode(),compresslevel=7,mtime=0)
 assert len(wmeta)>len(roads)*.92 and len(bmeta)>len(blocks)*.86
 (dst/'streets.bin').write_bytes(data)
 print('packed',len(data))
save()
