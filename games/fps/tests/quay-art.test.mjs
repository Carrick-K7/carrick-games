import assert from 'node:assert/strict'
import * as T from '../dist/vendor/three.core.js'
import {barrier,precast,gantry,detailAreas,freightFinish,cargo} from '../dist/port.js?v=2.22.35'
import {quayCurb} from '../dist/quays.js?v=2.22.35'
import {Pack} from '../dist/geo.js?v=2.22.35'
import {makePort} from '../dist/world.js?v=2.22.35'
import {dockViews} from '../tools/study-views.mjs'

const boxes=makePort(),barriers=boxes.filter(b=>b.type==='block')
const lengths=new Set(barriers.map(({w,d})=>Math.max(w,d)))
assert.equal(barriers.length,88)
assert.equal(lengths.size,8)
const v=(...args)=>new T.Vector3(...args)
function shell({body,face}){
 const edges=new Set(),keys=new Set()
 for(const g of [body,face]){
  const {position,normal,uv}=g.attributes,I=g.index.array
  for(let j=0;j<I.length;j+=3){
   const a=I.slice(j,j+3)
   const [p,q,r]=Array.from(a,k=>v().fromBufferAttribute(position,k))
   const n=q.clone().sub(p).cross(r.clone().sub(p))
   assert(n.lengthSq()>1e-10)
   assert(n.dot(p)>0)
   const s=Array.from(a,k=>new T.Vector2().fromBufferAttribute(uv,k))
   assert(Math.abs(s[1].sub(s[0]).cross(s[2].sub(s[0])))>1e-8)
   const names=Array.from(a,k=>{
    assert(n.dot(v().fromBufferAttribute(normal,k))>0)
    return v().fromBufferAttribute(position,k).toArray().join(',')
   })
   for(let i=0;i<3;i++){
    const from=names[i],to=names[(i+1)%3]
    keys.add(from)
    const edge=from+'>'+to
    assert(!edges.has(edge))
    edges.add(edge)
   }
  }
 }
 for(const edge of edges)assert(edges.has(edge.split('>').reverse().join('>')))
 assert.equal(keys.size-edges.size/2+edges.size/3,2)
 return edges.size/3
}
for(const length of lengths){
 const pair=precast(length)
 assert.equal(pair,precast(length))
 assert.equal(shell(pair),144)
}
const materials=new Proxy({}, {get:(a,k)=>a[k]??=new T.MeshBasicMaterial()})
const cast=new Pack()
for(const b of barriers)barrier(cast,b)
const built=cast.build(materials)
built.updateMatrixWorld()
let slope=0
for(const len of lengths){
 const one=new Pack()
 barrier(one,{x:0,z:0,w:len,d:1})
 const fence=one.build(materials)
 for(const [height,width] of [[.038,.485],[.274,.441],[.516,.299],[1.051,.235],[1.092,.22]]){
  for(const side of [-1,1])for(const x of [-.43*len,0,.43*len]){
   const hit=new T.Raycaster(v(x,height,side),v(0,0,-side)).intersectObject(fence,true)[0]
   assert(hit&&Math.abs(hit.point.z-width*side)<.00001)
   slope++
  }
 }
}
const drum=new Pack()
cargo(drum,{type:'drum'},0)
const cask=drum.build(materials)
let faces=0
cask.traverse(obj=>{
 if(!obj.geometry)return
 const p=obj.geometry.attributes.position
 faces+=obj.geometry.index.count/3
 for(let i=0;i<p.count;i++){
  const {x,y,z}=v().fromBufferAttribute(p,i)
  assert(Math.hypot(x,z)<=.425001&&y>=0&&y<=1.230001)
 }
})
assert(faces<=2100)
for(const [x,z] of [[.209,-.104],[-.209,.104],[0,0]]){
 const hit=new T.Raycaster(v(x,2,z),v(0,-1,0)).intersectObject(cask,true)[0]
 assert(Math.abs(hit.point.y-(x?1.2295:1.1915))<1e-4)
}

const assets=new Pack(),lod=detailAreas()
gantry(assets,0,0,1,lod)
const crane=assets.build(materials)
for(const s of [-1,1])for(const j of [-1,1])for(const h of [-1,1])for(const k of [-1,1]){
 const z=j*6+h*1.36+k*.468
 const origins=[v(7*s,.0991,z),v(7*s,.0989,z)]
 // Rail top at .099, wheel centre .495 with radius .396.
 for(const [i,a] of origins.entries()){
  const hits=new T.Raycaster(a,v(0,i===0?-1:1,0),0,.001).intersectObject(crane,true)
  assert(hits.some(hit=>Math.abs(hit.point.y-.099)<.00001))
 }
}
for(const x of [17,22])for(const z of [-1.06,1.06]){
 for(const y of [10,14,17.82]){
  const hits=new T.Raycaster(v(x+.2,y,z),v(-1,0,0),0,.24).intersectObject(crane,true)
  assert(hits.length)
 }
}
const finish=freightFinish(lod)
for(const b of boxes)if(['container','crate'].includes(b.type))finish(b,b.index%2,true)
const kerb=new Pack()
for(const side of [-1,1])quayCurb(kerb,lod,side)
const scene=new T.Scene()
lod.build(scene,materials)
const cam=new T.PerspectiveCamera(66,16/9,.1,600)
function active(){
 lod.update(cam,1008)
 return scene.children.filter(o=>o.visible).length
}
cam.position.set(0,1.6,0)
const near=active()
assert(near>0&&near<scene.children.length*.5)
assert(scene.children.every(o=>o.children.length===1&&o.children[0].material===materials.flat))
cam.position.z=800
assert.equal(active(),0)
cam.position.z=0
// Enter at .49 px, leave at .38 px. Resetting from a distant camera
// can retain fewer groups than starting with all levels visible.
const entered=active()
assert(entered>0&&entered<near)
assert.equal(active(),entered)
const captures=dockViews()
const dome=captures.filter(v=>v.name.startsWith('dock-dome'))
assert.equal(new Set(captures.filter(v=>!dome.includes(v)).map(x=>x.name)).size,58)
assert.equal(dome.length,8)
assert.equal(new Set(dome.map(x=>x.name)).size,8)
for(const p of [.94,1.34]){
 const bearings=dome.filter(v=>v.pose[4]===p).map(({pose:[x,z,u,v]})=>Math.atan2(u-x,z-v))
 assert.equal(new Set(bearings).size,4)
}
console.log(lengths.size,'sealed profiles,',slope,'slope rays,',faces,'drum triangles,',entered,'entering,',near,'retained of',scene.children.length,'detail groups near origin')
