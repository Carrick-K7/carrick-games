import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {LightField,groundContact,groundSun} from '../dist/relight.js?v=2.22.50'
import {free,makePort,trace} from '../dist/world.js?v=2.22.50'
import {deckAt} from '../dist/layout.js?v=2.22.50'
import {contactViews,groundViews} from '../tools/study-views.mjs'

const port=makePort()
const samples=groundViews()
assert.equal(samples.length,30)
assert.equal(contactViews().length,13)
for(const {name,pose:[x,z,tx,tz,,y=0]} of [...samples,...contactViews()]){
 assert(free(port,x,z,.42,y),name)
 assert(Math.abs(deckAt(x,z,y)-y)<.1,name)
 assert(trace(port,x,y+1.61,z,tx-x,-1.51-y,tz-z,1)>.44,name)
}
const base=(x,z,w,d,y,h,type)=>({x,z,w,d,y,h,type,top:y+h,minX:x-w/2,minZ:z-d/2,maxX:x+w/2,maxZ:z+d/2})
const slab=base(0,0,5,2,6,.3,'bridge')
const upper=base(-7,-4,3,4,3,3,'container')
const lower={...upper,y:0,top:3}
const drum=base(-8,2,.85,.85,0,1.23,'drum')
const tank=base(-7,-7,13,13,0,13,'tank')
function stamp(boxes,ambient=true){
 const side=768,unit=24
 const ctx=createCanvas(side,side).getContext('2d')
 ctx.translate(side/2,side/2)
 ctx.scale(unit,unit)
 ctx.fillStyle='#fafae1'
 ctx.fillRect(-16,-16,32,32)
 if(ambient)groundContact(ctx,boxes,unit)
 ctx.fillStyle='#810044'
 ctx.fillRect(-15,-3,1,5)
 groundSun(ctx,boxes)
 const pixels=ctx.getImageData(0,0,side,side).data
 const at=(x,z,k=2)=>pixels[4*(Math.floor(x*unit+side/2)+Math.floor(z*unit+side/2)*side)+k]
 return {at,pixels}
}
const solo=stamp([slab]),{at}=solo
assert.equal(at(0,0),255)
assert(at(0,0,0)<245)
assert.equal(at(4.6,8.7),0)
assert.equal(at(4.6,8.7,0),250)
assert.equal(at(2.3,4.7),255)
assert.equal(at(-14.5,1,0),129)
assert.equal(at(-14.5,1,1),0)
assert.equal(at(-14.5,1,2),255)
const repeated=stamp([slab,slab])
let edge=0,solid=0
for(let i=0;i<solo.pixels.length;i++){
 const d=Math.abs(solo.pixels[i]-repeated.pixels[i])
 if(i%4===2&&solo.pixels[i]>0&&solo.pixels[i]<255)edge=Math.max(edge,d)
 else solid=Math.max(solid,d)
}
// Coverage can differ on antialiased edges. No second shade on the interior.
assert.equal(solid,0)
assert(edge<32)
const empty=stamp([]).pixels
assert(stamp([{...slab,dead:true}]).pixels.every((p,i)=>p===empty[i]))
const stack=stamp([upper,lower])
assert.equal(stack.at(-2.6,4),0)
assert.equal(stamp([lower]).at(-2.6,4),255)
assert.equal(stamp([drum]).at(-8.35,1.65),255)
assert.equal(stamp([drum]).at(-7.15,3.65),0)
const wall=stamp([tank])
assert.equal(wall.at(-13,-13),0) // square foundation
assert.equal(wall.at(2.6,11),0) // crown
assert.equal(wall.at(7.8,15.4),255) // outside the cylinder, inside its projected box
const field=new LightField()
const active=port.find(b=>b.type==='freight')
const load={...active}
const state={p:{x:load.x,z:load.z+6,yaw:0},time:0,load}
const center=4*(256*512+256)
let last=0
for(const y of [3.68,3,2,1,.5,.17,0]){
 load.y=y
 field.begin(state,1/60,[])
 const occlusion=field.data[center]
 assert(occlusion>last)
 last=occlusion
 assert.equal(field.data[center+1],0)
 assert.equal(field.data[center+2],0)
}
assert(last>=170&&last<220)
field.begin({...state,p:{x:94,z:173,yaw:0}},1/60,[])
assert(field.data.every(v=>!v))
field.begin({...state,load:null},1/60,[])
assert(field.data.every(v=>!v))
assert.equal(active.y,3.68)
// Visibility from ground texel centres versus a ray along the public
// sun vector. Drums intentionally use a round shape inside a square hull.
function sweep(n){
 const ctx=createCanvas(n,2*n).getContext('2d')
 ctx.fillStyle='#ff00ff';ctx.fillRect(0,0,n,2*n)
 ctx.scale(n/224,2*n/468);ctx.translate(112,234)
 groundSun(ctx,port)
 const data=ctx.getImageData(0,0,n,n*2).data
 let count=0,exposed=0,covered=0,clear=0
 for(let j=0;j<n*2;j+=n/512){
  const z=(j+.5)*234/n-234
  if(Math.abs(z)>230)continue
  for(let i=0;i<n;i+=n/512){
   const x=(i+.5)*224/n-112
   if(Math.abs(x)>108)continue
   const at=(j*n+i)*4,val=data[at+2]
   if(data[at]!==255||data[at+1]!==0)throw Error('Ambient or floor channel was overwritten')
   const blocked=trace(port,x,0,z,-43,58,-82,.4)<.4
   count++
   if(blocked&&val>=128)exposed++
   if(!blocked&&val<128)covered++
   if(!blocked&&val<=10)clear++
  }
 }
 assert(count>490000)
 assert(exposed+covered<count*.002)
 assert(clear<18)
 return {n,count,exposed,covered,clear}
}
console.log(sweep(1024),sweep(2048))
console.log('Ground cameras, suspended spans, shadow union, stacked containers, drums and the two tank elevations passed.')
