// Verify the actual local mesh before the terrain transform. Both print faces
// must be upright, correctly handed and free of the wider steel post.
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {campusDay} from './qa/campus-day.mjs'
import {biologyDay} from './dist/sg-biology.js'
import {shelters,stopObstacle,platformAt} from './dist/sg-kerbs.js'
globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {masks}=await import('./dist/sg-world.js')
const {prepareKerbs,shelter}=await import('./dist/sg-kerb-art.js')
const {setCollector,materials}=await import('./dist/render.js')
const {model}=await import('./dist/geo.js')
const db=campusDay(masks,biologyDay)
const {tiles}=await import('./dist/sg-net.js')
const {terminal}=await import('./dist/sg-terminals.js')
const stationIds=new Set(shelters.map(k=>k.id))
const pins=[...tiles.values()].flatMap(tile=>tile.t.map(p=>p[4])).filter(id=>stationIds.has(id)&&!terminal(id))
assert.deepEqual(pins.sort(),[...stationIds].sort())
assert(stationIds.has('27111')&&stationIds.has('22521'))
console.log(pins.length,'stations,',2*pins.length,'faces',pins.join(' '))
assert.deepEqual([...db.stopServices.get('27111')].sort(),['179','179A','179B'])
assert.equal(db.stops['27111'][2],'Sch of Biological Science')
prepareKerbs(db)
setCollector(batch=>batch)
for(const k of shelters)check(k,model(()=>shelter(k)))
setCollector(null)
function check(k,batch){
 const c=Math.cos(k.h),s=Math.sin(k.h)
 const posts=[],prints=new Map([[-1,[]],[1,[]]])
 const close=(a,b)=>Math.abs(a-b)<1e-6
 let n=0
 for(const [tex,v] of batch){
  for(let i=0;i<v.length;i+=24){
   const triangle=[]
   for(let j=i;j<i+24;j+=8){
    const u=v[j]-k.x,w=v[j+2]-k.z
    triangle.push({x:c*u+s*w-5.64,y:v[j+1]-k.level-(c*u+s*w)*k.grade,z:-s*u+c*w-1.06,u:v[j+3],v:v[j+4]})
   }
   if(!triangle.every(p=>Math.abs(p.x)<.067&&Math.abs(p.z)<.625&&p.y>.139&&p.y<2.655))continue
   if(!tex){
    n++
    for(const p of triangle)if(Math.abs(p.x)>=.055){
     posts.push(p.y)
     assert(p.y<=1.706001,k.id+' mast crosses a printed face at height '+p.y)
    }
   }else{
    const side=Math.sign(triangle[0].x)
    for(const p of triangle){
     assert(close(p.x,side*.055))
     assert(close(p.z,side*(.5-p.u)*1.21))
     assert(close(p.y,2.18+(.5-p.v)*.91))
     prints.get(side).push(tex)
    }
   }
  }
 }
 assert(close(Math.min(...posts),.14))
 assert(Math.max(...posts)>=1.55-1e-6)
 if(n===30)assert(close(Math.max(...posts),1.706))
 const ids=new Set()
 for(const face of prints.values()){
  assert.equal(face.length,6)
  for(const id of face)ids.add(id)
 }
 assert.equal(ids.size,1)
 const {width,height}=materials[[...ids][0]].c
 assert.equal(width,512)
 assert.equal(height,384)
 assert(stopObstacle(k.x+5.64*c-1.06*s,k.z+5.64*s+1.06*c,k.level))
 for(const p of [k.exit,k.front,k.wait]){
  if(k.area)assert(close(platformAt(p.x,p.z,k.level),k.level+.15))
  assert(!stopObstacle(p.x,p.z,k.level))
 }
 if(['22521','27111'].includes(k.id))console.log(k.id,'• both faces clear •',n,'solid triangles • widest section ends at',Math.max(...posts).toFixed(3),'m')
}
