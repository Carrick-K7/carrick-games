// Display props. The fixed underside stays part of the gun throughout the pose.
// These meshes share materials and buffers with the rest of the accessory kit.
import * as T from './vendor/three.core.js'
import {spunCase,spentFinish} from './cases.js?v=2.22.38'
import {collect} from './collection.js?v=2.22.38'
import {smooth as ramp,seatAt,hasOptic} from './handling.js?v=2.22.38'
const mix=(a,b,k)=>a+(b-a)*k
const peak=(t,a,b,c,d)=>ramp(t,a,b)*(1-ramp(t,c,d))
// Case scale and ejection anchor in each authored pose (scene millimetres).
// Rear-fed props have a positive z. The P90 exits beneath the stock.
export const ports={
 0:[.93,23,44,-150],1:[.54,0,51,-110],2:[1.21,23,44,-102],
 3:[.57,0,35,-93],5:[1.29,23,44,-93],6:[1.36,23,44,-114],
 7:[1.25,23,-39,-187],8:[.49,23,44,-102],9:[.83,23,44,-98],
 13:[.89,17,31,-145],14:[.88,19,26,-112],15:[.88,23,21,128],
 16:[.52,21,42,-126],17:[.56,0,-37,112],18:[.93,17,27,-135],
 19:[.93,23,19,104],20:[.93,26,33,-178]
}
const hinge=new T.Vector3()
function tilt(obj,y,z,x,r=0){
 obj.rotation.set(x,0,r)
 hinge.set(0,y,z)
 obj.position.copy(hinge).applyQuaternion(obj.quaternion).negate().add(hinge)
}
export function assembleFeed(gun,m){
 const d=gun.userData,id=d.id
 const part=(key,host=gun)=>{
  const o=collect(m,'addon_'+key+'_'+d.level)
  host.add(o);return o
 }
 d.fixed=[3,5,6].includes(id)
 if(id===7||id===20){
  d.belt=Array.from({length:id===20?8:6},()=>part('link'))
  poseBelt(d,d.belt.length,0,0)
 }
 // Imported staging props live in their own reference frame. They must
 // never be visible alongside the closed weapon in the rack or in ADS.
 const {round,bridge,brass,topRound}=d.parts
 if(topRound)d.parts.pack.add(topRound)
 for(const obj of [round,bridge,brass])obj?.removeFromParent()
 if(d.studio)return
 // Keep the imported rifle shells and their authored finish. A turned
 // open mouth and hollow interior replace the flat cap of the generic prop.
 const local=brass?null:new T.Mesh(spunCase(ports[id][0]<.63?'short':'long'),spentFinish())
 d.shells=Array.from({length:4},()=>{
  const o=(brass||local).clone()
  gun.add(o)
  o.visible=false
  if(!brass)o.scale.setScalar(ports[id][0]<.63?.861:1).setZ(ports[id][0])
  return {o,origin:new T.Vector3(),velocity:new T.Vector3()}
 })
 if(!d.fixed){
  d.newPack=d.parts.pack.clone();d.newPack.visible=false;d.newPack.name='incoming';gun.add(d.newPack)
  return
 }
 const carrier=d.carrier=new T.Group()
 gun.add(carrier);carrier.visible=false
 if(id===3)carrier.scale.set(.82,1.08,.57)
 const garand=id===6
 d.clip=bridge||part(garand?'enbloc':'strip',carrier)
 if(bridge)carrier.add(bridge)
 d.rounds=Array.from({length:garand?8:id===3?10:5},(_,i)=>{
  const o=round?round.clone():part('cartridge',carrier)
  if(round)carrier.add(o)
  o.position.set(garand?(i%2?-.006:.006):0,garand?i*.006- .021:id===3?i*.00675-.03:i*.013-.026,0)
  if(id===3)o.scale.set(.81,.53,1)
  return o
 })
 if(garand){d.ejected=part('enbloc');d.ejected.visible=false}
}
const inverse=new T.Quaternion()
// Preserve the launch position in camera space so recoil and subsequent
// handling do not drag flying props along with the weapon.
export function poseShells(gun,r){
 const {id,shells}=gun.userData
 const port=ports[id],under=id===7||id===17,up=id===1||id===3
 for(let j=0;j<shells.length;j++){
  const slot=shells[j],{o,origin,velocity}=slot,event=r.shells?.[j]
  const t=event?r.time-event.at:-1
  o.visible=t>=0&&t<.31&&event.id===id&&!r.swap&&!r.throwTime&&r.p.hp>0
  if(!o.visible)continue
  const turn=Math.sin(event.seed*13.45)
  if(slot.event!==event){
   slot.event=event
   origin.set(port[1]*.001,port[2]*.001,port[3]*.001).applyQuaternion(gun.quaternion).add(gun.position)
   velocity.set((under?.29:up?.87:1.72)+.29*turn,under?-1.24:up?2.14:1.42+.28*turn,.26+.14*turn).applyQuaternion(gun.quaternion)
  }
  inverse.copy(gun.quaternion).invert()
  o.position.copy(origin).addScaledVector(velocity,t)
  o.position.y-=4.905*t*t
  o.position.sub(gun.position).applyQuaternion(inverse)
  o.rotation.set(t*(23+turn*7),t*(34-turn*9),turn+t*15)
  o.quaternion.premultiply(inverse)
 }
}
function poseBelt(d,count,f,stroke){
 const raise=peak(f,.055,.207,.765,.93),bag=d.id===20
 if(bag)tilt(d.parts.lid,.061,-.21,-1.08*raise)
 else tilt(d.parts.lid,.055,-.289,-1.23*raise)
 const handoff=peak(f,.186,.274,.599,seatAt)
 for(let j=0;j<d.belt.length;j++){
  const o=d.belt[j],v=(j-stroke)/(d.belt.length-1)
  o.visible=j<count&&handoff<.98
  if(bag){
   // The soft pouch sits under the action. Curve the strip around its lip.
   const angle=v*2.06
   o.position.set(-.004-.043*Math.sin(angle)-.052*handoff,.052-.053*(1-Math.cos(angle))+.041*handoff,-.17+.011*handoff)
   o.rotation.z=angle
  }else{
   o.position.set(-.018-.077*v-.069*handoff,.052-.028*v*v+.033*handoff,-.202+.022*handoff)
   o.rotation.z=.66*v
  }
 }
}
// The moving surface is visible during the shot and in empty holds. A held
// slide never follows the player onto another weapon during a switch.
export function poseAction(d,r,f){
 const {id,parts:p}=d,age=r.lastArm===id?r.time-r.lastShot:9
 const live=r.activeKit===id&&r.supply,remaining=live?live[r.mag]:f&&r.reloadEmpty?0:r.gun.mag
 const empty=r.reload?r.reloadEmpty:remaining===0
 if(d.carrier)d.carrier.visible=false
 if(d.ejected){
  const out=r.time-r.lastClip
  const t=f&&!r.reloadEmpty?(f-.23)/.258:(out-.047)/.54
  d.ejected.visible=t>0&&t<1
  if(d.ejected.visible){
   d.ejected.position.set(-.28*t,.052+.337*4*t*(1-t)-.17*t,-.125+.11*t)
   d.ejected.rotation.set(t*7,-t*3,t*6)
  }
 }
 if(p.follower){
  const plan=r.loadPlan
  const preview=!live&&f&&plan
  const count=preview?(plan.style==='round'?plan.poses.filter(at=>f>=at).length:f>=seatAt?plan.count:0):remaining
  p.follower.position.y=.035*(1-Math.min(1,count/r.gun.mag))
 }
 poseMechanism(d,r.gun,f,age,empty,remaining,r.loadPlan?.total)
}
// The firing cycle is shared by first-person rigs and posed squad weapons.
export function poseMechanism(d,gun,f,age,empty,remaining,total=gun.mag){
 const {id,parts:p}=d
 const stroke=peak(age,0,.032,.039,Math.min(.105,gun.interval||.105))
 if(d.belt)poseBelt(d,f>=.52?total:remaining,f,stroke)
 if(p.topRound)p.topRound.visible=!empty
 if(p.trigger){
  const kick=peak(age,0,.018,.047,Math.min(.12,gun.interval||.12))
  tilt(p.trigger,id===5?-.016:-.017,id===5?-.011:-.031,-.206*kick)
 }
 if(p.action||p.handle){
  const open=id===1||id===8
  const lock=empty&&[3,6,9].includes(id)?ramp(age,.001,.033)*(1-ramp(f,.747,.842)):0
  const tug=empty&&(id===0||id>=13&&id<=19)?peak(f,.74,.80,.81,.86):0
  const spent=open&&empty?ramp(age,.003,.037)*(1-ramp(f,.755,.829)):0
  const travel=open?-.049:id===6?.082:id===3?.045:id===9?.041:id===16||id===17?.042:.067
  if(p.action)p.action.position.z=travel*Math.max(stroke,lock,tug,spent)
  if(p.handle)p.handle.position.z=travel*tug
 }
 if(id===2&&f&&empty){
  const lift=peak(f,.054,.18,.819,.91),slide=peak(f,.129,.233,.76,.854)
  tilt(p.slide,.04,-.02,0,.79*lift);p.slide.position.z+=.101*slide
 }
}
export function topLoad(gun,r,f,k,impact,plan){
 const d=gun.userData,{id,parts,carrier,rounds,clip}=d
 const single=plan.style==='round',enbloc=id===6,short=id===3
 // The left hand keeps the weight while the right works above the receiver.
 const z=short?-.101:id===5?-.0925:-.126,y=short?.041:id===5?.04:.052
 const rise=peak(f,.045,.145,.83,.938)
 const open=peak(f,.116,.221,.773,.855)
 gun.position.x=mix(gun.position.x,short?.076:.081,k)
 gun.position.y=mix(gun.position.y,short?-.089:-.094,k)-.008*impact
 gun.position.z=mix(gun.position.z,short?-.44:-.402,k)
 gun.rotation.x=mix(gun.rotation.x,.037,k)+.024*impact
 gun.rotation.y=mix(gun.rotation.y,short?.79:.93,k)
 gun.rotation.z=mix(gun.rotation.z,short?.75:.9,k)+.028*Math.sin(f*17)*k
 if(parts.slide){
  tilt(parts.slide,.036,-.023,0,1.32*rise)
  parts.slide.position.z+=.098*open
  if(parts.cock)parts.cock.position.z=.098*open+.012*rise
 }else parts.action.position.z=Math.max(parts.action.position.z,(short?.046:.084)*open)
 let x,h,w,grip
 if(single){
  const index=plan.poses.findIndex(t=>t>f+1e-8)
  const end=plan.poses[index]??seatAt,begin=index>0?plan.poses[index-1]:.19
  const travel=(f-begin)/(end-begin)
  const u=index<0?ramp(f,seatAt,.803)*.68:index===0?1-ramp(travel,.15,1):ramp(travel,.065,.405)*(1-ramp(travel,.48,.995))
  x=.085*u;h=y+.009+.09*u*u*u
  if(id===5&&hasOptic(r.gun)){
   // Clear the side mount below the tube before reaching centre.
   x=.084*Math.min(1,1.65*u)
   h=y+.005+.103*ramp(u,.52,1)
  }
  w=z+.017*u
  carrier.visible=index>=0&&travel>(index===0?.135:.42)
  carrier.position.set(x,h+.026,w);carrier.rotation.set(0,.12*u,0)
  clip.visible=false;rounds.forEach((o,j)=>o.visible=!j)
  grip=peak(f,.123,.223,seatAt,.899)
 }else{
  const approach=ramp(f,.305,.547),down=ramp(f,.536,seatAt),away=ramp(f,seatAt,.826)
  x=.132*(1-approach)+.133*away
  h=y+.116-.066*down+.083*away-.05*(1-approach)
  if(id===5)h=y+.041+.087*(1-approach)+.138*away
  w=z+.048*(1-approach)+.023*away
  carrier.visible=f>.299&&f<(enbloc?seatAt:.847)
  clip.visible=true
  carrier.position.set(x,h-(enbloc?.09*down:0),w)
  carrier.rotation.set(-.22*(1-approach)+away*.57,.35*(1-approach),.35*(1-approach)-away*.83)
  rounds.forEach((o,i)=>{
   const shift=enbloc?0:down*(short?.086:.077)
   const offset=enbloc?i*.006-.021:short?i*.00675-.03:i*.013-.026
   o.position.y=offset-shift
   o.visible=i<(enbloc?plan.total:plan.count)&&f<seatAt&&(enbloc||h+o.position.y>y-.004)
  })
  grip=peak(f,.15,.372,.773,.949)
  h+=(short?.012:.029)-(enbloc?.057:id===5?.036:.013)*down
 }
 const hand=d.right
 const handX=short?.013:.026
 hand.position.set((x+handX)*grip,(h+.061)*grip,(w+(short?.059:.076))*grip)
 hand.rotation.set(-.15*grip,.27*grip,.11*grip,'YXZ')
 // Weight on the bolt hand before and after the supporting hand crosses.
 const handle=d.right,reach=Math.max(0,rise-grip)
 d.rightFree=Math.max(grip,rise)
 handle.position.x+=.037*reach;handle.position.y+=.109*reach
 handle.position.z+=reach*(.081*open-.037)
 handle.rotation.z+=.49*reach
 return Math.min(1,k)
}
