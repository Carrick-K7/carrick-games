// The two passes have no motion relative to the game clock. They use the
// same background and must leave one selectable, correctly lit view.
import assert from 'node:assert/strict'
import * as T from '../dist/vendor/three.core.js'
import {blendRig,advanceRig,drawRig,startRig} from '../dist/rig-detail.js?v=2.22.53'

const first=new Uint32Array(65536),last=first.slice()
for(let x=0;x<256;x++)for(let y=0;y<256;y++){
 const i=x*256+y
 first[i]=0xff000000|(x<<16)|(y<<8)|(x^y)
 last[i]=0xff000000|(y<<16)|(255-x<<8)|x
}
let count=0
for(let f=0;f<=16;f++){
 const out=last.slice()
 blendRig(first,out,f/16)
 for(let i=0;i<out.length;i++){
  for(const shift of [0,8,16,24]){
   const a=first[i]>>>shift&255,b=last[i]>>>shift&255
   assert.equal(out[i]>>>shift&255,Math.round(a+(b-a)*f/16))
   count++
  }
 }
}

const view={cfg:{quality:2},vm:new T.Scene(),soft:true,guns:new Map()}
const base=0xff445566
const old=new T.Group(),next=new T.Group()
const {vm}=view
const allocations=[]
function setup(w,h){
 view.gl={w,h,buf:new Uint32Array(w*h),ctx:{putImageData(){}},
  clearDepth(){},render(scene){
   assert.equal(scene,vm)
   const gun=scene.children.filter(o=>o.visible)
   assert.equal(gun.length,1)
   assert(this.buf.every(v=>v===base))
   this.buf[0]=gun[0]===old?0xff446611:0xff66aaff
   this.buf[2]=gun[0]===old?0xff112233:base
   this.buf[3]=gun[0]===old?base:0xff998877
  }
 }
}
vm.add(old,next)
old.userData={id:4,mask:1,level:1}
next.userData={id:4,mask:1,level:2}
view.guns.set(41,old)
view.guns.set(42,next)
old.visible=false
startRig(view,old,next,{ads:.44})
assert(!view.change)
startRig(view,old,next,{})
setup(8,5)
for(const [k,dt] of [.01,.09,.13,.3,.02,.02,.01].entries()){
 assert.equal(advanceRig(view,next,dt),old)
 if(k===4)setup(10,4)
 const {gl}=view
 gl.buf.fill(base)
 drawRig(view)
 allocations.push(view.change.buffers)
 assert.equal(old.visible,false)
 assert.equal(next.visible,true)
 assert.equal(gl.buf[1],base)
 const a=view.change.age/.24
 const expected=Uint32Array.of(0xff66aaff,base,base,0xff998877)
 blendRig(Uint32Array.of(0xff446611,base,0xff112233,base),expected,a*a*(3-2*a))
 assert.deepEqual(gl.buf.subarray(0,4),expected)
 assert(gl.buf.subarray(4).every(v=>v===base))
}
assert.equal(new Set(allocations).size,2)
assert(advanceRig(view,null,0)===undefined&&!view.change)
assert.equal(old.parent,vm)
let released=0
const cuff=new T.Mesh()
cuff.userData.flexSleeve=true
cuff.geometry.addEventListener('dispose',()=>released++)
old.add(cuff)
view.guns.delete(41)
startRig(view,old,next,{})
for(let i=0;i<14;i++)assert.equal(advanceRig(view,next,1/60),old)
assert.equal(released,0)
assert.equal(advanceRig(view,next,1/60),undefined)
assert.equal(old.parent,null)
assert.equal(released,1)
assert(!view.change)
assert.equal(vm.children.length,1)
console.log({count,released})
