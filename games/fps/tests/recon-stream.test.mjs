import assert from 'node:assert/strict'
import * as T from '../dist/vendor/three.core.js'
import {readFileSync} from 'node:fs'
import {resolveObjectURL} from 'node:buffer'
import {Round} from '../dist/sim.js?v=2.22.51'
import {infantry} from '../dist/collection.js?v=2.22.51'
import {squadArms} from '../dist/squad.js?v=2.22.51'
import {prepare,refineUnit} from '../dist/preparation.js?v=2.22.51'

const saved=[globalThis.fetch,globalThis.Image,console.warn]
let position=0,checks=0,restored=0
try{
 const requests=[],warnings=[]
 globalThis.Image=class{async decode(){assert(resolveObjectURL(this.src).size>0)}}
 let broken=true
 globalThis.fetch=async path=>{
  const file=path.slice(4).split('?')[0]
  requests.push(file)
  if(file==='recon.bin'&&broken)return new Response(null,{status:404})
  return new Response(readFileSync(new URL('../dist/art/'+file,import.meta.url)))
 }
 console.warn=(...args)=>warnings.push(args)
 const {meshes:assets}=await prepare('field')
 assert.equal(requests.length,4)
 assert.equal(assets.recon1,assets.recon2)
 const m={assets}
 for(const k of ['unit','uniform','cloth','rubber','weave',...Object.values(assets).flat().map(p=>p.material)]){
  m[k]??=new T.MeshStandardMaterial({name:k})
 }

 const rigs=[]
 for(const software of [false,true])for(const team of [0,1]){
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(66,1.7,.04,180)
  cam.position.y=1.6;cam.updateMatrixWorld()
  const arms=squadArms(scene,m,software),attach=arms.attach
  let active
  arms.attach=(a,state,pose)=>{
   active={lod:state.lod,deferred:state.deferred}
   attach(a,state,pose)
  }
  const draw=infantry(scene,m,software,arms)
  const r=new Round({format:3,team:0,seed:118})
  const a=r.units.find(item=>item.i&&item.voice===14)
  Object.assign(a,{team,hp:100,x:0,y:0,yaw:.14,pitch:.02,immune:0,phase:.91})
  r.units=[r.p,a];r.boxes=[];r.fallen=[]
  const height=software?540:1080
  const frame=(distance,tall=height,fov=66)=>{
   active=null
   cam.fov=fov;cam.updateProjectionMatrix()
   // Hold respiration, gait and recoil fixed while only distance changes.
   a.z=-distance;r.time=19
   draw(r,cam,0,undefined,false,tall)
   scene.updateMatrixWorld()
   const actors=scene.children.filter(o=>o.visible&&o.name==='Recon')
   const weapons=scene.children.filter(o=>o.visible&&/^(gear|Formation )/.test(o.name))
   const pieces=scene.children.filter(o=>o.visible&&o.userData.soldier&&!weapons.includes(o))
   assert.equal(actors.length,+(active?.lod>=2))
   assert.equal(weapons.length,+!!active)
   if(weapons.length&&weapons[0].isInstancedMesh)assert.equal(weapons[0].count,1)
   assert.equal(pieces.length>0,!!active&&active.lod<2)
   const tri=actors[0]?.children.reduce((s,o)=>s+(o.isMesh?o.geometry.index.count/3:0),0)??0
   position++
   return {...active,tri,wants:draw.wantsDetail,actor:actors[0],marker:a.markerY}
  }
  const initial=frame(2)
  assert(initial.wants&&initial.lod===3&&initial.tri>1000)
  rigs.push({software,frame,initial,height})
 }
 assert.equal(await refineUnit('recon',14),false)
 assert.equal(warnings.length,1)
 assert.equal(assets.recon2,assets.recon1)
 for(const {frame,initial} of rigs)assert.equal(frame(2).actor,initial.actor)
 broken=false
 assert.deepEqual(await Promise.all([refineUnit('recon',14),refineUnit('recon',0)]),[true,true])
 assert.notEqual(assets.recon2,assets.recon1)
 assert.deepEqual(requests.slice(4),['recon.bin','recon.bin'])
 for(const {software,frame,initial,height} of rigs){
  const joined=frame(2)
  assert(joined.deferred&&!joined.wants)
  assert.equal(joined.actor,initial.actor)
  assert.equal(joined.tri,initial.tri)
  for(let i=0;i<32;i++)assert.equal(frame(2).actor,initial.actor)
  const limits=software?[27,10.1,4.45]:[88,45,20]
  frame(limits[2]*1.16)
  const high=frame(2)
  assert(high.tri>joined.tri&&!high.deferred&&!high.wants)
  assert.equal(high.actor.children.filter(x=>x.isMesh&&x.name==='unit').length,1)
  assert.equal(high.marker,joined.marker)
  restored++
  // Cross each band, then approach from both sides and oscillate inside
  // the deadband. Also change resolution and zoom at a fixed distance.
  for(let i=0;i<3;i++){
   const d=limits[i]
   const check=(scale,lod)=>{
    assert.equal(frame(d*scale).lod,lod)
    checks++
   }
   check(.88,i+1)
   for(let t=0;t<20;t++){check(.97,i+1);check(1.03,i+1)}
   check(1.13,i)
   for(let t=0;t<20;t++){check(.97,i);check(1.03,i)}
   assert.equal(frame(d*1.12,height*1.32).lod,i+1)
   assert.equal(frame(d*1.12).lod,i)
   assert.equal(frame(d*1.12,height,53).lod,i+1)
   assert.equal(frame(d*1.12).lod,i)
  }
 }
 assert.equal(await refineUnit('recon',5),true)
 assert.equal(requests.length,6)
 assert.equal(checks,984)
 console.log({position,checks,restored})
}finally{
 globalThis.fetch=saved[0]
 if(saved[1]===undefined)delete globalThis.Image
 else globalThis.Image=saved[1]
 console.warn=saved[2]
}
