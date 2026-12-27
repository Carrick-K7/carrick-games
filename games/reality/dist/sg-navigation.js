// Player guidance. This module can recommend a lane, but never changes
// a vehicle, its controls, the simulation clock, or the player's position.
import {db,nearby,distTo,drivingDeck,dry,inBlock,walkwayAt,track,onTrack,junctionKey} from './sg-net.js'
import {arcPath,arcXZ,arcWalk,arcBarrier,arcGrade} from './sg-arc.js'
import {footBlock} from './sg-boon.js'
import {stopObstacle,diversionWalks} from './sg-kerbs.js'
import {tampinesWalks} from './sg-tampines.js'
import {hallWalks} from './sg-ntu-walk.js'
import {cargoZone} from './sg-airline.js'
import {carLanding} from './sg-landing.js'
import {transferStop,transferLanding,transferWalk} from './sg-transfers.js'
import {routeOptions,wayOpen,openLanes,offset,laneCount,activeWindows,permitted,controlOpen,turnOpen,advanceTurn} from './sg-rights.js'
import {roadRoute,roadAnchor,roadGraph,localAreas} from './sg-directions.js'
import {personalCar} from './sg-cars.js'
const {abs,ceil,hypot,min,max,atan2,cos,sin,round}=Math
const between=(v,a,b)=>max(a,min(b,v))
export const metres=d=>d>=1000?(d/1000).toFixed(1)+' km':Math.max(1,round(d))+' m'
const knownPaths=[
 {path:arcPath.map(([u,v])=>arcXZ(u,v)),label:'The Arc'},
 ...hallWalks,...diversionWalks,...tampinesWalks
].map(w=>({...w,seg:track(w.path.flat())}))
function ground(p){
 if(p.elev!=null)return p.elev
 if(p.y==null||p.scenic)return 0
 return p.y-1.67
}
// Joining a mapped path across the pavement requires actual clear space.
// No off-network continuation through traffic, a building, the water,
// across a height change, or across the restricted airport boundary.
export function walkConnection(p,q,limit=18){
 const d=distTo(p,q),a=ground(p),b=ground(q)
 if(d>limit||abs(a-b)>.34||cargoZone(p.x,p.z)||cargoZone(q.x,q.z))return false
 for(let i=0,n=max(1,ceil(d/.31));i<=n;i++){
  const k=i/n,x=p.x+(q.x-p.x)*k,z=p.z+(q.z-p.z)*k,y=a+(b-a)*k
  const arc=arcWalk(x,z)
  if(cargoZone(x,z)||arcBarrier(arc)||inBlock(x,z,y)||y<2.3&&(footBlock(x,z)||stopObstacle(x,z,y)))return false
  const deck=walkwayAt(x,z,y)
  if(deck!=null)continue
  if((abs(y)>.34&&arcGrade(arc)==null)||!dry(x,z))return false
  if(drivingDeck(x,z,y,0))return false
 }
 return true
}
function pathResult(path,extra={}){
 const seg=track(path)
 if(!seg.length)return null
 return {path,seg,total:seg.total,legs:[],mode:'foot',start:{x:path[0],z:path[1]},end:{x:path.at(-2),z:path.at(-1)},gap:0,...extra}
}
function localPath(from,to){
 for(const w of knownPaths){
  if(w.x!=null&&(distTo(from,w)>w.metres+6||distTo(to,w)>w.metres+6))continue
  if(w.street&&(abs(ground(from))>.36||abs(ground(to))>.36))continue
  const a=onTrack(w.seg,from)
  if(!a||a.dist>2.5)continue
  const b=onTrack(w.seg,to)
  if(!b||b.dist>3.3||abs(a.d-b.d)<1)continue
  const sub=[a.x,a.z]
  for(const q of w.seg)if(q.start>min(a.d,b.d)&&q.start<max(a.d,b.d)){
   if(a.d<b.d)sub.push(q.x,q.z)
   else sub.splice(2,0,q.x,q.z)
  }
  sub.push(b.x,b.z)
  return pathResult(sub,{label:w.label,gap:b.dist,approach:a.dist})
 }
 return null
}
function pedestrianPoints(p,now,radius,limit){
 const at={x:p.x,z:p.z,elev:ground(p)}
 return roadAnchor(at,{mode:'foot',now,radius,limit})
}
function walkGoals(to,now,radius){
 return pedestrianPoints(to,now,radius,22).map(point=>{
  const gap=distTo(to,point)
  // A point in a shop, station or building may not be a walkable door.
  // Keep the last routable point, with its actual distance to the marker.
  const joins=gap<.08||gap<18&&walkConnection(point,to)
  return {point,joins,gap,penalty:joins?gap:gap*7+20}
 })
}
function walkStarts(from,now){
 const options=[]
 for(const point of pedestrianPoints(from,now,18,11)){
  const gap=distTo(point,from)
  if(gap>.08&&!walkConnection(from,point))continue
  options.push({point,penalty:gap})
  if(options.length===4)break
 }
 return options
}
export function walkingPath(from,to,{now,maxMetres=Infinity,ends,starts,radius=135}={}){
 if(!db.walk||cargoZone(from.x,from.z)||cargoZone(to.x,to.z))return null
 const known=transferWalk(from,to)||localPath(from,to)
 if(known&&known.total<=maxMetres)return known
 if(distTo(from,to)<=min(18,maxMetres)&&walkConnection(from,to))return pathResult([from.x,from.z,to.x,to.z])
 starts=starts||walkStarts(from,now)
 if(!starts.length)return null
 ends=ends||walkGoals(to,now,radius)
 if(!ends.length)return null
 const q=roadRoute(from,to,{mode:'foot',now,starts,ends,maxMetres})
 if(!q)return null
 const e=ends[q.endIndex]
 const path=q.path.slice(),approach=distTo(q.start,from)
 if(approach>.05)path.unshift(from.x,from.z)
 if(e.joins&&e.gap>.05)path.push(to.x,to.z)
 const result=pathResult(path,{approach,legs:q.legs,gap:e.joins?0:e.gap,visited:q.visited})
 return result&&result.total<=maxMetres?result:null
}
function driveSettings(car,now){
 const type=personalCar(car.spec)
 return routeOptions({mode:car.spec==='taxi'?'taxi':'car',now,height:type?.H,width:type?.W*2||undefined})
}
function driveStart(car,o){
 const deck=drivingDeck(car.x,car.z,car.elev-.073,car.h)
 if(!deck)return null
 const point={x:car.x,z:car.z,h:car.h,elev:car.elev-.073,road:deck.s[0]}
 const [q]=roadAnchor(point,{...o,radius:2.35})
 return q||null
}
function kerbs(to,o,radius){
 const list=[]
 nearby(to.x,to.z,t=>{
  for(const [id,x,z,u,v,l,lo,hi]of t.r){
   const w=db.roads[id]
   if(l<7||w[0]<2||w[0]>6||w[3]&30||abs(lo)+abs(hi)>.02||w.sg?.[8]==='roundabout')continue
   if(w.sg?.[0]>70||w[1]<42)continue
   const a=between((to.x-x)*u+(to.z-z)*v,3.3,l-3.3)
   if(hypot(x+u*a-to.x,z+v*a-to.z)>radius+w[1]*.05)continue
   for(const m of [1,-1]){
    if(!wayOpen(w,m,o)||!(openLanes(w,m,o)&1))continue
    const off=offset(w,0)*m
    for(const at of [a,a-12,a+12]){
     if(at<3.3||at>l-3.3)continue
     const p={x:x+u*at+v*off,z:z+v*at-u*off,h:atan2(m*u,-m*v),elev:.073,road:id,lane:0}
     const d=distTo(p,to)
     if(d<radius)list.push({point:p,d})
    }
   }
  }
 },ceil((radius+130)/240))
 return list.sort((p,q)=>p.d-q.d)
}
export function stopCandidates(to,car,{now,radius=480,count=15}={}){
 if(!db.walk||cargoZone(to.x,to.z))return []
 const o=driveSettings(car,now),out=[]
 const transfer=transferStop(to,o)
 if(transfer!==undefined)return transfer?[transfer]:[]
 const goals=walkGoals(to,o.now,min(165,radius))
 if(!goals.length)return out
 let probes=0
 const list=kerbs(to,o,radius)
 // Beach View's public pick-up loop connects to a marked footway.
 // Palawan Beach Walk itself is behind a restricted access arm.
 if(to.slug==='palawan')list.sort((a,b)=>Number(b.point.road===7048)-Number(a.point.road===7048))
 for(const {point,d}of list){
  const same=out.filter(a=>a.point.road===point.road)
  if(same.length>=2||same.some(a=>distTo(a.point,point)<20))continue
  if(out.length>5&&d>max(80,out[0].penalty*.72))break
  const landing=carLanding(point,o)
  if(!landing)continue
  const starts=walkStarts(landing,o.now)
  if(!starts.length)continue
  const walk=walkingPath(landing,to,{now:o.now,starts,ends:goals,maxMetres:max(240,d*3.1+110)})
  if(walk){
   const penalty=walk.total*3.6+walk.gap*10
   out.push({point,landing,walk,penalty})
   if(out.length>=count)break
  }
  if(++probes>=48)break
 }
 return out.sort((p,q)=>p.penalty-q.penalty)
}
export function drivingPath(car,to,{now,radius=650,ends}={}){
 if(!car||!Number.isFinite(car.elev+car.h)||cargoZone(car.x,car.z)||cargoZone(to.x,to.z))return null
 const o=driveSettings(car,now),from=driveStart(car,o)
 if(!from)return null
 ends=ends||stopCandidates(to,car,{now:o.now,radius})
 if(!ends.length)return null
 const q=roadRoute(from,to,{...o,radius:.8,ends})
 if(!q)return null
 const stop=ends[q.endIndex]
 return {...q,mode:o.mode,walk:stop.walk,landing:stop.landing,gap:stop.walk.gap,transfer:stop.transfer}
}
function laneName(r,w){
 const count=laneCount(w,r.m)
 if(count<2)return ''
 return (r.lane===0?'最左':r.lane===count-1?'最右':'左起第 '+(r.lane+1))+'车道'
}
function turnName(theta){
 if(abs(theta)>2.62)return '掉头'
 if(abs(theta)>.72)return theta<0?'左转':'右转'
 if(abs(theta)>.24)return theta<0?'靠左':'靠右'
 return '直行'
}
export function directions(route){
 const foot=route.mode==='foot',graph=roadGraph(foot),steps=[]
 const add=(at,action,name='',lane='')=>steps.push({at,action,name,lane})
 let prev=0,span=route.approach||0
 for(let i=0;i<route.legs.length;i++){
  const r=route.legs[i],b=route.legs[i+1],w=graph.ways[r.id]
  if(foot){
   if(w.kind!==prev&&w.kind>=2){
    const action=w.kind===2?'过街':w.kind===3?'沿人行天桥':w.level[r.to/2]>w.level[r.from/2]?'上楼梯':'下楼梯'
    add(span,action)
   }
   prev=w.kind
  }
  span+=r.metres
  if(!b)continue
  const v=graph.ways[b.id]
  if(foot){
   if(v.kind<2&&w.kind<2&&w!==v&&abs(r.turn)>.76)add(span,turnName(r.turn),'步道')
   continue
  }
  if(w===v)continue
  const leave=v[3]&8&&!(w[3]&8),merge=w[3]&8&&!(v[3]&8)
  if(!leave&&!merge&&w[4]===v[4]&&abs(r.turn)<.51)continue
  const label=db.names[v[4]]||v.sg?.[5]||''
  const action=leave?(r.turn<0?'左侧驶出':'右侧驶出'):merge?'汇入':turnName(r.turn)
  add(span,action,label,laneName(r,w))
 }
 if(!route.legs.length&&route.seg.length>1)for(let i=1;i<route.seg.length;i++){
  const a=route.seg[i-1],b=route.seg[i],angle=atan2(a.u*b.v-a.v*b.u,a.u*b.u+a.v*b.v)
  if(abs(angle)>.64)add(a.end,turnName(angle),route.label||'步道')
 }
 // Leg distances are centreline measurements. Relate each manoeuvre to
 // the displayed lane path so the remaining distance stays in sync.
 if(!foot&&span)for(const step of steps)step.at*=route.total/span
 add(route.total,foot?route.gap>3?'到达步道终点':'到达目的地':'靠左停稳',foot?'':db.names[db.roads[route.end.road][4]]||'')
 return steps
}
export function guidance(route,position,at=0){
 const foot=route.mode==='foot',finish=foot?2.3:5
 const q=onTrack(route.seg,position,max(0,at-50),at+145,at)
 const off=!q||q.dist>(foot?5:13)
 if(off)return {at,off:true,action:'偏离路线',name:'打开地图重新规划',lane:''}
 const done=q.d>=route.total-finish&&distTo(route.end,position)<finish+1
 const step=route.steps.find(s=>s.at>q.d-(foot?.72:1.5))||route.steps.at(-1)
 if(done)return {at:q.d,done,remaining:0,lane:'',action:foot?'已到步道终点':'靠左停稳后按 F',name:foot?
  (route.gap>3?'距选点 '+metres(route.gap):'已到目的地'):'步行 '+metres(route.walk.total)}
 return {...step,at:q.d,remaining:max(0,route.total-q.d),ahead:max(0,step.at-q.d)}
}
export function walkingFromCar(car,to,now){
 const exit=carLanding(car,driveSettings(car,now))
 if(!exit)return null
 const q=walkingPath(exit,to,{now})
 return q&&{...q,exit}
}
// Re-evaluate timed restrictions on the remaining route after the clock
// advances or a player switches vehicles. Never silently continue onto
// a closed lane or a route reserved for another mode.
export function stillOpen(route,car,now){
 const foot=route.mode==='foot'
 const graph=roadGraph(foot)
 const o=foot?routeOptions({mode:'foot',now}):localAreas(driveSettings(car,now),route.start,route.end)
 if(foot)o.walking={...o,scheduled:activeWindows(db.walk.windows,now)}
 let at=0,state=0
 for(let i=0;i<route.legs.length;i++){
  const p=route.legs[i],b=route.legs[i+1],w=graph.ways[p.id]
  at+=p.metres
  if(!foot&&(!i||p.id!==route.legs[i-1].id))state=advanceTurn(state,p.id)
  if(at+4<route.at)continue
  if(!wayOpen(w,p.m,o)||!(openLanes(w,p.m,o)&(1<<p.lane)))return false
  if(!b)continue
  const key=junctionKey(w,p.to)
  if(foot){
   if(!permitted(db.walk.gates.get(key),o.walking))return false
  }else if(!controlOpen(key,o,w,graph.ways[b.id])||!turnOpen(w,p.to,p.m,graph.ways[b.id],b.m,state,o))return false
 }
 return true
}
export function arrival(plan,c,now){
 if(plan?.exit){
  const p=carLanding(c,driveSettings(c,now))
  return p&&distTo(p,plan.exit)<1.5?p:null
 }
 if(!plan?.walk||distTo(c,plan.end)>7||abs(c.v||0)>.17||cos(c.h-plan.end.h)<.96)return null
 if(plan.transfer)return transferLanding(plan.transfer,c,driveSettings(c,now))
 const p=carLanding(c,driveSettings(c,now))
 return p&&walkConnection(p,plan.landing,8)?p:null
}
