// Test the visible mesh, including each independently animated finger.
// Shoulder offsets and grip metadata alone cannot detect floating hands.
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {Box3,Triangle,Vector3} from '../dist/vendor/three.core.js'
import {loadArt} from '../tools/framebench.cjs'
import {galleryItems,groupIndex} from '../dist/loadout.js?v=2.22.33'
import {pickAttachment} from '../dist/attachments.js?v=2.22.33'
import {Round} from '../dist/sim.js?v=2.22.33'
import {viewmodel,Carriage,poseHands} from '../dist/models.js?v=2.22.33'
import {paint} from '../dist/geo.js?v=2.22.33'
import {dress} from '../dist/collection.js?v=2.22.33'

globalThis.document={createElement:()=>createCanvas(1,1)}
const art=await loadArt(),m=dress(paint(art),art),r=new Round({kit:0,seed:7})
const tolerance=.005
let count=0
for(const id of galleryItems)for(const level of [1,2])for(const key of [3,9].includes(id)?[null]:[null,'grip','vertical']){
 r.items[r.slot=groupIndex(id)]=id
 const mask=key?pickAttachment(id,0,4,key):0
 const gun=viewmodel(id,m,false,level,mask),d=gun.userData
 r.time=4;r.swap=0
 poseHands(gun,r,new Carriage())
 gun.updateMatrixWorld(true)
 const digits=[...d.digits,d.thumb,...(key?[]:d.gripDigits)].filter(Boolean)
 const tips=digits.map(root=>{
  const points=[]
  root.traverseVisible(o=>{
   if(!o.isMesh||o.material.name!=='weave')return
   const pos=o.geometry.attributes.position
   for(let i=0;i<pos.count;i++)points.push(new Vector3().fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld))
  })
  assert(points.length)
  return {points,bounds:new Box3().setFromPoints(points).expandByScalar(tolerance),touch:false}
 })
 assert.equal(tips.length,key?5:9)
 d.left.visible=d.right.visible=false
 const face=new Triangle(),box=new Box3(),near=new Vector3(),part=new Box3()
 const target=key?d.accessories.find(o=>o.name===key):gun
 target.traverseVisible(o=>{
  if(!o.isMesh||tips.every(t=>t.touch))return
  const g=o.geometry
  if(!g.boundingBox)g.computeBoundingBox()
  part.copy(g.boundingBox).applyMatrix4(o.matrixWorld)
  const relevant=tips.filter(t=>!t.touch&&t.bounds.intersectsBox(part))
  if(!relevant.length)return
  const pos=g.attributes.position,ix=g.index.array
  for(let i=0;i<ix.length;i+=3){
   face.setFromAttributeAndIndices(pos,ix[i],ix[i+1],ix[i+2])
   face.a.applyMatrix4(o.matrixWorld);face.b.applyMatrix4(o.matrixWorld);face.c.applyMatrix4(o.matrixWorld)
   if(face.getArea()<1e-12)continue
   box.makeEmpty().expandByPoint(face.a).expandByPoint(face.b).expandByPoint(face.c)
   for(const tip of relevant){
    if(tip.touch||!box.intersectsBox(tip.bounds))continue
    tip.touch=tip.points.some(p=>box.distanceToPoint(p)<tolerance&&p.distanceTo(face.closestPointToPoint(p,near))<tolerance)
   }
   if(relevant.every(t=>t.touch))break
  }
 })
 tips.forEach(({touch},i)=>assert(touch,[id,key,level,digits[i].name,i].join(' ')))
 count+=tips.length
}
console.log(count,'first-person glove surfaces contact the equipped model within 5 mm.')
