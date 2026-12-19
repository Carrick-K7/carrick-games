import {timetable,vehicle,runsOn,specialDay,frequency,midnight,dayType,dayMS,pace} from './sg-dispatch.js'
import {db,nearby,busTrip,distTo} from './sg-net.js'
import {busTick,busPose} from './sg-service.js'
import {drawSGVehicle} from './sg-fleet.js'
import {S,C,clamp} from './geo.js'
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
export function serviceFleet(p,t,currentBus,now){
 services()
 let dt=clamp(t-lastT,0,.5);lastT=t
 if(Math.abs(now-lastClock)>90000){coaches.length=0;nextQuery=-1;seen.clear()}
 lastClock=now
 for(let i=coaches.length-1;i>=0;i--){
  const {c,b}=coaches[i]
  if(distTo(c,p)>415||b.no===currentBus?.no&&b.dir===currentBus.dir){coaches.splice(i,1);continue}
  for(let left=dt;left>0;left-=.05)advance(c,b,Math.min(.05,left),p)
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
   for(let elapsed=Math.max(0,run.elapsed);elapsed>0;elapsed-=.5)advance(c,b,Math.min(elapsed,.5))
   const d=distTo(c,p)
   if(d>376||d<17||b.finished||c.elev<-.1||coaches.some(a=>distTo(c,a.c)<20))continue
   coaches.push({c,b,key});seen.set(key,t+(run.exact?240:85))
   if(coaches.length===3)break
  }
 }
 return coaches.map(o=>o.c)
}
// Only simulated services queue. A second coach leaving a neighbouring bay
// must not drive through a player who is still waiting with the doors open.
function serviceLimit(c,b,player){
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
 return limit
}
function advance(c,b,dt,player){
 c.door+=clamp((c.open?1:0)-c.door,-dt*1.65,dt*1.65)
 busTick(c,b,dt,()=>{},player?serviceLimit(c,b,player):Infinity)
}
export function drawServices(p,fleet){
 const underground=(p.elev??p.y-1.67)<-.13
 for(const c of fleet){
  if((c.elev<-.13)!==underground)continue
  drawSGVehicle(c)
 }
}
