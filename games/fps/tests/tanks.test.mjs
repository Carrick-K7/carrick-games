import assert from 'node:assert/strict'
import {Round} from '../dist/sim.js?v=2.22.24'
import {makePort,free,trace,move,impactSurface} from '../dist/world.js?v=2.22.24'
import {advanceProp} from '../dist/handling.js?v=2.22.24'
import {advanceRockets} from '../dist/armor.js?v=2.22.24'
import {coverTop,plinth,radiusOf} from '../dist/tanks.js?v=2.22.24'

const boxes=makePort(),tanks=boxes.filter(b=>b.type==='tank')
const same=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' != '+b)
assert.equal(tanks.length,11)
const hit={}
same(trace(boxes,-58,4.4,-90,-1,0,0,5,hit),5)
assert.equal(hit.box,null)
for(const b of tanks){
 const {x,z,top}=b,block=[b],R=b.w/2-.27,e=b.w/2-.55
 same(plinth,2);same(radiusOf(b),R)
 const corner=x+e,side=z+e
 assert(!free(block,corner,side,.38,1.72))
 assert(free(block,corner,side,.38,2))
 assert(!free(block,x+R+.2,z,.38,2))
 same(coverTop(b,corner,side),2)
 same(coverTop(b,x,z),top)
 // Oblique, grazing, vertical and non-unit segments. Starting in the
 // square corner at head height must not count as starting in the shell.
 same(trace(block,corner,3,side,1,0,0,3),3)
 same(trace(block,corner,3,side,0,-.5,0,10),2)
 same(trace(block,corner,3,side,-.1,-1,-.1,3),1)
 same(trace(block,corner,top+1,side,0,-1,0,top+5),top-1)
 same(trace(block,x,top+1,z,0,-1,0,8),1)
 same(trace(block,x+R+.02,4,z-12,0,0,1,24),24)
 same(trace(block,x+R-.02,4,z-12,0,0,1,24),12-Math.sqrt(R*R-(R-.02)**2))
 same(trace(block,x+R+.02,1.4,z-12,0,0,1,24),12-b.w/2)
 same(trace(block,x,3,z,0,1,0,11),0)
 assert.equal(impactSurface(b,2),'stone')
 assert.equal(impactSurface(b,2.5),'metal')
 for(let i=0;i<24;i++){
  const c=Math.cos(i*Math.PI/12),s=Math.sin(i*Math.PI/12)
  same(trace(block,x+c*(R+3),5,z+s*(R+3),-c*4,0,-s*4,1,hit),.75)
  assert.equal(hit.box,b)
  const u=trace(boxes,x+c*(R+.11),5,z+s*(R+.11),-c,0,-s,.4,hit)
  same(u,.11)
  assert.equal(hit.box,b)
 }
 const a={x:corner,z:side,y:2}
 for(let j=0;j<35;j++)move(block,a,-.1,-.1)
 same(Math.hypot(a.x-x,a.z-z),R+.38)
 const saved={...a}
 for(let j=0;j<20;j++)move(block,a,0,0)
 assert.deepEqual(a,saved)
 move(block,a,.1,-.09)
 assert(Math.hypot(a.x-x,a.z-z)>=R+.38-1e-8)
 const notices=[]
 const ball=(x,y,z,vx,vy,vz)=>({x,y,z,vx,vy,vz,spin:12,t:5,age:0,impact:-1,pitch:0,roll:0,radius:.051})
 const test={boxes:block,event:(k,e)=>notices.push(e.material)}
 const clear=ball(corner+1.4,4,side,-13,0,0)
 advanceProp(test,clear,.14)
 same(clear.vx,-13);assert.deepEqual(notices,[])
 const base=ball(corner,2.36,side,0,-7,0)
 advanceProp(test,base,.06)
 assert(base.vy>0&&base.y>=2.05)
 const u=(R+.35)*Math.SQRT1_2
 const wall=ball(x+u,4,z+u,-9,0,-9)
 advanceProp(test,wall,.06)
 assert(wall.vx>0&&wall.vz>0)
 same(wall.vx,wall.vz)
 assert.deepEqual(notices,['stone','metal'])
 // A launcher passes the exposed corner but strikes the centreline.
 const rocket=z=>({x:x+R+1.8,y:5,z,dir:{x:-1,y:0,z:0},life:2})
 const target={boxes:block,rockets:[rocket(side),rocket(z)],vehicle:{hp:0},explode(at){this.hit=at}}
 advanceRockets(target,3/68)
 assert.equal(target.rockets.length,1)
 same(target.hit.x,x+R)
}
// The foot of the remaining shelf supports both the actor and the body
// record after a fall. It is not an unlocked ladder or a rooftop.
const r=new Round({format:3,seed:531})
const b=tanks.find(b=>b.x===-67)
r.units=[r.p];r.time=5
Object.assign(r.p,{x:b.x+5.5,z:b.z+5.5,y:2.4,vy:-2,immune:0})
for(let i=0;i<24;i++)r.update(1/60,{})
same(r.p.y,2)
r.damage(r.p,r.p,400)
same(r.downBody.ground,2)
console.log('11 square plinths and round shells, 264 indexed contacts, slide, footing, grenades, rockets and fallen support passed.')
