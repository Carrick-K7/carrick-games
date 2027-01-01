import {media} from './resources.js?v=2.22.61'
import {galleryItems} from './world.js?v=2.22.61'
const cache=new Map(),decoded=new Set(),art={meshes:{}}
// Hints share the document's native module map with import(). An
// unavailable hint cannot reject a match. Actual imports decide readiness.
const queued=new Set()
export function queueModules(list){
 if(!globalThis.document?.head)return
 for(const file of list){
  if(queued.has(file))continue
  queued.add(file)
  const link=document.createElement('link')
  link.rel='modulepreload'
  link.href=new URL(file,import.meta.url).href
  document.head.append(link)
 }
}
// The first interrupted response can be a nested import (Three, skin,
// lighting, etc). Share pending work with the rack and all model packs.
// Older browsers retain failed module records for the document lifetime.
// Independent roots may use a fragment on retry. Fragments never reach
// the server. Shared modules (in particular Three and the decoder) always
// have a single identity, including in the gallery.
const modules=new Map(),recovering=new Map(),connections=new Set()
export function watchModules(callback){
 connections.add(callback)
 callback(Math.max(0,...recovering.values()))
 return ()=>connections.delete(callback)
}
function signalRetry(key,attempt){
 if(attempt)recovering.set(key,attempt)
 else if(!recovering.delete(key))return
 const max=Math.max(0,...recovering.values())
 for(const update of connections)update(max)
}
export function loadModule(key,load){
 if(modules.has(key))return modules.get(key)
 const request=async()=>{
  for(let n=0;;n++){
   try{return await load(n?'#reconnect-'+n:'')}
   catch(error){
    if(!(error instanceof TypeError)||!/(?:dynamically imported module|importing a module script|failed to load module script)|^(?:Load failed|NetworkError when attempting to fetch resource\.?|Failed to fetch)$/i.test(error.message))throw error
    if(n===2)throw Object.assign(new TypeError(error.message,{cause:error}),{transport:true})
    signalRetry(key,n+1)
    await new Promise(done=>setTimeout(done,500*(n+1)))
   }
  }
 }
 const job=request().finally(()=>signalRetry(key,0)).catch(error=>{modules.delete(key);throw error})
 modules.set(key,job)
 return job
}
const common=['ripstop','oxide','hide','alloy','sky','grain','patina']
const landscape=['airframe','pier','operator','recovery','ground','plate','graphite','cement']
// The lobby's module graph is our first real transfer sample. A nominal
// 4G / 10 Mbps connection can still stall on a burst of large models.
export function compactStart(milliseconds,link){
 const budget=link?.downlink>10?3200:600
 return milliseconds>=budget||!!link?.saveData||link?.downlink>0&&link.downlink<=5||
  ['slow-2g','2g','3g'].includes(link?.effectiveType)
}
// The smallest first draw is for sustained slow links. Data saver keeps the
// single compact download, without an extra pass at a higher resolution.
export function slowStart(ms,link){
 return !link?.saveData&&(ms>=3200||['3g','2g','slow-2g'].includes(link?.effectiveType)||
  ms>=1100&&link?.downlink>0&&link.downlink<=2)
}
const idleBudget=13000
// A large model can take longer than the idle timeout on a healthy connection.
// Keep a ceiling even when a connection only delivers a trickle.
export function once(key,fn,timeout=idleBudget,limit=10*60_000,onRetry){
 if(cache.has(key))return cache.get(key)
 // Backoff and retries share the same deadline and the same cached promise.
 let active,expired=false
 const deadline=setTimeout(()=>{expired=true;active.abort()},limit)
 async function attempt(n){
  const ctrl=active=new AbortController(),{signal}=ctrl
  let timer
  const timeoutError=new Promise((_,bad)=>{
   signal.addEventListener('abort',()=>bad(Error('资源超时 '+key)),{once:true})
  })
  const progress=(reading=true)=>{
   if(signal.aborted)return
   clearTimeout(timer)
   if(reading)timer=setTimeout(()=>ctrl.abort(),timeout)
  }
  const ready=n?new Promise(done=>{timer=setTimeout(done,500*n)}):Promise.resolve()
  const work=ready.then(()=>{progress();return fn(signal,progress)})
  try{return await Promise.race([timeoutError,work])}
  catch(e){
   ctrl.abort()
   if(expired||!onRetry||n>=2||e.permanent)throw e
   onRetry()
   return attempt(n+1)
  }finally{clearTimeout(timer)}
 }
 const job=attempt(0).catch(e=>{cache.delete(key);throw e}).finally(()=>clearTimeout(deadline))
 cache.set(key,job);return job
}
// Browsers can queue a request behind other downloads for the same origin.
// After its first byte, only the file's own progress can extend its idle timer.
const awaitingFirstByte=new Set(),received=new Map()
// The first WebGL draw may keep the browser busy compiling shaders before
// it presents the field. Start the portrait fetch now, but do not charge
// that gap as network idle. Only the opening request gets this allowance.
// The first byte ends it immediately, even if the frame has not arrived.
function beforePresentation(progress){
 progress(false)
 let waiting=true
 const finish=()=>{
  if(!waiting)return
  waiting=false
  cancelAnimationFrame(frame)
  clearTimeout(guard)
 }
 const resume=()=>{
  if(!waiting)return
  finish()
  awaitingFirstByte.add(progress)
  progress()
 }
 const frame=requestAnimationFrame(resume)
 // Backgrounding a tab can suspend animation callbacks indefinitely.
 const guard=setTimeout(resume,idleBudget)
 return finish
}
async function download(file,signal,progress,priority='auto',firstDraw=false){
 const stopWaiting=firstDraw&&typeof requestAnimationFrame==='function'&&!globalThis.document?.hidden
  ?beforePresentation(progress):null
 if(!stopWaiting)awaitingFirstByte.add(progress)
 try{
  const response=await fetch(media(file),{signal,priority})
  if(!response.ok||!response.body){
   const error=Error('资源不可用 '+file+' ('+response.status+')')
   error.permanent=response.status>=400&&response.status<500&&![408,425,429].includes(response.status)
   throw error
  }
  let size=0
  const stream=response.body.pipeThrough(new TransformStream({
   transform(chunk,controller){
    if(chunk.byteLength){
     size+=chunk.byteLength
     if(file.endsWith('.bin')){
      const kb=Math.floor(size/16384)*16
      if(kb!==received.get(file)){
       received.set(file,kb)
       for(const report of observers)report()
      }
     }
     stopWaiting?.()
     awaitingFirstByte.delete(progress)
     progress()
     for(const queued of awaitingFirstByte)queued()
    }
    controller.enqueue(chunk)
   }
  }))
  const body=new Response(stream,{headers:{'Content-Type':response.headers.get('Content-Type')||'application/octet-stream'}})
  if(!file.endsWith('.bin'))return await body.blob()
  const buffer=await body.arrayBuffer()
  // Streaming updates use 16 KiB steps. Include the final partial block
  // once, so the completed transfer reports each pack's true size.
  received.set(file,Math.floor(buffer.byteLength/1024))
  // The decoder module may still be arriving. Never re-fetch finished bytes for it.
  progress(false)
  return buffer
 }finally{stopWaiting?.();awaitingFirstByte.delete(progress)}
}
// Web Audio takes ownership of the buffer. Reuse the download, but give
// each decoder its own buffer, even after a previous one has been detached.
export function loadBank(file,priority){
 return once('audio:'+file,(signal,progress)=>download(file,signal,progress,priority),45000)
  .then(blob=>blob.arrayBuffer())
}
// A foreground match can join a background preload in the middle of a retry.
const retrying=new Set(),observers=new Set()
function retryState(file,active){
 if(active)retrying.add(file)
 else if(!retrying.delete(file))return
 for(const report of observers)report()
}
// A broken transfer can succeed on retry. A completed but undecodable
// immutable pack will return the same bytes, so use its originals at once.
async function decodeArchive(file,buffer,decode){
 try{return await decode(buffer)}catch(cause){
  throw Object.assign(Error('无法解码 '+file,{cause}),{permanent:true})
 }
}
function mesh(k,required=false,firstDraw=false){
 const file=k+'.bin'
 const job=once('mesh:'+k,async(signal,progress)=>{
  const [buffer,{decodeModels}]=await Promise.all([
   download(file,signal,progress,required?'high':'auto',firstDraw),
   loadModule('decoder',()=>import('./collection.js?v=2.22.61')).catch(cause=>{
    throw Object.assign(Error('模型解码器不可用',{cause}),{permanent:true,decoder:true})
   })
  ])
  // Only slice the live upgrade of an already usable compact rig.
  // Direct loads and fallback after a missing starter run synchronously.
  const background=!required&&k==='addons'
  const set=await decodeArchive(file,buffer,background?data=>decodeModels(data,signal):decodeModels)
  if(!signal.aborted){
   if(k==='field-units'||k==='field-gear'){
    // Reuse the original medium meshes for nearby actors until their full
    // models arrive. Never downgrade an armory or a previously loaded match.
    for(const [key,value] of Object.entries(set)){
     art.meshes[key]??=value
     if(key.endsWith('1'))art.meshes[key.slice(0,-1)+'2']??=value
    }
    if(set.kestrel0)art.meshes.kestrel2??=set.kestrel0
   }else Object.assign(art.meshes,set)
   decoded.add(k)
  }
  return set
 },required?45000:idleBudget,undefined,required?()=>retryState(file,true):null)
 return required?job.finally(()=>retryState(file,false)):job
}
export const propAtlas=id=>id===0?'ak47':id===5?'mosin':null
// Keep normal/ORM decoding out of the CPU renderer. WebGL can attach the
// linear maps to an existing material after the selected weapon is ready.
// The first draw has already requested the selected weapon, when eligible.
// Give its silhouette and combat audio a head start over large material maps.
// A missing or stalled optional portrait must never cancel the other upgrades.
async function waitForPortrait(id){
 await cache.get('mesh:portrait'+id)?.catch(()=>{})
}
// A compact archive intentionally aliases its fine hands and fittings to
// the medium meshes. Only an active, eligible match requests their source
// archives, one at a time after the foreground portrait has settled.
export async function refineRig(id){
 if(!decoded.has('field-gear'))return true
 await waitForPortrait(id)
 let complete=true
 for(const key of ['arms','addons']){
  if(decoded.has(key))continue
  try{await mesh(key)}
  catch(error){complete=false;console.warn('Retaining compact '+key,error)}
 }
 return complete
}
// Schedule one optional original only after a nearby subject needs it.
// A successful archive replace is atomic. Missing packs leave aliases intact.
export async function refineUnit(key,id){
 if(!['recon','atlas','flight'].includes(key))throw Error('Unknown field unit')
 if(!decoded.has('field-units')||decoded.has(key))return true
 await waitForPortrait(id)
 try{await mesh(key);return true}
 catch(error){console.warn('Retaining field '+key,error);return false}
}
// First-person equipment has priority. Stream at most one original
// archive at a time. A failed model has one retry while in demand.
export function unitQueue(request=refineUnit){
 const after={recon:6,atlas:7,flight:9},retried=new Set()
 let busy=false
 return (time,id,person,armour,air)=>{
  if(busy)return
  const key=person&&time>after.recon?'recon':
   armour&&time>after.atlas?'atlas':air&&time>after.flight?'flight':null
  if(!key)return
  busy=true
  after[key]=Infinity
  return request(key,id).then(ok=>{
   busy=false
   if(!ok&&!retried.has(key)){
    retried.add(key)
    after[key]=time+24
   }
  })
 }
}
// The two map requests can settle in either order. Retain the base
// finish through a failure. Retry once on demand, never in the background
// while another weapon is equipped. map() reuses the completed channel.
export function finishQueue(install,request=propDetail,clock=()=>performance.now()){
 const slots=new Map()
 return (id,dt,held)=>{
  const tag=propAtlas(id)
  if(!tag)return
  let state=slots.get(id)
  if(!state){
   state={attempts:0,after:0,time:0}
   slots.set(id,state)
  }
  if(state.done)return
  if(!state.art&&!state.mix){
   if(state.attempts>=2||state.pending||state.after>clock())return
   state.attempts++
   state.pending=true
   const settle=art=>{
    state.pending=false
    if(art?.[tag+'-n']&&art[tag+'-orm'])state.art=art
    else state.after=clock()+12000
   }
   request(id).then(settle,()=>settle(null))
   return
  }
  if(held)return
  if(!state.mix){
   // Use the first eligible frame for one upload. Keep the neutral
   // channels bound until both maps are ready to enter the same fade.
   if(!state.primed&&state.art.prime){
    state.primed=true
    state.art.prime()
    return
   }
   state.mix=install(state.art,tag)
   state.art=null
   return
  }
  state.time+=Math.max(0,Math.min(.05,dt))
  const t=Math.min(1,state.time/.32)
  state.mix(t*t*(3-2*t))
  if(t===1){state.mix=null;state.done=true}
 }
}
export async function propDetail(id){
 const tag=propAtlas(id)
 if(!tag)return null
 if(cache.has('tex:opening')){
  await waitForPortrait(id)
  if(previews.has(art[tag+'-base']))await map(tag+'-base',true)
  if(!await map(tag+'-n',true))return null
  return await map(tag+'-orm',true)?art:null
 }
 const result=await Promise.all(['n','orm'].map(type=>map(tag+'-'+type,true)))
 return result.includes(false)?null:art
}
async function decodeTexture(blob){
 const img=new Image(),url=URL.createObjectURL(blob)
 try{img.src=url;await img.decode();return img}finally{URL.revokeObjectURL(url)}
}
// Each entry is an original texture's small mip level. A single transfer
// replaces 17 simultaneous requests during a slow cold start.
const previews=new WeakMap(),deferred=new Set()
async function decodeSurfaces(buffer){
 let offset=4+new DataView(buffer).getUint32(0,true)
 const table=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,offset-4)))
 const keys=new Set([...common,...landscape,'ak47-base','mosin-base'])
 for(const [key,count] of table){
  if(!keys.delete(key)||!Number.isSafeInteger(count)||count<=0)throw Error('Invalid texture entry')
 }
 if(keys.size)throw Error('Missing surface textures')
 const levels=await Promise.all(table.map(async([key,count])=>{
  const block=new Uint8Array(buffer,offset,count)
  offset+=count
  return [key,await decodeTexture(new Blob([block],{type:'image/webp'}))]
 }))
 if(offset!==buffer.byteLength)throw Error('Incomplete texture archive')
 return levels
}
function fieldSurfaces(files,opening,backup=false){
 // A missing original can borrow one compact pack for both surface groups.
 // A required starter arriving during that transfer keeps its own retries.
 const pending=cache.get('tex:backup')
 if(pending){
  files.add('field-surfaces.bin')
  return backup?pending:pending.catch(()=>fieldSurfaces(files,opening))
 }
 const small=!cache.has('tex:field')&&(opening||cache.has('tex:opening'))
 const file=small?'field-mips.bin':'field-surfaces.bin'
 const key=small?'tex:opening':'tex:field'
 files.add(file)
 const load=async(signal,progress)=>{
  const buffer=await download(file,signal,progress,'high')
  const levels=await decodeArchive(file,buffer,decodeSurfaces)
  if(!signal.aborted)for(const [name,img] of levels){
   if(art[name] instanceof Image)continue
   // Keep any view already subscribed to a temporary colour swatch.
   const bindings=previews.get(art[name])
   previews.delete(art[name])
   art[name]=img;previews.set(img,bindings??new Map())
  }
 }
 // Limit both transfer and decode. Do not abort an existing gallery load.
 if(backup)return once('tex:backup',(signal,progress)=>cache.get(key)??load(signal,progress),45000,2500)
 const task=once(key,load,45000,undefined,()=>retryState(file,true)).finally(()=>retryState(file,false))
 if(!small)return task
 return task.catch(error=>{
  console.warn('Using field surface archive',error)
  return fieldSurfaces(files,false)
 })
}
export function onFullSize(image,apply,withSource=false){
 const pending=previews.get(image)
 if(!pending)return
 pending.set(apply,withSource)
 return ()=>pending.delete(apply)
}
function map(k,optional=false,backup){
 return once('tex:'+k,async(signal,progress)=>{
  const image=await download(k+(/^(ak47|mosin)-/.test(k)?'.jpg':'.webp'),signal,progress,'low')
  const img=await decodeTexture(image)
  if(signal.aborted)return
  const preview=art[k]
  art[k]=img;deferred.delete(k)
  if(k==='plumes')plumeSources.set(img,image)
  if(/^(ak47|mosin)-(n|orm)$/.test(k))finishSources.set(img,image)
  // Rifle colour copies are opt-in per WebGL subscriber. The general
  // surface and Raster callbacks retain their normal three-map contract.
  const large=k==='ground'||k==='ripstop'||k==='patina'
  const listeners=previews.get(preview)
  previews.delete(preview)
  // Keep optional copies in the existing one-at-a-time refinement queue.
  // An unavailable consumer must not interrupt upgrades in another view.
  if(listeners)await Promise.all([...listeners].map(async ([replace,withSource])=>{
   try{await replace(img,large||withSource?image:undefined)}
   catch(error){console.warn('Retaining surface preview',k,error)}
  }))
  return true
 },25000).catch(async e=>{
  console.warn('Using base finish',k,e)
  if(optional)return false
  if(!art[k]&&backup)await backup()
  if(!art[k]){
   const c=document.createElement('canvas');c.width=c.height=32
   const ctx=c.getContext('2d');ctx.fillStyle=k==='sky'?'#bbd4e3':'#aeaca6';ctx.fillRect(0,0,32,32)
   art[k]=c;previews.set(c,new Map())
  }
  if(backup&&previews.has(art[k]))deferred.add(k)
 })
}
// Only a visible field drop can start the optional sheet. Keep the
// baked-in mip if the player has enabled data saver or decoding fails.
export async function gearContact(){
 const key='gear-contact'
 if(!art[key]&&!await map(key,true))return
 const image=art[key]
 if(image?.width===512&&image.height===512)return image
}
// Decoding a large transparent sheet from an HTMLImageElement can stall
// a frame. Share its compressed response across matches, never a live
// bitmap. Raster and context restoration still use the original image.
const plumeSources=new WeakMap()
export const plumeSource=image=>plumeSources.get(image)

// These four sheets are requested only for a selected rifle. Give the
// field one chance to decode a flipped copy off the drawing thread.
const finishSources=new WeakMap()
export function takeFinishSource(image){
 const response=finishSources.get(image)
 finishSources.delete(image)
 return response
}

// Optional volume atlas. Selection, field entry and the starter weapon
// have no dependency on this request.
export async function plumeSheet(){
 if(!art.plumes&&!await map('plumes',true))return
 if(art.plumes?.width===2048&&art.plumes.height===2048)return art.plumes
}
// Requested only after an event leaves a visible deposit on the apron.
export async function depositSheet(){
 if(!art.deposits&&!await map('deposits',true))return
 if(art.deposits?.width===1024&&art.deposits.height===1024)return art.deposits
}
// Paint damage never gates the first frame. A nearby wreck opts in.
export async function scorchSheet(){
 if(!art.scorch&&!await map('scorch',true))return
 if(art.scorch?.width===1024&&art.scorch.height===512)return art.scorch
}
// One background map at a time. Active weapons and the high-contrast player
// silhouette come first. Retain the small map on failure or data saver.
let refining
export function refineField(id){
 return refining??=(async()=>{
  if(cache.has('tex:opening'))await waitForPortrait(id)
  const names=['operator','pier','sky','ground',...common,...landscape,'ak47-base','mosin-base']
  const atlas=propAtlas(id)
  if(atlas)names.unshift(atlas+'-base')
  for(const k of new Set(names))if(previews.has(art[k]))await map(k,true)
 })().finally(()=>{refining=null})
}
export const detailFor=(i,{firstDraw=false}={})=>galleryItems.includes(i)?mesh('portrait'+i,false,firstDraw).catch(()=>null):Promise.resolve(null)
// The rack and the catalog share the match's compact assets. Upgrade only the
// exhibit in view. Let any transfer shared with the match finish if we leave.
const exhibitMaps={
 recon:['operator','ripstop','hide','ak47-base'],
 atlas:['recovery','oxide','alloy'],
 flight:['airframe','alloy']
}
export async function refinePreview(item,active,refresh,compact=true){
 const gun=typeof item==='number'
 const geometry=!compact?[]:gun?['addons','arms']:[item]
 const atlas=propAtlas(item)
 // The direct rack already requested every common material. Revisit only
 // unavailable maps, never unrelated exhibits from the backup archive.
 const finishes=!compact?[atlas&&atlas+'-base',...common].filter(k=>deferred.has(k)):
  gun?[atlas&&atlas+'-base','patina','sky','ripstop','oxide',
  [1,3,6,7].includes(item)&&'grain']:exhibitMaps[item]
 let changed=false
 for(const name of geometry){
  if(!active())return
  if(decoded.has(name))continue
  try{await mesh(name,true);changed=true}
  catch(error){console.warn('Using field model for '+name,error)}
 }
 if(changed&&active())refresh(true)
 changed=false
 for(const key of finishes){
  if(!active())return
  if(key&&previews.has(art[key])&&await map(key,true))changed=true
 }
 if(changed&&active())refresh(false)
}
export async function prepare(which,ids=[],progress=()=>{},{deferPortrait=false,compactPreview=false,opening=false}={}){
 const maps=which==='rack'?ids.map(propAtlas).filter(Boolean):['ak47','mosin']
 const files=new Set()
 const required=k=>{files.add(k+'.bin');return mesh(k,true)}
 // A broken archive should only cost its own originals. Keep successful
 // groups in the cache, including any full models already in the armory.
 const group=(packed,names)=>{
  const originals=()=>Promise.all(names.map(required))
  // A background upgrade may still be downloading. Never block a compact
  // entry, weapon switch or redeployment on those pending promises.
  if(names.every(name=>decoded.has(name)))return originals()
  return required(packed).catch(error=>{
   // All archives need the same decoder.
   if(error.decoder)throw error
   console.warn('Using original models for '+packed,error)
   return originals()
  })
 }
 // Both kit files decode identically, including on fast connections.
 const jobs={},kit=group('field-kit',['kit'])
 const gear=['arms','addons'],units=['recon','atlas','flight']
 const finishes=[...common,...maps.map(k=>k+'-base')]
 const packed=which==='field'||compactPreview
 // Originals are the last resort after a failed starter. Never loop back
 // to that archive, or issue one backup request per missing map.
 let fallback
 const backup=packed?null:()=>fallback??=fieldSurfaces(files,false,true).catch(error=>{
  console.warn('No field texture backup',error)
 })
 // A lobby preload may already have recovered an unavailable surface.
 // Never hold the first draw on its optional retry.
 const images=keys=>Promise.all(keys.map(k=>!packed&&deferred.has(k)?null:map(k,false,backup)))
 if(packed){
  jobs['武器']=kit
  jobs['动作与配件']=group('field-gear',gear)
  if(which!=='rack')jobs['小队与载具']=group('field-units',units)
  const surfaces=which==='rack'?finishes:[...finishes,...landscape]
  jobs['东岬港']=surfaces.every(k=>art[k] instanceof Image)?Promise.resolve():fieldSurfaces(files,opening).catch(error=>{
   console.warn('Using original textures for field-surfaces',error)
   return images(surfaces)
  })
 }else{
  jobs['动作与装备']=Promise.all([kit,...gear.map(required)])
  if(which!=='rack')jobs['小队与载具']=Promise.all(units.map(required))
  jobs['表面材质']=images(finishes)
  if(which!=='rack')jobs['东岬港']=images(landscape)
  // The rack, catalog and battlefield start from the same silhouettes.
  // Only a selected weapon can ask for its own optional portrait.
  if(which!=='play'&&!deferPortrait&&ids.length)jobs['近景模型']=Promise.all([...new Set(ids)].map(id=>detailFor(id)))
 }
 const pending=new Set(Object.keys(jobs))
 const report=()=>progress(Array.from(pending),Object.keys(jobs).length,
  [...retrying].findLast(file=>files.has(file)),[...files].reduce((sum,f)=>sum+(received.get(f)||0),0))
 report()
 observers.add(report)
 const work=Object.entries(jobs).map(async([stage,job])=>{
  await job;pending.delete(stage);report()
 })
 // No late status writes from a failed attempt.
 const failed=(await Promise.allSettled(work)).find(x=>x.status==='rejected')
 observers.delete(report)
 if(failed)throw failed.reason
 return art
}
