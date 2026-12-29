import {timetable,vehicle,dispatchAtStop,runKey,pace,prepareDispatch} from './sg-dispatch.js'
import {db,nearby,busTrip,busHeight,distTo,track,hubZone} from './sg-net.js'
import {uv,world,berthIndex,gateX,defaults} from './sg-boon.js'
import {busTick,busPose,chassisPose} from './sg-service.js'
import {drawSGVehicle} from './sg-fleet.js'
import {software,sphereVisible} from './render.js'
import {groundAt} from './sg-relief.js'
import {coachPlate} from './sg-coaches.js'
import {S,C,clamp} from './geo.js'
import {stepTraffic} from './sg-flow.js'
import {depot} from './sg-depots.js'
import {canEmbark,parkedCar} from './sg-connection.js'
import {datedLine,exception} from './sg-detour.js'
import {busPreview,busApproach,lightLimit} from './sg-approach.js'
// Public timetables anchor simulated trips. In-between calls are estimates.
// No fixed roster is inferred from a service window or a headway.
const routes=new Map(),coaches=[],seen=new Map(),templates=new Map(),held=new Map()
let cars=[]
const forecasts=new WeakMap()
const horizon=429,look=43,capacity=24
let nextQuery=-1,lastT=0,lastClock=0
function services(){
 if(routes.size)return
 prepareDispatch(db)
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
export const passing=dispatchAtStop
function schedule(line){
 // Each live run owns its own clock, doors, route index and signal latch.
 // Read-only geometry and stop positions can be shared across departures.
 if(templates.has(line))return templates.get(line)
 const trip=busTrip(line)
 if(!trip)return
 trip.plan=pace(trip)
 if(templates.size>=64)templates.delete(templates.keys().next().value)
 templates.set(line,trip)
 return trip
}
function occupied(c,p){
 if(!p||Math.abs(c.elev-(p.elev??p.y-1.67))>2.4)return false
 const dx=p.x-c.x,dz=p.z-c.z
 if(Math.abs(dx)>18||Math.abs(dz)>18)return false
 const l=p.spec==='bus'?6.35:p.y!=null?.37:2.55,w=p.spec==='bus'?1.31:p.y!=null?.37:1.01
 const cos=Math.abs(C(p.h-c.h)),sin=Math.abs(S(p.h-c.h))
 return Math.abs(dx*C(c.h)+dz*S(c.h))<1.39+w*cos+l*sin&&
  Math.abs(dx*S(c.h)-dz*C(c.h))<7.48+l*cos+w*sin&&
  Math.abs(dx*C(p.h)+dz*S(p.h))<w+1.39*cos+7.48*sin&&
  Math.abs(dx*S(p.h)-dz*C(p.h))<l+7.48*cos+1.39*sin
}
function instantiate(item,run,key,now){
 const {no,dir,line}=item,active=datedLine(line,run)
 if(!active)return
 const trip=schedule(active)
 if(!trip)return
 // This stop and the dispatch clock use published indices. A diversion
 // removes the closed calls from the trip, but not from that clock.
 const j=trip.ordinals?trip.ordinals.indexOf(item.j):item.j
 if(j<0)return
 const b={...trip,index:j,auto:true}
 const {plan,list}=b,elapsed=(now-run.at)*.001,stop=list[j],previous=list[j-1]
 const fleet=vehicle(no,run.minute,dir,run.ts,run.origin)
 // Pre-roll the approach rather than materialising a bus at its pole.
 // Interpolate only before it becomes visible. Then the running simulation
 // exclusively controls movement and can accumulate real delays at lights.
 const duration=j&&plan?plan[j]-plan[j-1]:0
 const approaching=elapsed< -5&&duration>0&&item.j>(run.start||0)
 if(approaching&&elapsed< -duration)return
 b.at=approaching?stop.d+(stop.d-previous.d)*elapsed/duration:stop.d
 if(b.at<b.reverseEnd&&j>0)return
 b.wait=approaching?0:Math.max(4.8,-elapsed)
 b.runTime=(plan?.[j]||0)+(approaching?elapsed:-b.wait)
 const v=approaching?Math.min(13.6,(stop.d-previous.d)/duration,Math.sqrt(2.9*(stop.d-b.at))):0
 const open=!approaching&&!depot(stop.id)
 const c={...busPose(b,b.at,fleet.model),spec:'bus',model:fleet.model,operator:fleet.operator,
  v,travel:0,open,door:+open,steer:0,route:no,dest:list.at(-1).name,dir,runKey:key,plate:coachPlate(fleet.model,key),
  detour:b.detour,method:run.method,assignment:fleet.grade,ts:run.ts,origin:run.origin}
 for(let age=elapsed;age>0;age-=.4)advance(c,b,Math.min(age,.4))
 c.nextStop=list[b.index]?.id
 return {c,b,key,run}
}
// Transfer the actual stopped service to the passenger. Do not instantiate
// another coach or advance the city clock to match a timetable prediction.
export function waitingService(k){
 return k&&coaches.find(({c,b})=>canEmbark(k,c,b))
}
export function embark(k,parked){
 const a=waitingService(k),saved=parkedCar(parked)
 if(!a||!saved)return
 const {c,b,run}=a
 coaches.splice(coaches.indexOf(a),1)
 forecasts.delete(c)
 b.forecast=b.prediction=null
 b.departure=run
 b.parkedCar=saved
 b.live=true
 b.paused=false
 return {car:c,bus:b}
}
export function disembark(c,b){
 const saved=b?.parkedCar
 if(!saved)return
 delete b.parkedCar
 if(b.live&&c.runKey&&!coaches.some(a=>a.key===c.runKey)){
  const run=b.departure
  delete b.live
  b.auto=true;b.paused=false;b.wait=Math.max(1.4,b.wait||0)
  b.forecast=b.prediction=null
  c.nextStop=b.list[b.index].id
  delete c.doorPanels
  delete c.doorMask
  coaches.push({c,b,key:c.runKey,run})
 }
 return saved
}
function collect(p,now,player){
 const options=new Map()
 nearby(p.x,p.z,o=>{
  for(const [x,z,,,id] of o.t){
   const d=Math.hypot(p.x-x,p.z-z)
   if(d>436)continue
   for(const item of routes.get(id)||[]){
    const {row,no,dir,j}=item
    // Capture both services already at the stop and approaching ones.
    for(const shift of [0,j?look:9]){
     const hit=passing(row,now+shift*1000,j)
     if(!hit)continue
     for(const run of [hit,...(hit.also||[])]){
      if(j===run.start&&run.at-now>9000)continue
      const gap=exception(item.line,run)
      if(gap&&j>=gap.from&&j<=gap.to)continue
      const key=runKey(no,dir,run.ts,run.origin)
      if(player===key||coaches.some(a=>a.key===key))continue
      const last=seen.get(key)
      if(last&&j<=last.index)continue
      const score=d-.18*((x-p.x)*S(p.h)-(z-p.z)*C(p.h))+Math.abs(run.elapsed-shift)*1.4-(run.exact?50:0)
      if(!options.has(key)||score<options.get(key).score)options.set(key,{item,key,run,score})
     }
    }
   }
  }
 },2)
 return [...options.values()].sort((a,b)=>a.score-b.score||a.key.localeCompare(b.key))
}
export function serviceFleet(p,t,currentBus,now,preview){
 services()
 let dt=clamp(t-lastT,0,.5)
 const reset=t<lastT||Math.abs(now-lastClock)>90000
 lastT=t;lastClock=now
 if(reset){coaches.length=0;nextQuery=-1;seen.clear();held.clear();cars=[];dt=0}
 const player=p.runKey||currentBus?.runKey
 for(let i=coaches.length-1;i>=0;i--){
  const {c,b,key}=coaches[i]
  if(distTo(c,p)>horizon||player===key){
   // Returning to the same stop cannot issue a second copy. After a
   // downstream stop becomes due the same run may re-enter the scene.
   seen.set(key,{index:b.ordinals?.[b.index]??b.index,expiry:now+Math.max(1800,(b.plan?.at(-1)||7200)-(b.runTime||0))*1000})
   coaches.splice(i,1);continue
  }
  for(let left=dt;left>1e-7;left-=.05)advance(c,b,Math.min(.05,left),p,preview,t-left)
  c.nextStop=b.list[b.index]?.id
 }
 if(t>=nextQuery){
  nextQuery=t+1.8
  for(const [key,record]of seen)if(now>record.expiry)seen.delete(key)
  for(const [key,wait]of held)if(now-wait.at>90000)held.delete(key)
  if(coaches.length<capacity){
   for(const {item,key,run} of collect(p,now,player)){
    // Two different origins can share the same pole at the same minute.
    // Hold the second service outside the scene while the bay is occupied.
    const wait=held.get(key)
    const a=instantiate(item,run,key,wait?.j===item.j?wait.at:now)
    if(!a)continue
    const {c,b}=a
    // A pair of through services can also be due at exactly the same
    // time. Advancing both from the pole by the same elapsed time on
    // every query used to starve the second run until it expired.
    if(item.j>(run.start||0)&&c.open&&coaches.some(q=>q.c.nextStop===c.nextStop&&occupied(c,q.c))){
     const room=b.at-Math.max(b.reverseEnd||0,b.list[b.index-1]?.d||0)
     for(let gap=16.6;gap<=Math.min(50,room);gap+=16.6){
      const back={...c,...busPose(b,b.at-gap,c.model),open:false,door:0,v:0,brake:true}
      if(occupied(back,p)||coaches.some(q=>occupied(back,q.c))||cars.some(q=>occupied(back,q)))continue
      Object.assign(c,back)
      b.at-=gap;b.wait=0
      break
     }
    }
    const d=distTo(c,p)
    if(d>391||d<(p.spec==='bus'?16:p.y!=null?1.8:11)||b.finished||inHub(c))continue
    if(occupied(c,p)||coaches.some(a=>occupied(c,a.c))||cars.some(q=>occupied(c,q))){
     if(item.j===(run.start||0)&&!wait)held.set(key,{j:item.j,at:now})
     continue
    }
    held.delete(key)
    coaches.push(a)
    if(coaches.length>=capacity)break
   }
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
  const l=p.spec==='bus'?6.25:p.y!=null?.34:2.46,w=p.spec==='bus'?1.29:p.y!=null?.34:.98
  // Street traffic reserves the approach to this coach. Do not also hold
  // the coach for a stopped car whose nose is entirely outside its lane.
  if(Math.abs(dx*v-dz*u)>1.31+w*cos+l*sin)return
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
function reposition(c,b,dt,player,preview,time){
 const terminal=b.list.at(-1),gate=berthIndex(b.no)
 if(terminal.id!=='22009'||!terminal.alight||gate<0)return
 if(!b.apron&&gate<6){
  const [,v]=uv(c.x,c.z)
  const path=[c.x,c.z]
  if(v< -16)path.push(...world(46.4,-16))
  for(const [x,z] of [[46.4,-11],[45.7,-7],[43.5,-3.4],[40,-.9],[36,0],[gateX(gate)+4.95,0]])path.push(...world(x,z))
  const seg=track(path)
  b.apron={seg,total:seg.total,list:[{d:seg.total}],auto:true,at:0,index:0}
  c.dest='OFF SERVICE';c.route='—';c.open=false
 }
 if(!b.apron||b.apron.finished){
  // A stopped bus at the west departure kerb blocks the rest of the
  // single-file apron. Continue empty along the mapped exit from its own
  // gate, including the reverse manoeuvre at the east sawtooth bays.
  if(b.apron?.empty)return
  const line=[b.no,defaults[gate]].map(no=>db.lines.find(row=>row[0]===no&&row[3][0]==='22009')).find(Boolean)
  const trip=line&&schedule(line)
  if(!trip||distTo(c,trip.list[0].bay)>.4)return
  b.apron={...trip,empty:true,auto:true,index:trip.list.length-1,at:0,plan:null}
  c.dest='OFF SERVICE';c.route='—';c.open=false
 }
 const movement=b.apron
 if(movement.empty)return advance(c,movement,dt,player,preview,time)
 const limit=player?serviceLimit(c,movement,player,preview):Infinity
 busTick(c,movement,dt,()=>{},Math.min(2.6,limit))
}
function advance(c,b,dt,player,preview,time){
 if(!b.empty)c.door+=clamp((c.open?1:0)-c.door,-dt*1.65,dt*1.65)
 if(b.finished)return reposition(c,b,dt,player,preview,time)
 let limit=Infinity
 if(player){
  const near=cars.some(p=>Math.abs(c.x-p.x)<65&&Math.abs(c.z-p.z)<65&&Math.abs(p.elev-c.elev)<2.4)
  if(near&&c.elev>=0&&!b.wait){
   // Reserve the coming bend for crossing traffic, and let cars already
   // inside it leave before moving the coach. Refresh after half a metre.
   if(b.prediction==null||b.at-b.prediction>.5||time-b.predictedAt>.2){
    b.forecast=busPreview(c,b);b.prediction=b.at;b.predictedAt=time
   }
   limit=busApproach(c,b,cars,time,b.forecast)
  }else{
   b.forecast=null;b.prediction=null
   limit=lightLimit(b,c,time)
  }
  limit=Math.min(limit,serviceLimit(c,b,player,preview))
  // Once the coach is waiting behind another vehicle or a red light,
  // its next turn must not block a crossing lane that could empty the
  // intersection. Cars still stop for the complete physical chassis.
  if(b.forecast&&(c.v>.15||limit>.25))forecasts.set(c,b.forecast)
  else forecasts.delete(c)
 }
 busTick(c,b,dt,()=>{},limit)
}
// Only the two separately drawn concourses switch scenes. Other tunnels
// share the above-ground scene and must keep the vehicles at the portal.
const inHub=p=>(p.elev??p.y-1.67)<-.13&&hubZone(p.x,p.z)
// Only the service drawing pass. The vehicle, timetable, collision and
// boarding lists are shared by the three cameras and must not be pruned.
// Include the far corners of the two 8.602 m shadow planes. The hill frame
// rotates every part about this same road contact. A player can cast a
// headlamp pool far beyond the mesh. Wet streaks can follow another deck.
export function serviceVisible(c,visible=sphereVisible){
 if(c.spec!=='bus'||!c.runKey||c.rain>.05||!Number.isFinite(c.elev))return true
 return visible(c.x,c.elev+groundAt(c.x,c.z),c.z,11)
}
export function drawServices(p,fleet){
 const underground=inHub(p)
 for(const c of fleet){
  if(inHub(c)!==underground)continue
  if(!software&&!serviceVisible(c))continue
  drawSGVehicle(c)
 }
}
// Advance once per physics substep, including on slow software-rendered
// frames. The camera, mirrors and main pass all consume the same snapshot.
export function streetTraffic(p,b,t,now){
 const preview=p.spec==='bus'&&b?busPreview(p,b):null
 const coaches=serviceFleet(p,t,b,now,preview)
 const moving=inHub(p)?null:stepTraffic(p,t,coaches,preview,now,forecasts)
 cars=moving||[]
 const limit=preview?busApproach(p,b,[...(cars||[]),...coaches],t,preview):Infinity
 return {coaches,cars:moving,limit}
}
