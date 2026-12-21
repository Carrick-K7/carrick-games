import {collect} from './collection.js?v=2.15.0'
import {installed,sightCode} from './attachments.js?v=2.15.0'
import * as T from './vendor/three.module.js'
// Art-space sockets on the original models. The first-person and inspection
// meshes use exactly the same rig. Positions are in the sculptor's coordinates.
const optics={
 0:[59,-76],1:[55,-166],2:[72,-98],3:[51,-34],
 5:[68,-329],6:[51,-258],7:[74,-208],8:[55,-110],9:[55,-74],13:[62,-108]
}
const axes={vmx:49,micro:42,holo:47,prism:48,reflex:30,variable:52,precision:49,enclosed:32,compact:45}
const vmxLift={0:12,1:28,6:14,7:18,8:24}
const mouths=[13,28,35,28,0,36,28,29,32,35,0,0,0,23]
const length={pbs:167,can:185,shortCan:137,brake:89,comp:51,flash:84}
const undersides={
 0:[-11,-305],1:[3,-333],2:[-19,-507],3:[-79,11],
 5:[13,-561],6:[-9,-578],7:[1,-583],8:[13,-303],9:[-74,5],13:[-14,-342]
}
const sides={
 0:[-34,24,-318],1:[-44,36,-325],2:[-52,15,-426],3:[0,7,-194],
 5:[-34,27,-465],6:[-40,25,-443],7:[-46,31,-436],8:[-34,34,-294],9:[0,-11,-151],13:[-34,18,-408]
}
// Magazine extensions follow both the outgoing prop and the incoming clone.
// Cartridge loops and pouches stay on the stock through the entire animation.
const feed={
 0:[0,-169,-230,.99,.67,.99,.94],1:[0,-95,-177,0,1,1,1],
 2:[0,-99,-166,0,1.09,.88,1.45],3:[-21,-27,-117,0,1,1,1],
 5:[0,-43,224,0,.94,1.01,.93],6:[0,-34,199,0,1.05,1.02,1.05],
 7:[-59,-65,-205,0,1,1,1],8:[0,-204,-167,-.037,.86,.98,.79],
 9:[0,-130,25,-.275,1.19,.57,1.04],13:[0,-201,-188,.35,.95,.88,1.17]
}
const stocks={0:[-41,307,.85],1:[-69,328,.94],2:[-17,327,1.1],5:[-65,351,.91],
 6:[-52,315,1],7:[7,242,.91],8:[-58,303,.8],13:[-32,314,1.19]}
function at(obj,x,y,z,rx=0,sx=1,sy=1,sz=1){
 obj.position.set(x*.001,y*.001,z*.001);obj.rotation.x=rx;obj.scale.set(sx,sy,sz)
}
export function fitModel(gun,m,mask){
 const d=gun.userData,id=d.id
 if(d.melee||d.mask===mask)return
 d.mask=mask
 for(const part of d.accessories||[])part.removeFromParent()
 d.accessories=[];d.legs=null;d.diode=null;d.grip=null;d.pane=null
 d.cy=d.iron;d.L=d.baseLength;d.bore=mouths[id]*.001
 if(id===1||id===7)for(const container of [d.parts.pack,d.newPack]){
  if(container)for(const child of container.children)if(child.isMesh)child.visible=!(mask&16)
 }
 if(d.parts.irons)d.parts.irons.visible=!(mask&1)
 if(d.parts.rail)d.parts.rail.visible=!!(mask&1)
 if(d.parts.cap){
  d.parts.cap.visible=!(mask&2)
  if(mask&2)d.L=id===13?.597:.612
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
    d.pane=part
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
// Only the clamps are opaque. Project the cut, slightly tilted pane at
// canvas resolution so the polished edge stays smooth on the field LOD too.
const cut=[[-23,17],[-37,31],[-37,58],[-37,61],[-31,68],[-24,69],
 [24,69],[31,68],[37,61],[37,58],[37,31],[23,17]]
const tilt=.085
const points=cut.map(()=>new T.Vector3()),eye=new T.Vector3(),matrix=new T.Matrix4()
export function paintGlass(c,w,h,camera,gun,isolated=false){
 const pane=gun?.userData.pane
 if(!pane||!gun.visible||!pane.visible)return
 matrix.copy(pane.matrixWorld).invert()
 eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(matrix)
 eye.y-=axes.vmx*.001;eye.z+=(16+(axes.vmx-31)*tilt)*.001;eye.normalize()
 const side=Math.min(1,Math.hypot(eye.x,eye.y-tilt*eye.z)*1.65)
 const fade=Math.min(1,Math.abs(eye.z+tilt*eye.y)*7)
 matrix.multiplyMatrices(camera.matrixWorldInverse,pane.matrixWorld)
 for(let i=0;i<cut.length;i++){
  const [x,y]=cut[i],p=points[i]
  p.set(x*.001,y*.001,(-16-(y-31)*tilt)*.001).applyMatrix4(matrix)
  if(p.z>=-camera.near)return
  p.applyMatrix4(camera.projectionMatrix)
  p.x=(1+p.x)*w/2;p.y=(1-p.y)*h/2
 }
 const [a,b]=points,d=points.at(-2),e=points.at(-1)
 const top=points.length/2,l=points[top-1],r=points[top]
 const bx=(a.x+e.x)/2,by=(a.y+e.y)/2,tx=(l.x+r.x)/2,ty=(l.y+r.y)/2
 const size=Math.hypot(tx-bx,ty-by)
 if(size<2||size>h*2)return
 c.save()
 // In the armoury the weapon is already isolated on transparency.
 // Composite behind its metal jaws, including on the reverse side.
 if(isolated)c.globalCompositeOperation='destination-over'
 c.beginPath()
 for(const p of points)c.lineTo(p.x,p.y)
 c.closePath()
 // The coating reflects most strongly at grazing angles. Head-on the
 // clear band covers the reticle and leaves contrast on the target intact.
 const film=c.createLinearGradient(tx,ty,bx,by)
 film.addColorStop(0,'#19152dde');film.addColorStop(.18,'#352c6784')
 film.addColorStop(.33,'#56479400');film.addColorStop(.64,'#9663bd00')
 film.addColorStop(.86,'#914e7175');film.addColorStop(1,'#ffc079bf')
 c.globalAlpha=fade*(.13+side*.71);c.fillStyle=film;c.fill()
 const shift=eye.x*.36,dx=d.x-b.x,dy=d.y-b.y
 const gleam=c.createLinearGradient(b.x+shift*dx,b.y+shift*dy,d.x+shift*dx,d.y+shift*dy)
 gleam.addColorStop(0,'#ffac84b0');gleam.addColorStop(.23,'#b05c9d48')
 gleam.addColorStop(.4,'#60448000');gleam.addColorStop(.6,'#60448000')
 gleam.addColorStop(.82,'#8e8fee55');gleam.addColorStop(1,'#9192f7a5')
 c.globalAlpha=fade*(.16+.62*side*side);c.fillStyle=gleam;c.fill()
 // Only the unmounted upper edge catches a narrow white highlight.
 c.beginPath()
 for(let i=2;i<points.length-2;i++)c.lineTo(points[i].x,points[i].y)
 const glint=c.createLinearGradient(b.x,b.y,d.x,d.y)
 glint.addColorStop(0,'#ffdcab');glint.addColorStop(.17,'#d5eaff85')
 glint.addColorStop(.53,'#93b7e41e');glint.addColorStop(.92,'#e1f9ff')
 glint.addColorStop(1,'#90b7de90')
 c.lineWidth=Math.max(1,size*.021);c.lineJoin='round'
 c.globalAlpha=fade*(.09+side*.26);c.strokeStyle='#251931';c.stroke()
 c.lineWidth=Math.max(.75,size*.009)
 c.globalAlpha=fade*(.39+side*.54);c.strokeStyle=glint;c.stroke()
 c.restore()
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
