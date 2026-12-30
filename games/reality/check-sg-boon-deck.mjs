// The near district includes the generic lamps, room rings and visible
// road cuts as well as the custom station. Use those same submitted
// triangles to look for anything in front of the printed exit faces.
import assert from 'node:assert/strict'
import {db} from './qa/service-check.mjs'
import {streetMesh,probe} from './qa/visual/rays.mjs'
import {cameras} from './qa/visual/cameras.mjs'
import {uv,world} from './dist/sg-boon.js'
import {materials} from './dist/render.js'
import {hallSurfaces} from './dist/sg-boon-fixtures.js'
import {groundAt} from './dist/sg-relief.js'

const b=db.blocks[123909],outline=JSON.stringify([b[3],b[4],b.passage])
const mesh=streetMesh(b),poses=cameras('boon')
assert.equal(JSON.stringify([b[3],b[4],b.passage]),outline)
const finish=hallSurfaces()
assert.equal(mesh.get(finish.slab).length,b[4].length*8)
assert(mesh.get(finish.louvre).length>24*50)
const points=(a,i)=>{
 const [x,z]=uv(a[i],a[i+2])
 return [x,a[i+1],z]
}
const index=[]
for(const [tex,a]of mesh){
 for(let i=0;i<a.length;i+=24){
  if(Math.max(a[i+1],a[i+9],a[i+17])<2.5||Math.min(a[i+1],a[i+9],a[i+17])>6.22)continue
  const p=points(a,i),q=points(a,i+8),r=points(a,i+16)
  if(Math.max(p[0],q[0],r[0])< -98||Math.min(p[0],q[0],r[0])>98)continue
  const lo=Math.min(p[0],q[0],r[0]),hi=Math.max(p[0],q[0],r[0])
  if(lo> -75&&hi<85)continue
  index.push({tex,a:p,b:q,c:r,lo,hi,near:Math.min(p[2],q[2],r[2]),far:Math.max(p[2],q[2],r[2])})
 }
}
// Independent negative control. Extend only the two original boundary
// segments above the sill. The printed face and all cameras stay fixed.
const flush=[]
for(const ring of b.passage[1])for(const edge of ring){
 for(let i=2;i<edge.length;i+=2){
  const [u,v]=uv(edge[i-2],edge[i-1]),[x,z]=uv(edge[i],edge[i+1])
  if(Math.min(Math.hypot(u+85.282,v+5.195),Math.hypot(x+85.282,z+5.195))>.02)continue
  const a=[u,1.34,v],q=[u,6.16,v],c=[x,6.16,z],d=[x,1.34,z]
  flush.push({a,b:q,c},{a,b:c,c:d})
 }
}
assert.equal(flush.length,4)
const labels=new Set(),errors=[]
let rays=0,peak=0
for(const [camera,x,z]of [['from-high-',-88,-1],['from-bend-',-91.6,-4],['from-throat-',92,-82.08]]){
 const east=x>0,px=x+(east?0:.059),pz=z+(east?.059:0)
 const [cx,h,cz]=poses[camera+0]
 const [ox,oz]=uv(cx,cz)
 assert.equal(groundAt(cx,cz),0)
 assert.equal(groundAt(...world(px,pz)),0)
 const local=index.filter(t=>t.hi>Math.min(x,ox)-3&&t.lo<Math.max(x,ox)+3&&
  t.far>Math.min(z,oz)-3&&t.near<Math.max(z,oz)+3)
 let missed=0,covered=0
 for(let step=-4;step<=4;step++){
  const eye=[ox+(east?0:.2*step),h,oz+(east?.2*step:0)]
  for(let i=-12;i<=12;i++)for(let j=-3;j<=3;j++){
   const p=[px+(east?.196*i:0),5.942+.059*j,pz+(east?0:.196*i)]
   const v=p.map((coord,k)=>coord-eye[k]),length=Math.hypot(...v)
   const direction=v.map(t=>t/length),blocker=probe(flush,eye,direction)
   if(blocker&&blocker.distance<length)covered++
   const hit=probe(local,eye,direction)
   const delta=hit?Math.abs(length-hit.distance):Infinity
   const m=materials[hit?.tex]
   if(delta>.002||m?.flags!==18||m.c.width!==1024||m.c.height!==128){
    if(missed<4)errors.push({camera,step,i,j,delta,tex:hit?.tex,point:hit?.p})
    missed++
   }else labels.add(hit.tex)
   peak=Math.max(peak,delta)
   rays++
  }
 }
 assert.equal(covered,camera==='from-bend-'?1057:0)
 console.log(camera,local.length,'near triangles',missed,'obstructed,',covered,'with flush control')
}
if(errors.length)console.error(errors)
assert.equal(errors.length,0)
assert.equal(labels.size,1)
assert.equal(rays,4725)
console.log('Boon Lay district',rays,'sight lines across 3 approaches, 9 positions each, max error',peak,'metres')
