import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {loadArt} from '../tools/framebench.cjs'
import * as T from '../dist/vendor/three.core.js'
import {Round} from '../dist/sim.js?v=2.22.54'
import {terrain} from '../dist/port.js?v=2.22.54'
import {paint} from '../dist/geo.js?v=2.22.54'
import {dress} from '../dist/collection.js?v=2.22.54'
import {Contacts} from '../dist/contact.js?v=2.22.54'

import {Ruins} from '../dist/ruins.js?v=2.22.54'
import {scatter} from '../dist/spall.js?v=2.22.54'
Object.assign(globalThis,{Path2D,document:{createElement:()=>createCanvas(1,1)}})
const art=await loadArt(),m=dress(paint(art),art),world=new T.Scene()
const r=new Round({format:0,seed:771}),boxes=r.boxes
const map=terrain(world,r,art,m,false)
const group=new Contacts(world,map,false)
const ruin=new Ruins(world,false,group.receivers)
assert.equal(ruin.patches.material.map.image.width,192)
ruin.refine({width:512,height:512})
assert.equal(ruin.patches.material.map.image.width,192)
ruin.refine(art.deposits)
assert.equal(ruin.patches.material.map.image.width,1024)
assert.equal(ruin.patches.material.map.image,art.deposits)
const b={...r.load,y:0,h:.53}
ruin.collapse(b,0)
assert.deepEqual(ruin.broken[0].items.map(({base,...item})=>item),scatter(b))
const shapes=new Set(ruin.mesh.map(o=>o.geometry.attributes.position.array.join()))
assert.equal(shapes.size,3)
const near=boxes.filter(o=>o.type==='crate'&&Math.hypot(b.x-o.x,b.z-o.z)<8)
const matrix=new T.Matrix4(),v=new T.Vector3(),offset=new T.Vector3(),turn=new T.Quaternion(),size=new T.Vector3()
let poses=0,touch=0,miss=0,floor=0,clipped=0,cargo=0,samples=0,airborne=0
const tiles=new Set()
const pose=(t,shots=false)=>{
 ruin.draw(t,b)
 const result=[]
 for(const g of ruin.mesh){
  const support=g.geometry.userData.support
  for(let j=0;j<g.count;j++){
   g.getMatrixAt(j,matrix)
   result.push(...matrix.elements)
   if(!shots)continue
   assert(matrix.determinant()>1e-7)
   let y=Infinity
   for(const xyz of support){
    v.fromArray(xyz).applyMatrix4(matrix)
    for(const o of near)if(v.y<o.h&&v.x<o.maxX&&v.x>o.minX&&v.z<o.maxZ&&v.z>o.minZ)clipped++
    if(v.x<b.maxX&&v.x>b.minX&&v.z<b.maxZ&&v.z>b.minZ)cargo++
    y=Math.min(y,v.y)
    samples++
   }
   if(y<0)floor++
   if(y>.22)airborne++
   if(t>=1.14){
    if(y<.00051||y>.0097)miss++
    else touch++
   }
   poses++
  }
 }
 return result
}
for(let j=0;j<=180;j++)pose(j/120,true)
assert.deepEqual(pose(12),pose(1.69))
assert.equal(ruin.shade.count,27)
const cloud=t=>{
 pose(t)
 return ruin.dust.filter(o=>o.visible).map(o=>[...o.position.toArray(),o.material.rotation,o.material.opacity])
}
assert(!cloud(-.1).length&&!cloud(0).length)
const first=cloud(.27)
assert.equal(first.length,18)
assert(cloud(1.73).length<18&&!cloud(2.7).length)
assert.deepEqual(cloud(.27),first)
assert(first.every(([,h,,,alpha])=>h>.2&&alpha>.18))
const settled=pose(2)
const unique=new Set()
for(let j=0;j<settled.length;j+=16){
 matrix.fromArray(settled,j).decompose(offset,turn,size)
 unique.add(size.toArray().map(v=>v.toFixed(3)).join())
}
assert.equal(unique.size,27)
ruin.reset();ruin.collapse(b,0)
assert.deepEqual(pose(2),settled)
const lift=new Set()
for(let i=0;i<64;i++){
 const x=i%2?4.5:4.78,z=15+i
 ruin.burn({x,y:.5,z},i*.6,false)
 const last=ruin.marks.at(-1)
 if(last.expires===Infinity)continue
 tiles.add([Math.floor(last.uv[0]*2),Math.floor(last.uv[1]*2)].join())
 for(let j=0;j<last.uv.length;j+=2){
  assert(last.uv[j]>0&&last.uv[j]<1&&last.uv[j+1]>0&&last.uv[j+1]<1)
  const h=last.points[1+1.5*j]
  assert(h>=.00036&&h<.00938)
  lift.add(Math.round(h*1000))
 }
}
assert(ruin.marks.length<=18)
console.log({samples,poses,airborne,touch,clipped,cargo,miss,floor,lift,tiles})
assert.deepEqual([clipped,cargo,miss,floor],[0,0,0,0])
assert(touch>1000&&airborne>620)
assert(tiles.size===3&&lift.size>1)
ruin.draw(140,b)
assert.equal(ruin.marks.length,1)
for(const [wet,y] of [[true,.5],[false,2.5]])ruin.burn({x:1,y,z:2},141,wet)
assert.equal(ruin.marks.length,1)
ruin.reset();ruin.draw(0,b)
assert(!ruin.patches.visible&&!ruin.shade.visible&&ruin.mesh.every(g=>!g.visible))
