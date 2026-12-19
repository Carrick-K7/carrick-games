import {media} from './resources.js?v=2.10.1'
import {galleryItems} from './world.js?v=2.10.1'
const cache=new Map(),art={meshes:{}}
const common=['ripstop','oxide','hide','alloy','sky','grain','patina']
const landscape=['airframe','pier','operator','recovery','ground','plate','graphite','cement']
// A large model can take longer than the idle timeout on a healthy connection.
// Keep a ceiling even when a connection only delivers a trickle.
export function once(key,fn,timeout=13000,limit=10*60_000,onRetry){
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
const awaitingFirstByte=new Set()
async function download(file,signal,progress,priority='auto'){
 awaitingFirstByte.add(progress)
 try{
  const response=await fetch(media(file),{signal,priority})
  if(!response.ok||!response.body){
   const error=Error('资源不可用 '+file+' ('+response.status+')')
   error.permanent=response.status>=400&&response.status<500&&![408,425,429].includes(response.status)
   throw error
  }
  const stream=response.body.pipeThrough(new TransformStream({
   transform(chunk,controller){
    if(chunk.byteLength){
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
  // The decoder module may still be arriving. Never re-fetch finished bytes for it.
  progress(false)
  return buffer
 }finally{awaitingFirstByte.delete(progress)}
}
// A foreground match can join a background preload in the middle of a retry.
const retrying=new Set(),observers=new Set()
function retryState(file,active){
 if(active)retrying.add(file)
 else if(!retrying.delete(file))return
 for(const report of observers)report()
}
function mesh(k,required=false){
 const file=k+'.bin'
 const job=once('mesh:'+k,async(signal,progress)=>{
  const [buffer,{decodeModels}]=await Promise.all([
   download(file,signal,progress,required?'high':'auto'),
   import('./collection.js?v=2.10.1').catch(cause=>{
    throw Object.assign(Error('模型解码器不可用',{cause}),{permanent:true})
   })
  ])
  const set=await decodeModels(buffer)
  if(!signal.aborted)Object.assign(art.meshes,set)
  return set
 },required?45000:13000,undefined,required?()=>retryState(file,true):null)
 return required?job.finally(()=>retryState(file,false)):job
}
export const propAtlas=id=>id===0?'ak47':id===5?'mosin':null
// Keep normal/ORM decoding out of the CPU renderer. WebGL can attach the
// linear maps to an existing material after the selected weapon is ready.
export async function propDetail(id){
 const tag=propAtlas(id)
 if(!tag)return null
 const result=await Promise.all(['n','orm'].map(type=>map(tag+'-'+type,true)))
 return result.includes(false)?null:art
}
function map(k,optional=false){
 return once('tex:'+k,async(signal,progress)=>{
  const image=await download(k+(/^(ak47|mosin)-/.test(k)?'.jpg':'.webp'),signal,progress,'low')
  const img=new Image()
  const url=URL.createObjectURL(image)
  try{img.src=url;await img.decode()}finally{URL.revokeObjectURL(url)}
  if(!signal.aborted)art[k]=img
 },25000).catch(e=>{
  console.warn('Using base finish',k,e)
  if(optional)return false
  if(!art[k]){
   const c=document.createElement('canvas');c.width=c.height=32
   const ctx=c.getContext('2d');ctx.fillStyle=k==='sky'?'#bbd4e3':'#aeaca6';ctx.fillRect(0,0,32,32)
   art[k]=c
  }
 })
}
export const detailFor=i=>galleryItems.includes(i)?mesh('portrait'+i).catch(()=>null):Promise.resolve(null)
export async function prepare(which,ids=[],progress=()=>{}){
 const maps=which==='rack'?ids.map(propAtlas).filter(Boolean):['ak47','mosin']
 const files=new Set()
 const required=k=>{files.add(k+'.bin');return mesh(k,true)}
 const jobs={'动作与装备':Promise.all(['kit','arms','addons'].map(required))}
 if(which!=='rack')jobs['小队与载具']=Promise.all(['recon','atlas','flight'].map(required))
 jobs['表面材质']=Promise.all([...common,...maps.map(k=>k+'-base')].map(k=>map(k)))
 if(which!=='rack')jobs['东岬港']=Promise.all(landscape.map(k=>map(k)))
 if(which==='catalog')ids=galleryItems
 // A match has all silhouettes. Display.equip requests close-ups on demand.
 if(which!=='play'&&ids.length)jobs['近景模型']=Promise.all([...new Set(ids)].map(detailFor))
 const pending=new Set(Object.keys(jobs))
 const report=()=>progress(Array.from(pending),Object.keys(jobs).length,[...retrying].findLast(file=>files.has(file)))
 report()
 observers.add(report)
 const work=Object.entries(jobs).map(async([stage,job])=>{
  await job;pending.delete(stage);report()
 })
 // No late status writes from a failed attempt.
 const results=await Promise.allSettled(work),fail=results.find(x=>x.status==='rejected')
 observers.delete(report)
 if(fail)throw fail.reason
 return art
}
