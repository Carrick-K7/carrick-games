import assert from 'node:assert/strict'
import {Round} from '../dist/sim.js?v=2.7.0'
import {zones,free,clear,move} from '../dist/world.js?v=2.7.0'
import {roomAt,deckAt,halls} from '../dist/layout.js?v=2.7.0'
import {finish} from '../dist/finish.js?v=2.7.0'
import * as T from '../dist/vendor/three.module.js'
let seed=6279
Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const dt=1/60
const step=(r,n,k={})=>{for(let i=0;i<n;i++)r.update(dt,k)}
const solo=(cfg={},fn)=>{const r=new Round(cfg,fn);r.units=[r.p];return r}
{
 const r=solo(),grid=r.nav
 assert.deepEqual(halls.map(h=>roomAt(h.x,h.z)),[0,1,2,3])
 assert.ok(zones.every(q=>free(r.boxes,q.x,q.z)))
 const panels=r.boxes.filter(b=>b.type==='panel')
 assert.equal(panels.length,40)
 for(const [idx,b] of r.boxes.entries())assert.equal(b.index,idx)
 const b=panels.find(b=>b.x===-15.5&&b.z===55),a={x:b.x,y:0,z:56},q={x:b.x,z:54}
 const route=grid.flow(q)[grid.idx(a.x,a.z)]
 assert.ok(!free(r.boxes,b.x,b.z)&&!clear(r.boxes,a,q))
 r.breakBox(b,46,r.p)
 assert.ok(!b.dead&&!clear(r.boxes,a,q))
 r.breakBox(b,48,r.p)
 assert.ok(b.dead&&free(r.boxes,b.x,b.z)&&clear(r.boxes,a,q))
 assert.ok(grid.flow(q)[grid.idx(a.x,a.z)]<route)
 for(let f=0;f<16;f++)move(r.boxes,a,0,-.13)
 assert.equal(roomAt(a.x,a.z),0)
 assert.ok(r.boxes.some(m=>m.type==='lintel'&&m.area===0&&!m.dead))
 assert.ok(!new Round().boxes[b.index].dead)
}
{
 const r=solo()
 Object.assign(r.p,{x:17.5,z:62})
 let highest=0
 for(let i=0;i<276;i++){
  r.update(dt,{KeyW:true,ShiftLeft:true})
  assert.ok(Math.abs(r.p.y-deckAt(r.p.x,r.p.z))<.02)
  highest=Math.max(highest,r.p.y)
 }
 assert.equal(highest,2.4);assert.equal(r.p.y,0);assert.ok(r.p.z<27)
 Object.assign(r.p,{x:13.7,z:44})
 step(r,38,{KeyD:true});assert.ok(r.p.x<=14.41)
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
 assert.ok(r.breachCount[1]>0&&events.includes('break')&&events.includes('stride'))
 assert.equal(r.breachCount[0],0)
 console.log('AI-only scenery changes at 20 s',r.breachCount[1])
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
 const r=solo({kit:5});r.aim=true
 const mix=[]
 for(let i=0;i<14;i++){r.update(dt);mix.push(r.scopeMix)}
 assert.ok(mix.some(m=>m>0&&m<1)&&mix.at(-1)===1)
}
console.log('District tests passed')
