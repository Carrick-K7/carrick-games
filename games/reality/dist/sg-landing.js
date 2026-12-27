// Left-hand traffic. Points are in vehicle coordinates, positive Z towards
// the rear. A valid landing requires pavement at the vehicle's own level.
import {db,drivingDeck,dry,inBlock,inside,nearby} from './sg-net.js'
import {routeOptions,wayOpen,openLanes} from './sg-rights.js'
import {stopObstacle} from './sg-kerbs.js'
import {footBlock} from './sg-boon.js'
import {cargoZone} from './sg-airline.js'

const {sin,cos,abs,hypot,min,max}=Math
function point(c,left,back){
 const x=c.x-cos(c.h)*left-sin(c.h)*back,z=c.z-sin(c.h)*left+cos(c.h)*back
 return {x,z}
}
function blocked({x,z}){
 return cargoZone(x,z)||inBlock(x,z)||footBlock(x,z)||stopObstacle(x,z)
}
// Test every carriageway meeting the pavement, not only the nearest
// centreline. Traffic below an overpass does not occupy its deck.
function occupied({x,z},o,pad){
 for(const [id,a,b,u,v,l,lo,hi] of o.r){
  if(db.roads[id][0]>6)continue
  const d=min(l,max(0,(x-a)*u+(z-b)*v))
  if(abs(lo+(hi-lo)*d/l)>.8)continue
  const r=db.roads[id][1]*.05+pad
  if((x-a-d*u)**2+(z-b-d*v)**2<r*r)return true
 }
 return false
}
function landing(c,back,small,navigate){
 if(!c||!Number.isFinite(c.x+c.z+c.h+c.elev)||abs(c.elev-.073)>.16||cargoZone(c.x,c.z))return null
 const road=drivingDeck(c.x,c.z,c.elev-.073,c.h)
 if(!road||abs(road.elev)>.1)return null
 const [id,a,b,u,v,l]=road.s,w=db.roads[id],width=w[1]*.05
 if(w[0]<2||w[0]>(navigate?6:5)||w[3]&30||w.sg[8]==='roundabout')return null
 const dir=sin(c.h)*u-cos(c.h)*v
 if(abs(dir)<.977||dir<0&&(w[3]&1))return null
 if(navigate){
  const d=Math.sign(dir)
  // On an undivided service road preserve a through lane on the far side.
  if(w[0]===6&&w[1]<((w[3]&1)?30:54))return null
  if(!wayOpen(w,d,navigate)||!(openLanes(w,d,navigate)&1))return null
 }
 const walk=w.sg[dir>0?22:23]||w.sg[10]
 if(['no','none','separate',dir>0?'right':'left'].includes(walk))return null
 // Require the rear passenger door to be beside the left kerb. The
 // destination may never be reached by stepping over a second traffic lane.
 const centre=point(c,0,back),along=(centre.x-a)*u+(centre.z-b)*v
 if(along<1.2||along>l-1.2)return null
 const across=Math.sign(dir)*((centre.x-a)*v-(centre.z-b)*u)
 const kerb=(width-across)/abs(dir)
 const door=navigate?.94:small?.88:1.29
 if(kerb<door-.09||kerb>min(door+1.41,2*width/w[2]-.42)||!(w[3]&1)&&across<.58)return null
 const left=kerb+1.04,p=point(c,left,back)
 const path=[p,point(c,left,back-.34),point(c,left,back+.34)]
 if(small)path.push(point(c,left,back+.54))
 let clear=true
 nearby(p.x,p.z,o=>{
  if(!clear)return
  if(path.some(q=>occupied(q,o,.36))){clear=false;return}
  for(const [x,z,k] of o.d){
   const r=k==='crossing'?5:k==='tree'?1.48:1.13
   if((x-p.x)**2+(z-p.z)**2<r*r){clear=false;return}
  }
  if(o.s.some(([x,z])=>hypot(x-p.x,z-p.z)<9)||
     small&&o.t.some(([x,z])=>hypot(x-p.x,z-p.z)<12)){clear=false;return}
 },1)
 if(!clear)return null
 // Mapped parkland, verges and water are not emergency fallback landings.
 nearby(p.x,p.z,o=>{
  if(clear&&o.g.some(([kind,ring])=>(kind===1||kind===2||kind===5)&&path.some(q=>inside(ring,q.x,q.z))))clear=false
 },3)
 if(!clear||!dry(p.x,p.z))return null
 // Sweep the doorway as well as the destination, including the projecting
 // rear passenger door, shoulders and the first step along the footway.
 const steps=Math.ceil((left-door)/.12)
 for(let i=0;i<=steps;i++)for(const j of small?[-.52,-.29,0,.22,.44,.57]:[-.44,-.22,0,.22,.44]){
  if(blocked(point(c,door+(left-door)*i/steps,back+j)))return null
 }
 if(blocked(point(c,left,back-.73))||blocked(point(c,left,back+.73)))return null
 return {...p,h:c.h,y:1.67}
}
export const taxiLanding=c=>landing(c,.63,true)
export const carLanding=(c,options=routeOptions())=>landing(c,.63,true,options)
export const busLanding=(c,back=.14)=>landing(c,back,false)
