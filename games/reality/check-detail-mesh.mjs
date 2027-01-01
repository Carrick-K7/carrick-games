// Compare welded CAD topology, physical dimensions and the installed mesh.
// A unit change, inward winding or a flipped bank on the wall each fails
// independently. Dimensions and reference volumes come from the CAD solids.
import assert from 'node:assert/strict'
import {db} from './qa/service-check.mjs'
import {detailMesh} from './dist/detail-mesh.js'
import {mailFittings} from './dist/sg-cassette.js'
import {fittings} from './dist/sg-pull.js'
import {liftOpening} from './dist/sg-vestibule.js'
import {buildMail,showMail} from './dist/sg-mail.js'
import {setCollector,LIT} from './dist/render.js'
import {nearby} from './dist/sg-net.js'
import {groundAt} from './dist/sg-relief.js'
import {wallCoords} from './dist/sg-frontage.js'
import {createWorld,visitStreetMeshes,recentDistricts} from './dist/sg-world.js'
import {probe} from './qa/visual/rays.mjs'
import {inspectEdges} from './qa/visual/mail-edges.mjs'

const close=(a,b,eps=1e-7)=>assert(Math.abs(a-b)<eps,a+' vs '+b)
const diff=(a,b)=>a.map((v,i)=>v-b[i])
const dot=(a,b)=>a.reduce((s,k,i)=>s+k*b[i],0)
const cross=(a,b)=>[0,1,2].map(i=>a[(i+1)%3]*b[(i+2)%3]-b[(i+1)%3]*a[(i+2)%3])
const volumes={hood:27105.39,frame:5845.91,paper:3776.64,seal:1763.79,collar:1425.32,plug:1017.16}
const mail=detailMesh(mailFittings,.00001)
const door=detailMesh(fittings,.0001)
assert.deepEqual(Object.keys(mail),Object.keys(volumes))
assert.deepEqual(Object.keys(door),['rubber','rosette','neck','grip','ferrule'])
let vertices=0,faces=0
for(const [key,{points,triangles}]of Object.entries({...mail,...door})){
 vertices+=points.length
 faces+=triangles.length
 assert.equal(new Set(points.map(p=>p.join(','))).size,points.length)
 const edges=new Set(),used=new Set()
 let volume=0
 for(const [a,b,c,...n]of triangles){
  const p=points[a],q=points[b],r=points[c]
  close(Math.hypot(...n),1)
  const raw=cross(diff(q,p),diff(r,p))
  assert(dot(raw,n)>0)
  close(dot(raw,n)/Math.hypot(...raw),1)
  volume+=dot(p,cross(q,r))/6
  for(const [v,u]of [[a,b],[b,c],[c,a]]){
   assert(!edges.has(v+','+u))
   edges.add(v+','+u)
   used.add(v)
  }
 }
 for(const pair of edges)assert(edges.has(pair.split(',').reverse().join(',')),key+' seam')
 assert.equal(used.size,points.length)
 assert(volume>0,key+' inverted')
 if(key in volumes)close(volume*1e9/volumes[key],1,.012)
}
assert.equal(vertices,1365)
assert.equal(faces,2694)
assert.throws(()=>detailMesh(mailFittings,0),/unit/)
assert.throws(()=>detailMesh({missing:'AQAA'},.001),/size/)
const small=new Uint16Array([3, 0,0,0, 12,0,0, 0,3,0, 0,1,3])
const unpack=()=>detailMesh({bad:Buffer.from(small.buffer).toString('base64')},.0001)
assert.throws(unpack,/index/)
small[12]=0
assert.throws(unpack,/area/)

const b=db.blocks[1912],opening=liftOpening(b)
const {edge,centre,half}=opening
const cells=new Set()
nearby(b[5],b[6],o=>{if(o.b.includes(b))cells.add(o)})
assert.equal(cells.size,1)
setCollector(batch=>batch)
const installed=[]
let bank
try{
 createWorld()
 visitStreetMeshes(cells,(mesh,kind,...args)=>{
  if(kind==='fixture')installed.push([mesh,...args])
 })
 bank=buildMail(opening)
 // Street LOD, the main view and the rear mirrors have different ranges.
 // No fixture buffer or transforms until one of the near views needs them.
 const freed=[],reserve=recentDistricts(layer=>freed.push(layer))
 const tile={},layer={mesh:{parts:[{count:6}]},mail:bank,lod:2}
 let builds=0,needed=false
 setCollector(batch=>{builds++;return batch})
 for(const [dist,inside,expected]of [[406,true,0],[396,true,0],[28.2,true,0],[1,false,0],
  [27.8,true,28],[1,false,0],[0,true,28],[28.2,true,0],[1,true,28]]){
  const x=bank.x+dist,z=bank.z,cam=[x,bank.y-groundAt(x,z),z]
  let calls=0,draws=0
  showMail(bank,cam,(mesh,...args)=>{
   assert.equal(mesh,bank.mesh)
   assert.deepEqual(args,bank.mounts[draws++])
  },(...bounds)=>{
   assert.deepEqual(bounds,[bank.x,bank.y,bank.z,1.05])
   calls++
   return inside
  })
  assert.equal(calls,dist>28?0:1)
  assert.equal(draws,expected)
  if(dist===406){
   reserve.retire(tile,layer)
   assert.equal(reserve.take(tile,2),layer)
  }
  if(expected)needed=true
  assert.equal(builds,needed?1:0)
  if(!needed){
   assert.equal(bank.mesh,null)
   assert.equal(bank.mounts,null)
  }
 }
 assert.equal(builds,1)
 reserve.retire(tile,layer)
 assert.equal(reserve.take(tile,2),undefined)
 assert.deepEqual(freed,[layer])
}finally{setCollector(null)}
assert.equal(installed.length,28)
const mesh=installed[0][0]
assert.deepEqual([...mesh.keys()],[LIT])
assert.deepEqual(mesh,bank.mesh)
const data=mesh.get(LIT)
assert(data.every(Number.isFinite))
assert(data.length%24===0)
const tris=[]
for(let i=0;i<data.length;i+=24){
 const p=k=>data.slice(i+k*8,i+k*8+3)
 tris.push({a:p(0),b:p(1),c:p(2),tex:LIT})
}
// At a glancing angle a painted key would stay at z=0.
const depth=(x,y)=>probe(tris,[x*.001,y*.001,.1],[0,0,-1])?.p[2]
for(const [x,y,z] of [[110,-34,3.8],[115,-34,8],[122,-34,6.5],[-82,-32,2],
 [-82,-17,5],[0,51.45,19],[0,54,19],[0,60,12.5]]){
 close(depth(x,y),z*.001,.00016)
}
assert.equal(depth(0,36),undefined)
assert.equal(depth(0,49),undefined)
// Check the installed faces, not just the nominal width of a CAD coupon.
// All three cuts must hit the visible surface at every millimetre.
const profiles=inspectEdges((x,y,z)=>close(depth(x,y),z*.001,.00002))
assert.deepEqual(profiles.map(p=>p.rows.length),[249,85,85])
const pairs=new Set()
for(const [i,[shared,x,y,z,h]]of installed.entries()){
 assert.equal(shared,mesh)
 assert.deepEqual([x,y,z,h],bank.mounts[i])
 const [along,d]=wallCoords(edge,x,z)
 close(along,centre-half+.207)
 close(d,-1.046+(Math.floor(i/7)-1.5)*.335)
 close(y-groundAt(x,z),1.23+(i%7-3)*.171)
 close(Math.cos(h),edge.v)
 close(Math.sin(h),-edge.u)
 // Enclose every installed vertex even after turning the stamp and
 // applying the terrain height at the individual door, with a margin.
 for(let k=0;k<data.length;k+=8){
  const radius=Math.hypot(x-bank.x,z-bank.z)+Math.hypot(data[k],data[k+2])
  assert(Math.hypot(radius,y+data[k+1]-bank.y)<1)
 }
 pairs.add([x,y,z].join(','))
}
assert.equal(pairs.size,28)
for(const [distance,count]of [[0,28],[27.8,28],[28.2,0],[250,0],[1,28]]){
 const x=bank.x+distance,z=bank.z
 let n=0
 showMail(bank,[x,bank.mounts[3][1]-groundAt(x,z),z],()=>n++,()=>true)
 assert.equal(n,count)
}
console.log('CAD',vertices,'welded points',faces,'closed faces,',tris.length,'visible-mesh triangles shared by',pairs.size,'mounts')
