"""Corridor-constrained routing by service, not just stop pair.
Uses the same directed road edges as sg-links, with the LTA KML as a guide.
Only keep alternatives that better fit the alignment and stop locations.
"""
from pathlib import Path
import json,math,gzip,sys,heapq,collections
from lxml import etree as E
import numpy as np
from scipy.spatial import cKDTree
from shapely.geometry import LineString,Point
from shapely.ops import substring
root=Path(__file__).resolve().parent
src=Path(sys.argv[1])
load=lambda n:json.load(gzip.open(root/'dist/sg'/(n+'.bin')))
stops,lines=load('transit')
links={k:v for k,v in load('links').items()if '/'not in k}
pending=[];count=bad=0;unresolved=[];bonus=0
def shape(name):
 parts=[];seen=set()
 for c in E.parse(str(src/name)).findall('.//{*}coordinates'):
  part=[]
  for pair in c.text.split():
   x,y=map(float,pair.split(',')[:2]);part.append((round((x-103.82)*1112900),round((1.35-y)*1105750)))
  if len(part)>1 and tuple(part) not in seen:
   seen.add(tuple(part));parts+=part
 return LineString(parts)
def dist(a):return sum(math.dist(a[i-2:i],a[i:i+2])for i in range(2,len(a),2))
def points(curve,step):
 return np.asarray(curve.segmentize(step).coords)
def error(road,target):
 a=points(LineString(list(zip(road[::2],road[1::2]))),145)
 b=points(target,145)
 x=cKDTree(a).query(b)[0]
 y=cKDTree(b).query(a)[0]
 return (x.mean()+y.mean())*.5+max(x.max(),y.max())*.28+abs(dist(road)-target.length)*.045
def unordered(xml,stopids):
 # Some KMLs contain multiple overlaid line strings in both directions.
 # Never concatenate a repeated or reversed geometry to make a bus detour.
 graph=collections.defaultdict(dict)
 for c in E.parse(str(src/xml)).findall('.//{*}coordinates'):
  prev=None
  for pair in c.text.split():
   x,y=map(float,pair.split(',')[:2])
   p=(round((x-103.82)*1112900),round((1.35-y)*1105750))
   if prev and p!=prev:graph[prev][p]=graph[p][prev]=math.dist(p,prev)
   prev=p
 vertices=list(graph)
 tree=cKDTree(vertices)
 res=[]
 for a,b in zip(stopids,stopids[1:]):
  start,end=[vertices[tree.query(stops[t][:2])[1]] for t in (a,b)]
  queue=[(0,start)];best={start:0};back={}
  while queue:
   cost,p=heapq.heappop(queue)
   if p==end:break
   if cost>best[p]:continue
   for q,d in graph[p].items():
    if best.get(q,1e12)>cost+d:
     best[q]=cost+d;back[q]=p;heapq.heappush(queue,(cost+d,q))
  if end not in back:return None
  path=[end]
  while path[-1]!=start:path.append(back[path[-1]])
  res.extend(reversed(path))
 return LineString(res)
aligned=0
for no,di,title,ids,_ in lines:
 name=no+'-'+str(di+1)+'.kml'
 extra=not (src/name).exists()
 if extra:
  name='additional/'+name
  if not (src/name).exists():continue
  bonus+=1
 s=unordered(name,ids) if no=='151' else shape(name)
 if s==None:print('disconnected',name);continue
 if s.length<50:continue
 # Monotonic nearest-stop projection (including repeated stops on loops).
 p=np.array([stops[i][:2] for i in ids])
 q=points(s,63)
 if np.linalg.norm(q[-1]-p[0])+500<np.linalg.norm(q[0]-p[0]):q=q[::-1]
 seg=np.linalg.norm(q[1:]-q[:-1],axis=1)
 if max(seg)>4500:print('GAP',name,round(max(seg)/10))
 ds=np.r_[0.,np.cumsum(seg)]
 distances=np.linalg.norm(p[:,None,:]-q[None,:,:],axis=-1)
 score=distances[0]+ds*.27
 back=[]
 for row in distances[1:]:
  cost=np.minimum.accumulate(score)
  best=np.maximum.accumulate(np.where(score<=cost,np.arange(len(score)),0))
  score=row+np.r_[1e12,cost[:-1]]
  back.append(np.r_[0,best[:-1]])
 idx=[np.argmin(score+(ds[-1]-ds)*.27)]
 for prev in back[::-1]:idx.append(prev[idx[-1]])
 idx=idx[::-1];aligned+=1
 for j,(a,b) in enumerate(zip(ids,ids[1:])):
  if extra and a+'-'+b in links:continue
  count+=1
  if max(distances[j,idx[j]],distances[j+1,idx[j+1]])>1400:
   bad+=1;unresolved.append([no+'/'+str(di)+'/'+str(j),a,b]);continue
  guide=LineString(q[idx[j]:idx[j+1]+1])
  old=links.get(a+'-'+b)
  if guide.length<120:continue
  mismatch=error(old,guide) if old else 1e7
  if mismatch>205:pending.append((a,b,no+'/'+str(di)+'/'+str(j),guide,old,mismatch))
print('directions',aligned,'extra',bonus,'pairs',count,'uncertain anchors',bad,'rerouting',len(pending),flush=True)
# Reuse the graph builder including left-hand lane offsets.
code=(root/'sg-links.py').read_text()
exec(compile(code[:code.index('def route(')],'sg-links.py','exec'),globals())
def fit(i,j,ref,old):
 if i not in alternatives or j not in alternatives:return None
 samples=points(ref,110)
 tree=cKDTree(samples)
 memo={}
 def loss(p):
  if p not in memo:memo[p]=tree.query(p)[0]
  return memo[p]
 starts=alternatives[i][:5];goals=set(alternatives[j][:5])
 queue=[];scores={};via={}
 def off(a,p):return math.dist(stops[a][:2],p)*4.5+loss(p)*4
 for s in starts:
  scores[s]=off(i,s)
  heapq.heappush(queue,(scores[s]+math.dist(s,samples[-1]),scores[s],s))
 best=1e16;target=None
 while queue:
  f,g,a=heapq.heappop(queue)
  if g>scores[a]:continue
  if g>best or f>ref.length*6+18000 or len(scores)>32000:break
  if a in goals and a in via and g+off(j,a)<best:
   best=g+off(j,a);target=a
  for b,w,u,v in adj.get(a,()):
   if g+w>=scores.get(b,1e16):continue
   deviation=loss(b)
   if deviation>3400:continue
   c=g+w*(1+(max(0,deviation-76)/161)**1.32)
   if c>=scores.get(b,1e16):continue
   scores[b]=c;via[b]=a,u,v
   heapq.heappush(queue,(c+math.dist(b,samples[-1]),c,b))
 if target is None:return
 seq=[];b=target;last=None
 while b in via:
  a,u,v=via[b]
  if last is None:last=(u,v)
  seq.append((round(b[0]+(u+last[0])/2),round(b[1]+(v+last[1])/2)))
  last=u,v;b=a
 if not seq:return
 seq.append((round(b[0]+last[0]),round(b[1]+last[1])))
 return [v for p in reversed(seq)for v in p]
changes=[];outliers=[];official=[]
for i,j,key,guide,old,err in pending:
 replacement=fit(i,j,guide,old)
 if replacement:
  final=error(replacement,guide)
  if final<err*.84 and max(math.dist(replacement[:2],stops[i][:2]),math.dist(replacement[-2:],stops[j][:2]))<440 and .68<dist(replacement)/guide.length<1.33:
   changes.append([key,i,j,round(err/10),round(final/10)])
   links[key]=replacement
   err=final
 if err==1e7:
  # No connected road fit, especially inside airport security perimeters.
  # Follow LTA's actual polyline, flagged separately from graph matches.
  path=[round(t)for point in guide.simplify(2).coords for t in point]
  if len(path)>=4 and max(math.dist(path[:2],stops[i][:2]),math.dist(path[-2:],stops[j][:2]))<445:
   links[key]=path;official.append(key);continue
 if err>400:outliers.append([key,i,j,round(err/10)])
print('KML only',len(official),'accepted',len(changes),'remaining >40',len(outliers),'worst',sorted(outliers,key=lambda v:-v[3])[:10],flush=True)
(src/'align-audit.json').write_text(json.dumps([changes,outliers,official,unresolved]))
(root/'dist/sg/links.bin').write_bytes(gzip.compress(json.dumps(links,separators=(',',':')).encode(),mtime=0))


# Preserve only the small diagnostics needed to choose the next section.
audit_log={
 'date':'2026-12-19','directionCount':aligned,'gapDirections':bonus,
 'method':'Each key is service/direction/zero-based stop interval. Values in dynamicAlignment are [key,from,to,priorScore,newScore]. Score is a fit heuristic in metre units. Null denotes no baseline path.',
 'dynamicAlignment':[[k,a,b,None if v==1000000 else v,w]for k,a,b,v,w in changes],
 'shapeOnly':official,
 'review':[[k,a,b,None if v==1000000 else v]for k,a,b,v in outliers],
 'anchorReview':unresolved
}
(root/'sg-route-audit.json').write_text(json.dumps(audit_log,indent=1)+'\n')
