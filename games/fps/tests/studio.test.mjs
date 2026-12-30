// Keep WebGL-free previews on the production meshes, including their
// roughness bands, nonuniform scales, UV seams and original alpha coverage.
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {loadArt} from '../tools/framebench.cjs'
import {dress} from '../dist/collection.js?v=2.22.48'
import {paint} from '../dist/geo.js?v=2.22.48'
import {viewmodel} from '../dist/models.js?v=2.22.48'
import {equipment,blades} from '../dist/loadout.js?v=2.22.48'
import {finish} from '../dist/finish.js?v=2.22.48'
import {Raster} from '../dist/raster.js?v=2.22.48'
import {lightTent} from '../dist/studio.js?v=2.22.48'
import * as T from '../dist/vendor/three.core.js'

const previous=globalThis.document
globalThis.document={createElement:()=>createCanvas(1,1)}
try{
 const art=await loadArt(),m=dress(paint(art),art)
 finish(m)
 const base=new Raster(createCanvas(1,1),null)
 const studio=lightTent(new Raster(createCanvas(1,1),null))
 const w=576,h=276
 for(const r of [base,studio])r.setSize(w,h)
 const camera=new T.PerspectiveCamera(19,w/h,.015,12)
 const render=(r,model)=>{
  r.buf.fill(0);r.clearDepth()
  r.render(model,camera)
 }
 let samples=0,oldClips=0,newClips=0,poses=0
 const luma=p=>.213*(p&255)+.715*(p>>8&255)+.072*(p>>16&255)
 for(const id of equipment){
  const gun=viewmodel(id,m,true,2,0)
  const box=new T.Box3(),scratch=new T.Box3()
  gun.updateMatrixWorld(true)
  gun.traverseVisible(part=>{
   if(!part.isMesh)return
   if(!part.geometry.boundingBox)part.geometry.computeBoundingBox()
   box.union(scratch.copy(part.geometry.boundingBox).applyMatrix4(part.matrixWorld))
  })
  assert(!box.isEmpty())
  const v=new T.Vector3(),size=box.getSize(v.clone())
  gun.position.copy(box.getCenter(v)).negate()
  const d=Math.max(size.y*(blades.includes(id)?1.43:1.23),size.z*1.17/camera.aspect)/(2*Math.tan(19*Math.PI/360))
  for(const [yaw,pitch,scale] of [[.18,.17,1],[.56,.22,.41]]){
   camera.position.set(-Math.cos(yaw)*Math.cos(pitch),Math.sin(pitch),Math.sin(yaw)*Math.cos(pitch)).multiplyScalar(d*scale)
   camera.lookAt(0,0,0)
   render(base,gun);render(studio,gun)
   let count=0,dark=0,clipped=0,light=0
   for(let i=0;i<w*h;i++){
    const a=base.buf[i],b=studio.buf[i]
    if((a^b)>>>24)assert.fail('Unexpected coverage change '+id+' at '+i)
    if(!b)continue
    const value=luma(b)
    count++;light+=value;dark+=value<18;clipped+=value>245
    oldClips+=luma(a)>245
   }
   assert(count>3000&&light/count>41&&light/count<147,[id,count,light/count].join('/'))
   assert(dark<count*.035&&clipped<count*.001,[id,dark,clipped].join('/'))
   samples+=count;newClips+=clipped;poses++
   if(id===13){
    const still=studio.buf.slice()
    render(studio,gun);assert.deepEqual(still,studio.buf)
    const material=new Map()
    gun.traverseVisible(o=>{
     if(o.isMesh&&o.material.normalMap){
      material.set(o.material,o.material.normalMap)
      o.material.normalMap=null
     }
    })
    render(studio,gun)
    let relief=0
    for(let i=0;i<w*h;i++)relief+=studio.buf[i]!==still[i]
    assert(relief>400,'Lost micro-normal response '+relief)
    for(const [mat,map] of material)mat.normalMap=map
    studio.photo.moving=true
    render(studio,gun)
    let drift=0
    for(let i=0;i<w*h;i++)drift+=Math.abs(luma(studio.buf[i])-luma(still[i]))
    assert(drift/count<8,drift/count)
    studio.photo.moving=false
   }
  }
 }
 assert(oldClips>400&&newClips<oldClips*.05)
 // A printed marking must not imprint itself on an independent UV1 weave.
 // The sloping triangle is clipped while moving through the near plane.
 const tent=lightTent({}).photo
 const coord=new T.BufferAttribute(new Float32Array([.1,.4,.234,.31,.18,.49]),2)
 const tile={w:100,h:1,f:142,buf:new Uint32Array(100),z:new Float32Array(100),sx:511,sy:511,shift:9}
 const pigments=new Uint32Array(512*512)
 for(let i=0;i<pigments.length;i++)pigments[i]=i%512<250?0xff787878:0xfffcfcfc
 function scan(material,u){
  tent.prepare(material,{uv1:coord},false)
  for(let i=0;i<3;i++)tent.normal(i,i,.28,.24,.92)
  tent.clip(3,0,1,.5)
  const map=[2,1.4,1.9]
  const U=2*u
  tent.plane(3,1,2,...map,1/100,-.002,.001,.01,4,0,0,4,U,64,-.006,.001,10000)
  tile.z.fill(0);tile.buf.fill(0)
  tent.strip(tile,pigments,1,0,100,0,0,2,-.006,U,64,-.006*u,0,.5,.5,.6,.6,.6,0,0,0)
  assert(tile.buf.every(c=>c>>>24))
  return tile.buf.slice()
 }
 for(const key of ['uniform','rescue','airframe']){
  const mat=m[key],normal=mat.normalMap,rough=mat.roughnessMap
  assert.equal(normal.channel,1);assert.equal(rough.channel,1)
  const a=scan(mat,34)
  assert.deepEqual(a,scan(mat,194),'Equal pigment at different UV0 must not move the relief')
  assert.notDeepEqual(a,scan(mat,304),'Different pigment must still change the photograph')
  assert(Math.abs(tent.s[3]-(coord.getX(0)+coord.getX(1))*.5)<1e-7)
  assert(Math.abs(tent.t[3]-(coord.getY(0)+coord.getY(1))*.5)<1e-7)
  const changed=b=>b.reduce((n,c,i)=>n+Number(c!==a[i]),0)
  try{
   mat.normalMap=null
   assert(changed(scan(mat,34))>5,'No secondary normal response on '+key)
   mat.normalMap=normal;mat.roughnessMap=null
   assert(changed(scan(mat,34))>5,'No secondary roughness response on '+key)
  }finally{
   mat.normalMap=normal;mat.roughnessMap=rough
  }
 }
 // A continuous, sloping plate under soft light must not acquire false
 // contact shadows. A nearby strip raised off that plate must cast one.
 const {buf,z}=studio
 buf.fill(0xff888888)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)z[y*w+x]=1+x*.00014
 studio.photo.develop(studio)
 assert(buf.every(p=>p===0xff888888))
 z.fill(1)
 for(let i=0;i<h;i++)z[i*w+w/2]=1.004
 studio.photo.develop(studio)
 const at=w*h/2+w/2
 assert((buf[at-1]&255)<130&&(buf[at]&255)===136&&(buf[at+16]&255)===136)
 console.log({poses,samples,oldClips,newClips})
}finally{
 if(previous===undefined)delete globalThis.document
 else globalThis.document=previous
}
