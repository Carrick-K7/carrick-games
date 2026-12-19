"""Align adjacent bus stops to directed roads. Each unique served pair is stored once."""
import math,heapq,gzip,json,collections
from pathlib import Path
from scipy.spatial import cKDTree
dir=Path(__file__).parent/'dist/sg'
load=lambda n:json.loads(gzip.decompress((dir/(n+'.bin')).read_bytes()))
stops,lines=load('transit')
names,ways,_,_=load('roads')
edges=[];samples=[];ids=[]
for k,w,n,f,name,a,_ in ways:
 if k>6 or k==6 and not ('Bus' in names[name] or w>=44) or f&16:continue
 for i in range(2,len(a),2):
  p=tuple(a[i-2:i]);q=tuple(a[i:i+2]);dx=q[0]-p[0];dy=q[1]-p[1]
  l=math.hypot(dx,dy)
  if l<1:continue
  m=math.ceil(l/170)
  for j in range(m):
   samples.append((p[0]+dx*(j+.5)/m,p[1]+dy*(j+.5)/m));ids.append(len(edges))
  edges.append((p,q,dx/l,dy/l,l,k,w,n,f))
tree=cKDTree(samples)
split=collections.defaultdict(list);anchors={};alternatives={}
for code,(x,y,*_) in stops.items():
 best=1e9;rec=None;choices=[]
 for i in set(ids[ii]for ii in tree.query((x,y),k=35)[1]):
  p,q,u,v,l,k,w,n,f=edges[i]
  t=min(l,max(0,(x-p[0])*u+(y-p[1])*v))
  px=p[0]+u*t;py=p[1]+v*t
  d=math.hypot(px-x,py-y)
  side=(x-p[0])*v-(y-p[1])*u
  score=d+max(0,d-150)*2+(120 if f&1 and side<-24 else 0)+(90 if f&4 else 0)+(95 if k==6 else 0)+(45 if f&2 else 0)
  choices.append((score,i,t,(round(px),round(py)),d))
  if score>=best:continue
  best=score;rec=(i,t,(round(px),round(py)),d)
 i,t,a,d=rec
 if d>1900:continue
 anchors[code]=a
 alternatives[code]=[]
 for cost,idx,t,p,d in sorted(choices)[:6]:
  if cost>best+280 or d>max(390,best):continue
  split[idx].append((t,p))
  if p not in alternatives[code]:alternatives[code].append(p)
adj=collections.defaultdict(list)
for i,(p,q,u,v,l,k,w,n,f) in enumerate(edges):
 parts=[p]+[a for t,a in sorted(split[i])]+[q]
 for a,b in zip(parts,parts[1:]):
  if a==b:continue
  weight=math.dist(a,b)*[1.03,1.02,1,1,1.01,1.09,1.7][k]
  shift=max(0,w/2-w/(2*n))
  adj[a].append((b,weight,v*shift,-u*shift))
  if not f&1:adj[b].append((a,weight,-v*shift,u*shift))
def route(i,j,u=0,v=0):
 if i not in anchors or j not in anchors:return
 s=alternatives[i][u];t=alternatives[j][v]
 if s==t:return
 limit=max(17700,math.dist(s,t)*3.3)
 heap=[(math.dist(s,t),0,s)];scores={s:0};via={}
 while heap:
  h,g,a=heapq.heappop(heap)
  if g>scores[a]:continue
  if a==t:break
  if h>limit or len(scores)>46000:return
  for b,w,ox,oy in adj.get(a,()):
   cost=g+w
   if cost<scores.get(b,1e16):
    scores[b]=cost;via[b]=(a,ox,oy)
    heapq.heappush(heap,(cost+math.dist(t,b),cost,b))
 if t not in via:return
 pos=[];b=t;last=None
 while b!=s:
  a,u,v=via[b]
  if last==None:last=(u,v)
  pos.append((round(b[0]+(u+last[0])*.5),round(b[1]+(v+last[1])*.5)))
  last=(u,v);b=a
 pos.append((round(s[0]+last[0]),round(s[1]+last[1])))
 return [v for a in reversed(pos)for v in a]
pairs={p for _,_,_,ids,_ in lines for p in zip(ids,ids[1:])}
result={}
for i,j in sorted(pairs):
 a=route(i,j)
 if not a and i in anchors and j in anchors:
  for u,v in sorted(((u,v)for u in range(len(alternatives[i]))for v in range(len(alternatives[j]))if u+v),key=sum):
   a=route(i,j,u,v)
   if a:break
 if a:result[i+'-'+j]=a
print(len(result),'of',len(pairs),'anchor count',len(anchors))
for no in ['95','179','123','36','199']:
 for n,d,title,seq,line in lines:
  if n==no:print(n,d,'missing',[(i,j)for i,j in zip(seq,seq[1:]) if i+'-'+j not in result])
(dir/'links.bin').write_bytes(gzip.compress(json.dumps(result,separators=(',',':')).encode(),mtime=0))


# Private service ramps at bus interchanges and airports may have bus access.
# Run this only on unmatched service pairs. Never add edges to the taxi graph.
fallback={}
missed=[(i,j)for i,j in sorted(pairs) if i+'-'+j not in result and i in anchors and j in anchors]
edges.clear();samples.clear();ids.clear();adj.clear()
for k,w,n,f,name,a,_ in ways:
 if k>=7 or w<30:continue
 for ii in range(2,len(a),2):
  p=tuple(a[ii-2:ii]);q=tuple(a[ii:ii+2])
  dx=q[0]-p[0];dy=q[1]-p[1];length=math.hypot(dx,dy)
  if length<1:continue
  for j in range(math.ceil(length/170)):
   t=(j+.5)/math.ceil(length/170)
   samples.append((p[0]+dx*t,p[1]+dy*t));ids.append(len(edges))
  edges.append((p,q,dx/length,dy/length,length,k,w,n,f))
tree=cKDTree(samples)
split.clear()
for code in set(i for pair in missed for i in pair):
 x,y=stops[code][:2];choices=[]
 for i in set(ids[ii] for ii in tree.query((x,y),k=130)[1]):
  p,q,u,v,l,k,w,n,f=edges[i]
  t=min(l,max(0,(x-p[0])*u+(y-p[1])*v))
  px=p[0]+u*t;py=p[1]+v*t
  d=math.hypot(px-x,py-y)
  if d>345:continue
  choices.append((d+40*int(k==6),i,t,(round(px),round(py))))
 alternatives[code]=[]
 for cost,idx,t,p in sorted(choices)[:10]:
  split[idx].append((t,p))
  if p not in alternatives[code]:alternatives[code].append(p)
for i,(p,q,u,v,l,k,w,n,f) in enumerate(edges):
 parts=[p]+[a for t,a in sorted(split[i])]+[q]
 for a,b in zip(parts,parts[1:]):
  if a==b:continue
  weight=math.dist(a,b)*(1+.17*(k==6)+.16*bool(f&16))
  shift=max(0,w/2-w/(2*n))
  adj[a].append((b,weight,v*shift,-u*shift))
  if not f&1:adj[b].append((a,weight,-v*shift,u*shift))
for i,j in missed:
 best=1e12
 for u,v in sorted(((u,v) for u in range(len(alternatives[i]))for v in range(len(alternatives[j]))),key=sum)[:28]:
  a=route(i,j,u,v)
  if a:
   length=sum(math.dist(a[k:k+2],a[k-2:k])for k in range(2,len(a),2))
   score=length+5*math.dist(a[:2],stops[i][:2])+5*math.dist(a[-2:],stops[j][:2])
   if score<best and length<max(5800,math.dist(stops[i][:2],stops[j][:2])*2.4):
    best=score;fallback[i+'-'+j]=a
result.update(fallback)
print('Extra service pair fits',len(fallback),'of',len(missed),'final',len(result),flush=True)
print('Missing pairs',[(i,j)for i,j in sorted(pairs) if i+'-'+j not in result],flush=True)
(dir/'links.bin').write_bytes(gzip.compress(json.dumps(result,separators=(',',':')).encode(),mtime=0))
