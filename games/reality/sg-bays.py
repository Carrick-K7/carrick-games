"""Rebuild bus-only road index, then fit interchange visits to directed ways.
Run after sg-align.py with the directory containing street-features.dat.
Positions and weights below are in decimetres. No bridging of isolated ways.
"""
import json,gzip,sys,math,pickle,collections,heapq
from pathlib import Path
from shapely.geometry import LineString,Point
from shapely.strtree import STRtree
from shapely.ops import substring
root=Path(__file__).parent
src=Path(sys.argv[1])
folder=root/'dist/sg'
def load(k):return json.load(gzip.open(folder/(k+'.bin')))
s,lines=load('transit');li=load('links');n,r,sg,_=load('roads')
def coords(p):return list(zip(p[::2],p[1::2]))
def flat(a):return [round(c) for p in a for c in p]
def shaped(p):return LineString(coords(p))
def sm(p):return [round(c*.1)for c in p]
def tags():
 with (src/'street-features.dat').open('rb')as f:
  while True:
   try:k,t,p=pickle.load(f)
   except EOFError:return
   if k=='r' and len(p)>1 and t.get('highway','').replace('_link','') in ('service','busway','unclassified','residential','primary','secondary','tertiary') and (t.get('bus')in ('yes','designated','permissive') or t.get('psv')in ('yes','designated')):yield t,flat(p)
paths={tuple(w[5]):j for j,w in enumerate(r)}
pri=set()
old=len(r)
for t,a in tags():
 k=tuple(a)
 if k not in paths:
  if t.get('oneway')=='-1':a=flat(reversed(coords(a)))
  if tuple(a)in paths:continue
  if t.get('service')in ('parking_aisle','drive-through'):continue
  layer=-1 if t.get('tunnel')=='yes' or t.get('location')=='underground' else 0
  one=int(t.get('oneway')in ('yes','-1','1','true'))
  paths[k]=len(r)
  lanes=min(4,int(t['lanes']))if str(t.get('lanes','')).isdigit()else 2-one
  name=n.index(t.get('name')) if t.get('name') in n else 0
  r.append([6,max(44,lanes*33),lanes,16|one|(4 if layer else 0),name,a,layer])
 pri.add(paths[k])
print('priority',len(pri),'added',len(r)-old,flush=True)
(root/'dist/sg-priority.js').write_text('// Bus access exceptions from OSM. Private flag excludes the cab router.\nexport const priorityWays=()=>'+json.dumps(r[old:],separators=(',',':'))+'\n')
del paths
shape=[shaped(w[5])for w in r]
tree=STRtree(shape)
def segments(i,j,first,last,span=0,platform=False):
 start=s[i][:2]if first and i!='44989' else firstAnchor
 end=s[j][:2]if last else lastAnchor
 guide=LineString([start,end])
 radius=max(4300,guide.length*.64,span)
 roads=tree.query(guide.buffer(radius),predicate='intersects')
 graph=collections.defaultdict(list)
 ends=collections.defaultdict(list)
 cand=[[],[]]
 for idx in roads:
  k,width,lanes,f,name,a,_=r[idx]
  if k>6 or width<28 or f&16 and idx not in pri:continue
  for q1,q2 in zip(coords(a),coords(a)[1:]):
   length=math.dist(q1,q2)
   if length<1:continue
   factor=1 if k<5 or idx in pri else 1.12 if k==5 else 1.44
   if i=='72019' and n[name] and n[name] not in ('Bedok North Avenue 1','Jalan Eunos','Pan-Island Expressway','Bedok North Road','Bedok North Drive','Bedok Bus Interchange'):continue
   if i=='75571' and n[name] not in ('','Tampines North Drive 2','Tampines Avenue 12','Tampines Avenue 9','Tampines Avenue 7','Tampines Street 62'):continue
   if i=='54231'and n[name]!='Ang Mo Kio Avenue 3':continue
   shift=width*.5*(1-1/lanes)
   for p,q in [(q1,q2)]+([]if f&1 else[(q2,q1)]):
    u=(q[0]-p[0])/length;v=(q[1]-p[1])/length
    edge=(q,length*factor,v*shift,-u*shift,int(idx),u,v)
    graph[p].append(edge)
    for h,(x,z) in enumerate([start,end]):
     t=min(length,max(0,(x-p[0])*u+(z-p[1])*v))
     pt=(round(p[0]+u*t+v*shift),round(p[1]+v*t-u*shift))
     d=math.dist(pt,(x,z))
     atHub=(first if not h else last)
     if d>(1290 if atHub else 104):continue
     if platform and (d>407 or atHub and k!=6 or not atHub and d>15):continue
     if atHub and i=='44989':
      # Non-boarding depot. LTA KML begins on the outbound carriageway.
      if n[name]!='Jalan Gali Batu':continue
     elif atHub and idx not in pri and 'Bus' not in n[name]:continue
     if atHub and (i,j)[h] not in ('52009',) and d>810:continue
     if atHub and (i,j)[h] in ('55509','22609') and d>320:continue
     if atHub and (i,j)[h]=='14539' and n[name]!='Beach Station Bus Terminal':continue
     if atHub and (i,j)[h]=='22009' and k!=6:continue
     bias=0 if not atHub or idx in pri or 'Bus' in n[name] else (150 if k==6 else 390)
     cost=d*((7 if platform else 1.8) if atHub else 12)+bias
     cand[h].append((cost,q if not h else p,edge,pt,(length-t if not h else t)*factor))
 heap=[];score={};via={}
 for cost,b,edge,pt,extra in cand[0]:
  val=cost+extra
  if val>=score.get(b,1e30):continue
  heapq.heappush(heap,(val,b));score[b]=val;via[b]=(None,edge,pt)
 for cost,a,edge,pt,extra in cand[1]:ends[a].append((cost+extra,edge,pt))
 best=1e30;winner=None
 while heap:
  g,p=heapq.heappop(heap)
  if g>score[p]:continue
  if g>=best:break
  prev=via[p][1]
  def turning(edge):
   dot=prev[5]*edge[5]+prev[6]*edge[6]
   return 3200 if dot<-.88 else max(0,1-dot)*25
  for cost,edge,pt in ends.get(p,()):
   val=g+cost+turning(edge)
   if val<best:best=val;winner=(p,edge,pt)
  for edge in graph[p]:
   q,cost=edge[:2];val=g+cost+turning(edge)
   if val>=score.get(q,1e30):continue
   score[q]=val;via[q]=(p,edge,None);heapq.heappush(heap,(val,q))
 if not winner:return
 p,edge,pt=winner
 path=[pt];ways=[edge[4]]
 while True:
  back,e,x=via[p]
  path.append(tuple(round(p[j]+(edge[2+j]+e[2+j])/2) for j in (0,1)))
  ways.append(e[4])
  if not back:path.append(x);break
  edge=e;p=back
 return flat(reversed(path)),list(dict.fromkeys(reversed(ways)))
def link(no,di,ids,k):
 return li.get(f'{no}/{di}/{k}',li.get('-'.join(ids[k:k+2]),[])) if 0<=k<len(ids)-1 else []
target={tuple(x.split('-')) for x in ('55201-55509','54009-54261','11379-11189','65639-69009','11389-11379','55189-55509','55321-55509','44989-44069','23071-24009','14519-14521','52009-52079','23089-24009','11379-11381','75571-76541')}
changes=[]
seen=set()
for no,di,t,ids,a in lines:
 for k,(i,j)in enumerate(zip(ids,ids[1:])):
  key=f'{no}/{di}/{k}'
  if i in ('46211','46219','46239','47711') or j in ('46211','46219','46239','47711'):continue
  before=link(no,di,ids,k)
  if (i,j)in target and key in li:continue
  if before and key not in ('123/0/39','651/0/2','651/1/10','652/0/10','502/0/76','854e/0/23','95/0/0','179/0/22') and (i,j) not in target:continue
  firstAnchor=link(no,di,ids,k-1)[-2:]or s[i][:2]
  lastAnchor=link(no,di,ids,k+1)[:2]or s[j][:2]
  if i=='44989':firstAnchor=[-70652,-45353]
  if i=='14519':firstAnchor=next(v[3][-2:]for v in changes if v[0]=='123/0/39')
  if i=='14521':continue
  if (i,j)in seen:continue
  seen.add((i,j))
  result=segments(i,j,k==0,k==len(ids)-2,18500 if i in ("14519","75571")else 3000)
  if not result:raise ValueError((key,i,j))
  route,ways=result
  dist=round(shaped(route).length/10)
  gap=[round(math.dist(v,w)/10,1)for v,w in zip([route[:2],route[-2:]],[s[i][:2]if k==0 else firstAnchor,s[j][:2]if k==len(ids)-2 else lastAnchor])]
  print(key,i,j,dist,gap,len(ways),' '.join(dict.fromkeys(n[r[idx][4]]for idx in ways))[:95],flush=True)
  changes.append([key,i,j,route,ways])
if len(sys.argv)>2:Path(sys.argv[2]).write_text(json.dumps(changes))


assert len(changes)==len(target)+8
audit=[]
for key,i,j,path,ways in changes:
 k='-'.join([i,j]) if (i,j)in target else key
 if k.startswith('651/'):
  # LTA has no stop at the actual Blk 749 bay on this stretch of the KML.
  # Both sources agree on the listed stop. Retain the legal path via St 74.
  action='retain'
 else:
  action='aligned'
  li[k]=path
 audit.append(dict(key=k,fromStop=i,toStop=j,action=action,wayIds=ways,metres=round(shaped(path).length/10,1),street=list(dict.fromkeys(n[r[idx][4]]for idx in ways if r[idx][4]))))
# Replace only terminal approaches. Rejoin the old path at a real position
# on the same carriageway, without moving intermediate stop coordinates.
cache={};served=collections.Counter()
for no,di,t,ids,a in lines:
 for k in set([0,len(ids)-2]):
  i,j=ids[k:k+2]
  key=f'{no}/{di}/{k}';first=k==0;code=i if first else j
  if code not in '84009 22009 46009 75009 59009 64009 52009 28009 43009 53009 67009 14009 47009 52499 16009 74009 46008 75019'.split():continue
  before=link(no,di,ids,k)
  if not before:continue
  offset=math.dist(before[:2]if first else before[-2:],s[code][:2])
  if offset<=420:continue
  key0=(i,j,tuple(before),first)
  if key0 not in cache:
   cache[key0]=None
   line=shaped(before);old=line.length
   dist0=min(5800,old)
   cut=dist0 if first else old-dist0
   # Keep the untouched part of the corridor.
   firstAnchor=flat([line.interpolate(cut).coords[0]])
   lastAnchor=firstAnchor
   res=segments(i,j,first,not first,platform=True)
   if not res:continue
   path,ways=res;length=shaped(path).length
   if length>dist0+8300 or length<max(1300,dist0-2350):continue
   # Reject a path rejoining the opposite carriageway or reversing direction.
   if first and cut<old:
    q=flat(substring(line,cut,old).coords)
    if math.dist(path[-2:],q[:2])>12:continue
    new=path+q[2:]
   elif not first and cut>0:
    q=flat(substring(line,0,cut).coords)
    if math.dist(q[-2:],path[:2])>12:continue
    new=q[:-2]+path
   else:new=path
   ls=shaped(new)
   if any(math.dist(ls.interpolate(d-65).coords[0],ls.interpolate(d+65).coords[0])<51 for d in range(65,int(ls.length)-65,22)):continue
   endpoint=new[:2]if first else new[-2:]
   cache[key0]=(new,ways,math.dist(endpoint,s[code][:2]),round(length/10))
  if not cache[key0]:continue
  new,ways,d,updated=cache[key0]
  li[key]=new;served[code]+=1
  audit.append(dict(key=key,fromStop=i,toStop=j,action="terminal",wayIds=ways,terminal=code,oldOffset=round(offset/10,1),newOffset=round(d/10,1),first=first,span=updated))
print("updated arrival/departure anchors",sum(served.values()),dict(served),flush=True)
(folder/'links.bin').write_bytes(gzip.compress(json.dumps(li,separators=(',',':')).encode(),mtime=0))
(root/'sg-bays-audit.json').write_text(json.dumps(audit,indent=1)+'\n')
