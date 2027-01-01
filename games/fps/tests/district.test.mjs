import assert from 'node:assert/strict'
import {Round} from '../dist/sim.js?v=2.22.55'
import {zones,free,clear,move} from '../dist/world.js?v=2.22.55'
import {roomAt,deckAt,halls} from '../dist/layout.js?v=2.22.55'
import {finish} from '../dist/finish.js?v=2.22.55'
import * as T from '../dist/vendor/three.module.js'
let seed=6279
Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const dt=1/60
const step=(r,n,k={})=>{for(let i=0;i<n;i++)r.update(dt,k)}
const solo=(cfg={},fn)=>{const r=new Round(cfg,fn);r.units=[r.p];return r}
{
 const {boxes}=solo()
 // Walk three lanes both ways at all 16 entrances, from the street into
 // the room. A doorway can be clear at its threshold and still face a wall.
 for(const a of halls)for(const side of [false,true])for(const s of [-1,1]){
  const dx=side?s:0,dz=side?0:s
  const door=(d,u=0)=>({x:a.x+dx*(a.w/2+d)+(side?0:u),y:0,z:a.z+dz*(a.d/2+d)+(side?u:0)})
  for(const u of [-1,0,1]){
   const out=door(5,u),inside=door(-3,u),p={...out}
   assert(clear(boxes,out,inside),a.sign+' doorway sightline')
   for(const dir of [-1,1]){
    for(let j=0;j<64;j++)move(boxes,p,dir*dx/8,dir*dz/8)
    assert.deepEqual(p,dir<0?inside:out,a.sign+' approach')
   }
  }
  if(a.id<3&&side===(a.id===2)){
   const out=door(1),inside=door(-1)
   assert(clear(boxes,out,inside,3.2,3.2))
   for(const h of [3.42,3.86])assert(!clear(boxes,out,inside,h,h),a.sign+' exposed slab edge')
  }
 }
}
{
 const r=solo(),grid=r.nav
 assert.deepEqual(halls.map(h=>roomAt(h.x,h.z)),[0,1,2,3])
 assert.ok(zones.every(q=>free(r.boxes,q.x,q.z)))
 const panels=r.boxes.filter(b=>b.type==='panel')
 assert.equal(panels.length,38)
 for(const [idx,b] of r.boxes.entries())assert.equal(b.index,idx)
 const b=panels.find(b=>b.x===-15.5&&b.z===55),a={x:b.x,y:0,z:56},q={x:b.x,z:54}
 const route=grid.flow(q)[grid.idx(a.x,a.z)]
 assert.ok(!free(r.boxes,b.x,b.z)&&!clear(r.boxes,a,q))
 for(let i=0;i<4;i++)r.explode(a,r.p,6,165,'frag')
 assert.ok(!b.dead&&!free(r.boxes,b.x,b.z)&&!clear(r.boxes,a,q))
 assert.equal(grid.flow(q)[grid.idx(a.x,a.z)],route)
 for(let f=0;f<16;f++)move(r.boxes,a,0,-.13)
 assert.equal(roomAt(a.x,a.z),-1)
 assert.ok(r.boxes.some(m=>m.type==='lintel'&&m.area===0&&!m.dead))
}
{
 const r=solo()
 const p=r.p
 // Run to each end of the stairs. A fixed-duration sprint can carry a
 // faster loadout across the upper deck and off its open side.
 for(const slot of [0,2])for(const sign of [-1,1]){
  r.select(slot)
  const end=sign<0?10.8:27
  Object.assign(p,{x:sign<0?27:10.8,y:sign<0?0:4.2,z:43,yaw:sign*Math.PI/2,vx:0,vz:0})
  let landing=false
  for(let i=0;i<165&&(end-p.x)*sign>0;i++){
   const before=p.y
   r.update(dt,{KeyW:true,ShiftLeft:true})
   assert.ok(Math.abs(p.y-before)<.1&&Math.abs(p.y-deckAt(p.x,p.z))<.02)
   if(p.x>18&&p.x<21&&p.y===2.4)landing=true
  }
  assert.ok(Math.abs(p.x-end)<.15)
  assert.ok(landing);assert.equal(p.y,sign<0?4.2:0)
 }
 r.select(0)
 Object.assign(p,{x:18,z:52,yaw:0,vx:0,vz:0})
 step(r,46,{KeyW:true});assert.ok(p.z>=50);assert.equal(p.y,0)
 assert.equal(deckAt(17.5,52),0)
 // Walk in from the ticket counter and leave on the upper stair side.
 Object.assign(p,{x:19.1,y:2.4,z:43,yaw:0,vx:0,vz:0})
 for(let i=0;i<65&&p.z>39;i++)step(r,1,{KeyW:true})
 step(r,16)
 assert.ok(Math.abs(p.z-38.8)<.2&&free(r.boxes,p.x,p.z,.4,p.y))
 step(r,1,{jump:true});step(r,60)
 assert.equal(p.y,2.4)
 step(r,49,{KeyA:true});assert.ok(p.x<16.5&&p.y===2.4)
}
{
 const log=[],r=solo({},k=>log.push(k))
 r.phase=2;r.zone=zones[2];r.time=7
 const b=r.load
 Object.assign(r.p,{x:b.x,z:b.z})
 step(r,223)
 assert.equal(b.y,3.68);assert.equal(r.inside[0],1)
 Object.assign(r.p,{x:9,z:2})
 step(r,120)
 assert.ok(b.settled&&!free(r.boxes,b.x,b.z))
 assert.equal(r.nav.grid[r.nav.idx(b.x,b.z)],0)
 assert.deepEqual(log.filter(k=>['strain','release','landed'].includes(k)),['strain','release','landed'])
 assert.ok(r.nav.flow(zones[2])[r.nav.idx(5,13)]<65535)
}
{
 const events=[],r=new Round({level:1},(k,e)=>{if(k==='break'||k==='stride')events.push(k)})
 step(r,60*20)
 assert.equal(new Set(r.units.slice(1,16).map(a=>a.lane)).size,4)
 assert.ok(!events.includes('break')&&events.includes('stride'))
 assert.ok(!r.boxes.some(b=>b.dead))
 console.log('Four AI lanes, fixed walls and unobstructed doorways passed')
}
{
 const m={}
 for(const k of ['uniform','cloth','weave','rescue','airframe','metal','silver','painted','edge','soft','rubber','blued','shellac','walnut'])m[k]=new T.MeshStandardMaterial()
 finish(m)
 assert.notEqual(m.walnut.normalMap,m.blued.normalMap)
 for(const v of Object.values(m)){
  assert.ok(v.normalMap.isDataTexture&&v.roughnessMap.isDataTexture)
  assert.notEqual(v.normalMap,v.roughnessMap)
 }
 const r=solo({secondary:5});r.select(1);step(r,20);assert.equal(r.activeKit,5);r.aim=true
 const mix=[]
 for(let i=0;i<14;i++){r.update(dt);mix.push(r.scopeMix)}
 assert.ok(mix.some(m=>m>0&&m<1)&&mix.at(-1)===1)
}
console.log('District tests passed')
