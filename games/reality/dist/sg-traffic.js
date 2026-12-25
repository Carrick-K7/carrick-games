import {timetable,vehicle,runsOn,specialDay,frequency,midnight,dayType,dayMS,pace} from './sg-dispatch.js'
import {db,nearby,busTrip,busHeight,distTo,track,hubZone} from './sg-net.js'
import {uv,world,berthIndex,gateX} from './sg-boon.js'
import {busTick,busPose,chassisPose} from './sg-service.js'
import {drawSGVehicle} from './sg-fleet.js'
import {S,C,clamp} from './geo.js'
import {stepTraffic} from './sg-flow.js'
import {busPreview,busApproach} from './sg-approach.js'
// Public timetables anchor simulated trips. In-between calls are estimates.
// No fixed roster is inferred from a service window or a headway.
const routes=new Map(),coaches=[],seen=new Map()
let nextQuery=-1,lastT=0,lastClock=0
function services(){
 if(routes.size)return
 for(const line of db.lines){
  const [no,dir,,ids]=line
  const row=timetable(no,dir)
  if(!row.windows)continue
  for(let j=0;j<ids.length-1;j++){
   const id=ids[j]
   if(!routes.has(id))routes.set(id,[])
   routes.get(id).push({no,dir,ids,j,row,line})
  }
 }
}
export function passing(row,now,j){
 if(row.times&&!row.offsets?.length)return
 const stamp=now-(row.offsets?.[j]||0)*1000
 for(const day of [midnight(stamp),midnight(stamp)-dayMS]){
  const special=specialDay(row,day)
  const win=special?.exact||special?.window||row.windows[dayType(day)]
  if(!win)continue
  const end=special?.last?.[0]??win[1]
  const m=(stamp-day)/60000
  if(m<win[0]-.05||m>end+.95)continue
  let exact=!!row.times
  const list=exact?runsOn(row,day):[]
  let minute
  if(list.length){
   minute=list.find(t=>t-.05<=m&&m<t+.94)
   if(minute==null)continue
  }else if(exact)continue
  else{
   const f=frequency(row,day)?.[m<511?0:m<1020?1:m<1141?2:3]
   const headway=f?Math.max(3,Math.round((f[0]+f[1])/2)):12
   // The visual traffic clock samples services with no stop estimates
   // less frequently. It never promotes them into the selectable table.
   minute=row.offsets?win[0]+Math.floor((m-win[0])/headway)*headway:Math.floor(m)
   if(minute<win[0]||m-minute>.94)continue
  }
  return {minute,ts:day+minute*60000,exact,elapsed:(m-minute)*60}
 }
}
export function serviceFleet(p,t,currentBus,now,preview){
 services()
 let dt=clamp(t-lastT,0,.5);lastT=t
 if(Math.abs(now-lastClock)>90000){coaches.length=0;nextQuery=-1;seen.clear()}
 lastClock=now
 for(let i=coaches.length-1;i>=0;i--){
  const {c,b}=coaches[i]
  if(distTo(c,p)>415||b.no===currentBus?.no&&b.dir===currentBus.dir){coaches.splice(i,1);continue}
  for(let left=dt;left>0;left-=.05)advance(c,b,Math.min(.05,left),p,preview)
 }
 if(coaches.length<3&&t>=nextQuery){
  nextQuery=t+3.9
  for(const [key,expiry]of seen)if(t>expiry)seen.delete(key)
  const options=[]
  nearby(p.x,p.z,o=>{
   for(const [x,z,,,id]of o.t){
    const d=Math.hypot(p.x-x,p.z-z)
    if(d<18||d>346)continue
    for(const item of routes.get(id)||[]){
     const {row,no,dir,j}=item
     if(currentBus?.no===no&&currentBus.dir===dir)continue
     const run=passing(row,now,j)
     if(!run)continue
     const key=no+'/'+dir+'/'+(run.exact?run.ts:'interval')
     if(seen.has(key)||coaches.some(b=>b.key===key))continue
     options.push({item,key,run,score:d-.38*((x-p.x)*S(p.h)-(z-p.z)*C(p.h))-(run.exact?200:row.bands?22:0)})
    }
   }
  },2)
  options.sort((a,b)=>a.score-b.score)
  for(const {item,key,run}of options.slice(0,9)){
   const {no,dir,j,line}=item
   if(seen.has(key))continue
   const b=busTrip(line)
   if(!b)continue
   const plan=pace(b)
   Object.assign(b,{at:b.list[j].d,index:j,auto:true,wait:4.8,runTime:(plan?.[j]||0)-4.8,plan})
   const fleet=vehicle(no,run.exact?run.minute:null,dir,run.ts)
   const c={...busPose(b,b.at),spec:'bus',model:fleet.model,operator:fleet.operator,v:0,travel:0,open:true,door:1,steer:0,route:no,dest:b.list.at(-1).name}
   if(b.list[j].id==='44989'){c.open=false;c.door=0}
   for(let elapsed=Math.max(0,run.elapsed);elapsed>0;elapsed-=.5)advance(c,b,Math.min(elapsed,.5))
   const d=distTo(c,p)
   if(d>376||d<17||b.finished||inHub(c)||coaches.some(a=>distTo(c,a.c)<20&&Math.abs(c.elev-a.c.elev)<2.4))continue
   coaches.push({c,b,key});seen.set(key,t+(run.exact?240:85))
   if(coaches.length===3)break
  }
 }
 return coaches.map(o=>o.c)
}
// Only simulated services queue. A second coach leaving a neighbouring bay
// must not drive through a player who is still waiting with the doors open.
function serviceLimit(c,b,player,preview){
 const dir=b.reverseEnd&&b.at<b.reverseEnd-1e-5?-1:1
 const u=S(c.h)*dir,v=-C(c.h)*dir
 let limit=Infinity
 function consider(p){
  if(c===p||Math.abs((p.elev??p.y-1.67)-c.elev)>2.4)return
  const dx=p.x-c.x,dz=p.z-c.z,d=dx*u+dz*v
  if(d<.1||d>55)return
  const cos=Math.abs(C(p.h-c.h)),sin=Math.abs(S(p.h-c.h))
  const l=p.spec==='bus'?6.24:p.y!=null?.34:2.5,w=p.spec==='bus'?1.29:p.y!=null?.34:1
  if(Math.abs(dx*v-dz*u)>1.37+w*cos+l*sin)return
  const gap=Math.max(0,d-(p.spec==='bus'?9.32:8.48)-l*cos-w*sin)
  limit=Math.min(limit,.72*gap,Math.sqrt(5.2*gap))
 }
 consider(player)
 for(const a of coaches)consider(a.c)
 // A bus coming from the side can reach a turning coach's rear before
 // a straight-ahead projection sees it. Use the same swept path as cars.
 const conflict=preview?.conflict(c)
 if(conflict&&dir>0){
  const reach=Math.min(48,b.total-b.at)
  for(let d=0;d<=reach;d+=1.75){
   const at=b.at+d,hub=b.hub&&at>=b.hub[0]&&at<=b.hub[1]||b.wood?.some(([lo,hi])=>at>=lo&&at<=hi)
   const q=hub?busPose(b,at):chassisPose(b,at)
   q.elev??=.072+busHeight(b,at)
   q.spec='bus'
   if(!conflict(q))continue
   const gap=Math.max(0,d-3)
   limit=Math.min(limit,.72*gap,Math.sqrt(4.8*gap))
   break
  }
 }
 return limit
}
// Four successive alighting positions occupy a single lane. After the
// passengers leave, a west-hall vehicle follows the through curve round
// to its departure berth. No new passenger run or departure is invented.
function reposition(c,b,dt,player){
 const terminal=b.list.at(-1),gate=berthIndex(b.no)
 if(terminal.id!=='22009'||!terminal.alight||gate<0||gate>=6)return
 if(!b.apron){
  const [,v]=uv(c.x,c.z)
  const path=[c.x,c.z]
  if(v< -16)path.push(...world(46.4,-16))
  for(const [x,z] of [[46.4,-11],[45.7,-7],[43.5,-3.4],[40,-.9],[36,0],[gateX(gate)+4.95,0]])path.push(...world(x,z))
  const seg=track(path)
  b.apron={seg,total:seg.total,list:[{d:seg.total}],auto:true,at:0,index:0}
  c.dest='OFF SERVICE';c.route='—';c.open=false
 }
 const movement=b.apron
 if(movement.finished)return
 const limit=player?serviceLimit(c,movement,player):Infinity
 busTick(c,movement,dt,()=>{},Math.min(2.6,limit))
}
function advance(c,b,dt,player,preview){
 c.door+=clamp((c.open?1:0)-c.door,-dt*1.65,dt*1.65)
 if(b.finished)return reposition(c,b,dt,player)
 busTick(c,b,dt,()=>{},player?serviceLimit(c,b,player,preview):Infinity)
}
// Only the two separately drawn concourses switch scenes. Other tunnels
// share the above-ground scene and must keep the vehicles at the portal.
const inHub=p=>(p.elev??p.y-1.67)<-.13&&hubZone(p.x,p.z)
export function drawServices(p,fleet){
 const underground=inHub(p)
 for(const c of fleet){
  if(inHub(c)!==underground)continue
  drawSGVehicle(c)
 }
}
// Advance once per physics substep, including on slow software-rendered
// frames. The camera, mirrors and main pass all consume the same snapshot.
export function streetTraffic(p,b,t,now){
 const preview=p.spec==='bus'&&b?busPreview(p,b):null
 const coaches=serviceFleet(p,t,b,now,preview)
 const cars=inHub(p)?null:stepTraffic(p,t,coaches,preview,now)
 const limit=preview?busApproach(p,b,[...(cars||[]),...coaches],t,preview):Infinity
 return {coaches,cars,limit}
}
