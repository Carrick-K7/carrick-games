// The public T control and older saves have one door target and one scalar.
// Store individual leaves only once a driver selects a particular doorway.
// The largest open fraction always drives the existing traction interlock.
import {fleetSpecs,coachInset} from './sg-coaches.js'
const {max,min,abs,sin,cos}=Math
const half=Math.PI*.5
const clamp=(v,lo=0,hi=1)=>max(lo,min(hi,v))
const byModel=id=>fleetSpecs[id]||fleetSpecs.A22
export const doorCount=c=>byModel(c.model).doors.length
export const allDoors=c=>(1<<doorCount(c))-1
export function doorMask(c){
 return c.open?(c.doorMask&allDoors(c))||allDoors(c):0
}
export const doorProgress=(c,i)=>clamp(c.doorPanels?.[i]??c.door??0)
// F hands the view to a passenger already on the platform, suspending
// vehicle physics. Finish the chosen opening as part of that handover.
// At end-on bays the landing can line up with the front, not the centre.
export function openLandingDoor(c,landing){
 if(c.spec!=='bus'||abs(c.v)>.17)return false
 const z=(landing.z-c.z)*cos(c.h)-(landing.x-c.x)*sin(c.h)
 if(!Number.isFinite(z))return false
 const doors=byModel(c.model).doors
 const door=doors.reduce((best,d,i)=>abs(d-z)<abs(doors[best]-z)?i:best,0)
 if(c.doorPanels){
  c.doorMask=doorMask(c)|1<<door
  c.doorPanels=doors.map((_,i)=>Number(!!(c.doorMask&1<<i)))
 }else delete c.doorMask
 c.v=0;c.brake=true;c.open=true;c.door=1
 return true
}
export function setDoors(c,index=-1){
 if(c.spec!=='bus'||abs(c.v)>.17||index>=doorCount(c)||index< -1||!Number.isInteger(index))return false
 const mask=doorMask(c)
 if(index>=0&&!c.doorPanels)c.doorPanels=byModel(c.model).doors.map(()=>c.door||0)
 c.doorMask=index<0?(mask?0:allDoors(c)):mask^(1<<index)
 c.open=!!c.doorMask
 c.v=0;c.brake=true
 return true
}
export function stepDoors(c,dt,auto=false){
 const d=min(1.62*dt,1)
 if(auto){delete c.doorMask;delete c.doorPanels}
 if(!c.doorPanels){
  const q=c.door||0
  c.door=q+clamp(+!!c.open-q,-d,d)
  return
 }
 const mask=doorMask(c),count=doorCount(c)
 c.doorPanels.length=count
 let any=0
 for(let i=0;i<count;i++){
  const q=doorProgress(c,i)
  const v=q+clamp(((mask>>i)&1)-q,-d,d)
  c.doorPanels[i]=v
  any=max(any,v)
 }
 c.door=any
}
export function servedDoor(c,stop){
 if(!stop.alight)return doorProgress(c,0)>.62
 return doorProgress(c,1)>.62||doorCount(c)>2&&doorProgress(c,2)>.62
}

// Coordinates in the body frame. Each leaf is one physical, moving part
// in both the driver's view and the exterior. The three-door A95 alone
// has a single rear leaf. Both PT601 electrics have paired rear leaves.
export function doorLeaves(model,index,fraction){
 const z=byModel(model).doors[index]
 if(z==null)return []
 const t=clamp(fraction),progress=t*t*(3-2*t)
 const pair=[-1,1],frame=-1.267+coachInset(model)
 if(!index){
  const a=1.502*progress
  return pair.map(s=>({x:frame+.322*sin(a),z:z+s*(.645-.322*cos(a)),h:s*a,half:.322}))
 }
 const x=frame-.123*clamp(progress*5)
 const travel=clamp((progress-.12)/.88)
 if(index===2&&model==='A95-3')return [{x,z:z-1.296*travel,h:0,half:.648}]
 return pair.map(s=>({x,z:z+s*(.322+.643*travel),h:0,half:.322}))
}

const plans=new Map()
export function coachLayout(model){
 if(plans.has(model))return plans.get(model)
 const p=byModel(model),double=p.height>4,third=model==='A95-3'
 const L=third?6.25:model==='LCK6126EVG'?5.995:model==='BC12A04'?5.9975:6
 const doors=p.doors.map((z,i)=>({z,i,rise:third&&i===2?.166:0}))
 // A stair consumes the same footprint on both decks. The front flight
 // is behind the right-hand driver. The additional MAN flight is on the
 // right side of the tail, clear of the third entrance across the aisle.
 const stairs=double?[{x:.789,z:-L+3.221,w:.79,l:2.31,front:true}]:[]
 if(third)stairs.push({x:.789,z:3.987,w:.79,l:2.286,front:false})
 const floor=(z,x=0)=>{
  if(model==='K230UB')return .365+.16*clamp(Math.floor((z-1.324)/.321)+1,0,2)
  if(third&&z>3.476&&x>-.947)return .531
  if(p.electric&&z>5.113)return .516
  return .365
 }
 const seats=[],wells=[]
 for(const s of [-1,1])for(const z of p.axles)wells.push({x:s*.964,z,w:.575,l:1.18})
 for(let deck=0;deck<(double?2:1);deck++){
  for(const s of [-1,1]){
   const pitch=deck?.739:.788
   for(let z=L-.597;z> -L+(deck?.49:2.46);z-=pitch){
    if(stairs.some(a=>s>0&&abs(z-a.z)<a.l*.5+.29))continue
    if(!deck&&s<0&&doors.some(a=>abs(z-a.z)<1.019))continue
    if(!deck&&s>0&&z> -1.374&&z<.63)continue // Wheelchair bays
    const arch=!deck&&p.axles.some(q=>abs(z-q)<.83)
    const y=deck?2.493:arch?.853:floor(z,s*.7)
    seats.push({x:s*.773,y,z,w:.801,l:.624,deck,priority:!deck&&z<.72})
   }
  }
 }
 const plan={L,doors,stairs,seats,wells,floor,double}
 plans.set(model,plan)
 return plan
}

// A continuous centre line through the doorway. At the kerb the slab
// is 16 cm high. The A95 rear vestibule has a single additional riser.
// Board at the front and alight through either subsequent opening.
export function passage(model,index,fraction){
 const plan=coachLayout(model),door=plan.doors[index]
 if(!door)return
 const q=clamp(index?1-fraction:fraction)
 const lateral=clamp(q/.613),along=clamp((q-.613)/.387)
 const x=-2.236+2.216*lateral,z=door.z+(index?-.91:1.579)*along
 const y=.155+.21*clamp((x+1.49)/.316)+door.rise*clamp((x+1.04)/.212)
 return {x,z,y,h:(index?-1:1)*half*(1+clamp((q-.55)/.126))}
}
