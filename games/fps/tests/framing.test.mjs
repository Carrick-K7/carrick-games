import {collect} from '../dist/collection.js?v=2.22.49'
import {sockets,variantsFor} from '../dist/attachments.js?v=2.22.49'
import {loadArt} from '../tools/framebench.cjs'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {survey,region} from '../tools/studio-frames.mjs'
import {partPhoto,bearing,framing,photograph} from '../dist/framing.js?v=2.22.49'
import * as T from '../dist/vendor/three.core.js'

const aspectRatios=[390/844,16/10,16/9,21/9,2.8]
const cameras=new Map(),slots=new Set(),items=new Set()
const point=new T.Vector3(),projection=new T.Matrix4(),camera=new T.PerspectiveCamera(19,1,.015,60)
let crops=0,peak=0,nearest=Infinity
function check(id,bit,editing,box){
 assert(!box.isEmpty(),id+' empty socket '+bit)
 for(const aspect of aspectRatios){
  const key=[id,bit,editing,aspect].join('/')
  const portrait=aspect===2.8&&editing
  camera.aspect=aspect;camera.updateProjectionMatrix()
  const f=framing(id,bit,editing,aspect,portrait)
  photograph(camera,f,...bearing(id,bit,editing))
  camera.updateMatrixWorld()
  projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  if(cameras.has(key))assert(projection.equals(cameras.get(key)),key+' camera moved with trial')
  else cameras.set(key,projection.clone())
  for(let i=0;i<8;i++){
   point.set((i&1?box.min:box.max).x,(i&2?box.min:box.max).y,(i&4?box.min:box.max).z)
   nearest=Math.min(nearest,-point.applyMatrix4(camera.matrixWorldInverse).z)
   point.applyMatrix4(camera.projectionMatrix)
   const edge=Math.max(Math.abs(point.x),Math.abs(point.y))
   assert(edge<.92&&Math.abs(point.z)<1,[key,edge].join(' '))
   peak=Math.max(peak,edge)
  }
  crops++
 }
}
const {source,count,poses}=await survey(({id,gun,bit,part})=>{
 if(!bit){
  items.add(id);check(id,0,false,region(gun))
 }else{
  slots.add(id+'/'+bit)
  check(id,bit,true,region(part))
 }
 check(id,0,true,region(gun))
})
assert.equal(readFileSync(new URL('../dist/studio-bounds.js',import.meta.url),'utf8'),source)
assert.equal(items.size,19)
assert.equal(slots.size,count)
assert.equal(slots.size,100)
assert(nearest>.021,'Clipped by software near plane')
console.log({count,poses,crops,peak,nearest})

// Thirty-three choices, plus the AK-specific curved extended magazine.
const photos=new Set(),bits=new Set()
for(const [id,list] of Object.entries(sockets))for(const {bit} of list){
 for(const {key} of variantsFor(+id,bit)){
  if(!key||key==='factory'||key==='iron')continue
  photos.add(+id===0&&key==='extended'?'curve':key)
  bits.add(key)
 }
}
assert.equal(bits.size,33)
assert.equal(photos.size,34)
const {meshes:assets}=await loadArt()
const m={assets}
for(const name of photos)for(const level of [1,2]){
 const key='addon_'+name+'_'+level
 assert(assets[key],key)
 for(const {material} of assets[key])m[material]??=new T.MeshStandardMaterial({name:material})
 const model=collect(m,key,true)
 model.updateMatrixWorld(true)
 const box=region(model),lens=new T.PerspectiveCamera(20,2,.01,8)
 partPhoto(lens,box.getCenter(new T.Vector3()),box.getSize(new T.Vector3()))
 lens.updateMatrixWorld()
 for(let i=0;i<8;i++){
  point.set((i&1?box.min:box.max).x,(i&2?box.min:box.max).y,(i&4?box.min:box.max).z).project(lens)
  assert(Math.max(Math.abs(point.x),Math.abs(point.y))<.88&&Math.abs(point.z)<1,key)
 }
}
console.log(bits.size,'options',photos.size*2,'thumbnails')
