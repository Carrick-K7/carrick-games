import {carryFor} from '../dist/carry.js?v=2.22.30'
import {galleryItems} from '../dist/loadout.js?v=2.22.30'
import {bind,characterPose} from '../dist/motion.js?v=2.22.30'
import {Triangle,Vector3,Box3} from '../dist/vendor/three.module.js'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {unpack} from '../dist/collection.js?v=2.22.30'

const models={}
for(const pack of ['recon','arms','kit']){
 const data=gunzipSync(readFileSync(new URL('../dist/art/'+pack+'.bin',import.meta.url)))
 Object.assign(models,unpack(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)))
}
const mesh=(key,joint,material)=>{
 const record=models[key].find(o=>o.part===joint&&o.material===material)
 assert(record,[key,joint,material].join(' '))
 return record.g
}
const vertices=key=>models[key].reduce((n,{g})=>n+g.attributes.position.count,0)

// The main sleeve is the first connected surface. Every triangle should
// sample one patch of twill, even where the cloth turns under the wrist.
function continuous(g){
 const uv=g.attributes.uv,ix=g.index.array
 const [,,,,,,first,count]=g.userData.chunks
 for(let i=first;i<first+count;i+=3)for(let j=0;j<3;j++){
  const a=ix[i+j],b=ix[i+(j+1)%3]
  assert(Math.abs(uv.getX(a)-uv.getX(b))<.14)
  assert(Math.abs(uv.getY(a)-uv.getY(b))<.14)
 }
}
for(const level of [1,2]){
 const actor='recon'+level
 assert(vertices(actor)<(level===1?7800:36000))
 mesh(actor,'head','painted')
 mesh(actor,'head','weave')
 for(const side of [-1,1]){
  continuous(mesh(actor,'upper'+side,'cloth'))
  mesh(actor,'hand'+side,'weave')
  const boot=mesh(actor,'foot'+side,'uniform'),sole=mesh(actor,'foot'+side,'rubber')
  boot.computeBoundingBox()
  // The first piece is the sole. The same material is used for the laces.
  const pos=sole.attributes.position
  const [,,,,first,n]=sole.userData.chunks
  const y=Array.from({length:n},(_,i)=>pos.getY(i+first))
  assert(Math.abs(Math.min(...y))<.003)
  assert(Math.max(...y)>boot.boundingBox.min.y&&Math.max(...y)<.046)
 }
 for(const posture of [0,1]){
  const view='hands'+posture+'_'+level
  assert(vertices(view)<(level===1?2900:11000))
  for(const arm of ['sleeveL','sleeveR']){
   continuous(mesh(view,arm,'cloth'))
   mesh(view,arm,'rubber')
   mesh(view,arm,'weave')
  }
  // Keep every digit on its own animation joint at both detail levels.
  for(let i=0;i<4;i++){
   mesh(view,'digit'+i,'weave')
   mesh(view,'grip'+i,'weave')
  }
  mesh(view,'thumbL','weave')
  if(posture===1)mesh(view,'thumbR','weave')
 }
}
// The wrist and prop share the arm pose at rest. Check the palm and
// each digit against the actual fore-end surface, not a projected outline.
for(const id of galleryItems){
 const rig=carryFor(id)
 const pose=characterPose({hold:rig,x:0,y:0,z:0,i:3,walk:0},0,0,0,0,0)
 const m=pose.arms.clone().multiply(rig.mount)
 for(const side of [-1,1]){
  const key='hand'+side,glove=mesh('recon2',key,'weave').clone().applyMatrix4(pose[key])
  const chunks=glove.userData.chunks
  assert(chunks.length>=6*8)
  const gaps=Array(6).fill(Infinity)
  const face=new Triangle(),point=new Vector3(),closest=new Vector3(),box=new Box3()
  const anchor=bind[key].clone().applyMatrix4(pose[key])
  for(const piece of models['gear'+id+'_1']){
   if(!['body','pack','slide','trigger'].includes(piece.part))continue
   if(!id&&side===-1&&piece.material!=='AK_Wood_Handguard')continue
   const grip=piece.g.clone().applyMatrix4(m)
   for(let j=0;j<grip.index.count;j+=3){
    face.setFromAttributeAndIndices(grip.attributes.position,grip.index.getX(j),grip.index.getX(j+1),grip.index.getX(j+2))
    box.setFromPoints([face.a,face.b,face.c])
    if(box.distanceToPoint(anchor)>.184||face.getArea()<1e-12)continue
    for(let chunk=0;chunk<6;chunk++){
     if(gaps[chunk]<.001)continue
     const offset=chunks[8*chunk+4],count=chunks[8*chunk+5]
     for(let k=offset;k<offset+count;k++){
      point.fromBufferAttribute(glove.attributes.position,k)
      if(box.distanceToPoint(point)>gaps[chunk])continue
      gaps[chunk]=Math.min(gaps[chunk],point.distanceTo(face.closestPointToPoint(point,closest)))
     }
    }
   }
  }
  gaps.forEach((gap,i)=>assert(gap<.005,[id,key,i,gap].join(' ')))
 }
}
console.log('Both glove surfaces on all 17 weapons, sleeve charts, digit joints, boot contact and vertex budgets passed.')
