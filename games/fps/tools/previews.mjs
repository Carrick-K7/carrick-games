// node games/fps/tools/previews.mjs [output directory]
// Bake only the stock models while keeping all attachment choices in the live viewer.
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {loadArt} from './framebench.cjs'
import {equipment,blades} from '../dist/loadout.js'
import {viewmodel} from '../dist/models.js'
import {characterPose,hanging} from '../dist/motion.js'
import {suit} from '../dist/squad.js'
import {carryFor} from '../dist/carry.js'
import {dress} from '../dist/collection.js'
import {paint} from '../dist/geo.js'
import {Raster} from '../dist/raster.js'
import * as T from '../dist/vendor/three.module.js'

const out=process.argv[2]??fileURLToPath(new URL('../../../.ci/quick/',import.meta.url))
mkdirSync(out,{recursive:true})
globalThis.document={createElement:()=>createCanvas(1,1)}
const art=await loadArt(),materials=dress(paint(art),art)
const vector=(...args)=>new T.Vector3(...args)

function bake(id,model,camera,width,height){
 const scene=new T.Scene()
 scene.add(model)
 const raster=new Raster(createCanvas(1,1),null)
 raster.setSize(width*2,height*2)
 raster.clearDepth()
 raster.render(scene,camera)
 const canvas=createCanvas(width,height),ctx=canvas.getContext('2d')
 ctx.imageSmoothingQuality='high'
 ctx.drawImage(raster.canvas,0,0,width,height)
 const {data}=ctx.getImageData(0,0,width,height)
 let count=0
 for(let i=0;i<width*height;i++)if(data[4*i+3]){
  if(i<width||i>=width*(height-1)||i%width===0||i%width===width-1)throw Error('Clipped preview '+id)
  count++
 }
 assert(count>width*height*.05,'Empty preview '+id)
 const bytes=canvas.encodeSync('webp',84)
 writeFileSync(join(out,'preview'+id+'.webp'),bytes)
 console.log(id,width,height,bytes.length)
}

for(const id of equipment){
 const model=viewmodel(id,materials,true,2,0)
 if(!blades.includes(id))assert.equal(model.userData.level,2,'Missing high detail mesh '+id)
 const bounds=new T.Box3(),scratch=new T.Box3()
 model.updateMatrixWorld(true)
 model.traverseVisible(part=>{
  if(!part.isMesh)return
  if(!part.geometry.boundingBox)part.geometry.computeBoundingBox()
  bounds.union(scratch.copy(part.geometry.boundingBox).applyMatrix4(part.matrixWorld))
 })
 model.position.copy(bounds.getCenter(vector())).negate()
 // Match showcase's initial view. With object-fit:contain the card follows
 // the same horizontal and vertical limits on tall and wide stages.
 const size=bounds.getSize(vector())
 const tall=size.y*(blades.includes(id)?1.43:1.23)
 const aspect=size.z*1.17/tall
 const width=Math.round(Math.min(920,420*aspect)),height=Math.round(width/aspect)
 const camera=new T.PerspectiveCamera(19,width/height,.015,12)
 const yaw=.18,pitch=.17,d=tall/(2*Math.tan(19*Math.PI/360))
 camera.position.set(-Math.cos(yaw)*Math.cos(pitch),Math.sin(pitch),Math.sin(yaw)*Math.cos(pitch)).multiplyScalar(d)
 camera.lookAt(0,0,0)
 // The near end of a long stock or blade can exceed the axis-aligned fit.
 // Increase the distance only if a visible vertex enters the 3% safe area.
 camera.updateMatrixWorld()
 model.updateMatrixWorld(true)
 const p=vector(),matrix=new T.Matrix4(),limit=.94*Math.tan(camera.fov*Math.PI/360)
 let extra=0
 model.traverseVisible(part=>{
  if(!part.isMesh)return
  matrix.multiplyMatrices(camera.matrixWorldInverse,part.matrixWorld)
  const positions=part.geometry.attributes.position
  for(let i=0;i<positions.count;i++){
   p.fromBufferAttribute(positions,i).applyMatrix4(matrix)
   extra=Math.max(extra,p.z+Math.max(Math.abs(p.x)/camera.aspect,Math.abs(p.y))/limit)
  }
 })
 camera.position.setLength(d+extra)
 bake(id,model,camera,width,height)
}

const actor=suit(materials),preview={hold:carryFor(0),x:0,y:0,z:0,i:3,phase:.13,speed:0,walk:0,turn:0,moveDir:0}
hanging(preview,0,preview.phase,0,0,0)
actor.updatePose(characterPose(preview,0,0,0,0,0))
const camera=new T.PerspectiveCamera(26,1.21/1.821,.008,100)
const yaw=-.55,pitch=.083,center=vector(0,.914,-.063),d=1.821*1.1/(2*Math.tan(26*Math.PI/360))
camera.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(d).add(center)
camera.lookAt(center)
bake('-recon',actor,camera,328,494)
