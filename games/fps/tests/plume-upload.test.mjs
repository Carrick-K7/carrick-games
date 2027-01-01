// A live smoke volume must keep its embedded atlas through a delayed
// decode. Only the compressed response can be shared between displays.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createCanvas} from '@napi-rs/canvas'
import * as T from '../dist/vendor/three.core.js'
import {sheets,vapor} from '../dist/volume.js?v=2.22.60'
import {plumeSheet,plumeSource} from '../dist/preparation.js?v=2.22.60'

const original={fetch,Image:globalThis.Image,document:globalThis.document,createImageBitmap:globalThis.createImageBitmap}
const raw=await readFile(new URL('../dist/art/plumes.webp',import.meta.url))
let loads=0,copies=0,retired=0
function bank(){
 const b=sheets(),scene=new T.Group()
 for(let i=0;i<5;i++)vapor(scene,b)
 assert.equal(b.materials.length,5)
 return b
}
function check(group,img,blend){
 const map=group.materials[0].map
 assert.equal(group.blend.value,blend)
 assert(group.materials.every(m=>m.map===map&&m.transparent&&!m.depthWrite))
 assert.equal(map.colorSpace,T.SRGBColorSpace)
 assert.equal(map.image,img)
 return map
}
function bitmap(){
 copies++
 let live=true
 return {width:2048,height:2048,close(){assert(live);live=false;retired++}}
}
try{
 globalThis.document={createElement:()=>createCanvas(1,1)}
 globalThis.Image=class {
  width=2048
  height=2048
  async decode(){assert.match(this.src,/^blob:/)}
 }
 globalThis.fetch=async (url,{priority})=>{
  assert.match(String(url),/\/plumes\.webp\?v=/)
  assert.equal(priority,'low')
  loads++
  return new Response(raw,{headers:{'Content-Type':'image/webp'}})
 }
 const [image,again]=await Promise.all([plumeSheet(),plumeSheet()])
 assert(image instanceof Image)
 assert.equal(image,again)
 const file=plumeSource(image)
 assert(file instanceof Blob)
 assert.deepEqual(Buffer.from(await file.arrayBuffer()),raw)
 assert.equal(plumeSource(new Image()),undefined)
 const wait=Promise.withResolvers()
 let calls=0
 globalThis.createImageBitmap=(src,options)=>{
  calls++
  assert.equal(src,file)
  assert.equal(options.imageOrientation,'flipY')
  assert.equal(options.premultiplyAlpha,'none')
  return wait.promise
 }
 for(const cap of [0,1024]){
  const b=bank()
  await b.refine(image,cap)
  check(b,image,0)
 }
 assert.equal(calls,0)
 const a=bank(),pending=a.refine(image,4096)
 await a.refine(image,4096)
 assert.equal(calls,1)
 for(let i=0;i<18;i++){
  a.warm(.016)
  check(a,a.low.value.image,1)
 }
 const first=bitmap()
 wait.resolve(first)
 await pending
 const texture=check(a,first,0)
 assert.notEqual(texture,a.low.value)
 assert.equal(retired,0)
 texture.onUpdate(texture)
 check(a,image,0)
 assert.equal(texture.onUpdate,null)
 assert.equal(retired,1)
 for(let i=0;i<24;i++)a.warm(.02)
 check(a,image,1)
 await a.refine(image,4096)
 assert.equal(calls,1)
 globalThis.createImageBitmap=(src,options)=>{
  assert.equal(src,file)
  assert.equal(options.imageOrientation,'flipY')
  assert.equal(options.premultiplyAlpha,'none')
  return bitmap()
 }
 const other=bank()
 await other.refine(await plumeSheet(),8192)
 const next=other.materials[0].map
 assert.notEqual(next,texture)
 assert.notEqual(next.image,first)
 next.dispose()
 check(other,image,0)
 assert.equal(next.onUpdate,null)
 assert.equal(copies,2)
 assert.equal(retired,copies)
 // A browser can understand flipY but ignore the alpha option.
 const ignored=bank()
 globalThis.createImageBitmap=(src,options)=>{
  assert.equal(options.imageOrientation,'flipY')
  return bitmap()
 }
 await ignored.refine(image,4096)
 check(ignored,image,0)
 assert.equal(copies,3)
 assert.equal(retired,copies)
 const retry=bank()
 globalThis.createImageBitmap=async()=>{throw Error('no decoder')}
 await retry.refine(image,4096)
 check(retry,image,0)
 assert.equal(loads,1)
 assert.equal((await plumeSheet()),image)
 console.log('One smoke transfer. Whole-volume swap, mip hold, fallbacks, upload and disposal passed.')
}finally{
 for(const [name,value] of Object.entries(original)){
  if(value===undefined)delete globalThis[name]
  else globalThis[name]=value
 }
}
