import {media} from './resources.js?v=2.9.1'
import {decodeModels} from './collection.js?v=2.9.1'
import {galleryItems} from './world.js?v=2.9.1'
const cache=new Map(),art={meshes:{}}
const common=['ripstop','oxide','hide','alloy','sky','grain','patina']
const landscape=['airframe','pier','operator','recovery','ground','plate','graphite','cement']
// A large model can take longer than the idle timeout on a healthy connection.
// Keep a ceiling even when a connection only delivers a trickle.
export function once(key,fn,timeout=13000,limit=10*60_000){
 if(cache.has(key))return cache.get(key)
 let timer,deadline,progress
 const ctrl=new AbortController(),expired=new Promise((_,bad)=>{
  const expire=()=>{bad(Error('资源超时 '+key));ctrl.abort()}
  progress=()=>{
   if(ctrl.signal.aborted)return
   clearTimeout(timer)
   timer=setTimeout(expire,timeout)
  }
  deadline=setTimeout(expire,limit)
  progress()
 })
 const job=Promise.race([Promise.resolve().then(()=>fn(ctrl.signal,progress)),expired])
  .catch(e=>{cache.delete(key);throw e}).finally(()=>{clearTimeout(timer);clearTimeout(deadline)})
 cache.set(key,job);return job
}
// Browsers can queue a request behind other downloads for the same origin.
// After its first byte, only the file's own progress can extend its idle timer.
const awaitingFirstByte=new Set()
async function download(file,signal,progress){
 awaitingFirstByte.add(progress)
 try{
  const response=await fetch(media(file),{signal})
  if(!response.ok||!response.body)throw Error('资源不可用 '+file)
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
  return file.endsWith('.bin')?await body.arrayBuffer():await body.blob()
 }finally{awaitingFirstByte.delete(progress)}
}
function mesh(k){
 return once('mesh:'+k,async(signal,progress)=>{
  const set=await decodeModels(await download(k+'.bin',signal,progress))
  if(!signal.aborted)Object.assign(art.meshes,set)
  return set
 })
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
  const image=await download(k+(/^(ak47|mosin)-/.test(k)?'.jpg':'.webp'),signal,progress)
  const img=new Image()
  const url=URL.createObjectURL(image)
  try{img.src=url;await img.decode()}finally{URL.revokeObjectURL(url)}
  if(!signal.aborted)art[k]=img
 },8000).catch(e=>{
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
 const jobs={'表面材质':Promise.all([...common,...maps.map(k=>k+'-base')].map(k=>map(k))),'动作与装备':Promise.all(['kit','arms','addons'].map(mesh))}
 if(which!=='rack'){
  jobs['东岬港']=Promise.all(landscape.map(k=>map(k)))
  jobs['小队与载具']=Promise.all(['recon','atlas','flight'].map(mesh))
 }
 if(which==='catalog')ids=galleryItems
 if(ids.length){
  const detail=Promise.all([...new Set(ids)].map(detailFor))
  // The match already has all silhouettes. Never hold the first frame for a close-up.
  if(which!=='play')jobs['近景模型']=detail
 }
 const pending=new Set(Object.keys(jobs))
 const report=()=>progress(Array.from(pending),Object.keys(jobs).length)
 report()
 const work=Object.entries(jobs).map(async([stage,job])=>{
  await job;pending.delete(stage);report()
 })
 // No late status writes from a failed attempt.
 const results=await Promise.allSettled(work),fail=results.find(x=>x.status==='rejected')
 if(fail)throw fail.reason
 return art
}
