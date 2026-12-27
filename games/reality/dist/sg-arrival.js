// Resolve a map selection using the same ground, carriageway and doorway
// geometry as driving and walking. A directory point may be inside a wall.
import {db,nearRoad,nearby,inside,inBlock,dry,drivingDeck} from './sg-net.js'
import {walkStep} from './sg-walk.js'
import {streetDetails} from './sg-streets.js'
import {doorsOnWall,onWall,wallCoords} from './sg-frontage.js'
import {routeOptions,wayOpen,openLanes,offset} from './sg-rights.js'
import {cargoZone} from './sg-airline.js'
import {coachPath} from './sg-busway.js'
const {abs,min,max,hypot}=Math
function sidewalk(p){
 const {x,z}=p
 if(!dry(x,z)||inBlock(x,z)||coachPath(x,z,.22))return
 const w=nearRoad(x,z,1,false,0)
 if(w&&w.w[0]<7&&abs(w.elev)<2.2&&w.d<w.w[1]*.05+.37)return
 const foot={x,z,y:1.67}
 if(!walkStep(foot,x,z)||abs(foot.y-1.67)>.42)return
 return {...p,eye:foot.y,walk:true}
}
function facades(b){
 const a=b[3],edges=[]
 for(let i=0,j=a.length-2;i<a.length;j=i,i+=2){
  const x=(a[i]+a[j])/2,z=(a[i+1]+a[j+1])/2
  let u=a[i]-a[j],v=a[i+1]-a[j+1]
  const w=hypot(u,v)
  if(w<1.5)continue
  u/=w;v/=w
  if(inside(a,x-.16*v,z+.16*u)){u=-u;v=-v}
  const e={x,z,u,v,w}
  e.doors=doorsOnWall(e,b)
  edges.push(e)
 }
 return edges
}
export function streetArrival(t){
 const b=db.blocks[t.site.i]
 if(!b)return sidewalk({...t,h:0,entrance:'中心点'})
 const info=streetDetails(b),main=info?.edges[0]
 const panel=info?.business.find(k=>k.p.site.j===t.site.j)
 const options=[]
 for(const edge of facades(b)){
  const [x,d]=wallCoords(edge,t.x,t.z)
  const front=main&&hypot(edge.x-main.x,edge.z-main.z)<.1
  if(panel&&!front)continue
  const near=front&&panel?panel.x:max(.72-edge.w/2,min(edge.w/2-.72,x))
  const score=hypot(near-x,d)+(front?0:18)
  for(const door of edge.doors){
   options.push({edge,x:door.along,score:score+abs(near-door.along)*.7-(door.main?40:25),entrance:'地图入口'})
  }
  options.push({edge,x:near,score:score-(front&&panel?36:0),entrance:front&&panel?'店面外':'建筑外侧'})
 }
 options.sort((a,b)=>a.score-b.score)
 for(const {edge,x,entrance}of options){
  for(const shift of [0,-.68,.68,-1.32,1.32])for(const depth of [.88,.58,1.48,2.16]){
   if(abs(x+shift)>edge.w/2-.28)continue
   const p=onWall(edge,x+shift,depth)
   if(inside(b[3],p.x,p.z))continue
   const out=sidewalk(p)
   if(!out)continue
   const foot={...out,y:out.eye}
   const next=onWall(edge,x+shift,depth+.37)
   if(!walkStep(foot,next.x,next.z)||!walkStep(foot,p.x,p.z))continue
   return {...out,entrance:shift&&entrance==='地图入口'?'入口旁':entrance}
  }
 }
}
export function roadArrival(t,options=routeOptions()){
 const w=db.roads[t.road]
 if(!w)return
 const choices=[]
 nearby(t.x,t.z,o=>{
  for(const s of o.r){
   if(s[0]!==t.road||s[5]<.2)continue
   const [,a,b,u,v,l,lo,hi]=s
   const trim=min(4.8,l/2)
   const along=max(trim,min(l-trim,(t.x-a)*u+(t.z-b)*v))
   const elev=lo+(hi-lo)*along/l
   for(const m of [1,-1]){
    if(!wayOpen(w,m,options))continue
    const mask=openLanes(w,m,options)
    for(let lane=0;lane<w[2];lane++){
     if(!(mask&(1<<lane)))continue
     const side=m*offset(w,lane),x=a+along*u+v*side,z=b+along*v-u*side
     const h=Math.atan2(m*u,-m*v),d=hypot(t.x-x,t.z-z)
     choices.push({x,z,h,d,elev,s,w,lane,m,score:d+max(0,10-l)*1.5})
    }
   }
  }
 })
 for(const p of choices.sort((a,b)=>a.score-b.score)){
  if(cargoZone(p.x,p.z))continue
  if(![-2.45,0,2.45].every(d=>{
   const x=p.x+Math.sin(p.h)*d,z=p.z-Math.cos(p.h)*d
   const deck=drivingDeck(x,z,p.elev,p.h)
   return deck?.s[0]===t.road&&!inBlock(x,z,deck.elev)
  }))continue
  return p
 }
}
