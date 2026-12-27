// Confirm what WebGL actually sees at each draw, including deferred glass.
// Binding ARRAY_BUFFER for a tile upload doesn't change attribute pointers.
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'

const pose={},attrs=[],calls=[]
let buffer,tex,bindings=0,poses=0
function set(name,...values){
 if(['turn','spin','roll','obj'].includes(name))poses++
 pose[name]=values
}
const gl=new Proxy({
 getProgramParameter:()=>true,getShaderParameter:()=>true,
 getUniformLocation:(_,k)=>k,createBuffer:()=>({}),
 getError:()=>0,uniform2f:set,uniform3f:set,uniform4f:set,
 bindBuffer:(_,v)=>{buffer=v},
 vertexAttribPointer:i=>{attrs[i]=buffer;bindings++},
 bindTexture:(_,v)=>{tex=v},
 drawArrays:(_,first,count)=>calls.push({...pose,tex,src:[...attrs],first,count})
},{get:(o,k)=>o[k]??(()=>{})})
const sky=createCanvas(160,90)
globalThis.document={createElement:()=>createCanvas(1,1),getElementById:id=>id==='sky'?sky:{getContext:()=>gl}}
globalThis.location={search:''}
const {init,resize,bake,startFrame,draw,finish}=await import('./dist/render.js')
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
