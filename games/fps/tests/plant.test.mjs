import assert from 'node:assert/strict'
import * as T from '../dist/vendor/three.core.js'
import {register,markPort} from '../dist/registry.js?v=2.22.17'
import {Round} from '../dist/sim.js?v=2.22.17'
import {createCanvas} from '@napi-rs/canvas'
import {makePort,trace,impactSurface,free} from '../dist/world.js?v=2.22.17'
import {roomAt} from '../dist/layout.js?v=2.22.17'
import {Pack} from '../dist/geo.js?v=2.22.17'
import {fitStation} from '../dist/plant.js?v=2.22.17'

const counts=[0,0,0,0],tall=counts.slice()
let rays=0,tris=0,outside=0
for(const b of makePort().filter(b=>b.type==='crate')){
 const pack=new Pack('enamel'),id=roomAt(b.x,b.z)
 const placed=fitStation(pack,b)
 assert.equal(placed,id>=0)
 assert.equal(impactSurface(b,1),placed?'metal':'timber')
 if(!placed){outside++;continue}
 assert.equal(id,b.area);counts[id]++
 if(b.c===2)tall[id]++
 const obj=pack.build({},true)
 obj.updateMatrixWorld(true)
 const bounds=new T.Box3().setFromObject(obj)
 const expected=[b.minX,b.y,b.minZ,b.maxX,b.top,b.maxZ]
 const actual=[...bounds.min.toArray(),...bounds.max.toArray()]
 expected.forEach((n,i)=>assert.ok(Math.abs(n-actual[i])<.00005,[b.area,b.c,n,actual[i]].join('/')))
 for(const mesh of obj.children)tris+=mesh.geometry.index.count/3
 // At prone, crouched, standing and just above the usable surface, the same
 // line must be physically blocked or clear in the mesh and the simulation.
 for(const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1]])for(const offset of [-.665,0,.665]){
  for(const y of [.39,.97,1.59,b.top-.042,b.top+.018]){
   const x=b.x-2*dx+dz*offset,z=b.z-2*dz+dx*offset
   const ray=new T.Raycaster(new T.Vector3(x,y,z),new T.Vector3(dx,0,dz),0,3)
   const [first]=ray.intersectObject(obj)
   assert.equal(!!first,y<b.top,[b.area,b.c,offset,y,dx,dz].join('/'))
   assert.equal(trace([b],x,y,z,dx,0,dz,3)<3,!!first)
   rays++
  }
 }
 for(const dx of [-.64,0,.64])for(const dz of [-.64,0,.64]){
  const ray=new T.Raycaster(new T.Vector3(b.x+dx,b.top+1,b.z+dz),new T.Vector3(0,-1,0),0,1.02)
  assert.ok(ray.intersectObject(obj).length,'Missing load-bearing top')
  rays++
 }
}
assert.deepEqual(counts,[4,6,6,4])
assert.deepEqual(tall,[2,3,2,2])
assert.equal(outside,71)
assert(tris<31000)
console.log('20 hall units,',outside,'street crates,',rays,'sight/footing rays,',tris,'equipment triangles.')

const labels=register(makePort())
assert.equal(labels.length,285)
assert.equal(new Set(labels.map(a=>a.code)).size,labels.length)
const decals=new Pack(),materials={}
globalThis.document={createElement:()=>createCanvas(1,1)}
markPort(decals,materials,makePort())
const [sheet]=decals.build(materials).children
assert.equal(sheet.material,materials.registration)
const uv=sheet.geometry.getAttribute('uv')
const codes=new Set()
for(let i=0;i<uv.count;i+=4){
 const box=new T.Box2()
 for(let j=0;j<4;j++)box.expandByPoint(new T.Vector2().fromBufferAttribute(uv,i+j))
 const tile=u=>Math.floor(u.x*8)+8*Math.floor(u.y*Math.ceil(labels.length/8))
 assert.equal(tile(box.min),tile(box.max))
 codes.add(tile(box.min))
}
assert.equal(codes.size,285)
assert.equal(uv.count/4,285*2+131*2)

// Use movement and gravity, not a teleported landing. Short loads and
// equipment still have the same 1.48 m foothold as the outdoor crates.
const r=new Round({seed:948,format:3}),p=r.p
r.units=[p]
let got=0,total=0
for(const b of r.boxes.filter(b=>b.type==='crate'&&b.c===1)){
 total++
 let ok=false,near=0
 for(let j=0;j<8&&!ok;j++)for(const d of [2.5,1.8,2.9]){
  const yaw=j*Math.PI/4,x=b.x-Math.sin(yaw)*d,z=b.z+Math.cos(yaw)*d
  if(!free(r.boxes,x,z,.4,0))continue
  near++
  Object.assign(p,{x,y:0,z,yaw,pitch:0,vx:0,vz:0,vy:0,flat:false,hp:100})
  let held=true
  for(let i=0;i<68;i++){
   if(Math.hypot(p.x-b.x,p.z-b.z)<.36)held=false
   r.player(1/60,{KeyW:held,jump:i===0},false)
  }
  ok=Math.abs(p.y-b.top)<.002&&Math.abs(p.x-b.x)<.822&&Math.abs(p.z-b.z)<.822
  if(ok)break
 }
 assert(ok,[b.x,b.z,b.area,near].join('/'))
 got++
}
assert.equal(total,59)
console.log(got,'real jumps and',codes.size,'distinct registry tiles passed.')
