import assert from 'node:assert/strict'
import {Round} from '../dist/sim.js?v=2.22.27'
import {kits,free} from '../dist/world.js?v=2.22.27'
import {cues} from '../dist/cues.js?v=2.22.27'
const tick=(r,n,k={})=>{for(let i=0;i<n;i++)r.update(1/60,{...k})}
const solo=(cfg={},event)=>{
 const r=new Round({seed:20261213,...cfg},event)
 r.units=[r.p]
 return r
}
{
 const r=solo({secondary:5});r.select(1);tick(r,20);r.aim=true
 let old=1
 for(let i=0;i<20;i++){
  tick(r,1);assert.ok(r.magnification>=old&&r.magnification<=6)
  if(!i)assert.ok(r.magnification<1.08)
  old=r.magnification
 }
 assert.ok(r.scoped)
 r.select(0);assert.equal(r.visualKit,5);tick(r,7);assert.equal(r.visualKit,5)
 tick(r,4);assert.equal(r.visualKit,0)
 tick(r,15);assert.ok(!r.scoped&&r.magnification<1.01)
 r.select(1);tick(r,20);assert.equal(r.activeKit,5)
 tick(r,1,{fire:true});tick(r,76)
 tick(r,1,{tap:true});tick(r,12)
 assert.equal(r.shots,2)
 const angle=r.p.pitch;r.p.pitch+=.135
 tick(r,90)
 assert.ok(r.p.pitch>.134&&r.p.pitch<angle+.135)
 assert.ok(r.returnPitch<.000001)
}
{
 const r=solo();r.time=3;r.ads=1;r.aim=true
 const b={...r.p,i:16,z:r.p.z-13,team:1,immune:6}
 r.units.push(b);r.p.pitch=-.02;r.fire()
 assert.equal(r.shots,1);assert.equal(r.hits,0);assert.equal(b.hp,100)
}
{
 const r=new Round({seed:117}),p=r.p,a=r.units[1]
 const panel=r.boxes.find(b=>b.type==='panel'&&b.x===-15.5&&b.z===55)
 r.phase=1;r.zone=r.zones[r.phase]
 r.units=[p,a];Object.assign(a,{x:-16,z:59,goal:{x:-16,z:49},arrived:false,plan:5})
 r.explode({x:panel.x,y:1,z:56},p,6,250,'frag')
 let prior={...a},crossed=false
 for(let i=0;i<180;i++){
  tick(r,1)
  assert.ok(Math.hypot(prior.x-a.x,prior.z-a.z)<.16)
  assert.ok(free(r.boxes,a.x,a.z,.305))
  if(prior.z>=55&&a.z<55){assert(Math.abs(a.x-panel.x)>panel.w/2+.3);crossed=true}
  prior={...a}
 }
 assert.ok(crossed&&a.z<52)
}
{
 // Replay identity must survive unrelated sound, HUD and particle randomness.
 const a=new Round({seed:20261213}),b=new Round({seed:20261213},()=>{Math.random();Math.random()})
 for(let t=0;t<485;t++){
  const key={fire:t%53<11,KeyW:t<250}
  a.update(1/60,{...key})
  Math.random()
  b.update(1/60,{...key})
 }
 const state=r=>r.units.map(u=>[u.x,u.z,u.hp,u.kills,u.deaths,u.immune])
 assert.deepEqual(state(a),state(b));assert.deepEqual(a.inside,b.inside)
}
for(const id of [0,5])assert.equal(cues.entries['fire'+id].length,6)
assert.equal(cues.entries.hit.length,5)
assert.equal(cues.entries.cloth.length,4)
assert.ok(kits[5].bolt)
console.log('Frame pacing, re-centering, buffered clicks, switches, fixed-cover detour and repeatability passed.')
import {Pace} from '../dist/pace.js?v=2.22.27'
{
 const meter=new Pace()
 meter.observe(1500)
 assert.equal(meter.report(),null)
 for(let i=0;i<94;i++)meter.observe(16.67)
 meter.skip=true;meter.observe(8600)
 for(let i=0;i<6;i++)meter.observe(61.7)
 assert.deepEqual(meter.report(),{fps:52,p95:62,slow:6})
 console.log('Local frame interval report and pause exclusion passed.')
}
import {FrameLoop} from '../dist/pace.js?v=2.22.27'
{
 const records=[],tasks=new Map()
 let id=0
 const h={document:{hidden:false},performance:{now:()=>12},requestAnimationFrame(fn){tasks.set(++id,fn);return id},setTimeout(fn){tasks.set(++id,fn);return id},clearTimeout(i){tasks.delete(i)},cancelAnimationFrame(i){tasks.delete(i)}}
 const run=k=>{const f=tasks.get(k);tasks.delete(k);f()}
 const l=new FrameLoop((t,fallback)=>records.push(fallback),h)
 l.start(true)
 const stale=tasks.get(l.raf)
 run(l.timer);stale()
 assert.deepEqual(records,[true]);assert.equal(tasks.size,2)
 run(l.raf);assert.deepEqual(records,[true,false])
 l.stop();assert.equal(tasks.size,0)
 l.start(false);assert.equal(tasks.size,1)
 h.document.hidden=true;run(l.raf);assert.equal(tasks.size,0)
 assert.deepEqual(records,[true,false])
 console.log('No duplicate frame on late refresh, no timer while paused, hidden or hardware-accelerated.')
}

{
 // The software watchdog covers the remaining frame budget only.
 let t=0,deadline=0,work=50,scheduled
 const h={document:{hidden:false},performance:{now:()=>t},
  requestAnimationFrame(){return 1},cancelAnimationFrame(){},
  setTimeout(cb,delay){scheduled=cb;deadline=delay;return 2},clearTimeout(){}}
 const l=new FrameLoop(()=>{t+=work},h)
 l.start(true);assert.equal(deadline,34)
 scheduled();assert.equal(deadline,11)
 work=15;scheduled();assert.equal(deadline,19)
 l.stop()
}
