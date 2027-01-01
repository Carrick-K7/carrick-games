import assert from 'node:assert/strict'
import {Round} from '../dist/sim.js?v=2.22.61'
import {roofs} from '../dist/roofs.js?v=2.22.61'
import {free} from '../dist/world.js?v=2.22.61'
import {Tape} from '../dist/tape.js?v=2.22.61'
const dt=1/60
for(const [i,{ladder:l}] of roofs.entries()){
 const {x,z,s,h}=l,events=[]
 const cfg={seed:128,format:i?2:0}
 const at=(r,d=2.45)=>Object.assign(r.p,{x:x+.17,z:z+s*d,y:0,yaw:s>0?0:Math.PI,pitch:0})
 const r=new Round(cfg,(k,e)=>{if(k==='stride')events.push(e)})
 const p=at(r),tape=new Tape(cfg)
 const up=i?{forward:1,run:true}:{KeyW:true},down=i?{forward:-1}:{KeyS:true}
 const run=(frames,input={})=>{
  for(let j=0;j<frames;j++){
   const k={...input},prior={x:p.x,y:p.y,z:p.z,vy:p.vy}
   tape.capture(r,k);r.player(dt,k)
   assert(Math.hypot(p.x-prior.x,p.z-prior.z)<.165,'no horizontal teleport')
   assert(Math.abs(p.y-prior.y)<=Math.max(.045,(Math.abs(prior.vy)+15*dt)*dt+1e-6),'rung or gravity')
   assert(free(r.boxes,p.x,p.z,.38,p.y),'unobstructed')
  }
 }
 assert.equal(r.ladder,l)
 run(83,up)
 assert.equal(p.climb.ladder,l)
 assert(p.y>1&&p.y<3)
 const rest=p.y,initial=r.supply.slice()
 r.aim=true
 for(const key of ['load','toss','laser','fireMode','side','inspect','ride','pickup','launcher'])tape.action(r,key)
 run(20,{fire:true,tap:true,proneTap:true,KeyE:true})
 assert.equal(p.y,rest)
 assert(!r.aim&&!r.ads&&!p.flat&&!p.lean&&!r.throwTime&&!r.swap&&!r.launcher&&!r.inspectLeft)
 assert.equal(r.slot,0)
 assert.deepEqual(r.supply,initial)
 run(6,down)
 assert(p.y<rest)
 run(2)
 const steps=events.filter(e=>e.surface==='metal')
 assert(steps.length>=2)
 assert(steps.every((e,j)=>!j||e.side!==steps[j-1].side))
 for(let j=0;j<200&&p.climb;j++)run(1,up)
 assert.equal(p.y,h)
 assert.equal(p.climb,null)
 assert(Math.abs(p.z-(z-s*1.05))<.001)
 run(15)
 assert.equal(r.ladder,l)
 run(80,down)
 assert(p.climb&&p.y<h&&p.y>2)
 run(135,down)
 assert.equal(p.y,0)
 assert(!p.climb&&!r.swap)
 // Replaying the same stick, buttons and action attempts cannot alter the path.
 const copy=new Round(cfg),q=at(copy)
 for(let j=0;j<tape.frames.length;j++)copy.player(dt,tape.read(copy,j))
 for(const key of ['x','y','z','yaw','pitch','climb'])assert.equal(q[key],p[key])
 assert.deepEqual(copy.supply,initial)
 // A sideways pass or moving while cooking must not snap to a ladder.
 at(r,.9);run(6,{KeyA:true});assert(!p.climb)
 at(r,.9);r.throw()
 run(14,{...up,KeyG:true});assert(!p.climb&&r.throwTime)
 r.spawn(p);at(r,.9);run(96,up);assert(p.climb)
 run(1,{jump:true});assert(!p.climb&&p.vy<0)
 run(85);assert.equal(p.y,0)
 // Approaching the open edge from above catches the rail instead of falling.
 at(r,-1.35);p.y=h;p.yaw+=Math.PI
 run(68,up)
 assert(p.climb&&p.y===h)
 run(40,down);assert(p.y<h&&p.climb)
 p.immune=0
 r.damage(p,r.units.at(-1),250,false)
 assert(!p.hp&&!p.climb)
 r.spawn(p);assert(!p.climb&&p.hp===100)
}
console.log('Warehouse ladders: keyboard, touch, metal steps, descent, release, weapon locks, death and tape verified.')
