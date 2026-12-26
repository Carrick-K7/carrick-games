// Two grade-separated kerbs: Changi T1 departures and the public RWS
// approach to B1. Do not use the ground footway directly above/below them.
import {db,drivingDeck,nearRoad,distTo,inBlock,track} from './sg-net.js'
import {wayOpen,openLanes,offset} from './sg-rights.js'
import {stopObstacle} from './sg-kerbs.js'
const {cos,sin,atan2,abs,hypot,ceil}=Math
const c=cos(-.214),s=sin(-.214)
const forum=(u,v)=>[96.3+u*c-v*s,10314.9+u*s+v*c]
const entries=[
 {slug:'changi',label:'樟宜机场 T1 出发层',id:120991,j:2,t:17.45,y:5.5},
 {slug:'rws',label:'名胜世界 B1 Forum',id:136495,j:10,t:16.36,y:-7.2}
]
function frame(r){
 const w=db.roads[r.id],a=w[5],x=a[r.j],z=a[r.j+1]
 const dx=a[r.j+2]-x,dz=a[r.j+3]-z,l=hypot(dx,dz),u=dx/l,v=dz/l
 const at=(t,d)=>[x+t*u+d*v,z+t*v-d*u]
 return {w,x,z,l,u,v,at}
}
function clear(r,x,z){
 if(inBlock(x,z,r.y)||stopObstacle(x,z,r.y))return false
 if(r.y<0)return abs(x-96)<36&&abs(z-10315)<36
 const deck=nearRoad(x,z,1,false,r.y)
 return deck?.w[8]===r.id&&abs(deck.elev-r.y)<.11&&deck.d<deck.w[1]*.05+1.29
}
function deckWalk(r,start){
 const {at,w}=frame(r)
 // The B1 pedestrian strip continues through the Forum opening, along
 // the striped crossing and behind the seating on the waiting platform.
 const points=r.y<0?[forum(-33.05,-14.2),forum(-8.42,-14.2),forum(-8.42,5.8)]:
  [at(r.t+7.65,w[1]*.05+1.04)]
 const path=[start.x,start.z,...points.flat()],seg=track(path)
 for(const e of seg){
  for(let j=0,n=ceil(e.l/.12);j<=n;j++){
   const t=e.l*j/n
   if(!clear(r,e.x+t*e.u,e.z+t*e.v))return null
  }
 }
 const end={x:path.at(-2),z:path.at(-1),elev:r.y}
 return {path,seg,total:seg.total,mode:'foot',legs:[],start,end,label:r.label}
}
export function transferLanding(slug,car,o){
 const r=entries.find(k=>k.slug===slug)
 if(!r||abs(car.elev-.073-r.y)>.12)return null
 const {x,z,u,v,w,at}=frame(r)
 if(!wayOpen(w,1,o)||!(openLanes(w,1,o)&1)||u*sin(car.h)-v*cos(car.h)<.986)return null
 if(drivingDeck(car.x,car.z,r.y,car.h)?.s[0]!==r.id)return null
 const t=(car.x-x)*u+(car.z-z)*v
 const d=(car.x-x)*v-(car.z-z)*u,edge=w[1]*.05
 if(abs(t-r.t)>(r.y>0?5:1.25)||abs(d-offset(w,0))>.35)return null
 const [X,Z]=at(t-.63,edge+1.04)
 // Validate the open door and shoulder at the actual vehicle offset.
 for(let k=0;k<=20;k++)for(const j of [-.38,0,.38]){
  const p=at(t-.63+j,d+.9+(edge+.14-d)*k/20)
  if(!clear(r,...p))return null
 }
 const landing={x:X,z:Z,h:car.h,y:r.y+1.67}
 return deckWalk(r,landing)?landing:null
}
export function transferWalk(from,to){
 const r=entries.find(k=>k.slug===to.slug)
 if(!r||!Number.isFinite(from.y)||abs(from.y-1.67-r.y)>.25)return null
 const {at,w}=frame(r),[x,z]=at(r.t-.63,w[1]*.05+1.04)
 if(distTo(from,{x,z})>(r.y>0?5.2:1.5))return null
 const q=deckWalk(r,from)
 return q&&{...q,gap:distTo(q.end,to)}
}
export function transferStop(to,o){
 const r=entries.find(k=>k.slug===to.slug)
 if(!r)return
 const {w,u,v,at}=frame(r)
 const [x,z]=at(r.t,offset(w,0))
 const point={x,z,h:atan2(u,-v),elev:r.y+.073,road:r.id,lane:0}
 const landing=transferLanding(r.slug,point,o)
 if(!landing)return null
 const walk=transferWalk(landing,to)
 return walk&&{point,landing,walk,penalty:0,transfer:r.slug}
}
