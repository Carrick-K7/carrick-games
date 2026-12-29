import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import * as T from '../dist/vendor/three.core.js'
import {loadArt} from '../tools/framebench.cjs'
import {paint} from '../dist/geo.js?v=2.22.38'
import {dress} from '../dist/collection.js?v=2.22.38'
import {finish} from '../dist/finish.js?v=2.22.38'
import {parked,refineScorch} from '../dist/fleet.js?v=2.22.38'
import {makePort} from '../dist/world.js?v=2.22.38'
import {fleetViews} from '../tools/study-views.mjs'

Object.assign(globalThis,{Path2D,document:{createElement:()=>createCanvas(1,1)}})
const art=await loadArt(),m=dress(paint(art),art)
finish(m)
const hash=a=>createHash('sha256').update(a.array).digest('hex')
const cars=makePort().filter(b=>b.type==='car')
assert.equal(cars.length,15)
const plates=new Set(),blocks=[new Set(),new Set()],folds=blocks.map(()=>new Set())
const sides=[-1,1],position=new T.Vector3()
let contacts=0,clear=0,inside=0,error=0,glass=0,checked=0
for(const b of cars){
 const car=parked(m,b,false)
 for(const {object:model} of car.children[0].levels){
  const near=+model.name.slice(-1)
  if(!b.c){
   const outer=model.children.find(o=>o.material===m.van)
   const {position:p,uv}=outer.geometry.attributes
   const original=art.meshes[model.name].find(o=>o.part==='coachwork'&&o.material==='painted').g
   assert.equal(p,original.attributes.position)
   assert.equal(outer.geometry.attributes.uv1,original.attributes.uv1)
   assert.notEqual(uv,original.attributes.uv)
   for(const s of sides){
    let total=0
    for(let i=0;i<p.count;i++)if(s*p.getX(i)>0&&uv.getY(i)<.15){
     const x=uv.getX(i)*1024%512
     const slot=Math.floor(original.attributes.uv.getX(i)*1024/50)
     assert(slot===0||slot===1)
     const fromEdge=(2.014-p.getZ(i))*s+.203
     assert(Math.abs(fromEdge-(slot+(x%50-3)/44)*.203)<.0001)
     assert.equal(Math.floor(x/50),+(String(b.index).slice(-2)[slot]))
     assert.equal(Math.floor(uv.getX(i)*2),+(b.index%5===0||b.index%5===3&&s>0))
     total++
    }
    assert.equal(total,8)
   }
   plates.add(b.index%100)
   const pane=model.children.find(o=>o.material.userData.windscreen).material
   assert.equal(pane.transparent,!!near)
   assert.equal(pane.depthWrite,!near)
   assert.equal(pane.userData.sky,m.visor.userData.sky)
   if(near)for(const s of sides)for(let j=0;j<8;j++)for(let k=0;k<6;k++){
    const h=1.36+.112*k
    const ray=(x,z,dx,dz)=>{
     const hits=new T.Raycaster(new T.Vector3(x,h,z),new T.Vector3(dx,0,dz),0,6)
      .intersectObjects(model.children,false)
     const solid=hits.find(t=>!t.object.material.transparent)
     assert(solid&&solid.distance<5.13,[b.index,x,h,z,solid?.distance])
     if(hits[0]?.object.material===pane)glass++
     if(solid.object.name==='cab')inside++
     checked++
    }
    ray(4*s,-2.085+j*.127,-s,0)
    ray(s*(.047+j*.115),-4,0,1)
   }
  }else{
   const hull=model.children.find(o=>o.name==='hulk'&&o.material===m.scorch)
   const roof=model.children.find(o=>o.name==='twisted'&&o.material===m.scorch)
   assert(roof.visible&&roof.scale.y>0)
   const a=roof.geometry.attributes,source=art.meshes[model.name].find(o=>o.part==='twisted'&&o.material==='painted').g
   blocks[near].add(hash(hull.geometry.attributes.color))
   folds[near].add(hash(a.position))
   for(const attr of ['uv','uv1'])assert.deepEqual(a[attr].array,source.attributes[attr].array)
   for(let i=0;i<a.position.count;i++){
    assert(Math.abs(position.fromBufferAttribute(a.normal,i).length()-1)<.009)
    assert(a.uv.getX(i)>0&&a.uv.getX(i)<1&&a.uv.getY(i)>0&&a.uv.getY(i)<1)
    if(source.attributes.position.getY(i)>1.41)continue
    assert.equal(a.position.getY(i),source.attributes.position.getY(i))
    clear++
   }
  }
  // Closest point on the rubber beneath each axle, not a body-wide AABB.
  for(const s of sides)for(const t of sides){
   let best=Infinity
   for(const mesh of model.children)if(mesh.name==='body'&&mesh.material===m.rubber){
    const p=mesh.geometry.attributes.position
    for(let i=0;i<p.count;i++)if(Math.abs(p.getX(i)-s*.966)<.19&&Math.abs(p.getZ(i)-t*1.694)<.23)
     best=Math.min(best,p.getY(i))
   }
   error=Math.max(error,Math.abs(best))
   assert(Math.abs(best)<.0004,[model.name,b.index,s,t,best])
   contacts++
  }
 }
}
console.log({plates:[...plates],folds:folds.map(s=>s.size),contacts,error,clear,checked,glass,inside})
assert.equal(plates.size,9)
for(const group of [...blocks,...folds])assert.equal(group.size,6)
assert.equal(contacts,120)
assert(checked===1728&&glass>1100&&inside>750)
for(const mat of [m.van,m.scorch]){
 assert.equal(mat.normalMap.channel,1)
 assert.equal(mat.roughnessMap.channel,1)
 assert.equal(mat.map.channel,0)
}
const atlas=m.scorch.map
assert.equal(atlas.image.width,64)
let disposed=0
atlas.addEventListener('dispose',()=>disposed++)
for(const frame of [null,{},m.plate.map.image,art.scorch,art.scorch])refineScorch(m,frame)
assert.equal(disposed,1)
assert.equal(atlas.image,art.scorch)
assert.equal(m.scorch.map,atlas)
const names=fleetViews().map(v=>v.name)
assert.equal(new Set(names).size,names.length)
for(let i=0;i<cars.length;i++)assert(names.includes('fleet-road'+i))
// Look across a side window and out of the windscreen at an
// oblique angle. These directions miss the perpendicular samples.
let corner=0,leak=0,glassOnly=0
for(const s of sides)for(const height of [1.395,1.583,1.714,1.96,2.015]){
 const mesh=parked(m,cars.find(b=>!b.c),false).children[0].levels[0].object.children
 for(let i=0;i<=16;i+=2)for(let j=0;j<=20;j+=2){
  const pane=new T.Vector3(s*1.09,height,-2.074+i*.058)
  const direction=new T.Vector3(-s,0,-1.38+.083*j).normalize()
  const origin=pane.addScaledVector(direction,-3)
  const hits=new T.Raycaster(origin,direction,0,6.6).intersectObjects(mesh,false)
  if(!hits[0]?.object.material.userData.windscreen)continue
  corner++
  const stop=hits.find(t=>!t.object.material.transparent)
  if(!stop)glassOnly++
  if(!stop||stop.point.z< -2.595)leak++
 }
}
console.log({corner,leak,glassOnly})
assert(corner>860&&leak===0)
