import assert from 'node:assert/strict'
import {Round} from '../dist/sim.js?v=2.22.21'
import {kits,galleryItems,sidearms} from '../dist/world.js?v=2.22.21'
import {secondaries} from '../dist/loadout.js?v=2.22.21'
import {cast,seatAt,castPose,release,advanceProp} from '../dist/handling.js?v=2.22.21'
import {sourceName,Confirmation} from '../dist/confirmation.js?v=2.22.21'
import {badges} from '../dist/ui.js?v=2.22.21'
import {Tape} from '../dist/tape.js?v=2.22.21'
function start(id=0){
 const events=[],side=secondaries.includes(id)
 const r=new Round({seed:78,kit:side?0:id,secondary:side?id:3},(type,e)=>events.push({type,...e}))
 r.units=[r.p];r.time=8;r.events=events
 if(side){r.select(1);step(r,20)}
 return r
}
const step=(r,n)=>{for(let i=0;i<n;i++)r.update(1/60,{})}
const seen=(r,type)=>r.events.filter(e=>e.type===type)
assert.equal(new Set(galleryItems.map(i=>badges[i])).size,17)
assert.deepEqual(sidearms.map(i=>kits[i].name),['毛瑟','沙漠之鹰'])
for(const id of galleryItems){
 const r=start(id),m=r.mag,k=kits[id],enemy={...r.p,team:1,i:16,hp:100,immune:0,name:'Test'}
 assert.equal(r.activeKit,id)
 assert.equal(r.visualKit,id)
 r.supply[m]-=3
 const old=r.reserve[m]
 r.refill();step(r,Math.ceil(r.loadPlan.span*r.loadPlan.seats[0]*60)-1)
 assert.equal(r.supply[m],k.mag-3);assert.equal(r.reserve[m],old)
 r.select(1-m);step(r,23)
 assert.equal(r.reload,0);assert.equal(seen(r,'loaded').length,0)
 r.select(m);step(r,23);r.refill();step(r,Math.ceil(r.loadPlan.span*r.loadPlan.seats.at(-1)*60))
 assert.ok(r.reload>0);assert.equal(r.supply[m],k.mag);assert.equal(r.reserve[m],old-3)
 assert.equal(seen(r,'loaded').length,id===5?3:1)
 r.damage(enemy,r.p,101)
 const ev=seen(r,'kill')[0],fx=new Confirmation()
 fx.register(r.time,ev);r.select(1-m);step(r,25)
 assert.equal(sourceName(ev.source),k.name)
 assert.equal(r.reserve[m],old-3);assert.equal(r.supply[m],k.mag)
 r.select(m);step(r,25)
 r.supply[m]=0;r.reserve[m]=2;r.refill();step(r,Math.ceil(r.loadPlan.span*60)+3)
 assert.equal(r.supply[m],2);assert.equal(r.reserve[m],0);assert.equal(seen(r,'loaded').length,id===5?5:2)
 r.throw();r.throw();step(r,29)
 assert.equal(r.frags,2);assert.equal(r.grenades.length,0)
 r.select(1-m);step(r,25);assert.equal(r.frags,2);assert.equal(seen(r,'toss').length,0)
}
{
 const r=start(8)
 r.supply[0]=0;r.refill();step(r,25);r.damage(r.p,{...r.p,i:16,team:1},180)
 step(r,100);assert.equal(seen(r,'loaded').length,0);assert.equal(r.reload,0)
 r.spawn(r.p);r.throw();step(r,14);r.p.immune=0;r.damage(r.p,{...r.p,i:16,team:1},180)
 step(r,120);assert.equal(seen(r,'toss').length,0);assert.equal(r.throwTime,0)
}
{
 const r=start(2)
 r.throw();step(r,30)
 const g=r.grenades[0],[x,y,z]=castPose(cast.release)
 assert.equal(r.frags,1);assert.equal(seen(r,'toss').length,1)
 assert.ok(Math.abs(r.eyeX+x-g.x)<1e-7&&Math.abs(r.eye+y-g.y)<1e-7&&Math.abs(r.eyeZ+z-g.z)<1e-7)
 r.select(0);step(r,33);assert.equal(r.activeKit,0)
 g.t=.01;g.x=0;g.z=r.p.z-5;g.y=1;g.vx=g.vy=g.vz=0
 const enemy={...r.p,i:16,x:0,z:g.z,team:1,hp:100,immune:0}
 r.units.push(enemy);r.bot=()=>{};step(r,2)
 assert.equal(enemy.hp,0);assert.equal(sourceName(seen(r,'kill')[0].source),'手雷')
 assert.equal(r.grenades.length,0)
}
{
 const r=start(),g=release(r)
 Object.assign(g,{x:0,y:1,z:1,vx:0,vy:0,vz:-22})
 r.boxes=[{type:'panel',minX:-2,maxX:2,minZ:-.01,maxZ:.01,top:2.5,y:0}]
 for(let i=0;i<100;i++)advanceProp(r,g,1/60)
 assert.ok(g.z>1&&g.y>=g.radius&&g.vz>0)
 assert.ok(seen(r,'bounce').some(e=>e.material==='metal')&&seen(r,'bounce').some(e=>e.material==='stone'))
}
{
 const tape=new Tape({seed:84,kit:8,secondary:9}),live=new Round(tape.cfg),replay=new Round(tape.cfg)
 for(const r of [live,replay]){r.units=[r.p];r.supply[0]=4}
 for(let i=0;i<260;i++){
  const op={0:'load',100:'toss',139:'side'}[i]
  if(op)tape.action(live,op)
  tape.capture(live,{});live.update(1/60,{});replay.update(1/60,tape.read(replay,i))
  const state=r=>[r.supply,r.reserve,r.frags,r.throwTime,r.reload,r.visualKit,r.grenades.map(g=>[g.x,g.y,g.z,g.age])]
  assert.deepEqual(state(live),state(replay))
 }
 assert.equal(live.activeKit,9);assert.equal(replay.activeKit,9)
}
console.log('All ten selections, early and late interruption, release, bounce, delayed sources and 260 replay frames passed.')
