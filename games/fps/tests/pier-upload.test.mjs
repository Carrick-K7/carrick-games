// Compact field surfaces must reach the same pixels as a direct start.
// Disposal or a failed read in one scene must not affect a second scene.
import assert from 'node:assert/strict'
import {resolveObjectURL} from 'node:buffer'
import {readFileSync} from 'node:fs'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {pierSurfaces} from '../dist/port.js?v=2.22.54'
import {prepare,refineField} from '../dist/preparation.js?v=2.22.54'

const saved={fetch,Image:globalThis.Image,document:globalThis.document,
 requestAnimationFrame:globalThis.requestAnimationFrame,cancelAnimationFrame:globalThis.cancelAnimationFrame}
const warn=console.warn,requests=[],warnings=[]
const keys=['bayWall','bayEnd','traffic','pallet','shutter','drumPaint','hangar']
function canvas(w=1,h=1){
 const c=createCanvas(w,h),ctx=c.getContext('2d')
 const draw=ctx.drawImage.bind(ctx)
 ctx.drawImage=(src,...args)=>draw(src.image,...args)
 c.cloneNode=()=>canvas(c.width,c.height)
 return c
}
function view(sheet){
 const materials={}
 pierSurfaces(materials,sheet)
 assert.deepEqual(Object.keys(materials),keys)
 return keys.map(key=>{
  const material=materials[key],{map}=material
  assert.equal(material.bumpMap,map)
  assert.equal(map.image.width,material.userData.long?1280:384)
  assert.equal(map.image.height,384)
  return {key,material,map,before:map.image,version:map.version}
 })
}
function unchanged(rows){
 for(const {map,before,version} of rows){
  assert.equal(map.image,before)
  assert.equal(map.version,version)
 }
}
const pixels=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data
try{
 globalThis.fetch=async url=>{
  const file=url.split('?')[0]
  requests.push(file)
  return new Response(readFileSync(new URL('../dist/'+file,import.meta.url)))
 }
 globalThis.Image=class{
  async decode(){
   this.image=await loadImage(Buffer.from(await resolveObjectURL(this.src).arrayBuffer()))
   this.width=this.image.width;this.height=this.image.height
  }
 }
 globalThis.document={createElement:tag=>{assert.equal(tag,'canvas');return canvas()}}
 const art=await prepare('field'),small=art.pier
 const field=view(small),other=view(small),removed=view(small),failed=view(small)
 for(const {map,before} of removed){
  before.cloneNode=()=>{throw Error('Unexpected crop')}
  map.dispose()
 }
 // Fail on the final painted tile, with six good canvases already staged.
 const last=failed.at(-1).before
 last.cloneNode=()=>{
  const c=canvas(last.width,last.height)
  c.getContext('2d').getImageData=()=>{throw Error('Unavailable pixels')}
  return c
 }
 const closed=other[0],overridden=other[1],replacement=canvas(384,384)
 const snapshots=[]
 let hiddenCallbacks=0
 globalThis.requestAnimationFrame=fn=>{
  if(document.hidden)hiddenCallbacks++
  const turn=snapshots.length
  snapshots.push(field.map(row=>row.map.version))
  queueMicrotask(()=>{
   if(!turn){
    closed.map.dispose()
    overridden.map.image=replacement
    overridden.map.needsUpdate=true
   }
   // The next requests would never be serviced after a tab switch.
   if(turn===6)document.hidden=true
   fn()
  })
  return turn
 }
 globalThis.cancelAnimationFrame=()=>assert.fail('Unexpected timeout')
 console.warn=(msg,k,e)=>warnings.push([msg,k,e?.message])
 const upgrade=refineField(14)
 assert.equal(refineField(1),upgrade)
 await upgrade
 assert.deepEqual(warnings,[['Retaining surface preview','pier','Unavailable pixels']])
 assert.equal(requests.filter(f=>f==='art/pier.webp').length,1)
 assert(small.width<art.pier.width)
 assert(document.hidden)
 assert.equal(hiddenCallbacks,0)
 const versions=field.map(row=>row.version)
 for(const list of snapshots){
  const count=list.filter((v,i)=>v===versions[i]).length
  assert(count===0||count===keys.length,'Partially replaced live view')
 }
 unchanged(removed);unchanged(failed);unchanged([closed])
 assert.equal(overridden.map.image,replacement)
 const direct=view(art.pier)
 for(const rows of [field,other.slice(2)]){
  for(const {map,material,key,version,before} of rows){
   const expected=direct.find(r=>r.key===key)
   assert.equal(map,material.map);assert.equal(map,material.bumpMap)
   assert.notEqual(map.image,before)
   assert.equal(map.version,version+1)
   const full=pixels(map.image)
   assert.deepEqual(full,pixels(expected.map.image),key)
   assert.notDeepEqual(full,pixels(before),key)
  }
 }
 await refineField(14)
 unchanged(direct)
 assert.equal(requests.filter(file=>file==='art/pier.webp').length,1)
 for(const rows of [field,other,removed,failed,direct])for(const row of rows)row.map.dispose()
 console.log('All seven pier crops match a direct start. Atomic swap, disposal, supersession and isolated failure passed.')
}finally{
 console.warn=warn
 for(const [key,value] of Object.entries(saved)){
  if(value===undefined)delete globalThis[key]
  else globalThis[key]=value
 }
}
