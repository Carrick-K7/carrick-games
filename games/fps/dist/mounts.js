import {collect} from './collection.js?v=2.22.40'
import {installed,sightCode} from './attachments.js?v=2.22.40'
import {rigs} from './rigs.js?v=2.22.40'
import * as T from './vendor/three.core.js'
// Shared sockets for the display model, reload clones and both field LODs.
const axes={vmx:49,micro:42,holo:47,prism:48,reflex:30,variable:52,precision:49,enclosed:32,compact:45}
const length={pbs:167,can:185,shortCan:137,brake:89,comp:51,flash:84}
const undersides={
 0:[-11,-305],1:[2,-314],2:[-19,-507],3:[-79,11],
 5:[13,-561],6:[3,-578],7:[7,-583],8:[13,-303],9:[-74,5],13:[-6,-314],
 14:[-1,-275],15:[-23,-207],16:[18,-224],17:[-74,-163],
 18:[-6,-418],19:[-12,-243],20:[-19,-412]
}
const sides={
 0:[-34,24,-318],1:[-34,28,-310],2:[-52,15,-426],3:[0,3,-192],
 5:[-34,33,-465],6:[-37,25,-443],7:[-46,31,-436],8:[-34,37,-294],9:[0,-11,-151],13:[-32,18,-367],
 14:[-35,24,-284],15:[-30,17,-170],16:[-32,43,-216],17:[-39,16,-160],
 18:[-35,16,-462],19:[-35,19,-290],20:[-43,26,-429]
}
// Anchors follow both the outgoing prop and its incoming clone. The P90
// pull sits across the upper rear edge, bullpup magazines behind the wrist.
const feed={
 0:[0,-169,-230,.99,.67,.99,.94],1:[0,-194,-204,.24,.95,1,.96],
 2:[0,-99,-166,0,1.09,.88,1.45],3:[-18,-29,-101,0,1,1,1],
 5:[0,-43,224,0,.94,1.01,.93],6:[0,-34,199,0,1.05,1.02,1.05],
 7:[-59,-65,-205,0,1,1,1],8:[0,-204,-167,-.037,.86,.98,.79],
 9:[0,-130,25,-.275,1.19,.57,1.04],13:[0,-183,-210,.49,.75,.79,1.19],
 14:[0,-186,-132,.17,.68,.76,1.14],15:[0,-180,109,.17,.7,.75,1.15],
 16:[0,-171,-176,.37,.58,.7,.75],17:[0,50,103,Math.PI,1.05,.65,.75],
 18:[0,-181,-222,.63,.79,.79,1.27],19:[0,-89,129,0,.76,.78,1.02],
 20:[0,-113,-197,0,.91,1.15,1.25]
}
const stocks={
 0:[-41,307,.85],1:[-76,342,.96],2:[-17,327,1.1],5:[-65,351,.91],
 6:[-52,315,1],7:[7,242,.91],8:[-58,303,.8],13:[-15,243,1.08],
 14:[-5,325,1],15:[-74,387,1.14],16:[8,294,.85],17:[-14,317,1.18],
 18:[-40,343,1.09],19:[-14,340,1.01],20:[6,310,1.13]
}
const cheeks={0:[3,230],1:[-23,253],2:[33,244],5:[-6,267],6:[-9,229],7:[43,161],
 8:[-25,218],13:[30,161],14:[47,237],15:[35,297],16:[52,211],17:[52,238],
 18:[23,234],19:[41,234],20:[65,204]}
// A model-space target when the socket is empty. Fitted meshes take
// precedence, including alternate magazines and the native folding support.
export function socketPoint(gun,bit){
 const d=gun.userData,id=d.id,rig=rigs[id]
 const part=d.accessories.find(o=>o.userData.socket===bit)
 if(part)return new T.Box3().setFromObject(part).getCenter(new T.Vector3())
 let pos
 switch(bit){
  case 1:pos=[0,...rig.optic];break
  case 2:pos=[0,rig.bore,-rig.end];break
  case 4:pos=[0,...undersides[id]];break
  case 8:pos=sides[id];break
  case 16:pos=feed[id];break
  case 32:pos=[0,...stocks[id]];break
 }
 return new T.Vector3().fromArray(pos).multiplyScalar(.001).applyMatrix4(gun.matrixWorld)
}
function at(obj,x,y,z,rx=0,sx=1,sy=1,sz=1){
 obj.position.set(x*.001,y*.001,z*.001);obj.rotation.x=rx;obj.scale.set(sx,sy,sz)
}
// The supplied drum and foldable supports are real moving mesh groups.
// Detach them once, then reuse them like any other optional assembly.
function prepare(d){
 const p=d.parts
 if(p.drum)d.drum=p.drum.removeFromParent()
 if(p.support){
  d.stand=new T.Group()
  d.stand.add(p.support,p.footL,p.footR)
 }
 if(p.lid&&p.factoryLens)p.lid.add(p.factoryLens)
 if(p.carry){
  // Stow the transport handle along the side, clear of the viewing axis.
  const pivot=new T.Vector3(0,.059,-.328)
  p.carry.rotation.z=1.42
  p.carry.position.copy(pivot).applyQuaternion(p.carry.quaternion).negate().add(pivot)
 }
}
export function fitModel(gun,m,mask){
 const d=gun.userData,id=d.id,p=d.parts
 if(d.melee||d.mask===mask)return
 if(d.mask===undefined)prepare(d)
 d.mask=mask
 const rig=rigs[id],selection=installed(id,mask)
 for(const part of d.accessories||[])part.removeFromParent()
 d.accessories=[];d.legs=null;d.diode=null;d.grip=null;d.pane=null;d.reflector=null;d.upright=false
 d.cy=d.iron;d.L=d.baseLength;d.bore=rig.bore*.001
 d.feedKey=selection.find(o=>o.bit===16)?.key??null
 const replaces=d.feedKey==='drum'||d.feedKey==='belt'
 if(id===1||id===7||id===20)for(const container of [p.pack,d.newPack]){
  if(container)for(const child of container.children)if(child.isMesh)child.visible=!replaces
 }
 if(p.irons)p.irons.visible=sightCode(mask)===(p.factoryLens?128:0)
 if(p.rail)p.rail.visible=!!(mask&1)
 if(p.extension)p.extension.visible=!!(mask&32)
 if(p.handstop)p.handstop.visible=!(mask&4)
 if(p.mount)p.mount.visible=!!(mask&4)
 if(p.folded)p.folded.visible=!(mask&4)
 if(p.cap){
  p.cap.visible=!(mask&2)
  if(mask&2)d.L=rig.cap*.001
 }
 if(p.factoryLens){
  p.factoryLens.visible=sightCode(mask)===0
  if(p.factoryLens.visible)d.cy=rig.factory/1000
 }
 if(p.backup)p.backup.visible=sightCode(mask)===128
 const add=(host,part)=>{host.add(part);d.accessories.push(part)}
 for(const {key,bit} of selection){
  const variant=id===0&&key==='extended'?'curve':key
  const native=key==='drum'?d.drum:key==='pod'?d.stand:null
  const part=native||collect(m,'addon_'+variant+'_'+d.level,true)
  part.name=key;part.userData.socket=bit
  if(bit===1){
   const [y,z]=rig.optic
   let lift=0,scale=1
   if(optics[key])d.reflector=part
   if(key==='vmx'){
    d.pane=part
    scale=d.small?.76:id===5?1.14:1
    lift=rig.lift||0
    const foot=part.userData.parts.riser
    foot.visible=lift>0
    if(lift)foot.scale.y=(lift+3)/17
   }
   at(part,0,y+lift,z,0,scale,scale,scale)
   d.cy=(y+lift+axes[key]*scale)*.001
  }else if(bit===2){
   const radius=d.small?.81:id===7||id===20?1.1:1
   at(part,0,rig.bore,-d.L*1000,0,radius,radius)
   d.L+=length[key]*.001
  }else if(bit===4){
   const [y,z]=undersides[id]
   if(!native){
    const s=id===3?.65:id===17?.8:1
    at(part,0,y,z,0,s,s,s)
   }
   if(key==='pod'){
    if(native)part.position.y=id===18?.006:id===20?.01:0
    d.legs=native?[p.footL,p.footR]:[part.userData.parts.L,part.userData.parts.R]
    setLegs(d,d.studio?1:0)
   }
   if(key==='grip'||key==='vertical'){
    d.grip=part.position;d.upright=key==='vertical'
   }
  }else if(bit===8){
   const [x,y,z]=sides[id]
   if(d.small)at(part,x,y,z,0,.84,.84,.84)
   else if(key==='miniBeam'){
    at(part,x+3,y,z);part.rotation.z=-Math.PI/2
   }else at(part,x,y,z)
   d.diode=part.userData.parts.lit
  }else if(bit===16){
   if(!native)at(part,...feed[id])
   if(id===3&&key==='pouch')at(part,0,-28,-102,0,.54,.6,.42)
   if(id===7&&key==='pull')at(part,-75,-105,-205,0,1.8,1.1,1.75)
   if(id===20&&key==='pull')at(part,0,-159,-197,0,2.2,1.1,2.2)
   if(key!=='loops'&&key!=='pouch'&&key!=='chargerCase'){
    add(p.pack,part)
    if(d.newPack){
     // Clone the visual subtree without copying a second set of rig metadata.
     const spare=new T.Group()
     spare.name='addon_'+variant+'_'+d.level
     for(const child of part.children)spare.add(child.clone())
     spare.position.copy(part.position);spare.rotation.copy(part.rotation);spare.scale.copy(part.scale)
     add(d.newPack,spare)
    }
    continue
   }
  }else if(key==='cheek'){
   // With the stock sleeve fitted the two feet rest on its upper seam.
   // Reusing the bare stock transform here buried the cheek pad in the bag.
   if((id===5||id===6)&&(d.feedKey==='loops'||d.feedKey==='pouch')){
    const [,y,z,,width,height,depth]=feed[id]
    at(part,0,y+41.5*height+20.1,z,0,.81*width,.66,.93*depth)
   }else at(part,0,...cheeks[id])
  }else{
   const [y,z,h]=stocks[id]
   at(part,0,y,z,0,id===8?.8:1,h,1)
  }
  add(bit===1&&p.lid?p.lid:gun,part)
 }
}
// Only the clamps are opaque. Project the cut, slightly tilted pane at
// canvas resolution so the polished edge stays smooth on the field LOD too.
const shoulder=[[-23,17],[-37,31]]
for(let i=0;i<=8;i++){
 const a=i*Math.PI/16
 shoulder.push([-26-11*Math.cos(a),58+11*Math.sin(a)])
}
const cut=[...shoulder,...shoulder.slice().reverse().map(([x,y])=>[-x,y])]
const tilt=.085
const points=cut.map(()=>new T.Vector3()),eye=new T.Vector3(),matrix=new T.Matrix4()
const polished=cut.map(()=>new T.Vector3())
// Clear sight windows live inside the existing hollow frames. The
// near lip clips the reflection, including when viewed from the rear.
// The two depths refer to the local rim, not to the camera or HUD.
const optics={
 micro:[21.3,21.3,1,-36,37,4,'#346b92','#bc6b41'],
 holo:[26.5,21.5,.53,-31.5,0,7,'#426f84','#c4885e'],
 reflex:[15.5,12.5,.53,-18,-7.5,3.4,'#4b6c91','#a44b37'],
 enclosed:[16.2,13.2,.46,-20.6,20.6,3.3,'#38557a','#996055']
}
const aperture=Array.from({length:48},()=>new T.Vector3())
const centre=new T.Vector3(),east=new T.Vector3(),north=new T.Vector3()
const project=(p,x,y,z,w,h,camera)=>{
 p.set(x*.001,y*.001,z*.001).applyMatrix4(matrix)
 if(p.z>=-camera.near||p.z<=-camera.far)return false
 p.applyMatrix4(camera.projectionMatrix)
 p.x=(1+p.x)*w*.5;p.y=(1-p.y)*h*.5
 return true
}
for(const spec of Object.values(optics)){
 const [rx,ry,power]=spec,s=x=>Math.sign(x)*Math.abs(x)**power
 spec.push(aperture.map((_,i)=>{
  const a=i*Math.PI*2/aperture.length
  return [rx*s(Math.cos(a)),ry*s(Math.sin(a))]
 }))
}
function panePath(c,w,h,camera,mid,z,outline){
 for(let i=0;i<aperture.length;i++){
  const [x,y]=outline[i]
  if(!project(aperture[i],x,mid+y,z,w,h,camera))return false
 }
 c.beginPath()
 for(const p of aperture)c.lineTo(p.x,p.y)
 c.closePath()
 return true
}
function coatWindow(c,w,h,camera,pane,key,isolated){
 const [rx,ry,,front,back,recess,cold,warm,outline]=optics[key],mid=axes[key]
 matrix.copy(pane.matrixWorld).invert()
 eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(matrix)
 eye.y-=mid*.001;eye.z-=(front+back)*.0005;eye.normalize()
 const cos=Math.abs(eye.z)
 if(cos<.11)return
 const rim=eye.z>0?back:front,z=rim+(eye.z>0?-recess:recess)
 matrix.multiplyMatrices(camera.matrixWorldInverse,pane.matrixWorld)
 if(!project(centre,0,mid,z,w,h,camera)||!project(east,rx,mid,z,w,h,camera)||
    !project(north,0,mid+ry,z,w,h,camera))return
 const a=east.x-centre.x,b=east.y-centre.y,d=north.x-centre.x,e=north.y-centre.y
 const size=Math.abs(a*e-b*d)
 if(!(size>3&&size<w*h))return
 const oblique=1-cos,sheen=oblique*oblique
 const fade=Math.min(1,(cos-.11)*5)
 c.save()
 if(isolated)c.globalCompositeOperation='destination-over'
 if(!panePath(c,w,h,camera,mid,rim,outline)){c.restore();return}
 c.clip()
 if(!panePath(c,w,h,camera,mid,z,outline)){c.restore();return}
 c.clip()
 // Reflections move across the surface with the observer. Nothing
 // crosses the central clear zone when the sight is shouldered.
 c.transform(a,b,d,e,centre.x,centre.y)
 const shift=.31*eye.x
 const coat=c.createLinearGradient(shift,-1,0,1)
 coat.addColorStop(0,warm+'eb')
 coat.addColorStop(.18,warm+'59')
 coat.addColorStop(.32,warm+'00')
 coat.addColorStop(.66,cold+'00')
 coat.addColorStop(.89,cold+'84')
 coat.addColorStop(1,cold+'fe')
 c.fillStyle=coat;c.globalAlpha=fade*(.19+.57*oblique+.17*sheen)
 c.fillRect(-2,-2,4,4)
 const edge=c.createRadialGradient(0,0,.42,0,0,1.07)
 edge.addColorStop(0,cold+'00');edge.addColorStop(.58,cold+'14')
 edge.addColorStop(.87,cold+'59');edge.addColorStop(1,'#101d2cce')
 c.fillStyle=edge;c.globalAlpha=fade*(.32+.46*oblique)
 c.fillRect(-2,-2,4,4)
 const x=.57+.35*eye.x,y=.81-.35*eye.y
 const glint=c.createRadialGradient(x,y,0,x,y,.49)
 glint.addColorStop(0,'#ffefd8');glint.addColorStop(.24,'#c6ecff9c')
 glint.addColorStop(.73,cold+'2b');glint.addColorStop(1,cold+'00')
 c.fillStyle=glint;c.globalAlpha=fade*(.18+.48*oblique)
 c.fillRect(-2,-2,4,4)
 c.restore()
}
export function paintGlass(c,w,h,camera,gun,isolated=false){
 const frame=gun?.userData.reflector
 if(gun?.visible&&frame?.visible&&Object.hasOwn(optics,frame.name))return coatWindow(c,w,h,camera,frame,frame.name,isolated)
 const pane=gun?.userData.pane
 if(!pane||!gun.visible||!pane.visible)return
 matrix.copy(pane.matrixWorld).invert()
 eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(matrix)
 eye.y-=axes.vmx*.001;eye.z+=(16+(axes.vmx-31)*tilt)*.001;eye.normalize()
 const cosine=Math.min(1,Math.abs(eye.z+tilt*eye.y)/Math.sqrt(1+tilt*tilt))
 const side=Math.sqrt(1-cosine*cosine),fresnel=(1-cosine)**3
 const fade=Math.min(1,cosine*7)
 matrix.multiplyMatrices(camera.matrixWorldInverse,pane.matrixWorld)
 for(let i=0;i<cut.length;i++){
  const [x,y]=cut[i],p=points[i]
  p.set(x*.001,y*.001,(-16-(y-31)*tilt)*.001)
  if(i>=2&&i<cut.length-2){
   const back=polished[i].copy(p)
   back.z+=eye.z<0?.00115:-.00115
   back.applyMatrix4(matrix)
   if(back.z>=-camera.near)return
   back.applyMatrix4(camera.projectionMatrix)
   back.x=(1+back.x)*w/2;back.y=(1-back.y)*h/2
  }
  p.applyMatrix4(matrix)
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
 film.addColorStop(0,'#122538db');film.addColorStop(.16,'#254e6896')
 film.addColorStop(.31,'#56859400');film.addColorStop(.66,'#56355400')
 film.addColorStop(.87,'#8c525775');film.addColorStop(1,'#e29a58ba')
 c.globalAlpha=fade*(.14+side*.48+fresnel*.32);c.fillStyle=film;c.fill()
 const shift=eye.x*.22,dx=d.x-b.x,dy=d.y-b.y
 const gleam=c.createLinearGradient(b.x+shift*dx,b.y+shift*dy,d.x+shift*dx,d.y+shift*dy)
 gleam.addColorStop(0,'#ffd19fb0');gleam.addColorStop(.19,'#b5685448')
 gleam.addColorStop(.37,'#60448000');gleam.addColorStop(.63,'#60448000')
 gleam.addColorStop(.85,'#8abaed50');gleam.addColorStop(1,'#9ac4dda5')
 c.globalAlpha=fade*(.10+.46*side*side+.24*fresnel);c.fillStyle=gleam;c.fill()
 // A second projected edge gives the exposed glass real thickness when
 // rotated. Do not draw an outline or a flash through the central aperture.
 if(side>.08){
  c.beginPath()
  for(let i=2;i<points.length-2;i++)c.lineTo(points[i].x,points[i].y)
  for(let i=polished.length-3;i>=2;i--)c.lineTo(polished[i].x,polished[i].y)
  c.closePath()
  c.globalAlpha=fade*(.19+.44*side);c.fillStyle='#223b43';c.fill()
 }
 // Only the unmounted upper edge catches a narrow white highlight.
 c.beginPath()
 for(let i=2;i<points.length-2;i++)c.lineTo(points[i].x,points[i].y)
 const glint=c.createLinearGradient(b.x,b.y,d.x,d.y)
 glint.addColorStop(0,'#ffdcab');glint.addColorStop(.17,'#d5eaff85')
 glint.addColorStop(.48+.17*eye.x,'#93b7e433');glint.addColorStop(.92,'#e1f9ff')
 glint.addColorStop(1,'#90b7de90')
 c.lineWidth=Math.max(1,size*.021);c.lineJoin='round'
 c.globalAlpha=fade*(.12+side*.31);c.strokeStyle='#162833';c.stroke()
 c.lineWidth=Math.max(.75,size*.009)
 c.globalAlpha=fade*(.46+side*.45);c.strokeStyle=glint;c.stroke()
 c.restore()
}
const hinge=new T.Vector3()
export function setLegs(d,k){
 if(!d.legs)return
 for(let i=0;i<2;i++){
  const leg=d.legs[i],sign=2*i-1
  if(d.id===18){
   hinge.set(sign*.018,-.026,-.522)
   leg.rotation.set((1-k)*1.45,0,(1-k)*-sign*.3,'ZXY')
  }else if(d.id===19){
   hinge.set(sign*.009,-.021,-.419)
   leg.rotation.set(-.067-k*1.393,0,k*sign*.32,'ZXY')
  }else if(d.id===20){
   hinge.set(sign*.023,-.015,-.582)
   leg.rotation.set((1-k)*1.47+sign*.235,0,(1-k)*-sign*.23,'ZXY')
  }else{
   hinge.set(sign*.030,-.019,0)
   leg.rotation.set((1-k)*1.44,0,k*sign*.39,'ZXY')
  }
  leg.position.copy(hinge).applyQuaternion(leg.quaternion).negate().add(hinge)
 }
}
