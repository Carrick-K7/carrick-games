// Fixed projection in both samples. Only the requested band changes.
// Use the deformable CPU copy of the skinned mesh to measure the outline,
// including the issued weapon. The WebGL captures check lighting separately.
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {loadArt} from './framebench.cjs'
import {profileError} from './profile-error.mjs'
import {galleryItems} from '../dist/loadout.js'
import {Round} from '../dist/sim.js'
import {dress,infantry} from '../dist/collection.js'
import {paint} from '../dist/geo.js'
import {squadArms} from '../dist/squad.js'
import {Raster} from '../dist/raster.js'
import * as T from '../dist/vendor/three.core.js'

globalThis.document={createElement:()=>createCanvas(1,1)}
const art=await loadArt(),m=dress(paint(art),art)
const side=320,cam=new T.PerspectiveCamera(66,1,.04,180)
cam.position.set(0,.93,0)
cam.updateMatrixWorld()
const raster=new Raster(createCanvas(1,1),null)
raster.setSize(side,side)
const r=new Round({format:3,team:0,seed:118})
const actor=r.units.find(a=>a.i&&a.voice===14)
r.units=[r.p,actor];r.boxes=[];r.fallen=[];r.time=19
const scene=new T.Scene(),arms=squadArms(scene,m,true),attach=arms.attach
let active
arms.attach=(a,state,joints)=>{
 active=state.lod
 attach(a,state,joints)
}
const draw=infantry(scene,m,true,arms)
const poses=[
 ['front',.04,0,0],['side',1.52,0,0],['rear',-2.55,0,0],
 ['crouch',-.7,.1,1],['left',-1.3,1,0],['right',1.18,1,0]
]
// Revisit the longest single-sample gaps with 64 samples per pixel.
// Keep the camera, actor and projection fixed. An uncovered narrow tip
// can score several pixels even if the two profiles cover the same area.
const detail=process.argv.includes('--peaks'),scale=8,width=side*scale
const peaks=detail?[]:undefined
const enlarged=detail?new Raster(createCanvas(1,1),null):null
enlarged?.setSize(width,width)
function coverage(mask,[x,y]){
 let count=0
 for(let j=0;j<scale;j++)for(let i=0;i<scale;i++){
  if(mask[(scale*y+j)*width+scale*x+i])count++
 }
 return count/(scale*scale)
}
const bands=[27,10.1,4.45],pairs=[]
for(const [mode,height,threshold] of [['software',540,bands],['gpu',1080,[88,45,20]]]){
 // Central crop with the same focal length in pixels as the reference.
 cam.zoom=height/side
 cam.updateProjectionMatrix()
 for(const [tier,level] of threshold.entries())for(const factor of [.94,1.08]){
  const distance=level*factor
  for(const team of [0,1])for(const [pose,yaw,moving,duck] of poses)for(const voice of galleryItems){
   const a={...actor,x:0,y:0,z:-distance,team,voice,yaw,moving,duck,phase:.92,pitch:.01,hp:100,immune:0}
   r.units[1]=a
   const frame=(gain,lod,target=raster)=>{
    active=-1
    draw(r,cam,0,undefined,false,540*distance*gain/(bands[tier]*cam.zoom))
    assert.equal(active,lod)
    target.buf.fill(0);target.clearDepth()
    target.render(scene,cam)
    return target.buf
   }
   const far=frame(.84,tier).slice(),top=a.markerY
   const near=frame(1.16,tier+1)
   assert.equal(a.markerY,top)
   const row={mode,tier,factor,team,pose,voice,...profileError(far,near,side,side)}
   pairs.push(row)
   if(detail&&row.worst>=4){
    const lower=frame(.84,tier,enlarged).slice()
    const higher=frame(1.16,tier+1,enlarged)
    assert.equal(a.markerY,top)
    const {worst,p95,where}=profileError(lower,higher,width,width)
    // Distance 33 is the overflow bin, never a known maximum.
    peaks.push({index:pairs.length-1,scale,where,
     far:coverage(lower,row.where),near:coverage(higher,row.where),
     p95:p95===33?null:p95/scale,worst:worst===33?null:worst/scale})
   }
  }
 }
}
assert.equal(pairs.length,2448)
console.log(JSON.stringify({side,pairs,peaks}))
