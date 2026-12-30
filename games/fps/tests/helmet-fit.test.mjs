import assert from 'node:assert/strict'
import {loadArt} from '../tools/framebench.cjs'
import * as T from '../dist/vendor/three.core.js'
import {operatorViews} from '../tools/study-views.mjs'
import {weighted} from '../dist/skin.js?v=2.22.40'

const {meshes}=await loadArt()
const material=new T.MeshBasicMaterial({side:T.DoubleSide})
const scale=.001957
const samples=[]
let sight=0
for(const name of ['recon2','recon1']){
 const parts=meshes[name],head=parts.filter(r=>r.part==='head')
 const part=mat=>new T.Mesh(head.find(o=>o.material===mat).g,material)
 const cover=part('cloth'),hem=part('weave'),skin=part('painted'),straps=part('rubber')
 const skinBatches=weighted(parts)
 // The cover uses the existing sleeve finish. A new material would add
 // a draw per visible character, and another when the body fades.
 for(const mat of ['cloth','weave','painted','rubber']){
  assert.equal(skinBatches.filter(group=>group.material===mat).length,1)
 }
 const values=[]
 // Shoot from the outside at the band centre and both edges. The extra
 // fraction keeps the seam from coinciding with a shared radial vertex.
 for(const offset of [0,-3,3])for(let i=0;i<360;i++){
  const a=(i+.347)*Math.PI/180,dx=Math.cos(a),dz=Math.sin(a)
  const y=(932-44-offset-.50*(8.8*dz+2.4))*scale
  const ray=new T.Raycaster(new T.Vector3(.18*dx,y,.18*dz-3*scale),new T.Vector3(-dx,0,-dz))
  const base=ray.intersectObject(cover)[0]?.distance
  const over=ray.intersectObject(hem)[0]?.distance
  const protrusion=(base-over)*1000
  assert(protrusion>.75&&protrusion<12.5,name+' '+i+' '+offset+' '+protrusion)
  values.push(protrusion)
 }
 samples.push(values)
 // The fabric, helmet and the tucked retaining strap may not intrude
 // into the exposed strip of skin between the lower lid and the brow.
 for(const s of [-1,1])for(let x=9;x<=24;x+=.5)for(let h=66;h<=73;h+=.5){
  const origin=new T.Vector3(s*x*scale,(932-h)*scale,-.4)
  const hit=new T.Raycaster(origin,new T.Vector3(0,0,1))
   .intersectObjects([cover,hem,skin,straps])[0]
  assert(hit?.object===skin,name+' covered eye '+s+' '+x+' '+h)
  sight++
 }
}
const delta=samples[0].map((v,i)=>Math.abs(v-samples[1][i]))
assert(delta.reduce((a,b)=>a+b,0)/delta.length<1.8)
const poses=operatorViews()
assert.equal(poses.length,86)
// Teammates inside .94 m are culled by the production camera.
for(const {pose:[x,z,tx,tz]} of poses)assert(Math.hypot(x-tx,z-tz)>.94)
assert.equal(new Set(poses.map(v=>v.name)).size,poses.length)
for(const place of ['pier','hall']){
 const team=s=>poses.filter(v=>v.actor.team===s&&v.name.startsWith(place)).map(v=>v.pose)
 assert.deepEqual(team(0),team(1))
}
console.log('Helmet clearance (mm)',samples.map(a=>[a.length,Math.min(...a),Math.max(...a)]),
 'mean LOD change',delta.reduce((a,b)=>a+b,0)/delta.length,'eye rays',sight)
