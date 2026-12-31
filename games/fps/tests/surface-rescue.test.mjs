import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolveObjectURL} from 'node:buffer'
import {createCanvas} from '@napi-rs/canvas'
import {texImage} from '../dist/geo.js?v=2.22.51'
import {prepare,refineField} from '../dist/preparation.js?v=2.22.51'

const saved={fetch,Image:globalThis.Image,document:globalThis.document,setTimeout,warn:console.warn}
const pack='field-surfaces.bin'
const bytes=file=>readFileSync(new URL('../dist/art/'+file,import.meta.url))
const seen=[],warnings=[]
const count=file=>seen.filter(name=>name===file).length
let unavailable=new Set(),intercept
try{
 globalThis.fetch=async(url,{signal})=>{
  const file=url.split('?')[0].slice(4)
  seen.push(file)
  const response=await intercept?.(file,signal)
  if(response)return response
  if(unavailable.has(file))return new Response(null,{status:502})
  return new Response(bytes(file))
 }
 globalThis.Image=class{
  async decode(){
   this.bytes=resolveObjectURL(this.src).size
   if(this.bytes<100)throw Error('Invalid image')
  }
 }
 globalThis.document={createElement:tag=>{assert.equal(tag,'canvas');return createCanvas(1,1)}}
 console.warn=msg=>warnings.push(msg)

 // A failed landscape, a failed fabric and malformed metal arrive in two
 // concurrent groups. A joining compact match shares the one backup.
 const held=Promise.withResolvers(),started=Promise.withResolvers()
 unavailable=new Set(['ground.webp','ripstop.webp'])
 intercept=async file=>{
  if(file==='patina.webp')return new Response('corrupt')
  if(file===pack){started.resolve();await held.promise}
 }
 const first=prepare('play')
 await started.promise
 const join=prepare('field')
 held.resolve()
 const art=await first
 assert.equal(await join,art)
 assert.equal(count(pack),1)
 assert.equal(count('field-mips.bin'),0)
 const keys=['ground','ripstop','patina']
 const textures=keys.map(k=>texImage(art[k]))
 const original=art.pier
 assert.equal(original.bytes,bytes('pier.webp').length)
 for(const k of keys)assert(art[k].bytes>100&&art[k].bytes<bytes(k+'.webp').length)
 intercept=null;unavailable.clear();seen.length=0
 // A click after the lobby warmed the assets must not wait for a retry.
 assert.equal(await prepare('play'),art)
 assert.deepEqual(seen,[])
 const upgrade=refineField(14)
 assert.equal(refineField(0),upgrade)
 await upgrade
 assert.deepEqual(seen.sort(),keys.map(k=>k+'.webp').sort())
 for(const [i,key] of keys.entries()){
  assert.equal(art[key].bytes,bytes(key+'.webp').length)
  assert.equal(textures[i].image,art[key])
  textures[i].dispose()
 }
 assert.equal(art.pier,original)
 seen.length=0
 await prepare('play')
 await refineField(14)
 assert.deepEqual(seen,[])

 // The rack must not refine the unrelated landscape or other weapon
 // textures just because a shared archive contains them.
 const rack=await import('../dist/preparation.js?v=2.22.51#rack-recovery')
 unavailable=new Set(['hide.webp','alloy.webp','ak47-base.jpg'])
 const slot=await rack.prepare('rack',[0],undefined,{deferPortrait:true})
 assert.equal(count(pack),1)
 const floor=slot.ground
 seen.length=0;unavailable.clear()
 const redraw=[]
 await rack.refinePreview(0,()=>false,()=>assert.fail('closed'),false)
 assert.deepEqual(seen,[])
 await rack.refinePreview(0,()=>true,update=>redraw.push(update),false)
 assert.deepEqual(seen.sort(),['ak47-base.jpg','alloy.webp','hide.webp'])
 assert.deepEqual(redraw,[false])
 assert.equal(slot.ground,floor)
 assert.equal(slot.hide.bytes,bytes('hide.webp').length)

 // No recursion if the primary starter and its originals both fail.
 const both=await import('../dist/preparation.js?v=2.22.51#both-unavailable')
 seen.length=0
 unavailable=new Set(['ground.webp'])
 intercept=file=>file===pack?new Response(null,{status:404}):null
 const low=await both.prepare('field')
 assert.equal(count(pack),1)
 assert.equal(low.ground.width,32)
 let applied
 both.onFullSize(low.ground,img=>applied=img)
 intercept=null
 const recovered=await both.prepare('field')
 assert.equal(recovered,low)
 assert.equal(count(pack),2)
 assert(low.ground instanceof Image)
 assert(!applied)
 unavailable.clear();seen.length=0
 await both.refineField(5)
 assert.equal(applied,low.ground)
 assert.equal(applied.bytes,bytes('ground.webp').length)
 assert.deepEqual(seen,['ground.webp'])

 // A timed-out backup cannot stall a match or poison its next launch.
 // Only advance the optional deadline, not the required assets' timers.
 const delay=await import('../dist/preparation.js?v=2.22.51#stalled-backup')
 seen.length=0;warnings.length=0
 let aborted=false
 globalThis.setTimeout=(fn,ms,...args)=>saved.setTimeout(fn,ms===2500?15:ms,...args)
 unavailable=new Set(['ground.webp','ripstop.webp'])
 intercept=(file,signal)=>file===pack?new Promise((_,reject)=>{
  signal.addEventListener('abort',()=>{aborted=true;reject(signal.reason)},{once:true})
 }):null
 const missing=await delay.prepare('play')
 assert(aborted)
 assert.equal(count(pack),1)
 assert.equal(warnings.filter(w=>w==='No field texture backup').length,1)
 assert.equal(missing.ground.width,32)
 assert.equal(missing.ripstop.width,32)
 const arrivals=[]
 delay.onFullSize(missing.ground,img=>arrivals.push(img))
 delay.onFullSize(missing.ripstop,()=>assert.fail('retired'))()
 unavailable.clear();seen.length=0;intercept=null
 await delay.refineField(7)
 assert.deepEqual(seen.sort(),['ground.webp','ripstop.webp'])
 assert.deepEqual(arrivals,[missing.ground])
 assert.equal(missing.ground.bytes,bytes('ground.webp').length)

 // If the catalog was already loading its own starter, the deadline
 // applies only to the borrower. Releasing it must satisfy the catalog
 // and preserve a subscription made before the complete image arrived.
 const shared=await import('../dist/preparation.js?v=2.22.51#catalog-pending')
 const latched=Promise.withResolvers(),ready=Promise.withResolvers()
 unavailable=new Set(['ground.webp'])
 seen.length=0
 let requiredSignal
 intercept=async(file,signal)=>{
  if(file===pack){requiredSignal=signal;ready.resolve();await latched.promise}
 }
 const catalog=shared.prepare('catalog',[],undefined,{compactPreview:true})
 await ready.promise
 const playing=await shared.prepare('play')
 assert.equal(playing.ground.width,32)
 assert(!requiredSignal.aborted)
 let bound
 shared.onFullSize(playing.ground,img=>bound=img)
 latched.resolve()
 assert.equal(await catalog,playing)
 assert(!requiredSignal.aborted)
 assert.equal(count(pack),1)
 assert(playing.ground instanceof Image)
 unavailable.clear()
 await shared.refineField(14)
 assert.equal(count('ground.webp'),2)
 assert.equal(bound,playing.ground)
 assert.equal(bound.bytes,bytes('ground.webp').length)
}finally{
 globalThis.fetch=saved.fetch
 globalThis.setTimeout=saved.setTimeout
 console.warn=saved.warn
 for(const key of ['Image','document']){
  if(saved[key]===undefined)delete globalThis[key]
  else globalThis[key]=saved[key]
 }
}
console.log('Full-size map recovery, shared backup, rack isolation, timeout and live material bindings passed.')
