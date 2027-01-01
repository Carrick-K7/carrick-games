import assert from 'node:assert/strict'
import {Texture} from '../dist/vendor/three.module.js'
import {uploadSurface} from '../dist/geo.js?v=2.22.61'

// The HTML image belongs to the CPU renderer as well. Never close,
// flip or replace it in the shared cache for a short-lived GL upload.
const native=globalThis.createImageBitmap
const small={width:320,height:320},full={width:2048,height:2048}
const encoded=new Blob(['yard'])
const cap=4096
let created=0,closed=0
function decoded(w=2048){
 created++
 let done=false
 return {width:w,height:2048,close(){assert(!done);done=true;closed++}}
}
function factory(src,options){
 assert.equal(src,encoded)
 assert.equal(options.imageOrientation,'flipY')
 assert.equal(options.premultiplyAlpha,'none')
 return decoded()
}
function texture(){
 const tex=new Texture(small)
 tex.needsUpdate=true
 return tex
}
async function fallback(impl,limit=cap,blob=encoded){
 const tex=texture()
 globalThis.createImageBitmap=impl
 await uploadSurface(tex,full,blob,limit)
 assert.equal(tex.image,full)
 assert.equal(tex.version,2)
 assert.equal(tex.onUpdate,null)
 assert.equal(closed,created)
}
try{
 for(const early of [false,true]){
  globalThis.createImageBitmap=factory
  const tex=texture()
  let released=0
  tex.addEventListener('dispose',()=>released++)
  await uploadSurface(tex,full,encoded,cap)
  assert.equal(released,1)
  assert.notEqual(tex.image,small)
  assert.notEqual(tex.image,full)
  assert.equal(tex.image.width,2048)
  assert.equal(tex.version,2)
  if(early)tex.dispose()
  else tex.onUpdate(tex)
  assert.equal(tex.image,full)
  assert.equal(tex.version,2)
  assert.equal(tex.onUpdate,null)
  tex.dispose()
  assert.equal(closed,created)
 }
 await fallback(undefined)
 await fallback(async()=>{throw Error('omitted format')})
 await fallback(()=>decoded()) // Unsupported option, browser silently ignores orientation.
 await fallback((src,opts)=>{assert.equal(opts.imageOrientation,'flipY');return decoded(256)})
 let calls=0
 const unused=()=>{calls++}
 await fallback(unused,0)
 await fallback(unused,1024)
 await fallback(unused,cap,null)
 assert.equal(calls,0)
 // An already installed callback or a nonstandard UV orientation must
 // survive the upgrade. Neither case accepts an oriented bitmap.
 for(const flip of [false,true]){
  const tex=texture(),originalHook=flip?()=>{}:null
  tex.flipY=flip
  tex.onUpdate=originalHook
  globalThis.createImageBitmap=unused
  await uploadSurface(tex,full,encoded,cap)
  assert.equal(tex.image,full)
  assert.equal(tex.onUpdate,originalHook)
  assert.equal(calls,0)
 }
 // A match can pause after decode but before the first upload.
 {
  const tex=texture(),schedule=globalThis.setTimeout,cancel=globalThis.clearTimeout
  globalThis.createImageBitmap=factory
  let timeout,cleared=false
  try{
   globalThis.setTimeout=(cb,ms)=>{assert(ms>0);timeout=cb;return 7}
   globalThis.clearTimeout=id=>{assert.equal(id,7);cleared=true}
   await uploadSurface(tex,full,encoded,cap)
   assert.notEqual(tex.image,full)
   timeout()
  }finally{
   globalThis.setTimeout=schedule
   globalThis.clearTimeout=cancel
  }
  assert(cleared)
  assert.equal(tex.onUpdate,null)
  assert.equal(tex.image,full)
  assert.equal(tex.version,2)
  tex.dispose()
  assert.equal(closed,created)
 }
 for(const destroy of [false,true]){
  const tex=texture(),gate=Promise.withResolvers()
  globalThis.createImageBitmap=async(src,options)=>{await gate.promise;return factory(src,options)}
  const pending=uploadSurface(tex,full,encoded,cap)
  assert.equal(tex.image,small)
  if(destroy)tex.dispose()
  else{tex.image=encoded;tex.needsUpdate=true}
  gate.resolve()
  await pending
  assert.equal(tex.image,destroy?small:encoded)
  assert.equal(tex.onUpdate,null)
  assert.equal(closed,created)
 }
}finally{
 if(native===undefined)delete globalThis.createImageBitmap
 else globalThis.createImageBitmap=native
}
console.log(created,'staging images released. Orientation, upload, disposal, supersession and fallbacks passed.')
