// Collect every actual exterior draw including moving leaves, wheels,
// wipers, rear lamps and glass, before the mesh is uploaded. A rigid hill
// transform leaves distances from the vehicle anchor unchanged.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {createCanvas} from '@napi-rs/canvas'

globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const url=new URL('./dist/render.js',import.meta.url).href
const call='export function draw(mesh,x=0,y=0,z=0,h=0,roll=0,spin=0){'
const hook=registerHooks({load(u,context,next){
 const result=next(u,context)
 if(u!==url)return result
 const text=result.source.toString()
 assert.equal(text.split(call).length,2)
 return {...result,source:text.replace(call,call+'return globalThis.trackBusDraw(mesh,x,y,z)\n')}
}})
const {setCollector}=await import('./dist/render.js')
const {prepareSGFleet,drawSGVehicle}=await import('./dist/sg-fleet.js')
const {serviceVisible}=await import('./dist/sg-traffic.js')
const {fleetSpecs}=await import('./dist/sg-coaches.js')
const {groundAt}=await import('./dist/sg-relief.js')
hook.deregister()
let vertices=0,poses=0,calls=0,longest=0,radius
const {max,hypot}=Math
setCollector(batch=>{
 let squared=0
 for(const a of batch.values())for(let k=0;k<a.length;k+=8){
  squared=max(squared,a[k]**2+a[k+1]**2+a[k+2]**2)
  vertices++
 }
 return Math.sqrt(squared)
})
try{prepareSGFleet()}finally{setCollector(null)}
const base={spec:'bus',runKey:'179/0/1780',x:0,z:0,elev:0,h:.76,route:'179',dest:'Boon Lay',
 plate:'SG 1882 R',brake:true,flash:true,night:true}
const testView=(x,y,z,r)=>{
 assert.deepEqual([x,y,z],[base.x,base.elev+groundAt(base.x,base.z),base.z])
 radius=r
 return false
}
assert.equal(serviceVisible(base,testView),false)
assert.equal(radius,11)
assert.equal(serviceVisible(base,()=>true),true)
for(const change of [{elev:undefined},{spec:'taxi'},{runKey:''},{rain:.051}]){
 assert(serviceVisible({...base,...change},()=>assert.fail('projection beyond body')))
}
globalThis.trackBusDraw=(extent,x,y,z)=>{
 const far=hypot(x-base.x,y-base.elev-groundAt(base.x,base.z),z-base.z)+extent
 if(!(far<radius))throw Error('Outside service bounds '+far)
 longest=max(longest,far)
 calls++
}
for(const model of Object.keys(fleetSpecs))for(const pitch of [-.15,0,.15]){
 for(const steer of [-.43,.43])for(let j=0;j<=10;j++){
  const c={...base,model,pitch,steer,door:j/10,travel:j*4.5,blink:j%2?1:-1}
  const before=calls
  drawSGVehicle(c)
  assert(calls>before+10)
  poses++
 }
}
assert(poses>=528&&vertices>100000&&longest>8.4)
console.log('Scheduled bus visibility',vertices,'source vertices',poses,'poses',calls,
 'transforms, furthest conservative bound',longest,'of',radius,'m')
