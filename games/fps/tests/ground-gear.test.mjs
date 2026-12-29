import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolveObjectURL} from 'node:buffer'
import {gearContact} from '../dist/preparation.js?v=2.22.36'
import {createCanvas} from '@napi-rs/canvas'
import * as T from '../dist/vendor/three.core.js'
import {loadArt} from '../tools/framebench.cjs'
import {looseViews} from '../tools/study-views.mjs'
import {dress} from '../dist/collection.js?v=2.22.36'
import {paint} from '../dist/geo.js?v=2.22.36'
import {galleryItems} from '../dist/loadout.js?v=2.22.36'
import {deckAt} from '../dist/layout.js?v=2.22.36'
import {refineContact} from '../dist/squad.js?v=2.22.36'
import {Display} from '../dist/render.js?v=2.22.36'
import {spans,dispatch} from '../dist/elevation.js?v=2.22.36'
import {serviceSteps} from '../dist/viaduct.js?v=2.22.36'
import {Round} from '../dist/sim.js?v=2.22.36'
globalThis.document={createElement:()=>createCanvas(1,1)}
const art=await loadArt(),materials=dress(paint(art),art)
const r=new Round({seed:482,format:0})
const view=Object.assign(Object.create(Display.prototype),{contactAtlas:art['gear-contact'],materials,loot:[],s:new T.Scene(),gl:{shadowMap:{}}})
const visible=()=>view.loot.filter(o=>o.visible)
function drop(id,x,z,y=deckAt(x,z),yaw=0){
 r.drops.length=0
 Object.assign(r.p,{x,z,y})
 r.dropGun({x,z,y,yaw},id,4)
 const data=structuredClone(r.drops)
 view.gl.shadowMap.needsUpdate=false
 view.groundGear(r)
 assert.equal(view.gl.shadowMap.needsUpdate,true)
 assert.equal(visible().length,1)
 view.gl.shadowMap.needsUpdate=false
 view.groundGear(r)
 assert(!view.gl.shadowMap.needsUpdate)
 assert.deepEqual(r.drops,data)
 return visible()[0]
}
const masks=new Set()
let texels=0,count=0,minWidth=Infinity,minLength=Infinity
for(const id of galleryItems){
 const gun=drop(id,-12,187.65,0,.51)
 const [mesh,patch]=gun.children
 assert.equal(mesh.userData.id,id)
 assert.equal(mesh.userData.level,1)
 assert(!patch.castShadow&&!patch.material.depthWrite&&patch.material.transparent)
 const map=patch.material.map.image
 assert(!masks.has(map));masks.add(map)
 const {width:w,height:h}=map
 texels+=w*h
 const rgba=map.getContext('2d').getImageData(0,0,w,h).data
 const dots=new Map()
 let solid=0,edge=0,dark=0
 for(let z=0;z<h;z++)for(let x=0;x<w;x++){
  const a=rgba[(x+z*w)*4+3]
  dark=Math.max(dark,a)
  if(a>32)solid++
  if(!x||!z||x===w-1||z===h-1)edge=Math.max(edge,a)
 }
 assert(edge<=1&&dark>100&&solid>w*h*.024&&solid<w*h*.62,[id,edge,dark,solid,w,h])
 gun.updateMatrixWorld(true)
 const p=new T.Vector3(),local=new T.Vector3(),inverse=gun.matrixWorld.clone().invert()
 let casting=0,min=Infinity
 mesh.traverseVisible(o=>{
  if(!o.isMesh)return
  if(o.castShadow){casting++;assert(o.receiveShadow)}
  const pos=o.geometry.attributes.position
  for(let i=0;i<pos.count;i++){
   p.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld)
   min=Math.min(min,p.y)
   if(p.y<=.00181){
    local.copy(p).applyMatrix4(inverse)
    dots.set([local.x,local.z].join(','),local.clone())
   }
  }
 })
 assert(casting>0&&Math.abs(min-.0014)<.000002&&dots.size>=3,[id,casting,min,dots.size])
 const size=new T.Box3().setFromPoints([...dots.values()]).getSize(new T.Vector3())
 assert(size.x>.032&&size.z>.115,[id,size.x,size.z])
 minWidth=Math.min(minWidth,size.x);minLength=Math.min(minLength,size.z)
 count+=dots.size
}
assert.equal(masks.size,17)
assert(art['gear-contact']?.width===512)
assert.equal(art['gear-contact'].height,512)
assert(texels<=512*512)
assert.deepEqual(new Set(looseViews().map(f=>f.loose[0])),new Set(galleryItems))

// Sample both approaches to the gallery, workshop and bridge steps.
// For the large spans use the actual drawn boxes as independent evidence,
// never a copy of the continuous walking-plane approximation.
const stairs=[]
for(const q of r.boxes.filter(q=>q.stair)){
 const cross=q.w<q.d
 const dx=cross?.086:0,dz=cross?0:.086
 const sign=Math.sign(deckAt(q.x-dx,q.z-dz)-deckAt(q.x+dx,q.z+dz))
 stairs.push({x:q.x,z:q.z,y:q.top,cross,sign,depth:Math.min(q.w,q.d),width:Math.max(q.w,q.d)})
}
for(const a of spans.concat(dispatch.flights)){
 const bridge=spans.includes(a),cross=!bridge||!!a.cross
 for(const sign of bridge?[-1,1]:[1]){
  serviceSteps({
   box(u,y,t,w,h,d){
    if(u!==0||w!==(a.stairWidth||a.w))return
    stairs.push({x:a.x+(cross?t:0),z:a.z+(cross?0:t),y:y+h/2,cross,sign,depth:d,width:w})
   },beam(){}
  },a,sign,0)
 }
}
let seats=0,maxShift=0
for(const step of stairs){
 const {x,y,z,sign,cross,depth,width}=step
 for(const id of galleryItems){
  const offset=(seats%3-1)*Math.min(.117,depth*.42)
  const px=x+(cross?offset:0),pz=z+(cross?0:offset)
  const gun=drop(id,px,pz,deckAt(px,pz),seats*1.03)
  const q=gun.position,size=gun.userData.size
  const patch=gun.children[1],extent=patch.geometry.parameters.width
  const along=cross?q.x-x:q.z-z
  const axis=cross?Math.cos(gun.rotation.y):-Math.sin(gun.rotation.y)
  assert(Math.abs(q.y-y)<.0045&&q.y>=y,[x,y,z,id,q.y])
  assert(Math.abs(axis)>.999&&size.z<width-.4)
  assert(sign===0||sign*along-size.x/2>=-depth/2-.0001,[x,y,z,id,sign,along,size.x,depth])
  assert(patch.scale.x>0)
  const half=extent*patch.scale.x/2
  assert(Math.abs(along+axis*patch.position.x)+half<=depth/2+.000001)
  for(const i of [0,1]){
   const u=patch.geometry.attributes.uv.getX(i)
   assert(u>=0&&u<=1&&Math.abs((u-.5)*extent-(patch.position.x+(i?half:-half)))<1e-6)
  }
  maxShift=Math.max(maxShift,Math.hypot(px-q.x,pz-q.z))
  seats++
 }
}
assert(stairs.length>=500&&maxShift<.20)
for(const [x,z,y] of [[-12,187.65,0],[16,-7,3.8],[39,2,6]]){
 const gun=drop(7,x,z,y)
 const patch=gun.children[1]
 assert.equal(patch.scale.x,1);assert.equal(patch.position.x,0)
 assert(Math.abs(gun.position.y-y-.0014)<1e-6)
}

// Co-located duplicates share only the cached texture and material. Each
// instance keeps its own clipped UV range and world shadow lifecycle.
const step=stairs.find(q=>q.depth<.36)
drop(20,step.x,step.z)
for(let i=1;i<=6;i++)r.dropGun({x:step.x+i*.3,z:step.z,y:r.p.y,yaw:i},20,4)
r.dropGun({x:r.p.x,y:r.p.y+6,z:r.p.z,yaw:0},9,4)
r.dropGun({x:r.p.x+16,y:r.p.y,z:r.p.z,yaw:0},3,4)
view.groundGear(r)
assert.equal(visible().length,5)
assert(visible().every(o=>o.name==='gear20_1'))
assert.equal(new Set(visible().map(o=>o.children[1].material)).size,1)
assert.equal(new Set(visible().map(o=>o.children[1].geometry)).size,5)
const reused=view.loot.length
r.drops.reverse();view.gl.shadowMap.needsUpdate=false
view.groundGear(r)
assert(!view.gl.shadowMap.needsUpdate)
r.drops.length=0;view.groundGear(r)
assert(view.gl.shadowMap.needsUpdate)
assert(!visible().length)
drop(20,step.x,step.z)
assert.equal(view.loot.length,reused)
// A data saver match starts entirely from the packed mip. Verify its
// coverage against the exact average of the 8 x 8 blocks on the full sheet.
const full=view.loot
Object.assign(view,{contactAtlas:null,saveData:true,loot:[],s:new T.Scene()})
let maxError=0
for(const id of galleryItems){
 const gun=drop(id,-12,187.65,0,.51)
 const map=gun.children[1].material.map,small=map.image
 const {width:w,height:h}=small
 assert(!view.contactRequested)
 const alpha=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data
 const low=alpha(small)
 const prev=full.find(g=>g.name===gun.name).children[1].material.map.image
 const high=alpha(prev)
 assert.equal(prev.width,w*8);assert.equal(prev.height,h*8)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  let sum=0
  for(let v=0;v<8;v++)for(let u=0;u<8;u++)sum+=high[4*((y*8+v)*w*8+x*8+u)+3]
  maxError=Math.max(maxError,Math.abs(sum/64-low[(y*w+x)*4+3]))
 }
 const version=map.version
 refineContact(gun,art['gear-contact'])
 refineContact(gun,art['gear-contact'])
 assert.equal(map.version,version+1)
 assert.deepEqual(alpha(map.image),high)
}
assert(maxError<=8.5)
console.log({count,minWidth,minLength,texels,steps:stairs.length,seats,maxShift,maxError})

// The optional high-resolution mask is shared, low priority and separate
// from the field archive. A short or corrupt sheet leaves the packed mip.
const requests=[]
const original={fetch:globalThis.fetch,Image:globalThis.Image}
try{
 const bytes=readFileSync(new URL('../dist/art/gear-contact.webp',import.meta.url))
 globalThis.fetch=async(url,options)=>{
  requests.push({url,priority:options.priority})
  return new Response(bytes,{headers:{'content-type':'image/webp'}})
 }
 let valid=true
 globalThis.Image=class{
  async decode(){
   const blob=resolveObjectURL(this.src)
   assert.deepEqual(Buffer.from(await blob.arrayBuffer()),bytes)
   this.width=valid?512:511;this.height=512
  }
 }
 const [first,second]=await Promise.all([gearContact(),gearContact()])
 assert(first&&first===second)
 assert.equal(await gearContact(),first)
 assert.equal(requests.length,1)
 assert.equal(requests[0].priority,'low')
 assert.match(requests[0].url,/^art\/gear-contact\.webp\?v=[a-f0-9]{16}$/)
 valid=false
 const isolated=await import('../dist/preparation.js?v=2.22.36#short-sheet')
 assert.equal(await isolated.gearContact(),undefined)
 assert.equal(requests.length,2)
}finally{Object.assign(globalThis,original)}
