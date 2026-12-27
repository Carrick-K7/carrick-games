import assert from 'node:assert/strict'
import {db,saveReport} from './qa/service-check.mjs'
import {profiles} from './qa/hubs-profile.mjs'
import {dry,inside,inBlock,lowRoof,cell} from './dist/sg-net.js'
import {yishun} from './dist/sg-yishun.js'

const {face,stands}=yishun
function centre(a){
 let x=0,z=0
 for(let i=0;i<a.length;i+=2){x+=a[i];z+=a[i+1]}
 return {x:x*2/a.length,z:z*2/a.length}
}
const mall=db.blocks[88350],pool=db.ground[4090],slab=centre(mall[3]),water=centre(pool[1])
assert.equal(mall.sg.name,'Northpoint City')
assert.equal(mall.passage[1].length,1)
assert.equal(pool[0],5)
assert.deepEqual(db.ground.flatMap(([id,,,above],i)=>id===5&&above?[i]:[]),[4090])
assert(Math.abs(pool[3]-12.2)<.001)
assert.equal(cell(water.x,water.z),cell(face.x,face.z))
const [x,z]=face.at(-67,15.7)
assert(inside(pool[1],x,z)&&inside(mall[3],x,z))
assert(!db.water.some(r=>inside(r[0],x,z)))
for(const [u,v]of [[0,-17],[-80,-13],[94,40]])assert(inBlock(...face.at(u,v),.1))
const lanes=[[x,z],...[[60,72],[-83,2],[0,15.7],[42,47.5],[-76,31.1]].map(p=>face.at(...p))]
for(const [X,Z]of lanes){
 assert(dry(X,Z)&&!lowRoof(X,Z,.072)&&!inBlock(X,Z,.15))
}
// Mall, ground surfaces and individual queue islands are compiled into
// separate tiles. A shared x,z alone does not prove overhead clearance.
const levels=profiles(()=>[
 {key:'pool',x,z,origin:water,expected:[.046,12.222]},
 ...lanes.map(([x,z],j)=>({key:'lane '+j,x,z,origin:slab,expected:[.011,6.16,12.2]})),
 ...stands.flatMap(s=>[
  {key:s.label,x:s.wait.x,z:s.wait.z,origin:s,expected:[.13]},
  {key:s.label+' mall',x:s.wait.x,z:s.wait.z,origin:slab,expected:[.011,6.16,12.2]}
 ])
])
for(const p of levels){
 for(const h of p.expected)assert(p.heights.some(a=>Math.abs(a-h)<.009),JSON.stringify(p))
 const vehicle=p.key.startsWith('lane')||p.key==='pool'
 assert(!p.heights.some(a=>a>.2&&a<(vehicle?4.88:2.15)),JSON.stringify(p))
}
console.log('Yishun',levels.length,'profiles, 12 boarding or alighting islands under the mall and a dry lane below the pool')
saveReport(levels)
