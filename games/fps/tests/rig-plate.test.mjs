// Use two transitions and interrupt the first with a resize. Only the
// blend program and its six-index quad are shared. No full-screen
// texture survives a change and no old framebuffer is ever sampled.
import assert from 'node:assert/strict'
import * as T from '../dist/vendor/three.core.js'
import {advanceRig,drawRig,primeRig,resolveRig,startRig} from '../dist/rig-detail.js'

const shots=[]
function exercise(quality,parallel,soft=false){
 const vm=new T.Scene(),lens=new T.PerspectiveCamera(),guns=new Map()
 const previous=new T.Group(),gun=new T.Group()
 previous.userData={id:5,level:1};gun.userData={id:5,level:2}
 guns.set(51,previous);guns.set(52,gun)
 vm.add(previous,gun);previous.visible=false
 const frames=new Map(),compiles=[],planes=new Set(),copied=[]
 let disposals=0,passes=0,sequence=0
 const gl={
  domElement:{width:761,height:421},info:{render:{calls:1,triangles:2}},shadowMap:{},
  extensions:{has:k=>parallel&&k==='KHR_parallel_shader_compile'},
  compile(o,c){
   assert.equal(c,lens)
   assert(!o.parent&&!o.frustumCulled)
   assert.equal(o.material.uniforms.photo.value,null)
   assert.equal(o.material.toneMapped,false)
   compiles.push(o)
  },
  clearDepth(){},
  copyFramebufferToTexture(t){
   if(!frames.has(t)){
    assert.equal(t.format,T.RGBFormat)
    assert.equal(t.internalFormat,'RGB8')
    assert.equal(t.unpackAlignment,1)
    t.addEventListener('dispose',()=>{assert.notEqual(v.rigPlate.material.uniforms.photo.value,t);disposals++})
   }
   frames.set(t,sequence)
  },
  render(o,c){
   assert.equal(c,lens)
   if(o===vm){assert.notEqual(previous.visible,gun.visible);return}
   planes.add(o)
   const {photo,weight}=o.material.uniforms
   const t=photo.value
   assert.equal(frames.get(t),sequence)
   assert.equal(t.image.width,gl.domElement.width)
   assert.equal(t.image.height,gl.domElement.height)
   assert(weight.value>0&&weight.value<=1)
   copied.push(t)
   passes++
  }
 }
 const v={gl,vm,lens,guns,cfg:{quality},soft,quality,drawCount:0,triangles:0}
 for(let i=0;i<3;i++)primeRig(v)
 assert.equal(compiles.length,Number(!soft&&quality!==0&&parallel))
 let lookups=0,ready=false
 gl.properties={get(m){
  assert.equal(m,compiles[0].material)
  return {currentProgram:{isReady:()=>ready,getUniforms(){lookups++}}}
 }}
 resolveRig(v);assert.equal(lookups,0)
 ready=true;resolveRig(v)
 assert.equal(lookups,compiles.length)
 if(soft||!quality){assert.equal(v.rigPlate,undefined);return}
 for(let i=0;i<2;i++){
  startRig(v,previous,gun,{})
  for(let j=0;j<15;j++){
   if(!i&&j===4){gl.domElement.width=2382;gl.domElement.height=1382}
   if(!advanceRig(v,gun,1/60))break
   sequence++
   drawRig(v)
  }
  assert.equal(v.change,null)
  assert.equal(v.rigPlate.material.uniforms.photo.value,null)
  assert.equal(gun.parent,vm)
  assert(!previous.visible&&gun.visible)
  assert.equal(disposals,(i+2)*2)
  assert.equal(frames.size,disposals)
 }
 assert.equal(planes.size,1)
 assert(planes.has(v.rigPlate))
 if(parallel)assert(planes.has(compiles[0]))
 assert.equal(passes,56)
 assert.equal(new Set(copied).size,6)
 shots.push([compiles.length,planes.size,passes,disposals])
}
exercise(2,true)
exercise(1,false)
exercise(0,true)
exercise(2,true,true)
console.log({shots})
