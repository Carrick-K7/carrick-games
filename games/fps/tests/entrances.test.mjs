import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {loadArt} from '../tools/framebench.cjs'
import * as T from '../dist/vendor/three.core.js'
import {Round} from '../dist/sim.js?v=2.22.40'
import {terrain} from '../dist/port.js?v=2.22.40'
import {paint} from '../dist/geo.js?v=2.22.40'
import {dress} from '../dist/collection.js?v=2.22.40'
import {trace} from '../dist/world.js?v=2.22.40'
import {halls} from '../dist/layout.js?v=2.22.40'

Object.assign(globalThis,{Path2D,document:{createElement:()=>createCanvas(1,1)}})
const art=await loadArt(),m=dress(paint(art),art),world=new T.Scene()
const r=new Round({format:3,seed:2311})
terrain(world,r,art,m,false)
world.updateMatrixWorld(true)
const parts=[]
world.traverseVisible(o=>{if(o.isMesh)parts.push(o)})
// Project the actual map triangles, including visual-only trim and equipment.
// A simulation-only doorway check cannot detect a sign or false facade.
for(const a of halls)for(const side of [true,false])for(const s of [-1,1]){
 const nx=side?s:0,nz=side?0:s
 for(const u of [-1,0,1])for(const y of [.48,1.61]){
  const x=a.x+nx*(a.w/2+5)+(side?0:u)
  const z=a.z+nz*(a.d/2+5)+(side?u:0)
  const direction=new T.Vector3(-nx,0,-nz)
  const ray=new T.Raycaster(new T.Vector3(x,y,z),direction,0,8)
  assert.equal(trace(r.boxes,x,y,z,-nx,0,-nz,8),8)
  const [hit]=ray.intersectObjects(parts,false)
  assert(!hit,[a.sign,x,y,z,hit?.point.toArray(),hit?.object.material.name].join(' '))
 }
}
const slots=r.boxes.filter(b=>b.type==='customs'||b.type==='depot')
assert.equal(slots.length,35)
for(const b of slots)for(const s of [-1,1]){
 const z=b.z+s*(b.d/2+1)
 assert(trace([b],b.x,1.59,z,0,0,-s,2)<1.01)
 const ray=new T.Raycaster(new T.Vector3(b.x,1.9,z),new T.Vector3(0,0,-s),0,1.05)
 assert(ray.intersectObjects(parts.filter(o=>o.material===m.shutterLock),false).length)
}
console.log('16 rendered and traversable hall entrances, 96 passage rays, 70 secured shutter faces passed.')
