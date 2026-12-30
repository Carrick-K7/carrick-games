import assert from 'node:assert/strict'
import {carryFor} from '../dist/carry.js?v=2.22.48'
import {galleryItems} from '../dist/loadout.js?v=2.22.48'
import {bind,characterPose} from '../dist/motion.js?v=2.22.48'
import {mannequin} from '../dist/skin.js?v=2.22.48'
import * as T from '../dist/vendor/three.core.js'
import {loadArt} from '../tools/framebench.cjs'

const {meshes:assets}=await loadArt()
const point=new T.Vector3(),pivot=new T.Matrix4(),hit=new T.Vector3()
const ray=new T.Ray(point,new T.Vector3(.722,.314,-.75).normalize())
const cloth=rows=>rows.filter(row=>row.material==='weave')
function upperHem(rows,side,level){
 const forearm=bind['elbow'+side],axis=bind['hand'+side].clone().sub(forearm)
 const hem=[]
 let offset=0
 for(const row of rows.filter(o=>o.material==='cloth')){
  const g=row.g,p=g.attributes.position
  if(row.part==='upper'+side){
   // Find the final sleeve row along the forearm, including its seam.
   const [,,,,start,count]=g.userData.chunks
   for(let i=start;i<start+count;i++)
    if(point.fromBufferAttribute(p,i).sub(forearm).dot(axis)/axis.lengthSq()>(level===1?.72:.67))
     hem.push(i+offset)
  }
  offset+=p.count
 }
 assert.equal(hem.length,level===1?11:23)
 return hem
}
function radiusAt(hem,cloth,binding,fabric){
 const c=new T.Vector3(),t=new T.Triangle(),r=new T.Ray(c)
 for(const i of hem)c.add(point.fromBufferAttribute(cloth,i))
 c.divideScalar(hem.length)
 let minimum=Infinity
 for(const i of hem){
  point.fromBufferAttribute(cloth,i)
  r.direction.subVectors(point,c).normalize()
  let outer=-Infinity
  for(const [a,b,d] of binding){
   t.setFromAttributeAndIndices(fabric,a,b,d)
   if(r.intersectTriangle(t.a,t.b,t.c,false,hit))outer=Math.max(outer,hit.distanceTo(c))
  }
  minimum=Math.min(minimum,outer-point.distanceTo(c))
 }
 return minimum
}
function connection(rows,side,level){
 const key='hand'+side,items=cloth(rows)
 const glove=items.find(row=>row.part===key).g
 const cuff=items.find(row=>row.part==='elbow'+side).g
 let offset=0
 for(const {g} of items){
  if(g===cuff)break
  offset+=g.attributes.position.count
 }
 // The first piece is the closed palm. Work in its own space so that
 // advancing the rifle and turning the wrist cannot mask a gap.
 const triangles=[],ix=glove.index.array,ch=glove.userData.chunks
 for(let i=ch[6];i<ch[6]+ch[7];i+=3)
  triangles.push(new T.Triangle().setFromAttributeAndIndices(glove.attributes.position,ix[i],ix[i+1],ix[i+2]))
 const inner=[],p=cuff.attributes.position
 for(let i=0;i<p.count;i++)if(point.fromBufferAttribute(p,i).distanceTo(bind[key])<.033)inner.push(i+offset)
 assert(inner.length>=9)
 const binding=[],indexes=cuff.index.array
 for(let i=0;i<indexes.length;i+=3)binding.push([indexes[i]+offset,indexes[i+1]+offset,indexes[i+2]+offset])
 return {key,triangles,inner,binding,hem:upperHem(rows,side,level)}
}
for(const level of [1,2]){
 const name='recon'+level,items=assets[name],actor=mannequin({assets},name,true)
 const hands=[-1,1].map(side=>connection(items,side,level))
 const fabric=actor.getObjectByName('weave').geometry.attributes.position
 const uniform=actor.getObjectByName('cloth').geometry.attributes.position
 let misses=0,samples=0,poses=0,max=0,seams=0,margin=Infinity
 for(const id of galleryItems)for(const feed of [0,.12,.24,.37,.48,.62,.74,.87,.98]){
  const state={hold:carryFor(id),x:0,y:0,z:0,i:3,walk:0,feed}
  const pose=characterPose(state,0,0,0,0,0)
  actor.updatePose(pose)
  for(const {key,triangles,inner,binding,hem} of hands){
   margin=Math.min(margin,radiusAt(hem,uniform,binding,fabric))
   seams+=hem.length
   pivot.copy(pose[key]).invert()
   for(const i of inner){
    point.fromBufferAttribute(fabric,i).applyMatrix4(pivot)
    let hits=0
    for(const {a,b,c} of triangles)if(ray.intersectTriangle(a,b,c,false,hit))hits++
    samples++
    if(hits%2===0){
     misses++
     const d=Math.min(...triangles.map(t=>t.closestPointToPoint(point,hit).distanceTo(point)))
     max=Math.max(d,max)
    }
   }
   poses++
  }
 }
 console.log(name,{poses,samples,misses,max,seams,margin})
 assert.equal(misses,0)
 assert.equal(poses,galleryItems.length*9*2)
 assert(Number.isFinite(margin)&&margin>.0015,'cuff exposes the printed sleeve')
}
