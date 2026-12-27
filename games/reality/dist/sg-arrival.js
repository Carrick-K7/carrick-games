// Resolve a map selection using the same ground, carriageway and doorway
// geometry as driving and walking. A directory point may be inside a wall.
import {lowerWalls} from './sg-clearance.js'
import {db,cell,nearRoad,nearTraffic,floorOf,nearby,inside,inBlock,dry,drivingDeck} from './sg-net.js'
import {walkStep} from './sg-walk.js'
import {streetDetails} from './sg-street-plan.js'
import {doorsOnWall,onWall,wallCoords} from './sg-frontage.js'
import {routeOptions,wayOpen,openLanes,offset} from './sg-rights.js'
import {cargoZone} from './sg-airline.js'
import {coachPath} from './sg-busway.js'
const {abs,min,max,hypot}=Math
function sidewalk(p){
 const {x,z}=p
 if(!dry(x,z)||inBlock(x,z)||coachPath(x,z,.22))return
 if(nearTraffic(x,z))return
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
// The upper-storey outline can project over the whole footpath.
// Use the actual recessed wall, walk along both ways and return to
// the start. Never fall back to the opposite side of the carriageway.
function coveredWalk(b,t){
 const cut=floorOf(b)
 if(!cut?.corridors.some(c=>c.row!=null))return
 const candidates=[]
 for(const [x,z,dx,dz,,id]of lowerWalls(b[3],cut,inside)){
  if(id==null)continue
  const w=hypot(dx,dz)
  if(w<1.82)continue
  const e={x:x+dx/2,z:z+dz/2,u:dx/w,v:dz/w,w}
  const offset=min(1.429,w/2-.77)
  for(const along of [-offset,offset,0]){
   if(abs(along)+.75>w/2)continue
   const p=onWall(e,along,.731)
   const r=nearRoad(p.x,p.z,1,false,0)
   if(!r||r.s[0]!==id||r.name!==(t.site.street||b.sg.street)||(r.z-p.z)*e.u-(r.x-p.x)*e.v<=0)continue
   const q=sidewalk(p)
   if(!q||!inside(b[3],q.x,q.z))continue
   const foot={...q,y:q.eye}
   let clear=true
   for(const d of [-.16,-.32,-.48,-.64,-.48,-.32,-.16,0,.16,.32,.48,.64,.48,.32,.16,0]){
    const {x,z}=onWall(e,along+d,.731)
    if(!walkStep(foot,x,z)||nearTraffic(x,z)||coachPath(x,z,.22)){clear=false;break}
   }
   if(clear){
    // Face along the footway, passing the selected door on the way.
    const direction=along>0?-1:1
    q.h=Math.atan2(direction*e.u,-direction*e.v)
    candidates.push({q,d:hypot(t.x-q.x,t.z-q.z)+(along?0:2)})
   }
  }
 }
 const best=candidates.sort((a,b)=>a.d-b.d)[0]
 if(best)return {...best.q,entrance:'沿街骑楼'}
}
// A tenant polygon can be nested inside a separately mapped podium.
// All populated postal fields on the shell and its tenants must agree.
// A nearby block number or a substring in a centre name is not a match.
function sameBuilding(t,b){
 const number=t.site.number||b.sg?.number,street=t.site.street||b.sg?.street
 if(!number||!street)return
 const shells=(db.solids.get(cell(t.x,t.z))||[]).filter(q=>{
  if(q===b||q[2]||q[7]||q.passage||!inside(q[3],t.x,t.z))return false
  const sites=[q.sg,...(q.tenants||[]).map(p=>p.site)]
  let full=false
  for(const site of sites){
   if(!site)continue
   if(site.number&&site.number!==number||site.street&&site.street!==street)return false
   if(site.number===number&&site.street===street)full=true
  }
  return full
 })
 if(shells.length===1)return shells[0]
}
export function streetArrival(t){
 const b=db.blocks[t.site.i]
 if(!b)return sidewalk({...t,h:0,entrance:'中心点'})
 const point=outside(b,t)
 if(point)return point
 const building=sameBuilding(t,b)
 if(!building)return
 const outer=outside(building,t)
 if(outer&&!inside(b[3],outer.x,outer.z))return {...outer,entrance:'同址楼外'}
}
function outside(b,t){
 const info=streetDetails(b),main=info?.edges[0]
 const panel=info?.business.find(k=>k.p.site.j===t.site.j)
 if(!panel&&!b.streetDoors?.length){
  const walk=coveredWalk(b,t)
  if(walk)return walk
 }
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
 if(!panel&&b.streetDoors?.length)return coveredWalk(b,t)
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
