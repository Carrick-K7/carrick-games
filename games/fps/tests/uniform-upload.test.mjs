import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolveObjectURL} from 'node:buffer'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {SRGBColorSpace} from '../dist/vendor/three.core.js'
import {dress} from '../dist/collection.js?v=2.22.65'
import {prepare,refineField} from '../dist/preparation.js?v=2.22.65'

// Both previews have the master's dimensions. Use actual images and the
// production subscriber. Simulate GL's first-use and upload callbacks only.
const original={fetch,Image:globalThis.Image,document:globalThis.document,createImageBitmap:globalThis.createImageBitmap}
const bytes=name=>readFileSync(new URL('../dist/art/'+name,import.meta.url))
const master=bytes('operator.webp'),requests=[],copies=[]
const started=Promise.withResolvers(),resume=Promise.withResolvers()
try{
 globalThis.document={createElement:()=>createCanvas(1,1)}
 globalThis.fetch=async(url,options)=>{
  const name=url.split('?')[0].slice(4)
  requests.push([name,options.priority])
  const type=name.endsWith('.bin')?'application/octet-stream':name.endsWith('.jpg')?'image/jpeg':'image/webp'
  return new Response(bytes(name),{headers:{'Content-Type':type}})
 }
 globalThis.Image=class{
  async decode(){
   this.blob=resolveObjectURL(this.src)
   const image=await loadImage(Buffer.from(await this.blob.arrayBuffer()))
   this.width=image.width;this.height=image.height
  }
 }
 globalThis.createImageBitmap=async(blob,{imageOrientation,premultiplyAlpha})=>{
  const image=await loadImage(Buffer.from(await blob.arrayBuffer()))
  const copy={blob,imageOrientation,premultiplyAlpha,width:image.width,height:image.height,closed:0,close(){this.closed++}}
  copies.push(copy)
  started.resolve()
  await resume.promise
  return copy
 }
 const art=await prepare('field',[],undefined,{opening:true})
 const initial=art.operator
 assert.deepEqual([initial.width,initial.height],[1672,941])
 assert(initial.blob.size<master.length)
 // Keep other material uploads out of this fixture.
 const sheet=limit=>dress({},{operator:art.operator,meshes:{}},limit).uniform.map
 const active=sheet(4096),unseen=sheet(4096),small=sheet(1024),removed=sheet(4096),raster=sheet(0)
 assert.equal(raster.onUpdate,null)
 for(const map of [active,small,removed])map.onUpdate(map)
 removed.dispose()
 let retired=0
 const version=active.version
 active.addEventListener('dispose',()=>retired++)
 const queue=refineField(14)
 assert(await Promise.race([started.promise.then(()=>true),queue.then(()=>false)]),'No uniform staging')
 const full=art.operator
 assert.notEqual(full,initial)
 assert.deepEqual([full.width,full.height],[initial.width,initial.height])
 assert.equal(active.image,initial)
 assert.equal(active.version,version)
 assert.equal(retired,0)
 assert.equal(requests.at(-1)[0],'operator.webp')
 resume.resolve()
 await queue
 assert.equal(copies.length,1)
 const [copy]=copies
 assert.equal(copy.blob.type,'image/webp')
 assert.deepEqual(Buffer.from(await full.blob.arrayBuffer()),master)
 assert.deepEqual(Buffer.from(await copy.blob.arrayBuffer()),master)
 assert.equal(copy.imageOrientation,'flipY')
 assert.equal(copy.premultiplyAlpha,'none')
 assert.equal(copy.closed,0)
 assert.equal(active.image,copy)
 assert.equal(active.colorSpace,SRGBColorSpace)
 assert.equal(active.version,version+1)
 assert.equal(retired,1)
 assert.equal(removed.image,initial)
 for(const map of [unseen,small,raster]){
  assert.equal(map.image,full)
  assert.equal(map.onUpdate,null)
 }
 active.onUpdate(active)
 assert.equal(active.image,full)
 assert.equal(active.version,version+1)
 assert.equal(active.onUpdate,null)
 assert.equal(copy.closed,1)
 active.dispose()
 await refineField(14)
 const again=sheet(4096)
 assert.equal(again.image,full)
 assert.equal(again.onUpdate,null)
 assert.equal(copy.closed,1)
 assert.equal(copies.length,1)
 assert.deepEqual(requests.filter(([name])=>name==='operator.webp'),[['operator.webp','low']])
 console.log('Uniform: visible GL upload, unseen, small limit, disposal, Raster and direct reuse passed.')
}finally{
 resume.resolve()
 for(const [key,value] of Object.entries(original)){
  if(value===undefined)delete globalThis[key]
  else globalThis[key]=value
 }
}
