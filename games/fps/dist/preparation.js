import {media} from './resources.js?v=2.9.0'
import {fetchModels} from './collection.js?v=2.9.0'
import {galleryItems} from './world.js?v=2.9.0'
const cache=new Map(),art={meshes:{}}
const common=['ripstop','oxide','hide','alloy','sky','grain','patina']
const landscape=['airframe','pier','operator','recovery','ground','plate','graphite','cement']
export function once(key,fn,timeout=13000){
 if(cache.has(key))return cache.get(key)
 let timer
 const ctrl=new AbortController(),expired=new Promise((_,bad)=>{
  timer=setTimeout(()=>{ctrl.abort();bad(Error('资源超时 '+key))},timeout)
 })
 const job=Promise.race([Promise.resolve().then(()=>fn(ctrl.signal)),expired])
  .catch(e=>{cache.delete(key);throw e}).finally(()=>clearTimeout(timer))
 cache.set(key,job);return job
}
function mesh(k){
 return once('mesh:'+k,async signal=>{
  const set=await fetchModels(k,signal)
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
 return once('tex:'+k,async signal=>{
  const img=new Image()
  img.src=media(k+(/^(ak47|mosin)-/.test(k)?'.jpg':'.webp'))
  await img.decode()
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
