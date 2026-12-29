// Project the real moving exhibit geometry through the viewer cameras.
// No WebGL context, DOM overlay or adjusted artwork is needed.
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {loadArt} from '../tools/framebench.cjs'
import {dress} from '../dist/collection.js?v=2.22.39'
import {paint} from '../dist/geo.js?v=2.22.39'
import {objectAt,catalog} from '../dist/showcase.js?v=2.22.39'
import {exhibitVolume,fullView,footprint,wheels,landing} from '../dist/exhibit.js?v=2.22.39'
import {rotateAxles} from '../dist/fleet.js?v=2.22.39'
import {hanging,characterPose} from '../dist/motion.js?v=2.22.39'
import {carryFor} from '../dist/carry.js?v=2.22.39'
import {cycleProp} from '../dist/models.js?v=2.22.39'
import {equipment} from '../dist/loadout.js?v=2.22.39'
import {kits} from '../dist/world.js?v=2.22.39'
import * as T from '../dist/vendor/three.core.js'

const saved=globalThis.document
globalThis.document={createElement:()=>createCanvas(1,1)}
try{
 const art=await loadArt(),m=dress(paint(art),art)
 const target=new T.Vector3(),center=new T.Vector3(),p=new T.Vector3()
 const cam=new T.PerspectiveCamera(26,1.6,.008,100)
 const projection=new T.Matrix4()
 const ratios=[.46,1.6,16/9,21/9]
 const peaks=[],offsets=[]
 let shots=0,projections=0
 const w=820,h=512,ctx=createCanvas(w,h).getContext('2d')
 for(let n=0;n<catalog.length;n++){
  const model=objectAt(n,m)
  const volume=exhibitVolume(n,model)
  new T.Box3().setFromObject(model).getCenter(center)
  if(!n)center.set(0,.914,-.063)
  if(n===1)center.y=1.36
  if(n===2)center.set(0,.73,.7)
  let max=0
  const agent={hold:carryFor(0),x:0,y:0,z:0,i:3,phase:.13,speed:0,walk:0,turn:0,moveDir:0}
  for(let j=0;j<(n<3?36:12);j++){
   const phase=(j%12)/12,time=j/15
   if(n===0){
    const speed=agent.speed=[0,1.1,3.5][Math.floor(j/12)]
    agent.phase=phase
    const effort=Math.min(1,speed/1.04)
    hanging(agent,1/15,agent.phase,effort,0,time)
    model.updatePose(characterPose(agent,time,0,0,0,effort))
   }else if(n===1)rotateAxles(model,j*.839)
   else if(n===2){
    model.userData.parts.blades.rotation.y=j*.679
    model.userData.parts.tail.rotation.x=j*1.09
   }else if(kits[equipment[n-3]].bolt)cycleProp(model,phase*1.82)
   model.updateMatrixWorld(true)
   const samples=[]
   model.traverseVisible(o=>{
    if(!o.isMesh)return
    const a=o.geometry.attributes.position
    const stride=n<3?11:23
    for(let i=j%Math.min(a.count,stride);i<a.count;i+=stride)samples.push(p.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld).clone())
   })
   const yaw=j?j*2*Math.PI/12:catalog[n][3],pitch=j?[.08,.29,-.21,.66,-.9,1.32][j%6]:catalog[n][4]
   for(const aspect of ratios){
    cam.aspect=aspect;cam.updateProjectionMatrix()
    const d=fullView(volume,yaw,pitch,cam,target,center,n===0?.947:.91)
    cam.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(d).add(target)
    cam.lookAt(target);cam.updateMatrixWorld()
    projection.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
    for(const v of samples){
     p.copy(v).applyMatrix4(projection)
     if(Math.abs(p.z)>=1||!Number.isFinite(p.z))assert.fail('depth '+[n,j,aspect,p.z])
     max=Math.max(max,Math.abs(p.x),Math.abs(p.y))
     projections++
    }
    if(!j&&aspect===1.6&&(n===1||n===2)){
     ctx.clearRect(0,0,w,h)
     footprint({ctx,w,h},cam,n,pitch)
     for(const [x,z] of n===1?wheels:landing){
      p.set(x,n===1?0:-2.053,z).project(cam)
      const alpha=ctx.getImageData((p.x+1)*w*.5,(1-p.y)*h*.5,1,1).data[3]
      assert(alpha>68,[n,x,z,alpha])
      offsets.push(alpha)
     }
    }
    shots++
   }
  }
  peaks.push(+max.toFixed(4))
  console.log(n,max)
  assert(max<=.976,[n,max])
 }
 assert.equal(offsets.length,10)
 console.log({shots,projections,peak:Math.max(...peaks),contact:Math.min(...offsets)})
}finally{
 if(saved===undefined)delete globalThis.document
 else globalThis.document=saved
}
