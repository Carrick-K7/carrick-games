import * as T from './vendor/three.core.js'
import {texture} from './geo.js?v=2.22.18'
import {collect} from './collection.js?v=2.22.18'

const cast=o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true}

// The wheel vertices are baked in vehicle coordinates. Compensate for the
// axle pivot rather than orbiting the wheel around the truck's origin.
const tires=['L','R'].flatMap(side=>[373,593,739].map((z,i)=>({
 key:'wheel_'+side+'_'+i,z:(z-543.5)*.00915
})))
const axis=(342.5-279.2)*.00915
export const wheelRadius=62*.00915
export function rotateAxles(model,angle){
 const c=1-Math.cos(angle),s=Math.sin(angle)
 for(const {key,z} of tires){
  const wheel=model.userData.parts[key]
  wheel.rotation.x=angle
  wheel.position.set(0,c*axis+s*z,c*z-s*axis)
 }
}
export function rollAtlas(car,travel){
 if(car.userData.travel===travel)return
 car.userData.travel=travel
 const angle=-travel/wheelRadius
 for(const level of car.levels)rotateAxles(level.object,angle)
}

// Side UVs are mirrored in the source sculpt, so the service lettering
// reads correctly on both flanks. One paint job serves all nine vehicles.
function livery(m){
 if(m.van)return m.van
 const mat=m.van=m.painted.clone()
 mat.name='van'
 mat.normalMap=m.rescue.normalMap
 mat.normalScale.set(.41,.41)
 mat.roughnessMap=m.rescue.roughnessMap
 mat.userData.long=true
 mat.map=texture(1024,512,c=>{
  let seed=814
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  c.fillStyle='#fcfcfc';c.fillRect(0,0,1024,512)
  c.globalAlpha=.24;c.drawImage(m.plate.map.image,0,0,1024,512)
  c.globalAlpha=1
  const dirt=c.createLinearGradient(0,166,0,424)
  dirt.addColorStop(0,'#4a321b05');dirt.addColorStop(.56,'#603b2130');dirt.addColorStop(1,'#24170a94')
  c.fillStyle=dirt;c.fillRect(0,0,1024,512)
  c.textAlign='center';c.fillStyle='#34474b'
  c.font='900 40px Barlow, sans-serif';c.fillText('D H P',512,145)
  c.font='bold 16px monospace';c.fillText('PORT   SERVICES',512,170)
  for(const s of [-1,1]){
   c.fillRect(512+s*85-16,130,32,5)
   c.fillRect(512+s*74-6,139,12,5)
  }
  for(let x=21;x<1023;x+=129){
   c.fillStyle='#342e2551';c.fillRect(x,24,2,345)
   c.fillStyle='#ffffff99';c.fillRect(x+2,24,2,345)
   for(let j=0;j<7;j++){
    c.fillStyle='#46352180';c.fillRect(x+5,48+j*49,3,3)
    c.fillStyle='#ffffff94';c.fillRect(x+5,47+j*49,3,1)
   }
  }
  c.fillStyle='#48322130'
  for(let j=0;j<2400;j++){
   const x=rand()*1024,y=rand()**.45*447
   c.fillRect(x,y,.48+3.1*rand(),rand()>.93?21*rand():rand()*4)
  }
  c.fillStyle='#30231b31'
  for(let j=0;j<88;j++)c.fillRect(rand()*1024,258+rand()*148,4+rand()*88,1+rand())
 })
 mat.map.anisotropy=4
 return mat
}
export function parked(m,b,software){
 const root=new T.Group()
 root.position.set(b.x,b.y,b.z)
 root.rotation.y=b.w>b.d?Math.PI/2:0
 root.userData.hull=b
 function shell(wreck){
  const lod=new T.LOD()
  lod.autoUpdate=false
  for(const i of [1,0]){
   const model=collect(m,(wreck?'salvage':'courier')+i)
   if(!wreck)for(const part of model.children){
    if(part.name==='coachwork'&&part.material===m.painted)part.material=livery(m)
   }
   if(wreck)for(const part of model.children)if(part.name==='twisted'){
    // The burnt van east of the freight yard retains a taller shell.
    // Adjust only the damaged box, keeping its lower seam embedded in
    // the chassis and every tyre on the road. Fresh hits collapse to 1.63 m.
    part.visible=!!b.c
    if(b.c){
     part.scale.y=(b.h-1.41)/(2.19-1.41)
     part.position.y=1.41*(1-part.scale.y)
    }
   }
   model.traverse(cast)
   lod.addLevel(model,i?0:software?12:31,.09)
  }
  root.add(lod)
  return lod
 }
 const ready=b.c?null:shell(false)
 let damaged=b.c?shell(true):null
 let active=damaged||ready
 root.update=(cam,destroyed)=>{
  const selected=b.c||destroyed?(damaged??=shell(true)):ready
  const changed=selected!==active
  active.visible=false
  selected.visible=true
  active=selected
  root.updateMatrixWorld()
  active.update(cam)
  return changed
 }
 return root
}
