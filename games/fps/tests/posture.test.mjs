import assert from 'node:assert/strict'
import {Round} from '../dist/sim.js?v=2.22.19'
import {mobility} from '../dist/world.js?v=2.22.19'
import {Daylight,lightFrame,daylight} from '../dist/daylight.js?v=2.22.19'
import {cues} from '../dist/cues.js?v=2.22.19'
const dt=1/60,run={ShiftLeft:true,KeyW:true}
const tick=(r,count,k={})=>{for(let i=0;i<count;i++)r.update(dt,{...k})}
const make=()=>{
 const events=[]
 const r=new Round({seed:111},(k,e)=>events.push({k,e}))
 r.units=[r.p];r.boxes=[];r.events=events
 return r
}
const wall=(x,z,w,d,top=3)=>({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,top,y:0})
// A normal press, an entire press between display frames, and the touch
// button all produce exactly one toggle. Holding C cannot oscillate.
for(const input of [{KeyC:true},{crouchTap:true},{KeyC:true,crouchTap:true}]){
 const r=make()
 tick(r,1,input)
 if(input.KeyC)tick(r,45,{KeyC:true})
 tick(r,24)
 assert.ok(r.p.crouched&&r.eye<1.10)
 tick(r,18,{KeyW:true,KeyQ:true})
 assert.ok(r.p.crouched&&r.p.lean<-.9&&r.p.moving<2.65)
 tick(r,1,input);tick(r,28)
 assert.ok(!r.p.crouched&&r.eye>1.60)
}
for(const ctrl of ['ControlLeft','ControlRight']){
 const r=make()
 tick(r,36,{[ctrl]:true});tick(r,10)
 assert.ok(r.p.flat&&!r.p.crouched&&r.eye<.49)
 tick(r,36,{[ctrl]:true})
 assert.ok(!r.p.flat&&!r.p.crouched&&r.eye>1.60)
 assert.deepEqual(r.events.filter(a=>a.k==='prone').map(a=>a.e.down),[true,false])
 tick(r,26,run)
 const z=r.p.z
 tick(r,1,{...run,[ctrl]:true,proneTap:true})
 assert.ok(r.p.flat&&r.p.diveTime>0&&!r.p.slideTime)
 tick(r,22,{...run,[ctrl]:true})
 assert.ok(r.p.flat&&r.eye<.69&&r.p.z<z-.85)
 assert.ok(!r.events.some(a=>a.k==='slide'))
}
{
 const r=make()
 tick(r,1,{crouchTap:true});tick(r,28,run)
 assert.ok(!r.p.crouched&&r.eye>1.59&&r.p.moving>8*mobility(r.gun))
 tick(r,20);tick(r,1,{crouchTap:true});tick(r,22)
 tick(r,1,{jump:true});assert.ok(!r.p.crouched&&r.p.vy>0)
 tick(r,62);assert.ok(r.eye>1.60)
 tick(r,1,{crouchTap:true});tick(r,24,{ControlLeft:true})
 assert.ok(r.p.flat&&!r.p.crouched&&r.eye<.51)
 tick(r,1,{crouchTap:true});tick(r,28)
 assert.ok(!r.p.flat&&r.p.crouched&&Math.abs(r.eye-1.08)<.02)
 r.spawn(r.p,true);assert.ok(!r.p.crouched&&r.eye===1.61)
 tick(r,1,{crouchTap:true});r.enter()
 assert.ok(r.p.ride&&!r.p.crouched)
 tick(r,1,{crouchTap:true});r.enter()
 assert.ok(!r.p.ride&&!r.p.crouched&&r.eye===1.61)
}
for(const key of ['KeyC','crouchTap']){
 const r=make()
 tick(r,26,run)
 const z=r.p.z
 tick(r,1,{...run,[key]:true})
 assert.ok(r.p.slideTime>0&&r.p.moving>9*mobility(r.gun))
 tick(r,16)
 assert.ok(r.eye<.81)
 assert.ok(!r.p.flat)
 tick(r,30)
 assert.equal(r.p.slideTime,0)
 assert.ok(z-r.p.z>4.2*mobility(r.gun)&&z-r.p.z<4.85*mobility(r.gun))
 tick(r,28)
 assert.ok(r.eye>1.60)
 assert.deepEqual(r.events.map(a=>a.k).filter(k=>k!=='stride'),['slide','slideEnd'])
}
{
 const r=make()
 tick(r,18,{KeyC:true})
 assert.ok(r.eye<1.10&&!r.p.slideTime)
 tick(r,21,run)
 tick(r,140,{...run,KeyC:true})
 assert.equal(r.events.filter(a=>a.k==='slide').length,1)
 assert.ok(r.eye<1.1&&r.p.moving<2.6)
 tick(r,22,run);assert.ok(r.p.moving>8*mobility(r.gun))
 tick(r,1,{...run,jump:true});tick(r,2,{...run,KeyC:true})
 assert.ok(!r.p.slideTime&&r.p.vy>0)
 tick(r,1,{ControlLeft:true});assert.equal(r.p.flat,false)
}
{
 const r=make();tick(r,19,run)
 const edge=r.p.z-1.37
 r.boxes.push(wall(0,edge,4,.03))
 tick(r,14,{...run,KeyC:true})
 assert.equal(r.p.slideTime,0);assert.ok(r.p.z>edge+.38)
 assert.ok(r.events.some(a=>a.k==='slideEnd'&&a.e.bump))
 tick(r,30,{...run})
 tick(r,1,{...run,KeyC:true});assert.equal(r.p.slideTime,0)
}
{
 const r=make()
 tick(r,30,{ControlLeft:true});assert.ok(r.eye<.49&&r.p.flat)
 tick(r,30,{KeyW:true});assert.ok(Math.abs(r.p.moving-1.26*mobility(r.gun))<.03)
 tick(r,1,{jump:true});assert.equal(r.p.vy,0);assert.equal(r.p.flat,false)
 tick(r,26);tick(r,25,{ControlRight:true});assert.ok(r.p.flat)
 tick(r,1,run);assert.equal(r.p.flat,false)
 tick(r,14,run);tick(r,1,{...run,KeyC:true})
 tick(r,1,{...run,proneTap:true});assert.ok(!r.p.slideTime&&r.p.flat)
 tick(r,12,run);assert.ok(r.p.flat)
 tick(r,12)
 tick(r,1,{proneTap:true});assert.equal(r.p.flat,false)
}
{
 const r=make(),p=r.p
 tick(r,25,{KeyQ:true});assert.ok(r.eyeX<-.46)
 tick(r,25,{KeyQ:true,KeyE:true});assert.ok(Math.abs(r.eyeX)<.002)
 tick(r,25,{KeyE:true});assert.ok(r.eyeX>.46)
 p.yaw=Math.PI/2;tick(r,1,{KeyE:true})
 assert.ok(Math.abs(r.eyeX)<.0001&&r.eyeZ>p.z+.46)
 p.yaw=0;r.boxes=[wall(.395,p.z,.02,4)]
 tick(r,1,{KeyE:true});assert.ok(r.eyeX>.22&&r.eyeX<.24)
 r.boxes[0].dead=true;tick(r,22,{KeyE:true});assert.ok(r.eyeX>.46)
 r.throw();assert.equal(r.grenades.length,0);tick(r,30,{KeyE:true});assert.ok(Math.abs(r.grenades[0].x-r.eyeX)<.12)
 r.enter();assert.ok(p.ride&&!p.lean&&!p.flat&&!p.slideTime)
 tick(r,8,{KeyQ:true,ControlLeft:true});assert.ok(!p.lean&&!p.flat)
 r.enter();assert.ok(!p.ride)
 tick(r,8,{ControlLeft:true});assert.ok(!p.flat)
 r.spawn(p,true);assert.ok(!p.flat&&!p.lean&&r.eye===1.61)
}
{
 // Thin occluder. The actual projected viewpoint and the bots' sight
 // tests should change together as the player moves out of cover.
 const r=make(),p=r.p
 const enemy={...p,i:18,team:1,z:p.z-8,immune:0}
 r.time=4;r.boxes=[wall(-.4,p.z-1.2,1.17,.04)]
 r.units.push(enemy);r.bot=()=>{}
 r.think(enemy);assert.ok(!enemy.target)
 tick(r,24,{KeyE:true})
 r.think(enemy);assert.equal(enemy.target,p)
 r.ads=1;r.fire()
 const at=r.events.find(e=>e.k==='shot').e.at
 assert.ok(at.z<p.z-15&&Math.abs(at.x-r.eyeX)<.16)
 r.boxes=[wall(0,p.z-1.1,5,.05,.96)]
 tick(r,32,{ControlLeft:true})
 r.think(enemy);assert.ok(!enemy.target)
 assert.ok(r.targetY(true)<.48&&r.targetY(false)>.33)
}
{
 const view={soft:true,cfg:{},gl:{}},d=new Daylight(view)
 for(const v of [0,33,75,100]){
  view.cfg.brightness=v;d.update()
  let prev=0
  for(let i=0;i<256;i++){
   const y=daylight(i/255,d.strength.value)
   assert.ok(y>=prev&&y<=1)
   if(v)assert.equal(view.gl.lightTable[i],Math.round(y*255))
   prev=y
  }
  if(v){
   const buf=Uint32Array.of(0x640052ff)
   lightFrame(buf,view.gl.lightTable)
   assert.equal(buf[0]>>>16,0x6400);assert.equal(buf[0]&255,255)
  }
 }
}
for(const k of ['slide','crawl','down','hit'])assert.ok(cues.entries[k].length>=3)
console.log('Slide inertia and blocking, prone recovery, lean clearance, cover, camera rays, brightness and cues passed.')
