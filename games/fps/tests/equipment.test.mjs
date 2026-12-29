import assert from 'node:assert/strict'
import {Round} from '../dist/sim.js?v=2.22.29'
import {marksmen} from '../dist/loadout.js?v=2.22.29'
import {Tape,action} from '../dist/tape.js?v=2.22.29'
import {hull,launch,advanceRockets,trackArmor} from '../dist/armor.js?v=2.22.29'
import {deathView} from '../dist/fallen.js?v=2.22.29'
import {PerspectiveCamera} from '../dist/vendor/three.module.js'
const step=(r,n,k={})=>{for(let i=0;i<n;i++)r.update(1/60,{...k})}
function match(id=0,format=0){
 const log=[],side=marksmen.includes(id)
 const r=new Round({seed:73,kit:side?0:id,secondary:side?id:3,format},(k,e)=>log.push([k,e]))
 r.log=log;r.time=5;r.bot=()=>{}
 if(side){r.select(1);step(r,20)}
 assert.equal(r.activeKit,id)
 return r
}
for(const id of [0,1,7,8,13,14,15,16,17,20]){
 const a=match(id),b=match(id),tape=new Tape(a.config)
 const tick=(n,fire)=>{for(let i=0;i<n;i++){
  const k={fire};tape.capture(a,k);a.update(1/60,k);b.update(1/60,tape.read(b,tape.frames.length-1))
  assert.equal(a.isSingle,b.isSingle);assert.equal(a.shots,b.shots)
 }}
 assert(a.canSelectFire&&!a.isSingle);tape.action(a,'fireMode');tick(25,true)
 assert.equal(a.shots,1);tick(2,false);tick(20,true);assert.equal(a.shots,2)
 tape.action(a,'fireMode');tick(30,true);assert(a.shots>3)
 a.toggleFireMode();a.select(1);step(a,30);assert(!a.canSelectFire)
 a.select(0);step(a,30);assert(a.isSingle)
 a.spawn(a.p);assert(a.isSingle)
}
for(const id of [2,5,6,18,19]){
 const r=match(id);r.toggleFireMode();assert(r.isSingle&&!r.canSelectFire)
 step(r,40,{fire:true});assert.equal(r.shots,1)
}
for(const format of [0,1,2]){
 const r=match(5,format),a=r.units[r.rules.size]
 r.damage(r.p,a,400);action(r,null,'respawnNow')
 step(r,30);assert(!r.ready&&r.p.hp===0)
 const cam=new PerspectiveCamera()
 deathView(r,cam)
 assert(cam.position.distanceTo({x:r.p.x,y:r.p.y,z:r.p.z})>1)
 step(r,36);assert(r.ready&&r.p.hp===0);assert(r.log.findIndex(([k])=>k==='deploy')>r.log.findIndex(([k])=>k==='landBody'))
 assert(r.chooseKit(0));assert(r.chooseMods(0,2))
 action(r,null,'respawnNow');step(r,1)
 if(format===2){assert(!r.p.hp);continue}
 assert.equal(r.p.hp,100);assert.equal(r.gun.mask,2);assert(!r.downBody&&!r.ready)
}
{
 const r=match();r.units=[r.p];step(r,54,{KeyW:true,ShiftLeft:true})
 const z=r.p.z;step(r,1,{proneTap:true,KeyW:true,ShiftLeft:true})
 assert(r.p.diveTime>0&&r.p.flat);step(r,22)
 assert(r.p.z<z-.85&&r.eye<.69)
}
{
 const r=match(),p=r.p,v=r.vehicle,a=r.units[16];r.enter()
 assert(p.ride&&a.specialist)
 for(const kind of [0,1,2,3,4,5,6,7,8,9,13,14,15,16,17,18,19,20,'frag','drum','rpgBlast'])r.damage(p,a,800,true,null,kind)
 assert.equal(v.hp,330);assert.equal(p.hp,100)
 r.boxes=[];Object.assign(a,{x:v.x,y:0,z:v.z+17,yaw:0,target:p})
 assert(hull(v,a.x,1,a.z,0,0,-1,40)<16)
 for(let i=0;i<81;i++)trackArmor(r,a,1/60,1.33)
 assert.equal(r.rockets.length,1)
 for(let i=0;i<30;i++)advanceRockets(r,1/60)
 assert.equal(v.hp,150);assert.equal(p.hp,100)
 launch(r,a,a.x,1,a.z,{x:0,y:0,z:-1})
 for(let i=0;i<30;i++)advanceRockets(r,1/60)
 assert.equal(v.hp,0);assert.equal(p.hp,0);assert(!p.ride)
 assert.equal(r.log.find(([k])=>k==='kill')[1].source,'rpg')
 assert(hull(v,a.x,1,a.z,0,0,-1,40)<16)
 assert.equal(hull(v,a.x,2,a.z,0,0,-1,40),40)
}
{
 const r=match(),p=r.p,v=r.vehicle
 const b=r.boxes.find(x=>x.type==='car'&&!x.c)
 r.units=[p];r.boxes=[b];Object.assign(p,{x:b.x,z:b.z+16,y:0,yaw:0,pitch:0})
 r.explode(b,p,7,900);assert.equal(b.armor,330)
 step(r,1,{tap:true});assert.equal(b.armor,330);assert.equal(r.log.find(([k])=>k==='shot')[1].surface,'metal')
 p.pitch=p.yaw=r.returnPitch=r.returnYaw=0
 action(r,null,'launcher');step(r,36);step(r,1,{tap:true});step(r,25)
 assert.equal(b.armor,150);assert.equal(r.rounds,1)
 step(r,130);step(r,1,{tap:true});step(r,63);assert.equal(b.armor,0)
 assert(!r.launcher&&b.top<2);assert.equal(v.hp,330)
}
{
 const r=match();r.units=[r.p]
 const b=r.boxes.find(x=>x.type==='customs')
 r.boxes=[b];r.vehicle.x=b.x;r.vehicle.z=b.z-15
 launch(r,r.p,b.x,1,b.z+16,{x:0,y:0,z:-1});step(r,38)
 assert(!r.rockets.length);assert.equal(r.vehicle.hp,330)
}
console.log('Selector / replay, diving, death camera and deploy, armour, rockets and obstacles passed')
