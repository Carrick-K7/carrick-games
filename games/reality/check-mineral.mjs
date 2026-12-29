// Test the actual WebAssembly upload layout and rasterizer. Both
// diagonals, wrapped coordinates, subpixel filtering and wet coverage.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const bytes=readFileSync(new URL('dist/render.wasm',import.meta.url))
const {instance}=await WebAssembly.instantiate(bytes,{env:{abort(){throw Error('renderer')}}})
const {begin,draw,memory}=instance.exports
const lens=4096,verts=8192,mat=12288,frame=65536,first=131072
const extent=64,edge=16
const camera=new Float32Array(memory.buffer,lens,20)
camera.set([0,0,0,1,0,1,0,32,1,1,1,0,0,0,0,0,0,0,0,0])
const mesh=new Float32Array(memory.buffer,verts,48)
const reg=new Uint32Array(memory.buffer,mat,10)
const px=new Uint8Array(memory.buffer,frame,4*extent**2)
const tap=(x=32,y=32)=>Array.from(px.slice(4*(x+extent*y),4*(x+extent*y+1)))
function bake(fill){
 reg.set([edge,edge,5,16])
 let address=first
 for(let level=0;level<5;level++){
  const size=edge>>level
  reg[4+level]=address
  const data=new Uint8Array(memory.buffer,address,size*size*4)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++)data.set(fill(x,y,level),4*(x+y*size))
  address+=data.length
 }
}
function run({a=.5,b=.5,u=0,v=0,flip=false,wet=false,raw=false}={}){
 reg[3]=raw?0:wet?48:16
 const point=(x,y)=>[x, y, -1, (a+(32*x-.5)*u)/edge,(b-(32*y+.5)*v)/edge,1,1,1]
 const p=point(-1,1),q=point(-1,-1),r=point(1,-1),s=point(1,1)
 mesh.set((flip?[p,q,s,q,r,s]:[p,q,r,p,r,s]).flat())
 begin(extent,extent,0,lens)
 draw(verts,6,mat,0,0,0,1,0,1,0,1,0)
 return tap()
}
// Linear ramps sampled at the actual centre of every mip texel.
bake((x,y,m)=>[(2*x+1)*(4<<m)-4,(2*y+1)*(6<<m)-6,37,255])
assert.deepEqual(run(),[0,0,37,255])
assert.deepEqual(run({a:.75,b:1.25}),[2,9,37,255])
assert.deepEqual(run({a:0,b:0}),[60,90,37,255])
assert.deepEqual(run({a:-16,b:32}),[60,90,37,255])
assert.deepEqual(run({a:-.5,b:-.5}),[120,180,37,255])
assert.deepEqual(run({a:.75,b:1.25,raw:true}),[0,12,37,255])
assert.deepEqual(run({a:4.5,b:8.5,u:4,v:.5}),[32,96,37,255])
bake((x,y,m)=>[40*m,255-32*m,255,255])
for(const [d,color] of [[.25,0],[1,0],[1.5,20],[2,40],[3,60],[4,80],[32,160]]){
 const opt={a:0,b:0,u:d,v:d}
 const sample=run(opt)
 assert.deepEqual(sample,[color,255-color*.8,255,255])
 const row=px.slice()
 assert.deepEqual(run({...opt,flip:true}),sample)
 assert.deepEqual(px,row)
}
bake((x,y,m)=>[32,32,32,148])
const film0=run({wet:true}),edge0=tap(2,2)
bake((x,y,m)=>[32,32,32,255])
const film1=run({wet:true}),edge1=tap(2,2)
assert(film0[0]>32&&film1[2]>film1[1]&&film1[1]>film1[0])
assert(film1[0]>film0[0]&&edge1[0]<film1[0]&&edge1[0]>=edge0[0])
assert.deepEqual(run(),[32,32,32,255])
console.log('WASM mineral sampling, mip transitions, wrapped edges, wet film',film0,film1,edge1)
