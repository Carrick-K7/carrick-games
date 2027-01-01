import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import * as T from '../dist/vendor/three.core.js'
import {makePort,trace} from '../dist/world.js?v=2.22.59'
import {Pack} from '../dist/geo.js?v=2.22.59'
import {halls} from '../dist/layout.js?v=2.22.59'
import {galleries,doorHead,upperLevel} from '../dist/gallery.js?v=2.22.59'
import {galleryArt,galleryRims} from '../dist/gallery-art.js?v=2.22.59'
import {district} from '../dist/district.js?v=2.22.59'
import {detailAreas} from '../dist/port.js?v=2.22.59'
import {hallViews} from '../tools/study-views.mjs'

globalThis.document={createElement:()=>createCanvas(1,1)}
const scene=new T.Group(),areas=detailAreas(),g=new Pack()
const names=['flat','plate','cement','hangar','traffic','stairs','light']
const m=Object.fromEntries(names.map(k=>[k,new T.MeshBasicMaterial()]))
district(scene,m,areas)
galleryArt(g,m,()=>{},areas)
scene.add(g.build(m,true))
areas.build(scene,m)
scene.updateMatrixWorld(true)
const parts=[]
scene.traverseVisible(o=>{if(o.isMesh)parts.push(o)})
const ray=new T.Raycaster(),v=(x,y,z)=>new T.Vector3(x,y,z)
const boxes=makePort()
let treads=0,passages=0,rims=0,joins=0,heads=0,soffits=0
for(const a of halls)for(const s of [-1,1])for(const side of [true,false]){
 const nx=side?s:0,nz=side?0:s
 const w=side?5:a.gap,h=doorHead(a,side)
 const x=a.x+nx*a.w/2,z=a.z+nz*a.d/2
 for(const f of [-1,-.54,0,.54,1])for(const y of [.06,.69,1.61,2.24,h-.08]){
  const u=(w*.5-.041)*f
  ray.set(v(x+nx*1.3+(side?0:u),y,z+nz*1.3+(side?u:0)),v(-nx,0,-nz))
  ray.far=1.82
  const hit=ray.intersectObjects(parts,false)[0]
  // At each control room entrance the side of the very first flight
  // begins .35 inside one corner. Its tread and painted nose must agree
  // with the solid deck. The other 396 rays must be fully clear.
  const contact={}
  const depth=trace(boxes,...ray.ray.origin.toArray(),-nx,0,-nz,ray.far,contact)
  if(a.id===2&&!side&&f===s&&y<1){
   assert(contact.box?.stair&&Math.abs(depth-1.65)<1e-5)
   assert(hit&&Math.abs(hit.distance-depth)<.041,'misaligned nosing')
   treads++
  }else{
   assert.equal(depth,ray.far)
   assert(!hit,['door',a.id,side,s,f,y,hit?.point.toArray()].join(' '))
  }
  passages++
 }
 // The lintel and the plate above it must not contribute competing
 // coplanar undersides. Probe off each triangle diagonal as well.
 if(!side&&h<4.6)for(const k of [-.33,-.156,.049,.241,.351]){
  ray.set(v(x+k*w,h-.087,z+.05*nz),v(0,1,0));ray.far=.103
  const list=ray.intersectObjects(parts,false)
  assert.equal(list.length,1,['lintel',a.id,s,k,list.map(q=>q.distance)].join(' '))
  assert(Math.abs(list[0].distance-.087)<.0001)
  soffits++
 }
 // Underside of the lamp should be visible even when the hood is present.
 const t=side?.37:.744
 ray.set(v(x+nx*t,h-.39,z+nz*t),v(0,1,0))
 ray.far=.575
 const lamp=ray.intersectObjects(parts,false)[0]
 assert(lamp&&lamp.object.material===m.light,['lamp',a.id,side,s,lamp?.point.toArray()].join(' '))
}
for(const a of galleries){
 galleryRims(a,(x,z,len,yaw)=>{
  const inner=(x,z)=>a.landings.some(b=>Math.abs(b.x-x)<b.w*.5&&Math.abs(b.z-z)<b.d*.5)
  for(let i=0;i<17;i++){
   const t=len*((i+.5)/17-.5)
   const p=x+Math.cos(yaw)*t,q=z-Math.sin(yaw)*t
   const dx=.012*Math.sin(yaw),dz=.012*Math.cos(yaw)
   assert(inner(p-dx,q-dz)&&!inner(p+dx,q+dz),'trim across a shared floor')
   joins++
  }
  rims++
 })
 for(const f of a.flights){
  for(const u of [-.655,0,.655])for(const step of [0,4,8,12,16,18]){
   const t=6*(step+.5)/f.steps,p=f.point(t)
   ray.set(v(p.x+(f.cross?0:u),upperLevel*(step+1)/f.steps+.056,p.z+(f.cross?u:0)),v(0,1,0))
   ray.far=1.95
   const hit=ray.intersectObjects(parts,false)[0]
   assert(!hit,['stair',a.room.id,f.s,u,step,hit?.point.toArray()].join(' '))
   heads++
  }
 }
}
assert.equal(rims,30)
assert.equal(joins,510)
assert.equal(passages,400)
assert.equal(treads,4)
assert.equal(heads,108)
assert.equal(soffits,20)
const views=hallViews()
assert.equal(new Set(views.map(v=>v.name)).size,68)
assert(views.every(v=>v.pose.every(Number.isFinite)))
console.log(soffits,'single lintels,',passages-treads,'clear rays,',treads,'aligned stair edges, 16 visible lamps,',heads,'stair clearances and',joins,'gallery edge samples')
