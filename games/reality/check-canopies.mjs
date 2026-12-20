// Exercise the same shelter geometry as the road mesh, separately from
// the five NTU models that replace a polygon with a dedicated platform.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createCanvas} from '@napi-rs/canvas'
import {indexData,cell,inside,inBlock,floorOf,lowRoof} from './dist/sg-net.js'
import {canopyData} from './dist/sg-canopy-data.js'
import {canopySolid} from './dist/sg-canopy.js'
import {openFloor} from './dist/sg-clearance.js'
globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {masks}=await import('./dist/sg-world.js')
const load=k=>JSON.parse(gunzipSync(readFileSync('dist/sg/'+k+'.bin')))
const db=indexData(...['roads','blocks','land','transit','places'].map(load),masks,load('streets'),load('volumes'))
const {blocks}=JSON.parse(gunzipSync(readFileSync('dist/validation/lineage.json.gz')))
const q={classified:canopyData.length,modelled:0,outlined:0,lit:0,seats:0,posts:0,shaded:0,peaked:0,
         transport:0,other:[],shared:[],labels:[...db.roofStops.keys()]}
for(const [idx,osm,kind,h] of canopyData){
 const b=db.blocks[idx],c=b.canopy
 assert.equal(blocks[idx],osm)
 if(!c){
  assert(b.source||b[7])
  q.other.push({osm,source:b.source??'landmark'})
  continue
 }
 const x=b[5],z=b[6],cut=floorOf(b)
 q.modelled++
 assert.equal(c.osm,osm)
 assert.equal(c.kind,kind)
 if(h)assert.equal(c.top,h*.1)
 assert(c.top>=c.eave&&c.eave>=2.2&&c.top<=5)
 if(c.top>c.eave)q.peaked++
 if(c.transport)q.transport++
 if(c.lit)q.lit++
 if(c.bench){
  q.seats++
  assert(canopySolid(c,c.bench.x,c.bench.z,0))
 }
 assert(c.posts.length>=3)
 for(const [u,v]of c.posts){
  assert(inside(b[3],u,v)&&canopySolid(c,u,v,0))
  q.posts++
 }
 // Some small shelters sit within a larger building. Do not create
 // a hole in the surrounding building to make an extra pedestrian route.
 if(!inside(b[3],x,z)||canopySolid(c,x,z,0))continue
 q.outlined++
 if(inBlock(x,z,0)){
  const other=db.solids.get(cell(x,z)).filter(v=>v!==b&&inside(v[3],x,z))
  assert(other.length)
  q.shared.push([osm,...other.map(v=>blocks[db.blocks.indexOf(v)])])
 }else if((!cut||!openFloor(cut,x,z))&&c.eave<=4.81){
  assert(lowRoof(x,z,0))
  q.shaded++
 }
}
assert.equal(q.classified,682)
assert.equal(q.modelled,680)
assert.equal(q.transport,25)
assert(q.outlined>615&&q.shaded>600)
assert.equal(q.shared.length,5)
assert.equal(q.labels.length,9)
console.log(q)
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(q,null,1)+'\n')
