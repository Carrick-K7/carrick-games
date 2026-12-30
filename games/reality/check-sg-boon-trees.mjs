// A clear walking and driving passage below a roof is not a planting site.
// Test final, clipped meshes from the terminal and the adjoining streets.
// Use the actual 58 triangles here, not the renderer’s reconstructed rim.
import assert from 'node:assert/strict'
import {db} from './qa/service-check.mjs'
import {nearby} from './dist/sg-net.js'
import {origin} from './dist/sg-boon.js'
import {setCollector,SOLID} from './dist/render.js'
import {trees,palms} from './dist/paint.js'
import {createWorld,visitStreetMeshes} from './dist/sg-world.js'
import {groundAt} from './dist/sg-relief.js'

const b=db.blocks[123909],a=b[3],t=b[4]
assert.equal(b.passage[0],'Boon Lay Int')
const outline=JSON.stringify([b[3],b[4],b.passage])
const roof=[]
for(let i=0;i<t.length;i+=3){
 roof.push([0,1,2].map(j=>a.slice(2*t[i+j],2*t[i+j]+2)))
}
assert.equal(roof.length,58)
const {left,right,top,bottom}=b.bounds
// Two roadside roots west of the hall. Coordinates are rounded to 1 cm.
// A third root at the B10 queue under the ceiling was a synthetic sample.
const plants=[
 [-12879.84,1166.33,8.7],
 [-12851.49,1254.28,11.7],
 [-12686.30,1146.00,13.51]
].map(([x,z,h])=>({x,z,h,pole:new Set(),edges:new Map(),top:groundAt(x,z)+h*.31+.03}))
// Separating axes for the plan projections, including a leaf card whose
// vertical triangle projects to a segment. Reject contact within 1 mm.
function apart(p,q){
 for(const tri of [p,q])for(let i=0;i<3;i++){
  const [x,z]=tri[i],[u,v]=tri[(i+1)%3],len=Math.hypot(x-u,z-v)
  if(len<1e-8)continue
  const coord=([px,pz])=>((px-x)*(v-z)-(pz-z)*(u-x))/len
  const a=p.map(coord),b=q.map(coord)
  if(Math.max(...a)<Math.min(...b)-.001||Math.max(...b)<Math.min(...a)-.001)return true
 }
 return false
}
const seed=[[0,0],[0,10],[10,0]]
assert(!apart(seed,[[-4,2],[12,2],[-4,2]]))
assert(apart(seed,[[-4,-1],[12,-1],[-4,-1]]))
const tiles=[]
nearby(origin[0],origin[1],o=>tiles.push(o))
assert.equal(tiles.length,9)
assert.equal(tiles.filter(o=>o.b.includes(b)).length,1)
let total=0,hits=0
setCollector(batch=>batch)
createWorld()
visitStreetMeshes(tiles,(mesh,kind)=>{
 if(kind!=='street')return
 const solid=mesh.get(SOLID)??[]
 for(let j=0;j<solid.length;j+=8){
  const x=solid[j],z=solid[j+2]
  if(x<left-20||x>right+20||z<top-20||z>bottom+20)continue
  for(const plant of plants){
   const d=Math.hypot(x-plant.x,z-plant.z)
   if(Math.abs(solid[j+1]-plant.top)<.01&&Math.abs(d-.238*.64)<.01)
    plant.pole.add([x,z].map(v=>v.toFixed(3)).join('/'))
  }
 }
 for(const m of [...trees,...palms]){
  const sheet=mesh.get(m)
  if(!sheet)continue
  for(let j=0;j<sheet.length;j+=24){
   const card=[j,j+8,j+16].map(k=>[sheet[k],sheet[k+2],sheet[k+3]])
   if(card.every(p=>p[0]<left-20)||card.every(p=>p[0]>right+20)||
    card.every(p=>p[1]<top-20)||card.every(p=>p[1]>bottom+20))continue
   total++
   if(roof.some(face=>!apart(face,card)))hits++
   const [l,,r]=card.toSorted((p,q)=>p[2]-q[2])
   if(!(l[2]<.5&&r[2]>.5))continue
   const k=(.5-l[2])/(r[2]-l[2])
   const x=l[0]+k*(r[0]-l[0]),z=l[1]+k*(r[1]-l[1])
   for(const p of plants){
    if(Math.hypot(x-p.x,z-p.z)>.01)continue
    const span=Math.hypot(r[0]-l[0],r[1]-l[1])
    assert.ok(Math.abs(span/(r[2]-l[2])-p.h*1.2)<.01,'leaf scale')
    p.edges.set([l[0],l[1],r[0],r[1]].join('/'),r[2]-l[2])
   }
  }
 }
})
setCollector(null)
assert.equal(JSON.stringify([b[3],b[4],b.passage]),outline)
const counts=plants.map(p=>[p.pole.size,p.edges.size,[...p.edges.values()].filter(v=>v<1-1e-6).length])
console.log('Boon Lay tree cards',tiles.length,'districts',total,'triangles',hits,'intrusions',counts)
assert(total>100)
assert.equal(hits,0)
assert.deepEqual(counts,[[5,2,1],[5,2,1],[0,0,0]])
