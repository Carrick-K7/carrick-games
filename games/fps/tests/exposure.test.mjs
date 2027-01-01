import assert from 'node:assert/strict'
import * as T from '../dist/vendor/three.module.js'
import {Daylight,daylight,defaultBrightness,lightFrame} from '../dist/daylight.js?v=2.22.65'

import {separationViews} from '../tools/study-views.mjs'
import {free,makePort,trace} from '../dist/world.js?v=2.22.65'
import {deckAt} from '../dist/layout.js?v=2.22.65'

const boxes=makePort(),views=separationViews()
assert.equal(views.length,24)
for(let i=0;i<views.length;i+=2){
 const [empty,pair]=views.slice(i,i+2)
 assert.deepEqual(empty.pose,pair.pose)
 assert.equal(empty.action,'')
 assert.equal(pair.action,'line')
 const [x,z,a,b]=pair.pose
 assert(free(boxes,x,z,.42,0))
 for(const u of [a-.92,a+.92]){
  assert(free(boxes,u,b,.4,0))
  assert.equal(deckAt(u,b,0),0)
  assert.equal(trace(boxes,x,1.6,z,u-x,-.8,b-z,1),1)
 }
}

// The hottest parts of a sky or metal reflection are still linear at
// this point. The three channels receive the same scale factor.
function shoulder(peak){
 const over=Math.max(0,peak-.5)
 return 1-(over-over/Math.sqrt(1+4*over*over))/Math.max(.5,peak)
}
let last=-1
for(let i=0;i<=65536;i++){
 const v=i/4096,s=shoulder(v)
 assert(Number.isFinite(s)&&s>0&&s<=1)
 if(v<=.5)assert.equal(s,1)
 const mapped=v*s
 assert(mapped>last&&mapped<1)
 last=mapped
}
assert(last>.999)
const s=new T.Scene(),vm=new T.Scene(),cfg={brightness:75}
const world=new T.MeshStandardMaterial(),unlit=new T.MeshBasicMaterial()
const early=new T.Mesh(new T.BoxGeometry(),[world,unlit])
s.add(early)
const pipeline=new Daylight({s,vm,cfg,soft:false})
let compiles=0
const late=new T.MeshStandardMaterial()
const prior={value:2}
late.customProgramCacheKey=()=>'finish-band-1'
late.onBeforeCompile=shader=>{
 compiles++
 shader.uniforms.finishPhase=prior
}
const gun=new T.Group(),part=new T.Mesh(early.geometry,[late,world])
gun.add(part)
vm.add(gun)
vm.remove(gun)
s.add(gun)
s.remove(gun)
vm.add(gun)
const glass=late.clone(),fitting=new T.Group()
fitting.add(new T.Mesh(early.geometry,glass))
gun.add(fitting)
pipeline.include(fitting)
pipeline.include(gun)
const compile=material=>{
 const shader={fragmentShader:T.ShaderLib.standard.fragmentShader,uniforms:{}}
 material.onBeforeCompile(shader,null)
 assert.equal(shader.uniforms.portLight,pipeline.strength)
 const code=shader.fragmentShader
 assert.equal(code.match(/uniform float portLight/g).length,1)
 const color=code.indexOf('#include <colorspace_fragment>')
 assert(color>0&&color<code.indexOf('vec3 harborRGB'))
 if(material.isMeshStandardMaterial){
  const curve=code.indexOf('float harborPeak')
  assert(curve>=0&&curve<color)
  assert(code.includes('inversesqrt(1.+4.*over*over)'))
 }else assert(!code.includes('harborPeak'))
 return shader
}
const source=compile(late)
assert.equal(compiles,1)
assert.equal(source.uniforms.finishPhase,prior)
assert.match(late.customProgramCacheKey(),/^finish-band-1-daylight-\d+$/)
compile(glass)
compile(world)
compile(unlit)
const device={cfg,soft:true,gl:{}}
const raster=new Daylight(device)
for(let v=0;v<=100;v++){
 cfg.brightness=v
 pipeline.update()
 raster.update()
 assert.equal(source.uniforms.portLight.value,v/defaultBrightness)
 let last=-1
 for(let x=0;x<=255;x++){
  const d=daylight(x/255,v/defaultBrightness)
  assert(d>=0&&d>last&&d<=1)
  last=d
  if(!v)assert.equal(d,x/255)
  else assert.equal(device.gl.lightTable[x],Math.round(d*255))
 }
 if(v){
  const buf=Uint32Array.of(0xff000000,0xffffffff,0x77484848)
  lightFrame(buf,device.gl.lightTable)
  assert.equal(buf[0],0xff000000)
  assert.equal(buf[1],0xffffffff)
  assert.equal(buf[2]>>>24,0x77)
  assert.equal(buf[2]&255,(buf[2]>>>16)&255)
 }
}
console.log('Late rigs, fittings, material sharing, uniform identity, linear highlight rolloff and all 101 brightness positions passed.')
