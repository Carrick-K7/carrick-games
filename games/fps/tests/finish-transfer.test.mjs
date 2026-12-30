import assert from 'node:assert/strict'
import {resolveObjectURL} from 'node:buffer'
import {readFileSync} from 'node:fs'
import {loadImage} from '@napi-rs/canvas'
import * as T from '../dist/vendor/three.module.js'
import {primeFinishes,finishProp} from '../dist/collection.js?v=2.22.46'
import {finishQueue,propDetail} from '../dist/preparation.js?v=2.22.46'
import {Daylight} from '../dist/daylight.js?v=2.22.46'

const original={fetch:globalThis.fetch,Image:globalThis.Image,warn:console.warn}
try{
 const warnings=[],requests=[]
 console.warn=(...args)=>warnings.push(args)
 globalThis.fetch=async (url,init)=>{
  assert.equal(init.priority,'low')
  const path=url.split('?')[0]
  assert.match(path,/^art\/(ak47|mosin)-(n|orm)\.jpg$/)
  const missing=path.includes('ak47-orm')||path.includes('mosin-n')
  const interrupted=missing&&!requests.includes(path)
  requests.push(path)
  if(interrupted)return new Response(null,{status:503})
  const bytes=readFileSync(new URL('../dist/'+path,import.meta.url))
  return new Response(bytes,{headers:{'Content-Type':'image/jpeg'}})
 }
 globalThis.Image=class{
  async decode(){
   const data=await resolveObjectURL(this.src).arrayBuffer()
   const image=await loadImage(Buffer.from(data))
   assert.equal(image.width,2048);assert.equal(image.height,2048)
   Object.assign(this,{width:image.width,height:image.height})
  }
 }
 const m={},view={s:new T.Scene(),vm:new T.Scene(),cfg:{brightness:85}}
 for(const name of ['ak47','mosin'])for(const type of ['steel','wood']){
  const mat=m[name+type]=new T.MeshStandardMaterial({
   roughness:type==='steel'?.46:.41,metalness:type==='steel'?.74:.02,side:T.DoubleSide
  })
  mat.userData.atlas=name
  view.vm.add(new T.Mesh(new T.BoxGeometry(),mat))
 }
 m.misc=new T.MeshStandardMaterial()
 primeFinishes(m);primeFinishes(m)
 assert(!m.misc.normalMap)
 const light=new Daylight(view)
 const clocks=[],seen=[],applied=[]
 let now=0
 const advance=finishQueue((art,tag)=>{
  const mix=finishProp(m,art,tag,true)
  applied.push(tag)
  return t=>{mix(t);clocks.push(t)}
 },id=>{
  const task=propDetail(id)
  seen.push(task)
  return task
 },()=>now)
 const neutral=m.ak47steel.normalMap
 assert(neutral.isDataTexture)
 const keys=new Map(),values=new Map(),versions=new Map()
 for(const mat of Object.values(m)){
  if(mat===m.misc)continue
  const shader={fragmentShader:T.ShaderLib.standard.fragmentShader,uniforms:{}}
  mat.onBeforeCompile(shader)
  const {fieldFinish,portLight}=shader.uniforms
  assert.equal(portLight,light.strength)
  assert.deepEqual(fieldFinish.value.toArray(),[0,mat.roughness,mat.metalness])
  assert(shader.fragmentShader.includes('mix(fieldFinish.y,roughnessFactor'))
  assert(shader.fragmentShader.includes('mix(fieldFinish.z,metalnessFactor'))
  keys.set(mat,mat.customProgramCacheKey())
  values.set(mat,fieldFinish.value)
  versions.set(mat,mat.version)
  assert.equal(mat.normalMap,neutral)
  assert.equal(mat.normalScale.x,0)
  assert.equal(mat.aoMapIntensity,0)
 }
 assert.equal(new Set(keys.values()).size,1)
 for(const [id,tag] of [[0,'ak47'],[5,'mosin']]){
  const before=now,count=seen.length,ticks=clocks.length
  for(let i=0;i<120;i++)advance(id,1/60,false)
  assert.equal(seen.length,count+1)
  assert.equal(await seen.at(-1),null)
  const mat=m[tag+'steel'],wood=m[tag+'wood']
  now=before+11999;advance(id,1/60,false)
  assert.equal(mat.normalMap,neutral)
  now=before+20000;advance(14,1/60,false)
  assert.equal(seen.length,count+1)
  for(let i=0;i<90;i++)advance(id,1/60,true)
  const art=await seen.at(-1)
  assert(art)
  assert.equal(seen.length,count+2)
  advance(id,1/60,true)
  assert.equal(mat.normalMap,neutral)
  advance(id,1/60,false)
  assert.equal(mat.normalMap.image,art[tag+'-n'])
  assert.equal(mat.aoMap.image,art[tag+'-orm'])
  assert.equal(mat.aoMap,wood.roughnessMap)
  assert.equal(mat.normalMap,wood.normalMap)
  assert.equal(values.get(mat).x,0)
  assert.equal(mat.normalScale.x,0)
  advance(id,.8,false)
  assert(values.get(mat).x>0&&values.get(mat).x<.10)
  const paused=values.get(mat).x
  advance(14,1/60,false);advance(id,1/60,true)
  assert.equal(values.get(mat).x,paused)
  for(let i=0;i<100;i++)advance(id,1/60,false)
  const ramp=clocks.slice(ticks)
  assert(ramp.every((x,i)=>x<=1&&x>(ramp[i-1]??0))&&ramp.length>=17)
  for(const part of [mat,wood]){
   assert.equal(part.normalScale.x,.88)
   assert.equal(part.aoMapIntensity,.5)
   assert.equal(part.roughness,1);assert.equal(part.metalness,1)
   assert.equal(values.get(part).x,1)
   assert.equal(keys.get(part),part.customProgramCacheKey())
   assert.equal(versions.get(part),part.version)
  }
 }
 assert.equal(requests.length,6)
 assert.equal(warnings.length,2)
 assert.deepEqual(applied,['ak47','mosin'])
 let attempts=0
 const broken=finishQueue(()=>assert.fail('incomplete set installed'),async()=>{
  attempts++;throw Error('disconnected')
 },()=>now)
 for(let i=0;i<200;i++){
  now+=13000
  broken(5,1/60,false);await Promise.resolve()
 }
 assert.equal(attempts,2)
 console.log('Two interrupted channels recovered with six requests,',clocks.length,'fade steps and no shader variant changes.')
}finally{
 globalThis.fetch=original.fetch
 if(original.Image===undefined)delete globalThis.Image
 else globalThis.Image=original.Image
 console.warn=original.warn
}
