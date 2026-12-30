// Measure the same frame twice, with and without the hardware group at
// its projected cutover. Do not mix camera travel into silhouette errors.
import {createCanvas} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
import * as T from '../dist/vendor/three.core.js'
import {Pack} from '../dist/geo.js'
import {galleryArt} from '../dist/gallery-art.js'
import {roofArt} from '../dist/roof-art.js'
import {district} from '../dist/district.js'
import {gantry,detailAreas,craneSites} from '../dist/port.js'
import {Raster} from '../dist/raster.js'
import {profileError} from './profile-error.mjs'

export function structureStudy({all=false,offsetViews=false,software=false,spot=false}={}){
 globalThis.document={createElement:()=>createCanvas(1,1)}
 const scene=new T.Scene(),areas=detailAreas(),tags=[],core=new Pack()
 const assign=areas.add
 let name
 areas.add=(zone,edge)=>{
  tags.push({name,edge,x:zone.x,z:zone.z,rx:zone.w/2,rz:zone.d/2})
  return assign(zone,edge)
 }
 const materials=new Proxy({},{
  get:(m,key)=>m[key]??=new T.MeshBasicMaterial({vertexColors:true})
 })
 name='hall'
 district(scene,materials,areas)
 name='interior'
 galleryArt(core,materials,()=>{},areas)
 name='roof'
 roofArt(core,materials,()=>{},areas)
 name='crane'
 for(const [x,z,side] of craneSites)gantry(core,x,z,side,areas)
 scene.add(core.build(materials,true))
 const detail=new T.Group();areas.build(detail,materials)
 scene.add(detail)
 scene.updateMatrixWorld(true)
 assert.equal(detail.children.length,tags.length)
 const side=576,cam=new T.PerspectiveCamera(66,1,.065,450)
 const draw=new Raster(createCanvas(1,1),null)
 draw.setSize(side,side)
 // Model profile in isolation. Raster's normal per-piece distance cutoffs
 // are useful for software play but would mask missing steel at 8x. Keep
 // the same rays and use a quarter-scale scene with conservative culling
 // bounds for this reference. --software also measures the real draw path.
 const sensor=cam.clone()
 if(!software){
  scene.scale.setScalar(.25)
  scene.traverse(o=>{
   const chunks=o.geometry?.userData.chunks
   if(!chunks)return
   for(let j=3;j<chunks.length;j+=8)chunks[j]=Math.max(1.41,chunks[j]*.25)
  })
 }
 function shot(){
  draw.buf.fill(0)
  draw.clearDepth()
  if(software)draw.render(scene,cam)
  else{
   sensor.copy(cam)
   sensor.position.multiplyScalar(.25)
   draw.render(scene,sensor)
  }
  return draw.buf.slice()
 }
 function oscillate(target,{x,z,rx,edge}){
  cam.zoom=1
  cam.updateProjectionMatrix()
  const span=side*.5*cam.projectionMatrix.elements[5]*edge
  const at=(pixels,visible)=>{
   cam.position.set(x+rx+span/pixels,1.615,z)
   areas.update(cam,side)
   assert.equal(target.visible,visible)
  }
  at(.37,false)
  for(let pass=0;pass<20;pass++){
   at(.389,false)
   at(.481,false)
   at(.5,true)
   at(.481,true)
   at(.389,true)
   at(.37,false)
  }
 }
 // Alternate eye heights sample the same approach from the ground, a
 // stair and a roof. Values outside the play area are projection probes.
 const cuts=[]
 const levels=spot?[[540,1],[720,8]]:[[1080,1],[540,1],[2160,1],[1080,3],[720,8]]
 if(offsetViews)levels.push([608,1.26,1],[900,4,1],[1440,1.46,1],[720,6,1],[1080,1.35,1])
 for(const [index,{name,x,z,rx,rz,edge}] of tags.entries()){
  if(tags.findIndex(t=>t.name===name)!==index&&!all)continue
  const target=detail.children[index]
  assert(target)
  oscillate(target,tags[index])
  // Keep the crop fixed even if projecting fewer wheels alters the group's bounds.
  const centre=new T.Vector3(x,name==='crane'?1.25:4,z)
  for(const [height,zoom,alt] of levels){
   // A centred sensor crop. The full viewport has the given physical height.
   cam.zoom=height/side*zoom
   cam.updateProjectionMatrix()
   const focal=cam.projectionMatrix.elements[5]*side*.5
   for(const trigger of [.49,.38]){
    const d=focal*edge/trigger
    for(let i=0;i<8;i++){
     if(spot&&i!==(name==='crane'?0:1))continue
     const a=(i+(alt?.37:0))/8*Math.PI*2
     const k=Math.sin(a),l=Math.cos(a)
     const dx=Math.abs(k)<1e-6?0:(k<0?-rx:rx)+k*d
     const dz=Math.abs(l)<1e-6?0:(l<0?-rz:rz)+l*d
     cam.position.set(x+dx,alt?[.47,1.09,2.3,6.8][i%4]:1.615,z+dz)
     cam.lookAt(centre);cam.updateMatrixWorld()
     // Approach from both sides and cross the threshold. This also checks
     // visibility at the real projected size before rendering both states.
     const entering=trigger===.49
     target.visible=!entering
     const offset=entering?-.0001:.0001
     cam.position.x+=offset*k;cam.position.z+=offset*l
     areas.update(cam,side)
     assert.equal(target.visible,entering)
     cam.position.x-=offset*k;cam.position.z-=offset*l
     cam.updateMatrixWorld()
     target.visible=true
     const near=shot()
     target.visible=false
     const far=shot()
     let changed=0,outside=0,largest=0,drawn=0
     for(let j=0;j<near.length;j++){
      if(near[j])drawn++
      if(near[j]===far[j])continue
      if(!near[j]||!far[j])outside++
      else{
       let delta=0
       for(const shift of [0,8,16])delta=Math.max(delta,Math.abs((near[j]>>shift&255)-(far[j]>>shift&255)))
       largest=Math.max(largest,delta)
       if(delta>8)changed++
      }
     }
     if(!software)assert(drawn>0)
     const profile=outside?profileError(near,far,side,side):null
     cuts.push({index,name,height,zoom,trigger,d,i,drawn,changed,outside,largest,worst:profile?.worst||0})
    }
   }
  }
 }
 return {side,software,tags,cuts}
}

if(import.meta.main){
 const has=f=>process.argv.includes('--'+f)
 const result=structureStudy({all:has('all'),offsetViews:has('offset'),software:has('software')})
 console.log(JSON.stringify(result))
}
