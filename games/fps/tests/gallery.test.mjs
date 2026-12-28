import assert from 'node:assert/strict'
import {Round} from '../dist/sim.js?v=2.22.10'
import {dist,trace,clear,free,mobility} from '../dist/world.js?v=2.22.10'
import {galleries,upperLevel as H,slab,interiorRoof} from '../dist/gallery.js?v=2.22.10'
import {deckAt} from '../dist/layout.js?v=2.22.10'
import {advanceProp} from '../dist/handling.js?v=2.22.10'
const r=new Round({format:3,seed:6}),{p,nav,boxes}=r,u=r.units[1],enemy=r.units[16]
assert.equal(galleries.length,3)
for(const h of galleries){
 const {room}=h
 assert.equal(h.flights.length,2);assert(h.targets.length>=5)
 for(const f of h.flights)for(const back of [false,true]){
  r.units=[p];r.spawn(p)
  const yaw=f.cross?Math.PI/2*f.s:(f.s<0?0:Math.PI)
  Object.assign(p,f.point(back?6.9:-1),{y:back?H:0,yaw:yaw+(back?Math.PI:0)})
  for(let i=0;i<95/mobility(r.gun);i++){
   const y=p.y
   r.player(1/60,{KeyW:true})
   assert(Math.abs(y-p.y)<.13)
  }
  assert(Math.abs(p.y-(back?0:H))<.01)
 }
 for(const goal of h.targets){
  const start=nav.idx(room.x,room.z),ground=nav.idx(goal.x,goal.z,0),top=nav.idx(goal.x,goal.z,H)
  assert.notEqual(ground,top);assert(nav.grid[top])
  assert(nav.flow(goal)[start]<65535);assert(nav.flow(room)[top]<65535)
  r.units=[u];r.spawn(u)
  Object.assign(u,{x:room.x,z:room.z,y:0})
  for(const stop of [goal,room]){
   const y=stop.y??0
   const arrived=()=>dist(u,stop)<1.1&&Math.abs(u.y-y)<.05
   for(let i=0;i<600&&!arrived();i++){
    Object.assign(u,{goal:stop,plan:300,think:300})
    r.bot(u,1/30)
   }
   assert(arrived(),JSON.stringify([room.id,stop.x,stop.z,u.x,u.y,u.z]))
  }
 }
 const {x,z}=h.targets[0]
 assert(free(boxes,x,z,.35,0));assert(free(boxes,x,z,.35,H))
 assert.equal(deckAt(x,z,0),0);assert.equal(deckAt(x,z,H),H)
 assert.equal(interiorRoof(x,z,0),H-slab)
 assert.equal(interiorRoof(x,z,H),Infinity)
 const hit={}
 assert(Math.abs(trace(boxes,x,1,z,0,1,0,7,hit)-(H-slab-1))<1e-6)
 assert.equal(hit.box.type,'gallery')
 assert(Math.abs(trace(boxes,x,H+1,z,0,-1,0,7)-1)<1e-6)
 assert(!clear(boxes,{x,z},{x,z},1.42,H+1.42))
 assert(clear(boxes,{x,z},room,H+1.42,1.42))
 r.units=[p,enemy];r.time=55
 Object.assign(enemy,{hp:100,x,z,y:0,immune:0})
 Object.assign(p,{x,z,y:H,hp:100})
 r.explode({x,z,y:H+.15},p,7.8,180)
 assert.equal(enemy.hp,100)
 const prop={x,z,y:H+.62,vx:0,vz:0,vy:0,age:0,t:5,radius:.075,spin:0,pitch:0,roll:0,impact:-1}
 for(let j=0;j<90;j++)advanceProp(r,prop,1/60)
 assert(prop.y>=H,'grenade penetrated deck')
 for(const win of h.windows){
  const y=H+1.54
  assert(clear(boxes,{x:win.x,z:win.z-win.s*.54},{x:win.x,z:win.z+win.s*3},y,y))
  assert(!clear(boxes,{x:win.x,z:win.z-win.s*.54},{x:win.x,z:win.z+win.s*3},4.48,4.48))
 }
}
console.log('6 flights walked in both directions, 15 AI destinations traversed up and back, occlusion and window rays checked.')
