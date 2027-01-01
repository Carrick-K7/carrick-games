import assert from 'node:assert/strict'
import {resolveObjectURL} from 'node:buffer'
import {readFileSync} from 'node:fs'
import {MeshStandardMaterial,NoColorSpace,SRGBColorSpace} from '../dist/vendor/three.core.js'
import {prepare,refineField,finishQueue,propDetail,propAtlas} from '../dist/preparation.js?v=2.22.65'
import {texImage} from '../dist/geo.js?v=2.22.65'
import {stageProp,primeFinishes,finishProp} from '../dist/collection.js?v=2.22.65'

// Exercise the same compressed replies, preview bindings and held-rig gate
// as a live match. Only the actual GPU upload and decoding are simulated.
const original={fetch,Image:globalThis.Image,createImageBitmap:globalThis.createImageBitmap}
const input=file=>readFileSync(new URL('../dist/art/'+file,import.meta.url))
const requests=[],bitmaps=[],calls=[],warnings=[]
const warn=console.warn
const renderer={capabilities:{maxTextureSize:4096},initTexture(tex){
 calls.push(tex)
 if(calls.length===2)throw Error('interrupted pre-upload')
 tex.onUpdate(tex)
}}
const shown=id=>propAtlas(id)+'-base'
const capture=(img,limit=4096)=>texImage(img,undefined,limit,true)
const upload=tex=>tex.onUpdate?.(tex)
const made=()=>bitmaps.filter(x=>!x.closed)
try{
 globalThis.fetch=async(url,options)=>{
  const name=url.split('?')[0].slice(4)
  requests.push(name)
  if(name.endsWith('.jpg'))assert.equal(options.priority,'low')
  const type=name.endsWith('.jpg')?'image/jpeg':name.endsWith('.bin')?'application/octet-stream':'image/webp'
  return new Response(input(name),{headers:{'Content-Type':type}})
 }
 globalThis.Image=class{
  async decode(){
   const blob=resolveObjectURL(this.src)
   this.bytes=blob.size
   this.width=this.height=blob.type==='image/jpeg'?2048:128
  }
 }
 let inflight=0,peak=0
 globalThis.createImageBitmap=async(blob,options)=>{
  const bitmap={bytes:blob.size,width:2048,height:2048,flip:options.imageOrientation,
   closed:0,close(){this.closed++}}
  bitmaps.push(bitmap)
  peak=Math.max(peak,++inflight)
  await new Promise(done=>setImmediate(done))
  inflight--
  return bitmap
 }
 const art=await prepare('field')
 const preview=art[shown(0)]
 const active=capture(preview),unseen=capture(preview),small=capture(preview,1024)
 const removed=capture(preview),other=capture(art[shown(5)])
 const raster=texImage(preview)
 upload(active);upload(removed);removed.dispose();upload(small)
 await refineField(0)
 assert.equal(bitmaps.length,1)
 const master=art[shown(0)]
 assert.equal(active.image,bitmaps[0])
 assert.equal(active.colorSpace,SRGBColorSpace)
 assert.equal(active.image.bytes,master.bytes)
 assert.equal(removed.image,preview)
 assert.equal(other.image,art[shown(5)])
 for(const tex of [unseen,small,raster])assert.equal(tex.image,master)
 upload(active)
 assert.equal(active.onUpdate,null)
 assert.equal(active.image,master)
 assert.equal(made().length,0)
 const m={}
 for(const id of [0,5]){
  const mat=m[id]=new MeshStandardMaterial({metalness:.74,roughness:.46})
  mat.userData.atlas=propAtlas(id)
 }
 primeFinishes(m)
 const neutral=m[0].normalMap
 assert.equal(m[5].normalMap,neutral)
 const work=[]
 const tick=finishQueue((maps,tag)=>finishProp(m,maps,tag,true),id=>{
  const request=propDetail(id).then(a=>stageProp(a,propAtlas(id),renderer))
  work.push(request)
  return request
 })
 console.warn=(...args)=>warnings.push(args)
 for(const [index,id] of [0,5].entries()){
  const tag=propAtlas(id),mat=m[id],key=mat.customProgramCacheKey()
  tick(id,.016,false)
  const pair=await work[index]
  const normal=pair[tag+'-n'],packed=pair[tag+'-orm']
  assert.equal(made().length,2)
  for(const tex of [normal,packed]){
   assert.equal(tex.colorSpace,NoColorSpace)
   assert.equal(tex.image.flip,'flipY')
   assert.equal(tex.anisotropy,4)
  }
  for(let i=0;i<300;i++)tick(id,.016,true)
  tick(14,.016,false)
  assert.equal(calls.length,index)
  tick(id,.016,false)
  assert.equal(calls[index],packed)
  assert.equal(packed.image,art[tag+'-orm'])
  assert.equal(made().length,1)
  // Switch away after priming, then hold aim. Never expose a single
  // new channel, even if initTexture failed on the second rifle.
  tick(14,.016,false)
  tick(id,.016,true)
  assert.equal(mat.normalMap,neutral)
  assert.equal(mat.aoMap,neutral)
  tick(id,.016,false)
  assert.equal(mat.normalMap,normal)
  assert.equal(mat.aoMap,packed)
  assert.equal(mat.roughnessMap,mat.metalnessMap)
  assert.equal(mat.roughnessMap,packed)
  assert.equal(mat.normalScale.x,0)
  upload(normal)
  assert.equal(normal.image,art[tag+'-n'])
  for(let i=0;i<30;i++)tick(id,.016,false)
  assert.equal(mat.normalScale.x,.88)
  assert.equal(mat.aoMapIntensity,.5)
  assert.equal(mat.customProgramCacheKey(),key)
  assert.equal(calls.length,index+1)
  assert.equal(made().length,0)
 }
 assert.equal(work.length,2)
 assert.equal(bitmaps.length,5)
 assert(bitmaps.every(x=>x.closed===1))
 assert.equal(peak,1)
 assert.equal(warnings.length,1)
 assert.match(warnings[0][2].message,/interrupted pre-upload/)
 // Re-enter on a fresh renderer. The decoded masters are reusable even
 // when the staging source has already been consumed.
 const next=await stageProp(await propDetail(0),'ak47',renderer)
 assert.equal(next['ak47-n'].image,art['ak47-n'])
 assert.equal(next['ak47-orm'].image,art['ak47-orm'])
 assert.equal(bitmaps.length,5)
 assert.equal(requests.filter(x=>x.endsWith('.jpg')).length,6)
 assert.equal(new Set(requests).size,requests.length)
 assert.equal(await stageProp(null,'mosin',renderer),undefined)
 console.log('Used rifle colour only, two staggered pairs, interrupted upload and six cached originals verified.')
}finally{
 console.warn=warn
 for(const [key,value] of Object.entries(original)){
  if(value===undefined)delete globalThis[key]
  else globalThis[key]=value
 }
}
