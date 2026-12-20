import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {indexData,tiles,inside,cell} from './dist/sg-net.js'
const read=k=>JSON.parse(gunzipSync(readFileSync('dist/'+k)))
const raw=k=>read('sg/'+k+'.bin')
const priority=read('validation/visibility.json.gz'),origin=read('validation/lineage.json.gz')
const proof=read('validation/volume-sources.json.gz')
const original=new Set()
for(const [i,k] of [...origin.heights].entries())if(k==='0')original.add(i)
assert.equal(priority.rows.length,86194)
assert.equal(priority.samples,264407);assert.equal(priority.junctions,21982)
assert.equal(priority.rows.filter(r=>r[1]>0).length,78127)
let last=Infinity
for(const [id,score,street,corner,sky,area,way,x,z] of priority.rows){
 assert(original.delete(id),'Repeated or untraced block '+id)
 assert(score<=last&&score>=0&&corner<=street&&area>=0)
 if(score>0)assert((street||sky)&&way>=0&&Number.isFinite(x+z))
 last=score
}
assert.equal(original.size,0)
const changes=raw('volumes')
assert.equal(new Set(changes.map(row=>row[0])).size,changes.length)
assert.equal(Object.keys(proof).length,changes.length)
const db=indexData(...['roads','blocks','land','transit','places'].map(raw),[],raw('streets'),changes)
const hits=[0,0,0,0,0]
let count=0
for(const [id,height,type,floors] of changes){
 const b=db.blocks[id]
 assert.equal(b.source,type)
 assert.equal(proof[id][0],['','hdb','parts','parts','underground'][type])
 if(origin.heights[id]==='0')hits[type]++
 if(type===4){
  assert.equal(id,95076)
  assert.equal(origin.blocks[id],823789587)
  assert(!db.solids.get(cell(b[5],b[6]))?.includes(b))
  assert(!tiles.get(cell(b[5],b[6]))?.b.includes(b))
  assert(!b.passage&&b[7])
  continue
 }
 assert(height>0&&b[1]>b[2]&&b.peak>=height&&b.peak<=3200)
 if(type===1){
  assert.equal(floors,proof[id][3])
  assert.equal(b.sg.levels,floors)
  assert(Math.abs(height-(30.5*floors+9))<=.5)
 }
 if(type===2||type===3){
  const [,ratio,refs]=proof[id]
  assert(ratio>0&&ratio<=1)
  if(type===2)assert(ratio>=.9)
  assert(refs.length&&refs.every(([osm,h,source])=>osm>0&&h>0&&['levels','height'].includes(source)))
 }
 for(const t of b.tiers||[]){
  assert(t.top>t.bottom&&t.bottom>=height*.1&&t.top<=b.peak*.1)
  assert.equal(t.ends.at(-1)*2,t.a.length)
  assert.equal(t.tri.length%3,0)
  assert(t.tri.every(i=>i>=0&&i<t.a.length/2))
  const {left,right,top,bottom}=b.bounds
  for(let i=0;i<t.a.length;i+=2){
   assert(t.a[i]>=left-.06&&t.a[i]<=right+.06)
   assert(t.a[i+1]>=top-.06&&t.a[i+1]<=bottom+.06)
  }
  count++
 }
}
assert.deepEqual(hits,[0,37,750,84,1]);assert.equal(count,3256)
assert.equal(db.blocks[25524].peak,2180)
const towers=db.blocks[208].tiers.filter(t=>t.top===db.blocks[208].peak*.1)
assert.equal(towers.length,2)
assert(!inside(towers[0].a,towers[1].a[0],towers[1].a[1]))
assert(db.blocks[123909].tiers.filter(t=>t.top>50).length>=6)
assert(db.stops['14009'],'HarbourFront bus interchange must remain')
console.log('Height audit',hits,'of',priority.rows.length,'previous estimates,',count,'stepped meshes')
