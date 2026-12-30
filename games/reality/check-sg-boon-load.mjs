// Exercise the production iterator in metres, including starts at the
// station, a high-speed approach and a jump into an unfinished district.
// Individual frames are checked separately by the in-game camera tests.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createCanvas} from '@napi-rs/canvas'
import {origin} from './dist/sg-boon.js'

globalThis.document={createElement:()=>createCanvas(1,1),getElementById(){}}
const {materials,surface}=await import('./dist/render.js')
const {prepareBL,approachBL}=await import('./dist/sg-boon-hall.js')
const {hallSurfaces}=await import('./dist/sg-boon-fixtures.js')
const start=materials.length
const bytes=()=>materials.slice(start).reduce((t,{c})=>t+c.width*c.height*4,0)
const sha=raw=>createHash('sha256').update(raw).digest('hex')
prepareBL()
const signs=materials.length,initial=bytes()
assert.equal(signs,start)
assert.equal(initial,0)
for(const [x,z]of [[3772,7060],[-15527,225],[-15755,385],[-3808,-9569],[origin[0]+2250,origin[1]]]){
 for(let frame=0;frame<1800;frame++)approachBL(x,z)
 assert.equal(materials.length,signs)
 assert.equal(hallSurfaces(0),undefined)
}
function decode(group){
 const table={}
 for(const [k,id]of Object.entries(group)){
  table[k]=[id,materials[id].night].filter(Boolean).map(index=>{
   const {flags,mips,c}=materials[index],{width:w,height:h}=c
   return [flags,mips,w,h,sha(c.getContext('2d').getImageData(0,0,w,h).data)]
  })
 }
 assert.equal(Object.keys(table).length,15)
 assert.equal(Object.values(table).flat().length,25)
 return table
}
// 85.2 m/s at 60 frames per second. Leave before the first complete
// sheet, come back and inject unrelated textures between day/night IDs.
let steps=0,uploads=0
const [x,z]=origin
for(;steps<1050;){
 const from=materials.length
 if(steps===7){
  assert.equal(from,signs)
  for(let j=0;j<1200;j++)approachBL(x+2000,z-2000)
  assert.equal(materials.length,from)
 }
 approachBL(x+2249-steps*1.42,z)
 steps++
 // A stationary viewer is inside the preparation radius. Only a change
 // of position advances the speculative queue. The first page must
 // stay unpublished and a later pause must not shift the last step.
 if(steps===1||steps===178){
  const hold=materials.length
  for(let frame=0;frame<3600;frame++)approachBL(x+2249-(steps-1)*1.42,z)
  assert.equal(materials.length,hold)
  assert.equal(hallSurfaces(0),undefined)
 }
 if(materials.length!==from){
  assert.equal(materials.length,from+1)
  const {c}=materials[from]
  assert(c.width*c.height<=1024*1024)
  surface(1,1,g=>g.fillRect(0,0,1,1))
  uploads++
 }
 if(hallSurfaces(0))break
}
assert.equal(uploads,25)
assert.equal(steps,848)
const done=materials.length
const stock=hallSurfaces(0)
assert.equal(hallSurfaces(),stock)
assert.equal(materials.length,done)
const added=bytes()-initial-4*uploads
assert.equal(added,28246016)
const table=decode(stock)

// All 35 wayfinding, kerb and floor marker textures used to be built at
// the map picker. Keep the original full-size art, separated by unrelated
// allocations, while approaching on the very same path as above.
const {setCollector}=await import('./dist/render.js')
const {model}=await import('./dist/geo.js')
const {boonHall}=await import('./dist/sg-boon-hall.js')
setCollector(batch=>batch)
const boards=[]
const enter=draw=>{
 const before=materials.length
 const batch=model(draw)
 assert.equal(materials.length,before)
 return batch
}
for(let i=0;i<35;i++){
 const from=materials.length,near=x+2249-(steps+i)*1.42
 approachBL(near,z)
 assert.equal(materials.length,from+1)
 const {c}=materials[from]
 assert(c.width*c.height<=1024*256)
 if(i===9||i===30){
  for(let frame=0;frame<3600;frame++)approachBL(near,z)
  assert.equal(materials.length,from+1)
 }
 boards.push(from)
 surface(1,1,g=>g.fillRect(0,0,1,1))
}
const warmed=materials.length
for(let i=35;i<80;i++)approachBL(x+2249-(steps+i)*1.42,z)
assert.equal(materials.length,warmed)
const signsSize=bytes()-initial-added-4*(uploads+boards.length)
assert.equal(signsSize,32833536)
const shapes=[
 [128,128,0,6],
 ...Array(6).fill([1024,256,18,9]),
 [1024,128,18,8],
 ...Array(24).fill([1024,256,18,9]),
 ...Array(3).fill([256,256,18,9])
]
function art(ids,batch){
 assert.equal(ids.length,35)
 return ids.map((id,j)=>{
  const {flags,c,mips}=materials[id]
  const {width:w,height:h}=c
  assert.deepEqual([w,h,flags,mips],shapes[j])
  const geom=batch.get(id)
  assert.ok(geom?.length,'unreferenced sign '+j)
  const ink=c.getContext('2d').getImageData(0,0,w,h)
  return [sha(ink.data),sha(new Float64Array(geom))]
 })
}
const signatures=art(boards,enter(boonHall))
assert.equal(new Set(signatures.map(row=>row[0])).size,35)
prepareBL()
assert.deepEqual(art(boards,enter(boonHall)),signatures)
// The full-size finish set is already cached. Re-enter with a new set
// of directions from a cold start, or partway through its sign queue.
for(const step of [0,17,34]){
 const hall=await import('./dist/sg-boon-hall.js?start='+step)
 const n=materials.length
 hall.prepareBL()
 assert.equal(materials.length,n)
 for(let j=0;j<step;j++)hall.approachBL(x+2100-j,z)
 assert.equal(materials.length,n+step)
 const batch=model(hall.boonHall)
 assert.equal(materials.length,n+35)
 const ids=boards.map((_,i)=>n+i)
 assert.deepEqual(art(ids,batch),signatures)
 hall.approachBL(x,z)
 assert.deepEqual(art(ids,enter(hall.boonHall)),signatures)
}
console.log('Boon Lay wayfinding and kerbs',steps+boards.length,'steps',boards.length,'sheets',signsSize,'deferred RGBA bytes',sha(JSON.stringify(signatures)))

for(const step of [0,178]){
 const {hallSurfaces:cold}=await import('./dist/sg-boon-fixtures.js?start='+step)
 const n=materials.length
 assert.equal(cold(step),undefined)
 assert.equal(materials.length-n,step?1:0)
 const sheets=cold()
 assert.equal(materials.length,n+25)
 assert.deepEqual(decode(sheets),table)
 assert.equal(cold(1),sheets)
}
console.log('Boon Lay',steps,'steps',uploads,'sheets',added,'deferred RGBA bytes',sha(JSON.stringify(table)))
