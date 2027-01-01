// Check the visible shooting-hand surfaces, including the separate rigid
// cuff. A point on an animation joint can stay still while its mesh clips.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createCanvas} from '@napi-rs/canvas'
import {Triangle,Vector3} from '../dist/vendor/three.core.js'
import {loadArt} from '../tools/framebench.cjs'
import {Round} from '../dist/sim.js?v=2.22.58'
import {Carriage,poseHands,viewmodel} from '../dist/models.js?v=2.22.58'
import {dress,unpack} from '../dist/collection.js?v=2.22.58'
import {paint} from '../dist/geo.js?v=2.22.58'
import {groupIndex} from '../dist/loadout.js?v=2.22.58'
import {pickAttachment} from '../dist/attachments.js?v=2.22.58'

globalThis.document={createElement:()=>createCanvas(1,1)}
const art=await loadArt(),m=dress(paint(art),art)
// The opening pack must place the same triangles on the same joints.
const binary=gunzipSync(readFileSync(new URL('../dist/art/field-gear.bin',import.meta.url)))
const opening=unpack(binary.buffer.slice(binary.byteOffset,binary.byteOffset+binary.length)).hands0_1
const layout=rows=>rows.map(({part,material,g})=>[part,material,g.attributes.position.array,g.index.array])
assert.deepEqual(layout(opening),layout(art.meshes.hands0_1))
art.meshes.hands0_1=opening
const mesh=(bone,material)=>bone.children.find(o=>o.material?.name===material)
const point=new Vector3(),nearest=new Vector3(),face=new Triangle()
function vertices(o){
 const {attributes:{position},index}=o.geometry
 return Array.from(new Set(index.array),i=>new Vector3().fromBufferAttribute(position,i).applyMatrix4(o.matrixWorld))
}
function touching(a,b){
 const points=vertices(a),g=b.geometry,ix=g.index.array
 for(let i=0;i<ix.length;i+=3){
  face.setFromAttributeAndIndices(g.attributes.position,ix[i],ix[i+1],ix[i+2])
  for(const v of [face.a,face.b,face.c])v.applyMatrix4(b.matrixWorld)
  if(face.getArea()<1e-12)continue
  for(const v of points)if(v.distanceToSquared(face.closestPointToPoint(v,nearest))<.002**2)return true
 }
 return false
}
let checks=0
for(const id of [5,6,1])for(const optic of ['iron','vmx']){
 const mask=pickAttachment(id,0,1,optic)
 const r=new Round({format:0,team:0,level:1,seed:376,mods:{[id]:mask}})
 r.items[r.slot=groupIndex(id)]=id
 r.time=10;r.swap=0;r.ads=1
 assert.equal(r.visualKit,id)
 assert(!r.scoped)
 for(const level of [1,2]){
  const gun=viewmodel(id,m,false,level,mask)
  const {right,cuff,gripDigits,press}=gun.userData
  const carrier=new Carriage()
  const label=id+' '+optic+' '+level
  for(const aspect of [16/9,844/390,4/3,390/844]){
   poseHands(gun,r,carrier,aspect)
   // The viewmodel camera looks down -Z. Even the uppermost point
   // of the fabric must remain below the horizontal sight axis.
   const sleeve=mesh(cuff||right,'cloth')
   for(const p of vertices(sleeve))assert(p.y<0,label+' sleeve above sights')
   assert.equal(cuff.parent,right)
   assert(cuff.visible&&right.visible)
   for(const o of cuff.children)if(o.isMesh)
    for(const p of vertices(o))assert(p.y<0,label+' cuff above sights')
   for(const digit of [...gripDigits,press])assert.equal(digit.parent,right)
   checks++
  }
  // The heel of the palm still seats against the leather gusset,
  // and the fabric still meets the outer welt of the cuff.
  assert(touching(mesh(right,'weave'),mesh(cuff,'rubber')),label+' palm separated')
  assert(touching(mesh(cuff,'weave'),mesh(cuff,'cloth')),label+' sleeve separated')
  const sleeve=mesh(cuff,'cloth'),positions=sleeve.geometry.attributes.position
  const rest=positions.array.slice()
  for(const v of [0,.34,.78,1]){
   r.ads=v
   poseHands(gun,r,carrier,390/844)
   const joint=point.set(.041,-.109,.041)
   const center=joint.clone().applyMatrix4(right.matrixWorld)
   assert(joint.applyMatrix4(cuff.matrixWorld).distanceTo(center)<1e-7,label+' wrist moved off hinge')
  }
  assert.deepEqual(positions.array,rest,label+' arm drift')
 }
}
console.log(checks,'sight clearances and both cuff contacts across two hand meshes passed.')
