import {collect} from './collection.js?v=2.13.0'
import {installed,sightCode} from './attachments.js?v=2.13.0'
import * as T from './vendor/three.module.js'
// Art-space sockets on the original models. The first-person and inspection
// meshes use exactly the same rig. Positions are in the sculptor's coordinates.
const optics={
 0:[59,-76],1:[55,-166],2:[72,-98],3:[51,-34],
 5:[68,-329],6:[51,-258],7:[74,-208],8:[55,-110],9:[55,-74]
}
const axes={vmx:49,micro:42,holo:47,prism:48,reflex:30,variable:52,precision:49,enclosed:32,compact:45}
const vmxLift={0:12,1:28,6:14,7:18,8:24}
const mouths=[13,28,35,28,0,36,28,29,32,35]
const length={pbs:167,can:185,shortCan:137,brake:89,comp:51,flash:84}
const undersides={
 0:[-11,-305],1:[3,-333],2:[-19,-507],3:[-79,11],
 5:[13,-561],6:[-9,-578],7:[1,-583],8:[13,-303],9:[-74,5]
}
const sides={
 0:[-34,24,-318],1:[-44,36,-325],2:[-52,15,-426],3:[0,7,-194],
 5:[-34,27,-465],6:[-40,25,-443],7:[-46,31,-436],8:[-34,34,-294],9:[0,-11,-151]
}
// Magazine extensions follow both the outgoing prop and the incoming clone.
// Cartridge loops and pouches stay on the stock through the entire animation.
const feed={
 0:[0,-169,-230,.99,.67,.99,.94],1:[0,-95,-177,0,1,1,1],
 2:[0,-99,-166,0,1.09,.88,1.45],3:[-21,-27,-117,0,1,1,1],
 5:[0,-43,224,0,.94,1.01,.93],6:[0,-34,199,0,1.05,1.02,1.05],
 7:[-59,-65,-205,0,1,1,1],8:[0,-204,-167,-.037,.86,.98,.79],
 9:[0,-130,25,-.275,1.19,.57,1.04]
}
const stocks={0:[-41,307,.85],1:[-69,328,.94],2:[-17,327,1.1],5:[-65,351,.91],
 6:[-52,315,1],7:[7,242,.91],8:[-58,303,.8]}
function at(obj,x,y,z,rx=0,sx=1,sy=1,sz=1){
 obj.position.set(x*.001,y*.001,z*.001);obj.rotation.x=rx;obj.scale.set(sx,sy,sz)
}
export function fitModel(gun,m,mask){
 const d=gun.userData,id=d.id
 if(d.melee||d.mask===mask)return
 d.mask=mask
 for(const part of d.accessories||[])part.removeFromParent()
 d.accessories=[];d.legs=null;d.diode=null;d.grip=null
 d.cy=d.iron;d.L=d.baseLength;d.bore=mouths[id]*.001
 if(id===1||id===7)for(const container of [d.parts.pack,d.newPack]){
  if(container)for(const child of container.children)if(child.isMesh)child.visible=!(mask&16)
 }
 if(d.parts.rail)d.parts.rail.visible=!!(mask&1)
 if(d.parts.cap){
  d.parts.cap.visible=!(mask&2)
  if(mask&2)d.L=.612
 }
 if(d.parts.factoryLens){
  d.parts.factoryLens.visible=sightCode(mask)===0
  if(d.parts.factoryLens.visible)d.cy=id===2?.108:.084
 }
 if(d.parts.backup)d.parts.backup.visible=sightCode(mask)===128
 const add=(host,part)=>{host.add(part);d.accessories.push(part)}
 for(const {key,bit} of installed(id,mask)){
  const variant=id===0&&key==='extended'?'curve':key
  const part=collect(m,'addon_'+variant+'_'+d.level,true)
  part.name=key;part.userData.socket=bit
  if(bit===1){
   const [y,z]=optics[id]
   let lift=0,scale=1
   if(key==='vmx'){
    // Compact housings on pistols, a wider pane on the far forward mount.
    scale=d.small?.76:id===5?1.14:1
    lift=vmxLift[id]||0
    const foot=part.userData.parts.riser
    foot.visible=lift>0
    if(lift)foot.scale.y=lift/20
   }
   at(part,0,y+lift,z,0,scale,scale,scale)
   d.cy=(y+lift+axes[key]*scale)*.001
  }else if(bit===2){
   const radius=id===3?.81:id===7?1.1:1
   at(part,0,mouths[id],-d.L*1000,0,radius,radius)
   d.L+=length[key]*.001
  }else if(bit===4){
   const [y,z]=undersides[id]
   at(part,0,y,z)
   if(key==='pod'){
    d.legs=[part.userData.parts.L,part.userData.parts.R]
    setLegs(d,d.studio?1:0)
   }
   if(key==='grip')d.grip=z*.001
  }else if(bit===8){
   at(part,...sides[id])
   d.diode=part.userData.parts.lit
  }else if(bit===16){
   at(part,...feed[id])
   if(key!=='loops'&&key!=='pouch'&&key!=='chargerCase'){
    add(d.parts.pack,part)
    if(d.newPack){
     const spare=collect(m,'addon_'+variant+'_'+d.level)
     spare.position.copy(part.position);spare.rotation.copy(part.rotation);spare.scale.copy(part.scale)
     add(d.newPack,spare)
    }
    continue
   }
  }else{
   const [y,z,h]=stocks[id]
   at(part,0,y,z,0,id===8?.8:1,h,1)
  }
  add(bit===1&&d.parts.lid?d.parts.lid:gun,part)
 }
}
const hinge=new T.Vector3()
export function setLegs(d,k){
 if(!d.legs)return
 for(let i=0;i<2;i++){
  const leg=d.legs[i],sign=2*i-1
  leg.rotation.set((1-k)*1.44,0,k*sign*.39,'ZXY')
  hinge.set(sign*.030,-.019,0)
  leg.position.copy(hinge).applyQuaternion(leg.quaternion).negate().add(hinge)
 }
}
