import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {unpack,characterPose} from '../dist/collection.js?v=2.22.20'

const firearms=[0,1,2,3,5,6,7,8,9,13,14,15,16,17,18,19,20]
const db={}
for(const file of ['recon','atlas','flight','arms','kit',...firearms.map(i=>'portrait'+i)]){
 const bytes=gunzipSync(readFileSync(new URL('../dist/art/'+file+'.bin',import.meta.url)))
 Object.assign(db,unpack(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)))
}
const tris=name=>db[name].reduce((s,{g})=>s+g.index.count/3,0)
for(const [name,records] of Object.entries(db)){
 for(const {part,g} of records){
  assert.ok(part&&g.attributes.position.count>0,name)
  const chunks=g.userData.chunks
  let total=0,vc=0
  for(let i=0;i<chunks.length;i+=8){
   const [x,y,z,r,first,len,offset,num]=chunks.subarray(i,i+8)
   assert.ok(Number.isFinite(x+y+z+r)&&r>0)
   assert.equal(vc,first)
   assert.equal(total,offset);assert.ok(len<=8188)
   for(let j=offset;j<offset+num;j++){
    const n=g.index.array[j]
    assert.ok(n>=first&&n<first+len,name+' '+part)
   }
   total+=num;vc+=len
  }
  assert.equal(vc,g.attributes.position.count)
  assert.equal(total,g.index.count)
  assert.equal(total%3,0)
  for(const key of ['normal','position','uv','color'])assert.ok(g.attributes[key].array.every(Number.isFinite))
 }
}
for(const series of [['patrol','recon0','recon1','recon2'],['atlas0','atlas1','atlas2'],['kestrel0','kestrel2'],...firearms.map(id=>['gear'+id+'_1','gear'+id+'_2'])]){
 for(let i=1;i<series.length;i++)assert.ok(tris(series[i])>tris(series[i-1]))
 assert.ok(tris(series.at(-1))>9000)
}
assert.ok(tris('tideBall2')>1000)
assert.equal(new Set(db.atlas2.map(a=>a.part)).size,7)
for(const name of ['head','chest','hand1','hand-1','elbow1','elbow-1','pelvis','thigh1','thigh-1','shin1','shin-1','foot1','foot-1'])assert.ok(db.recon2.some(a=>a.part===name))
for(const rec of db.recon2.filter(a=>a.part==='head')){
 rec.g.computeBoundingBox();assert.ok(rec.g.boundingBox.min.y>1.4)
}
for(let i=0;i<=100;i++){
 const time=i/100,actor={x:0,y:0,z:0,i:1,walk:time*2*Math.PI/.87}
 const pose=characterPose(actor,time,.8,.12,0,1)
 for(const [name,mat] of Object.entries(pose)){
  assert.ok(mat.elements.every(Number.isFinite))
  assert.ok(Math.abs(mat.determinant()-1)<.001,name)
 }
 for(const k of ['patrol','recon0','recon1','recon2'])for(const a of db[k])assert.ok(pose[a.part])
}
console.log('Validated',Object.keys(db).length,'mesh sets and 101 running poses.')

import * as T from '../dist/vendor/three.module.js'
import {blades,knifeTime} from '../dist/loadout.js?v=2.22.20'
import {viewmodel,Carriage,poseHands} from '../dist/models.js?v=2.22.20'
import {kits} from '../dist/world.js?v=2.22.20'
import {cast} from '../dist/handling.js?v=2.22.20'
const palette={assets:db}
for(const key of ['edge','blued',...Object.values(db).flat().map(r=>r.material)]){
 if(!palette[key]){palette[key]=new T.MeshStandardMaterial();palette[key].name=key}
}
for(const id of blades){
 const held=viewmodel(id,palette),display=viewmodel(id,palette,true)
 let submitted=0,tris=0
 display.traverse(({geometry:g,material})=>{
  if(!g)return
  assert.equal(material.userData.finish,'steel')
  assert(material.metalness>=.8&&material.roughness<=.36)
  submitted++;tris+=g.index.count/3
  const length=g.attributes.position.count
  assert(length<8192&&g.index.array.every(i=>i<length))
  for(const attrib of Object.values(g.attributes))assert(attrib.count===length&&attrib.array.every(Number.isFinite))
 })
 assert(tris>1000&&submitted<10)
 const actor=new Carriage()
 const sample=(time,extra={})=>poseHands(held,{activeKit:id,visualKit:id,visualGun:kits[id],p:{hp:100},time,changedAt:0,ads:0,swap:0,sprint:0,...extra},actor)
 const joint=id===10?held.userData.free:held.userData.profile
 sample(.35)
 assert.ok(Math.abs(joint.rotation.z)>1)
 assert.ok(held.userData.gripDigits[2].rotation.y<-.5)
 sample(.56)
 assert.ok(Math.abs(joint.rotation.z)>(id===10?5:9))
 sample(knifeTime.drawEnd+.01)
 assert.ok(Math.abs(joint.rotation.z)<.001)
 assert.equal(held.userData.gripDigits[2].rotation.y,0)
 sample(cast.pin,{throwTime:cast.duration-cast.pin})
 const {right,ball}=held.userData
 const grip=new T.Vector3(.012,-.085,0).applyMatrix4(right.matrixWorld)
 const center=ball.getWorldPosition(new T.Vector3())
 assert.ok(center.x>0&&grip.distanceTo(center)<.067)
 assert.ok(ball.userData.parts.ring.position.x<-.12)
 for(const ratio of [.67,1.78])for(let i=0;i<=60;i++){
  const t=i/60
  for(const pose of [{inspectTime:t*knifeTime.inspect},{swing:t*knifeTime.duration,swingSide:1},{swing:t*knifeTime.duration,swingSide:-1},{throwTime:t*cast.duration}]){
   poseHands(held,{...pose,visualKit:id,visualGun:kits[id],p:{hp:100},time:t,ads:0,swap:0,sprint:0},actor,ratio)
   held.traverseVisible(obj=>assert(obj.matrixWorld.elements.every(Number.isFinite)))
   assert.equal(held.userData.ball.visible,!!pose.throwTime&&cast.duration-pose.throwTime>.114&&cast.duration-pose.throwTime<cast.release-1e-7)
  }
 }
 console.log('Prop',id,'studio triangles',tris,'draw calls',submitted)
}
