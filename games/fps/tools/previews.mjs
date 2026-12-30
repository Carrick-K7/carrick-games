import {bearing,framing,photograph} from '../dist/framing.js'
import {lightTent} from '../dist/studio.js'
import {finish} from '../dist/finish.js'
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
finish(materials)
const vector=(...args)=>new T.Vector3(...args)

function bake(id,model,camera,width,height){
 const scene=new T.Scene()
 scene.add(model)
 const raster=lightTent(new Raster(createCanvas(1,1),null))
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
 // Iterate once to size the transparent border to the natural photograph.
 // The final pose and safe area are identical to the live rack.
 const [yaw,pitch]=bearing(id),probe=framing(id,0,false,8)
 const aspect=Math.min(8,Math.max(.95,probe.length*1.14/probe.span))
 const width=Math.round(Math.min(920,420*aspect)),height=Math.round(width/aspect)
 const camera=new T.PerspectiveCamera(19,width/height,.015,20)
 photograph(camera,framing(id,0,false,width/height),yaw,pitch)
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
