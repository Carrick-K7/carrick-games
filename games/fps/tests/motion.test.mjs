import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import * as T from '../dist/vendor/three.module.js'
import {unpack} from '../dist/collection.js?v=2.22.43'
import {hierarchy,characterPose,advanceGait,bind,hanging,strideLength} from '../dist/motion.js?v=2.22.43'
import {weighted,mannequin} from '../dist/skin.js?v=2.22.43'
import {Banner} from '../dist/fabric.js?v=2.22.43'
import {LightField} from '../dist/relight.js?v=2.22.43'
import {Carriage} from '../dist/models.js?v=2.22.43'
const raw=gunzipSync(readFileSync(new URL('../dist/art/recon.bin',import.meta.url)))
const models={assets:unpack(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))}
assert.equal(hierarchy.length,21)
const {sin,cos,PI,abs}=Math
const actor={i:3,x:1,y:0,z:4,speed:3.51,moving:3.51,phase:0,walk:0,yaw:.55,travelYaw:.55}
const a=new T.Vector3(),b=a.clone()
for(const id of ['recon1','recon2']){
 const groups=weighted(models.assets[id])
 let blended=0,total=0,err=0
 for(const {g} of groups){
  const ix=g.attributes.skinIndex.array,w=g.attributes.skinWeight.array
  for(let j=0;j<w.length;j+=4){
   assert.ok(abs(w[j]+w[j+1]-1)<1e-6)
   assert.ok(ix[j]<hierarchy.length&&ix[j+1]<hierarchy.length)
   assert.ok(w[j]>=0&&w[j+1]>=0)
   total++;if(w[j+1]>0)blended++
  }
 }
 assert.ok(blended>total*.04)
 const cpu=mannequin(models,id,true),gpu=mannequin(models,id,false)
 const parts=gpu.children.filter(o=>o.isSkinnedMesh)
 assert.equal(parts.length,cpu.children.length)
 for(let i=0;i<18;i++){
  actor.phase=i/18;actor.moveDir=1.48*sin(i);actor.turn=cos(i)
  hanging(actor,1/30,actor.phase,1,actor.turn,i/30)
  const j=characterPose(actor,i/15,.51,.16,i<14?0:(i-14)/4,1)
  cpu.updatePose(j);gpu.updatePose(j);gpu.updateMatrixWorld(true)
  for(let k=0;k<parts.length;k++){
   const m=parts[k],base=m.geometry.attributes.position,posed=cpu.children[k].geometry.attributes.position
   for(let u=0;u<base.count;u+=13){
    m.applyBoneTransform(u,a.fromBufferAttribute(base,u))
    b.fromBufferAttribute(posed,u)
    err=Math.max(err,b.distanceTo(a))
   }
  }
 }
 assert.ok(err<.000003)
 console.log(id,{total,blended,err})
}
for(const v of [1.1,3.54]){
 Object.assign(actor,{speed:v,moving:v,yaw:0,travelYaw:0,moveDir:0,x:0,z:0,phase:.09,turn:0})
 const foot=()=>a.copy(bind.foot1).applyMatrix4(characterPose(actor,0,0,0,0,1).foot1).clone()
 const start=foot();actor.z-=v*.045;advanceGait(actor,.045)
 const delta=abs(start.z-foot().z)
 assert.ok(delta<.025,'Contact slide '+delta)
 actor.travelYaw=PI;advanceGait(actor,.045);assert.ok(abs(actor.phase-.09)<1e-6)
}
// Check both feet in the local plane, across the slope and along its grade.
for(const angle of [0,1.07,PI/2,PI])for(const [slopeX,slopeZ] of [[0,.31],[-.31,0]]){
 const unit={...actor,y:3,slopeX,slopeZ}
 const pose=characterPose(unit,2,angle,0,0,0)
 for(const key of ['foot1','foot-1']){
  const f=a.copy(bind[key]).applyMatrix4(pose[key])
  const elevation=f.y-unit.y-slopeX*(f.x-unit.x)-slopeZ*(f.z-unit.z)
  assert(Math.abs(elevation-.1535)<.001)
 }
 for(let i=1;i<=4;i++){
  const down=characterPose({...unit,i},3,angle,0,1,0)
  for(const key of ['pelvis','head']){
   const f=a.copy(bind[key]).applyMatrix4(down[key])
   const elevation=f.y-unit.y-slopeX*(f.x-unit.x)-slopeZ*(f.z-unit.z)
   assert(elevation>.056&&elevation<.368,key+' floats after a fall')
  }
 }
}
const banner=new Banner()
for(let i=0;i<72;i++){
 banner.advance([1/28,1/144,.08][i%3])
 const {p,rest}=banner
 assert.ok(p.every(Number.isFinite))
 for(let j=0;j<p.length;j+=57){
  for(let k=0;k<3;k++)assert.ok(p[j+k]===rest[j+k])
  for(let u=j;u<j+54;u+=3)assert.ok(a.fromArray(p,u).distanceTo(b.fromArray(p,u+3))<.147)
 }
}
const light=new LightField(),game={time:0,p:{x:0,z:0,yaw:0,hp:100,vy:0,moving:0,pitch:0},sprint:0}
light.begin(game,1/60,[])
light.person(actor,characterPose(actor,0,0,0,0,1))
assert.ok(light.data.some((x,i)=>i%4===0&&x>130))
light.burst(0,0,.05,2);light.begin(game,.016,[]);assert.ok(light.local>.42)
light.begin(game,.1,[]);assert.equal(light.local,0);assert.ok(light.data.every(x=>x===0))
const carrier=new Carriage(),prop=new T.Group()
carrier.advance(game,0);game.p.vy=-5;game.p.yaw=.5;carrier.advance(game,.02);game.p.vy=0;carrier.advance(game,.02)
assert.ok(carrier.offset<0&&carrier.side>0)
game.ads=1;carrier.transform(prop,game)
assert.equal(prop.position.length(),0);assert.equal(prop.quaternion.w,1)
for(let i=0;i<90;i++)carrier.advance(game,1/60)
assert.ok(abs(carrier.offset)<1e-5)
console.log('PASS: skin agreement, gait, fabric, light and carriage')
