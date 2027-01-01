import assert from 'node:assert/strict'
import {Round} from '../dist/sim.js?v=2.22.62'
import {roomAt} from '../dist/layout.js?v=2.22.62'
import {advanceProp} from '../dist/handling.js?v=2.22.62'
import {trace,clear,free,move} from '../dist/world.js?v=2.22.62'
import {launch,advanceRockets} from '../dist/armor.js?v=2.22.62'

for(const format of [0,1,2,3]){
 const events=[]
 const r=new Round({format,seed:4017},(kind,e)=>events.push({kind,...e}))
 const p=r.p,enemy=r.units[r.rules.size],boxes=r.boxes
 r.units=[p,enemy];p.immune=Infinity;r.time=8;r.ads=1
 const parts=boxes.filter(b=>['crate','drum','panel'].includes(b.type))
 assert.equal(parts.length,157)
 // Exercise every physical dimension in isolation so a neighbouring prop
 // cannot accidentally shield a panel from a test shot.
 for(const b of parts){
  const old={...b}
  r.boxes=[b];events.length=0
  Object.assign(p,{x:b.x,z:b.maxZ+3,y:0,yaw:0,pitch:0})
  Object.assign(enemy,{x:b.x,z:b.minZ-1,y:0,hp:100,immune:0})
  const y=Math.min(1,b.h-.2)
  const front={x:p.x,z:b.maxZ+.12,y}
  // The layout reserves the old crate footprint for steel equipment inside
  // the four halls. Classify by physical location, independently of the mesh.
  const wood=b.type==='crate'&&roomAt(b.x,b.z)<0
  const expected=wood?'timber':'metal'
  const prop={...front,vx:0,vy:0,vz:-4,spin:12,t:5,age:0,impact:-1,pitch:0,roll:0,radius:.051}
  advanceProp(r,prop,.025)
  assert.equal(events.at(-1)?.kind,'bounce')
  assert.equal(events.at(-1).material,expected)
  // The finish affects the sound. These loaded cabinets remain less
  // elastic than the bare steel panels, exactly like the original cover.
  assert(Math.abs(prop.vz-4*(b.type==='crate'?.35:.43))<1e-6)
  for(let i=0;i<8;i++){
   p.pitch=Math.atan2(y-r.eye,3);p.yaw=0;r.recoil=0
   r.fire()
   const shot=events.at(-1)
   assert.equal(shot.kind,'shot')
   assert.equal(shot.box,b)
   assert.equal(shot.surface,expected)
  }
  r.supply[0]=r.gun.mag
  r.explode(front,p,7.8,180,'frag')
  r.explode(front,p,3.5,70,4)
  if(!format){
   for(let i=0;i<3;i++){
    launch(r,p,p.x,y,p.z,{x:0,y:0,z:-1})
    advanceRockets(r,.06)
    assert.equal(r.rockets.length,0)
    const boom=events.at(-1)
    assert.equal(boom.kind,'boom')
    assert(Math.abs(boom.z-b.maxZ)<1e-6)
   }
  }
  assert(!events.some(e=>e.kind==='break'||e.source==='drum'))
  assert.equal(enemy.hp,100)
  assert.deepEqual(b,old)
  assert(Math.abs(trace(r.boxes,p.x,y,p.z,0,0,-1,7)-3)<1e-8)
  assert(!free(r.boxes,b.x,b.z)&&!clear(r.boxes,p,enemy,y,y))
  const actor={x:p.x,z:p.z,y:0}
  for(let i=0;i<40;i++)move(r.boxes,actor,0,-.1,.31)
  assert(actor.z>=b.maxZ+.3)
 }
 console.log('Mode',format,parts.length,'fixed cover pieces survived fire and blasts with intact collision and occlusion')
}
