"""Woodlands ITH. OSM roads in decimetres. Berth order from SMRT's 2021
interchange layout, roster from Land Transport Guru, checked 2026-12-19.
Approximate berth centres are placed on the two mapped service lanes.
"""
import json,gzip,heapq,collections,math
from pathlib import Path
from shapely.geometry import LineString,Point
from shapely.ops import substring
d=Path(__file__).parent/'dist'
load=lambda k:json.load(gzip.open(d/'sg'/f'{k}.bin'))
st,lines=load('transit');links=load('links')
names,roads,*_=load('roads');roads.extend(json.loads((d/'sg-priority.js').read_text().split('()=>')[1]))
def pts(a):return list(zip(a[::2],a[1::2]))
def way(i):return pts(roads[i][5])
def length(a):return sum(math.dist(q,p) for q,p in zip(a,a[1:]))
def flatten(path):return [round(x)for p in path for x in p]
def concat(*ls):
 result=[]
 for p in ls:
  if result:assert result[-1]==p[0],(result[-1],p[0])
  result.extend(p[1:] if result else p)
 return result
south=way(143709);north=way(143617)
def at(n):
 # Distance along the unrotated plan, measured from the station's centre.
 along=[0,-59,-32,-6,22,49,111,139,84,54,30,5,-22,-50,-77][n]
 lane=LineString(south if n<=7 else north)
 t=lane.project(Point(-37778+along*9.36,-95795+along*(-3.52)-(0 if n<=7 else 405)))
 # Project tangentially on the two sides, including the recessed east wing.
 def u(p):return ((p.x+37778)*.936-(p.y+95795)*.352)/10
 for _ in range(4):t+=(along-u(lane.interpolate(t)))*10*(1 if n<=7 else -1)
 p=list(substring(lane,0,t).coords)
 q=list(substring(lane,t,lane.length).coords)
 p[-1]=q[0]=tuple(map(round,p[-1]))
 return p,q
assign={1:'858 858A',2:'902 169 169A 169B 969',3:'913 964',4:'900 903 903M',5:'901 901M 904',6:'911 962',7:'912 912A',9:'187 963 963e',10:'161 168 168A',11:'856 856A 856B 966 966A',12:'911 911T 911A 912 912B',13:'913 913T 913M 178 178A',14:'960 960e'}
def berth(code,n):
 return next(k for k,v in assign.items()if n in v.split() and (n not in ('911','912','913')or (k<8)==(code=='46009')))
# Westbound buses use Woodlands Ave 3/5. Follow the outbound road graph
# rather than extending a straight line from the subsurface journey.
edges=collections.defaultdict(list)
for i,w in enumerate(roads):
 k,width,lanes,f,name,a,h=w
 if (k>5 or f&20) and i not in (143711,143982) or width<37 or not (-49000<a[0]<-31200 and -102500<a[1]<-88800):continue
 for p,q in zip(pts(a),pts(a)[1:]):
  for v,u in [(p,q)]+([]if f&1 else [(q,p)]):
   l=math.dist(v,u)
   if l<1:continue
   dx,dz=(u[0]-v[0])/l,(u[1]-v[1])/l
   shift=width*.5*(1-1/lanes)
   edges[v].append((u,l,dz*shift,-dx*shift,i,dx,dz))
def surface(exit,goal):
 start=exit[-1]
 queue=[(0,start)];via={start:(None,None)};cost={start:0};best=1e30;win=None
 while queue:
  c,p=heapq.heappop(queue)
  if c>cost[p] or c>best:continue
  for e in edges[p]:
   q,l,s,t,i,u,v=e
   prior=via[p][1]
   if prior and u*prior[5]+v*prior[6]<-.84:continue
   f=min(l,max(0,(goal[0]-p[0])*u+(goal[1]-p[1])*v))
   dist=math.dist((p[0]+u*f+s,p[1]+v*f+t),goal)
   if dist<15 and c+f+dist*50<best:win=(p,e);best=c+f+dist*50
   nc=c+l
   if nc<cost.get(q,1e30):
    heapq.heappush(queue,(nc,q));cost[q]=nc;via[q]=(p,e)
 assert win,(goal,len(cost),start,edges[start])
 p,e=win;path=[goal];ids=[e[4]]
 while p!=start:
  prev,v=via[p]
  path.append(tuple(round(p[j]+(e[2+j]+v[2+j])/2) for j in (0,1)))
  ids.append(v[4]);p=prev;e=v
 path.append(start)
 return list(reversed(path)),list(dict.fromkeys(reversed(ids)))
west=concat(way(143965),way(14240),way(143620))
east=concat(way(143699),way(143615))
targets={};updates={};count=0
for n,direction,_,seq,_ in lines:
 for i,code in enumerate(seq):
  if code not in ('46008','46009'):continue
  if i+1<len(seq):
   b=berth(code,n)
   _,part=at(b)
   key=n+'/'+str(direction)+'/'+str(i)
   dest=seq[i+1]
   old=pts(links.get(key,links.get(code+'-'+dest)))
   if b<=7 or b==10:
    sub=concat(part,*([south]if b==10 else []),east)
    path=concat(sub,old[old.index(east[-1]):])
   else:
    sub=concat(part,west)
    if dest not in targets:
     targets[dest],ids=surface(west,old[-1])
     print(dest,[names[roads[i][4]] for i in ids],round(length(targets[dest])/10))
    path=concat(sub,targets[dest])
   updates[key]=[flatten(path),round(length(sub))/10,b]
   count+=1
  if i:
   key=n+'/'+str(direction)+'/'+str(i-1);origin=seq[i-1]
   old=pts(links.get(key,links.get(origin+'-'+code)))
   if code=='46008' and i+1<len(seq):
    # Cross-town route calls at the westbound face of the concourse.
    donor=next(links[f'{rn}/{rd}/{len(ss)-2}'] for rn,rd,_,ss,_ in lines if ss[-2:]==[origin,'46009'] and f'{rn}/{rd}/{len(ss)-2}' in links)
    old=pts(donor)
    first=way(143968)[0];split=old.index(first)
    path=concat(old[:old.index(north[0])+1],at(b)[0])
   else:
    path=old
    first=way(143968)[0] if way(143968)[0]in old else way(143619)[0]
    split=old.index(first)
   updates[key]=[flatten(path),-round(length(path[split:]))/10,0]
print('legs',len(updates),'boarding',count)
result={str(b):[list(at(b)[0][-1]),v]for b,v in assign.items()}
(d/'sg-wood-data.js').write_text('// © OpenStreetMap contributors, ODbL. SMRT layout, see sg-wood.py.\nexport const woodLinks='+json.dumps(updates,separators=(',',':'))+'\nexport const woodBerths='+json.dumps(result,separators=(',',':'))+'\n')
