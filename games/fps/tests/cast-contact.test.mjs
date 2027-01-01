import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {Box3,Matrix4,Triangle,Vector3} from '../dist/vendor/three.core.js'
import {loadArt} from '../tools/framebench.cjs'
import {galleryItems,groupIndex,blades} from '../dist/loadout.js?v=2.22.57'
import {pickAttachment} from '../dist/attachments.js?v=2.22.57'
import {Round} from '../dist/sim.js?v=2.22.57'
import {viewmodel,Carriage,poseHands} from '../dist/models.js?v=2.22.57'
import {cast} from '../dist/handling.js?v=2.22.57'
import {paint} from '../dist/geo.js?v=2.22.57'
import {dress} from '../dist/collection.js?v=2.22.57'

globalThis.document={createElement:()=>createCanvas(1,1)}
const art=await loadArt(),m=dress(paint(art),art),r=new Round({kit:0,seed:7}),body=new Carriage()
r.time=4;r.swap=0

// Check the packed triangles. Distances are in the target joint's frame,
// so camera pitch and the fitted weapon cannot hide gaps at either end.
function local(joint,target){
 return new Matrix4().copy(target.matrixWorld).invert().multiply(joint.matrixWorld)
}
function gap(joint,target){
 const points=[]
 for(const child of joint.children)if(child.isMesh&&child.material.name!=='cloth'){
  const pos=child.geometry.attributes.position,matrix=local(child,target)
  for(let i=0;i<pos.count;i++)points.push(new Vector3().fromBufferAttribute(pos,i).applyMatrix4(matrix))
 }
 assert(points.length)
 const box=new Box3(),bounds=new Box3().setFromPoints(points),tri=new Triangle(),near=new Vector3()
 let min=.02
 for(const child of target.children){
  if(!child.isMesh)continue
  const pos=child.geometry.attributes.position,ix=child.geometry.index.array
  for(let i=0;i<ix.length;i+=3){
   tri.setFromAttributeAndIndices(pos,ix[i],ix[i+1],ix[i+2])
   box.makeEmpty().expandByPoint(tri.a).expandByPoint(tri.b).expandByPoint(tri.c).expandByScalar(min)
   if(!box.intersectsBox(bounds)||tri.getArea()<1e-12)continue
   for(const point of points)if(box.containsPoint(point))
    min=Math.min(min,point.distanceTo(tri.closestPointToPoint(point,near)))
  }
 }
 return min
}
// This conservative inner profile follows only the solid, rounded part.
// A surface can touch one fingertip while swallowing the rest of it.
const profile=[[-52,13],[-51,20],[-46,29],[-40,34],[-31,39],[-17,42],[-5,43],[-1,42.5],
 [2,42.5],[7,43],[20,40.3],[28,37],[35,31.5],[41,23],[43,17]]
function inside(joint,target){
 const p=new Vector3()
 let worst=0
 for(const o of joint.children){
  if(!o.isMesh||o.material.name==='cloth')continue
  const pos=o.geometry.attributes.position,transform=local(o,target)
  for(let i=0;i<pos.count;i++){
   p.fromBufferAttribute(pos,i).applyMatrix4(transform).multiplyScalar(1000)
   const j=profile.findIndex(([y])=>p.y<y)
   if(j<=0)continue
   const [y0,r0]=profile[j-1],[y1,r1]=profile[j]
   const radius=r0+(r1-r0)*(p.y-y0)/(y1-y0)
   worst=Math.max(worst,radius-Math.hypot(p.x,p.z))
  }
 }
 return worst
}
function locked(joint,target,start,why){
 const m=local(joint,target)
 assert(m.elements.every((v,i)=>Math.abs(start.elements[i]-v)<1e-6),why)
}
let n=0,checked=0,largest=0,rim=0,depth=0
for(const id of [...galleryItems,...blades])for(const level of [1,2]){
 r.items[r.slot=groupIndex(id)]=id
 const gun=viewmodel(id,m,false,level,id===14?pickAttachment(id,0,4,'vertical'):0)
 const d=gun.userData,{body:shell,ring}=d.ball.userData.parts
 const right=[d.press,...d.gripDigits],left=[d.thumb,d.digits[0]]
 const pose=(t,cook=0)=>{
  r.throwTime=t>0?cast.duration-t:0;r.cook=cook
  poseHands(gun,r,body,level===2?1.78:.67)
  gun.updateMatrixWorld(true)
 }
 const all=[...right,...left,...d.digits.slice(1)]
 pose(0)
 const rest=all.map(joint=>joint.matrix.clone())
 pose(.235)
 const grasp=right.map(joint=>local(joint,shell)),pinch=left.map(joint=>local(joint,ring))
 if([14,3,1,5,6].includes(id)){
  // Include the palm and the cuff even when they have independent
  // joints. Cover both stances and each straight-stock wrist angle.
  const joints=new Set([d.right,d.left,...all,gun.getObjectByName('palmR'),d.cuff].filter(Boolean))
  for(let ms=115;ms<=351;ms+=2){
   pose(ms/1000)
   for(const joint of joints)depth=Math.max(depth,inside(joint,shell))
   checked++
  }
  pose(.235)
  for(const joint of right)largest=Math.max(largest,gap(joint,shell))
  for(const joint of left)rim=Math.max(rim,gap(joint,ring))
 }
 for(const [t,cook] of [[.119,0],[.18,0],[.231,0],[.235,0],[.271,0],[cast.pin,0],[cast.pin,.075],[cast.pin,1],[.355,0],[.4,0],[.45,0]]){
  pose(t,cook)
  assert(d.ball.visible)
  assert.equal(ring.visible,t+cook<.442)
  right.forEach((joint,i)=>locked(joint,shell,grasp[i],[id,level,t,cook,joint.name].join(' ')))
  if(t>=.231&&ring.visible)left.forEach((joint,i)=>locked(joint,ring,pinch[i],[id,level,t,cook,joint.name].join(' ')))
  n++
 }
 pose(.54)
 assert(!d.ball.visible)
 assert(d.gripDigits[0].rotation.y<-.9)
 pose(0)
 all.forEach((joint,i)=>assert.deepEqual(joint.matrix.elements,rest[i].elements))
}
assert.equal(checked,1190)
console.log(n,'cast poses,',checked,'closure samples, largest shell and ring gaps (mm)',largest*1000,rim*1000,'max radial overlap',depth)
assert(largest<.001&&rim<.001&&depth<4)
