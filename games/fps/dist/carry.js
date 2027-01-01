// The actor and the first-person prop use different bind spaces. Keep the
// whole transform here so the hands, muzzle, cases and magazine share it.
import * as T from './vendor/three.core.js'
import {rigs} from './rigs.js?v=2.22.61'

const V=(...args)=>new T.Vector3(...args)
const local=(x,y,z)=>V(x,y,z).multiplyScalar(.001)
// Shoulder reach, support (x,y), grip (x,y) and the moving feed (x,y,z).
// Coordinates are measured against the triangles of each stock field asset.
const anchors={
 0:[303, -28,-47, 24,-34, -18,-131,-179],
 1:[338, -29,-46, 24,-34, -26,-125,-194],
 2:[320, -17,-55, 14,-68, -27,-82,-160],
 3:[0,   -10,-73, 22,-38, -22,92,-100],
 5:[355, -30,-34, 24,-21, -24,81,-94],
 6:[307, -30,-40, 29,-21, -24,86,-108],
 7:[234, -31,-30, 29,-34, -136,-64,-198],
 8:[302, -28,-34, 25,-34, -21,-141,-164],
 9:[0,   -21,-79, 14,-69, -30,-120,25],
 13:[239,-26,-35, 25,-34, -19,-135,-184],
 14:[322,-31,-35, 23,-53, -20,-135,-128],
 15:[385,-25,-66, 22,-50, -17,-122,124],
 16:[0,  -29,-27, 20,-53, -19,-134,-161],
 17:[312,-17,-89, 14,-68, -25,52,-45],
 18:[338,-28,-39, 18,-42, -21,-131,-208],
 19:[332,-31,-53, 20,-34, -18,-72,132],
 20:[297,-17,-55, 30,-63, -51,-124,-190]
}
const registry={}
for(const [key,[stock,lx,ly,rx,ry,x,y,z]] of Object.entries(anchors)){
 const id=+key,spec=rigs[id],pistol=id===3||id===9,clip=[3,5,6].includes(id)
 const scale=pistol?.97:spec.end>740?.87:.92
 const reach=stock ? .056+stock*.001*scale : pistol ? .495 : .417
 const mount=new T.Matrix4().makeRotationY(pistol?.025:.086)
 mount.scale(V(scale,scale,scale))
 mount.setPosition(pistol?.027:.095,pistol?1.425:1.41,-reach)
 const grip=local(rx,ry,id===17?-15:0)
 const support=local(lx,ly,pistol?-9:id===8?-211:spec.hand)
 // The small top-fed guns approach from above, belts open towards the left.
 const travel=clip?V(-.055,.115,.043):id===17?V(-.04,.157,.039):
   id===7?V(-.157,-.044,.045):V(-.051,id===9?-.155:-.204,.031)
 registry[id]={id,spec,stock,pistol,clip,mount,travel,seat:local(x,y,z),
  right:grip.applyMatrix4(mount),left:support.applyMatrix4(mount)}
}
// A specialist shoulders the tube in place of the issued rifle. In this
// pose both hands stay below the tube, at the two separate handles.
const tube=new T.Matrix4().makeTranslation(.151,1.455,-.022)
registry[12]={id:12,mount:tube,right:V(.011,-.107,-.182).applyMatrix4(tube),
 left:V(-.017,-.114,-.358).applyMatrix4(tube)}
export const carryFor=id=>registry[id]
const ramp=(t,a,b)=>{const f=Math.min(1,Math.max(0,(t-a)/(b-a)));return f*f*(3-2*f)}
export const serviceLoad=t=>ramp(t,0,.23)*(1-ramp(t,.7,1))

// The feed and wrist consume the same track even when the camera changes
// detail level halfway through a reload. Zero means a closed, ready weapon.
export function feedOffset(rig,t,out){
 let f
 if(rig.clip)f=1-ramp(t,.44,.66)
 else f=ramp(t,.218,.396)*(1-ramp(t,.523,.707))
 return out.copy(rig.travel).multiplyScalar(f)
}
const atSeat=V()
export function supportAt(rig,t,out){
 out.copy(rig.left)
 if(!t)return out
 const take=rig.clip?ramp(t,.1,.38)*(1-ramp(t,.667,.931)):ramp(t,.043,.212)*(1-ramp(t,.716,.96))
 feedOffset(rig,t,atSeat).add(rig.seat)
 if(!rig.clip){
  const pocket=ramp(t,.36,.459)*(1-ramp(t,.459,.565))
  atSeat.x-=.105*pocket
  atSeat.y-=(rig.id===17?.37:.084)*pocket
  atSeat.z+=.092*pocket
 }
 return out.lerp(atSeat.applyMatrix4(rig.mount),take)
}
