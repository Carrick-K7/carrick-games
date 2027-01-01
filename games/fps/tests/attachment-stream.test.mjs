// A fitting package is visible only as a complete set, even when
// several frames and a second request intervene in a single decode.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {decodeModels,restoreGeometry} from '../dist/collection.js?v=2.22.56'
import {prepare,refineRig} from '../dist/preparation.js?v=2.22.56'

const read=file=>readFileSync(new URL('../dist/art/'+file,import.meta.url))
const source=read('addons.bin'),packed=Uint8Array.from(source).buffer
const planes=Uint8Array.from(gunzipSync(source)).buffer
const reference=await decodeModels(packed)
const table=Object.keys(reference)
assert(table.some(name=>name.endsWith('_2')))
function equal(result){
 assert.deepEqual(Object.keys(result).filter(n=>n.startsWith('addon_')).sort(),[...table].sort())
 let checked=0
 for(const name of table){
  const parts=result[name],expected=reference[name]
  assert.equal(parts.length,expected.length,name)
  for(const [i,{part,material,g}] of parts.entries()){
   const row=expected[i]
   assert.equal(part,row.part);assert.equal(material,row.material)
   assert.deepEqual(g.userData,row.g.userData)
   assert.deepEqual(g.groups,row.g.groups)
   assert.deepEqual(g.drawRange,row.g.drawRange)
   assert.deepEqual(g.index.array,row.g.index.array)
   assert.deepEqual(Object.keys(g.attributes),Object.keys(row.g.attributes))
   for(const [key,value] of Object.entries(g.attributes)){
    const before=row.g.attributes[key]
    assert.equal(value.itemSize,before.itemSize)
    assert.equal(value.normalized,before.normalized)
    assert.deepEqual(value.array,before.array)
   }
   checked++
  }
 }
 return checked
}
const oldClock=Object.getOwnPropertyDescriptor(performance,'now')
const savedFrames=[globalThis.requestAnimationFrame,globalThis.cancelAnimationFrame]
const oldWarn=console.warn,oldFetch=fetch,oldImage=globalThis.Image,oldDocument=globalThis.document
let time=0,turns=0
const requests=[],warnings=[]
try{
 Object.defineProperty(performance,'now',{configurable:true,value:()=>time+=.63})
 globalThis.requestAnimationFrame=fn=>{queueMicrotask(fn);return ++turns}
 globalThis.cancelAnimationFrame=()=>assert.fail('Unexpected timeout')
 // An invalid final byte must not publish any of the valid rows above it.
 const bad=Buffer.concat([Buffer.from(restoreGeometry(planes)),Buffer.from([0])])
 let broken=true
 globalThis.Image=class{async decode(){assert.match(this.src,/^blob:/)}}
 globalThis.fetch=async url=>{
  const file=String(url).split('?')[0].split('/').at(-1)
  requests.push(file)
  return new Response(file==='addons.bin'&&broken?bad:read(file))
 }
 const art=await prepare('field')
 assert.equal(turns,0)
 assert(!requests.includes('addons.bin'))
 const aliases=table.map(name=>art.meshes[name])
 function held(){
  table.forEach((name,index)=>assert.equal(art.meshes[name],aliases[index],name))
 }
 for(const name of table.filter(n=>n.endsWith('_2'))){
  assert(art.meshes[name])
  assert.equal(art.meshes[name],art.meshes[name.slice(0,-1)+'1'])
 }
 console.warn=(message,error)=>warnings.push([message,error?.cause?.message])
 assert.equal(await refineRig(0),false)
 assert.deepEqual(warnings,[['Retaining compact addons','Incomplete mesh archive']])
 assert(turns>1)
 held()
 broken=false
 const reached=Promise.withResolvers()
 const previous=turns
 globalThis.requestAnimationFrame=fn=>{
  held()
  if(++turns===previous+2)reached.resolve(fn)
  else queueMicrotask(fn)
  return turns
 }
 const work=refineRig(0)
 const resume=await Promise.race([reached.promise,work.then(()=>{throw Error('No decoding break')})])
 const again=refineRig(0)
 held()
 resume()
 assert.deepEqual(await Promise.all([work,again]),[true,true])
 assert(turns>previous+2)
 const checked=equal(art.meshes)
 table.forEach((name,i)=>assert.notEqual(art.meshes[name],aliases[i]))
 assert.equal(await refineRig(0),true)
 assert.equal(requests.filter(f=>f==='addons.bin').length,2)
 assert.equal(requests.filter(f=>f==='arms.bin').length,1)
 // Cancellation and timer-only browsers must use the same decoder.
 const abort=new AbortController()
 globalThis.requestAnimationFrame=()=>1
 globalThis.cancelAnimationFrame=id=>{assert.equal(id,1);abort.abort()}
 await assert.rejects(decodeModels(packed,abort.signal),{name:'AbortError'})
 // A tab can become hidden after its first callback was requested.
 const hidden=new AbortController()
 globalThis.requestAnimationFrame=()=>2
 globalThis.cancelAnimationFrame=id=>{
  assert.equal(id,2)
  globalThis.document={hidden:true}
  globalThis.requestAnimationFrame=()=>assert.fail('Waited for an invisible frame')
 }
 equal(await decodeModels(planes,hidden.signal))
 assert.equal(globalThis.document.hidden,true)
 delete globalThis.document
 delete globalThis.requestAnimationFrame
 let timer=false
 setTimeout(()=>{timer=true},0)
 equal(await decodeModels(planes,new AbortController().signal))
 assert(timer)
 console.log('Held the compact set, recovered all',table.length,'levels and',checked,'meshes. Cancellation, hidden tab and timer fallback passed.')
}finally{
 console.warn=oldWarn;globalThis.fetch=oldFetch
 if(oldDocument===undefined)delete globalThis.document
 else globalThis.document=oldDocument
 if(oldImage===undefined)delete globalThis.Image
 else globalThis.Image=oldImage
 if(oldClock)Object.defineProperty(performance,'now',oldClock)
 else delete performance.now
 for(const [i,key] of ['requestAnimationFrame','cancelAnimationFrame'].entries()){
  if(savedFrames[i]===undefined)delete globalThis[key]
  else globalThis[key]=savedFrames[i]
 }
}
