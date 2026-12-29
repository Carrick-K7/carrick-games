// Confirm what WebGL actually sees at each draw, including deferred glass.
// Binding ARRAY_BUFFER for a tile upload doesn't change attribute pointers.
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'

const pose={},attrs=[],calls=[]
let buffer,tex,bindings=0,poses=0,textureChanges=0,flagChanges=0
function set(name,...values){
 if(['turn','spin','roll','obj'].includes(name))poses++
 if(name==='flags')flagChanges++
 pose[name]=values
}
const gl=new Proxy({
 getProgramParameter:()=>true,getShaderParameter:()=>true,
 getUniformLocation:(_,k)=>k,createBuffer:()=>({}),createTexture:()=>({}),
 getError:()=>0,uniform2f:set,uniform3f:set,uniform4f:set,
 bindBuffer:(_,v)=>{buffer=v},
 vertexAttribPointer:i=>{attrs[i]=buffer;bindings++},
 bindTexture:(_,v)=>{tex=v;textureChanges++},
 drawArrays:(_,first,count)=>calls.push({...pose,tex,src:[...attrs],first,count})
},{get:(o,k)=>o[k]??(()=>{})})
const sky=createCanvas(160,90)
globalThis.document={createElement:()=>createCanvas(1,1),getElementById:id=>id==='sky'?sky:{getContext:()=>gl}}
globalThis.location={search:''}
const {init,resize,bake,startFrame,draw,finish,refreshTexture,uploadMaterials,surface,materials}=await import('./dist/render.js')
await init()
resize(160,90)
const mesh=(handle,flags)=>({handle,parts:flags.map((f,i)=>({first:3*i,count:3,m:{flags:f,handle:'tex'+i}}))})
const bus=mesh('bus',[0,4,2]),rim=mesh('rim',[1])
const body=[1,2,3,.4,.2,.1],wheel=[4,5,6,.6,.2,.1],other=[4,5,6,.6,.8,-.5]
const check=(cam,part,i,[x,y,z,yaw,roll,spin])=>{
 const {cos,sin}=Math
 const t=calls.shift()
 assert.deepEqual(t.obj,[x,y,z])
 assert.deepEqual(t.turn,[cos(cam),sin(cam),cos(yaw),sin(yaw)])
 assert.deepEqual(t.roll,[cos(roll),sin(roll)])
 assert.deepEqual(t.spin,[cos(spin),sin(spin)])
 assert.deepEqual(t.src,Array(3).fill(part.handle))
 assert.equal(t.first,3*i);assert.equal(t.count,3);assert.equal(t.tex,'tex'+i)
 assert.equal(t.flags[2],part.parts[i].m.flags&4)
}
for(const cam of [Math.PI,0]){
 startFrame([0,1.5,0,cam,.12,0,1])
 draw(bus,...body)
 bake(new Map([[0,new Float32Array(24)]]))
 draw(bus,...body)
 draw(rim,...wheel)
 draw(rim,...other)
 finish()
 for(let j=0;j<2;j++)for(const i of [0,2])check(cam,bus,i,body)
 check(cam,rim,0,wheel);check(cam,rim,0,other)
 for(let j=0;j<2;j++)check(cam,bus,1,body)
 assert.equal(calls.length,0)
}
assert.equal(bindings,18)
assert.equal(poses,24)
console.log('Rear and main cameras, 16 draws,',bindings,'attribute bindings and',poses,'pose updates')

// A sign painted between two adjacent opaque draws can change the bound
// texture, as can creation of a new interior map while the player approaches.
startFrame([0,1.5,0,.1,.12,0,1])
textureChanges=flagChanges=0
for(let i=0;i<50;i++)draw(rim,...wheel)
assert.equal(textureChanges,1)
assert.equal(flagChanges,1)
const id=surface(4,4,()=>{})
uploadMaterials(id)
assert.equal(tex,materials[id].handle)
draw(rim,...wheel)
refreshTexture(id,createCanvas(4,4))
assert.equal(tex,materials[id].handle)
draw(rim,...wheel)
assert.equal(textureChanges,5)
assert.equal(flagChanges,1)
for(let i=0;i<52;i++)check(.1,rim,0,wheel)
const paint=mesh('paint',[1]),glaze=mesh('glaze',[12])
paint.parts[0].m.wetRoad=true
draw(paint,...body)
draw(glaze,...other)
draw(rim,...wheel)
finish()
assert.equal(calls[0].flags[3],-1)
assert.equal(calls[1].flags[3],0)
assert.equal(calls[2].flags[3],8)
check(.1,paint,0,body)
check(.1,rim,0,wheel)
check(.1,glaze,0,other)
assert.equal(calls.length,0)
assert.equal(flagChanges,4)
console.log('Texture uploads, sign updates, road and deferred glass flags verified')

// Independently lift screen rays into world space. Keep even a sphere
// which touches a corner with its centre outside, at every pass and grade.
const {sphereVisible,setAltitude}=await import('./dist/render.js')
let rays=0
for(const [x,y,z,yaw,pitch,fov,height] of [
 [1,2,3,0,0,1,0],[-13401,1.7,1420,2.05,.24,.68,48],
 [52,3,-14,-1.35,-.38,1.31,-12],[1,2,3,Math.PI,.05,.78,0]
]){
 setAltitude(()=>height)
 startFrame([x,y,z,yaw,pitch,0,fov])
 const {sin,cos,tan}=Math
 const side=[cos(yaw),0,sin(yaw)]
 const eye=[x,y+height,z]
 const front=[sin(yaw)*cos(pitch),-sin(pitch),-cos(yaw)*cos(pitch)]
 const up=[sin(yaw)*sin(pitch),cos(pitch),-cos(yaw)*sin(pitch)]
 function point(u,v,f){return eye.map((n,i)=>n+side[i]*u+up[i]*v+front[i]*f)}
 for(const f of [.2,16,92,380])for(const a of [-1,0,1])for(const b of [-1,0,1]){
  const h=tan(fov/2)*f,u=a*h*16/9,v=b*h
  assert(sphereVisible(...point(u,v,f),.0001))
  assert(sphereVisible(...point(u+4.1*a,v+4.1*b,f),6))
  if(a||b)assert(!sphereVisible(...point(u+26*a,v+26*b,f),6))
  rays++
 }
 assert(sphereVisible(...point(0,0,-2),6))
 assert(!sphereVisible(...point(0,0,-9),6))
}
console.log(rays,'frustum probes with front, rear and tilted cameras')
