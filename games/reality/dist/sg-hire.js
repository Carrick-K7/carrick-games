// Passenger transfer and meter for the Singapore Prius. The existing game
// tariff is simulated. No change here implies a current regulated fare.
import {taxiLanding} from './sg-landing.js'
import {db,drivingDeck} from './sg-net.js'
import {routeOptions,wayOpen,openLanes} from './sg-rights.js'
const {abs,min,max,sin,cos,hypot}=Math
const clamp=t=>min(1,max(0,t))
const ease=t=>clamp(t)**2*(3-2*clamp(t))
export const rearHinge={x:-.844,z:.19,angle:1.271,edge:1.092}
const swing=.62
// An occupied taxi stays unavailable while its passenger gets out. Never
// let a destination on the far side of a median count as a valid stop.
export function dropLanding(c,fare,now){
 if(!fare||abs(c.v)>.17||fare.boarding>0)return null
 const end=fare.end||{x:fare.path.at(-2),z:fare.path.at(-1)}
 if(hypot(c.x-end.x,c.z-end.z)>32||Number.isFinite(end.h)&&cos(c.h-end.h)<.925)return null
 const p=taxiLanding(c)
 if(!p)return null
 const deck=drivingDeck(c.x,c.z,c.elev-.073,c.h),road=deck.s[0],w=db.roads[road]
 if(end.road!=null&&end.road!==road&&(!w[4]||w[4]!==db.roads[end.road]?.[4]))return null
 const o=routeOptions({mode:'taxi',now,local:false})
 const d=sin(c.h)*deck.s[3]-cos(c.h)*deck.s[4]>0?1:-1
 return wayOpen(w,d,o)&&(openLanes(w,d,o)&1)?p:null
}
export function startTransfer(c,fare,p,alighting=false){
 if(!p||!fare||abs(c.v)>.17||c.spec!=='taxi')return false
 const left=(c.x-p.x)*cos(c.h)+(c.z-p.z)*sin(c.h)
 if(left<1.81||left>3.44)return false
 // Reserve the last half metre before the seat for crouching and turning.
 fare.walkSeconds=(left-.425)/1.28+.41
 fare.boarding=2*swing+fare.walkSeconds
 fare.left=left
 fare.alighting=alighting
 c.v=0;c.throttle=0;c.brake=true
 applyFare(c,fare)
 return true
}
export function applyFare(c,fare){
 if(c.spec!=='taxi')return
 c.hired=!!fare
 c.dest=fare?.drop||''
 c.meter=fare?.cash||0
 if(fare?.boarding>0&&fare.walkSeconds>0){
  const t=fare.boarding,q=clamp((t-swing)/fare.walkSeconds)
  c.open=t>swing
  c.door=ease(min(t,2*swing+fare.walkSeconds-t)/swing)
  c.ride=fare.alighting?q:1-q
  c.kerb=fare.left
  c.stage=fare.alighting?'alighting':'boarding'
 }else{
  c.open=false;c.door=0
  c.stage=fare?'occupied':'vacant'
  c.ride=fare?1:0
  delete c.kerb
 }
}
export function tickFare(c,fare,dt){
 if(fare.boarding>0){
  fare.boarding=max(0,fare.boarding-dt)
  if(!fare.boarding&&fare.alighting){
   applyFare(c,null)
   return true
  }
 }else{
  fare.seconds+=dt
  fare.distance+=abs(c.v)*dt
  fare.cash=(440+26*Math.floor(fare.distance/400+fare.seconds/92))/100
 }
 applyFare(c,fare)
 return false
}
// Local coordinates follow the left rear door. Drift aft while passing
// the free edge of the leaf, then turn towards the windscreen to sit.
export function taxiRider(c){
 if(!c.hired)return
 const t=clamp(c.ride??1),left=c.kerb||2.25
 const progress=t*.91+ease(t)*.09
 const x=-left+(left-.425)*progress
 const z=.63+.292*ease((x+2.239)/.384)-.328*ease((x+1.47)/.58)+.184*ease((x+.839)/.398)
 const seated=ease((x+1.617)/1.105)
 const step=ease((x+1.409)/.416)
 const h=(c.stage==='alighting'?-1:1)*1.571*(1-ease((x+1.09)/.663))
 return {x,z,h,seated,hip:.906-.334*seated+.053*step,
  lean:.197*ease((x+1.5)/.401)*(1-ease((x+.925)/.419)),stride:(x+left)*4.87}
}
