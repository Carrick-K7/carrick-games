// Ground masks share a canvas with contact and sun occlusion. Painting
// another bay must never introduce a second dose at a shared edge.
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {loadingBays,stampBays} from '../dist/hardstand.js?v=2.22.62'
import {makePort} from '../dist/world.js?v=2.22.62'
import {halls} from '../dist/layout.js?v=2.22.62'
import {coast} from '../dist/harbour.js?v=2.22.62'
import {bayViews} from '../tools/review-views.mjs'
import {floorSample} from '../dist/raster.js?v=2.22.62'
import {roofs} from '../dist/roofs.js?v=2.22.62'

// The room mask is categorical, unlike the surrounding light. Exercise
// sub-texel alignment, the final row/column and all four coast corners.
const texels=new Uint32Array(1024*2048)
let seed=0xced001
for(let i=0;i<texels.length;i++){
 seed=(Math.imul(1664525,seed)+1013904223)>>>0
 texels[i]=(i^(i>>10))&1?seed&0xffff00ff:seed|0xff00
}
const ref=(u,v)=>{
 const x=u-.5,y=v-.5,left=Math.floor(x),top=Math.floor(y)
 const get=(i,j)=>texels[Math.min(1023,Math.max(0,i))+1024*Math.min(2047,Math.max(0,j))]
 const estimate=shift=>{
  const pair=row=>((get(left,row)>>>shift)&255)*(1-x+left)+((get(left+1,row)>>>shift)&255)*(x-left)
  return Math.round(pair(top)*(1-y+top)+pair(top+1)*(y-top))
 }
 return (estimate(0)|(get(Math.floor(u),Math.floor(v))&0xff00)|estimate(16)<<16|estimate(24)<<24)>>>0
}
for(const x of [-.5,0,.25,.5,.625,1,11.5,128.75,1023,1023.5,1024,1024.5]){
 for(const y of [-1,0,.5,.9375,1,14.5,1023.25,2047,2047.5,2048]){
  assert.equal(floorSample(texels,x,y),ref(x,y),[x,y].join(','))
 }
}
for(let i=0;i<16384;i++){
 const u=(i*8527%262144)/256,v=(i*13007%524288)/256
 assert.equal(floorSample(texels,u,v),ref(u,v),[u,v].join(','))
}
texels.fill(0xff888800)
texels[511+1024*512]=0xa30000ff
let last=0
for(let i=0;i<=128;i++){
 const p=floorSample(texels,510.5+i/128,512.5)
 assert((p&255)>=last&&(p&255)-last<=2)
 assert.equal((p&0xff00)===0,i>=64)
 last=p&255
}
assert.equal(last,255)

const boxes=makePort(),sources=boxes.filter(b=>b.type==='depot')
assert.equal(sources.length,28)
const pads=loadingBays(boxes,halls)
assert.equal(pads.length,72)
const cameras=bayViews()
assert.equal(cameras.length,pads.length)
for(const [i,{name,pose:[px,pz,tx,tz]}] of cameras.entries()){
 const {x,z,w,d,nx,nz}=pads[i]
 assert.equal(name,'apron-'+i)
 assert(Math.abs(tx-x)<w*.5&&Math.abs(tz-z)<d*.5,name+' outside slab')
 assert((px-x)*nx+(pz-z)*nz>=1,name+' faces out')
}
const W=coast.groundX,D=coast.groundZ
for(const {x,z,w,d} of pads){
 assert(Number.isFinite(x+z+w+d)&&w>=3&&d>=3)
 assert(Math.abs(x)+w*.5<W&&Math.abs(z)+d*.5<D)
}
assert.deepEqual(loadingBays([{...sources[0],y:3},{...sources[1],dead:true}],[]),[])
for(const w of [1024,2048]){
 const h=w*2,canvas=createCanvas(w,h),ctx=canvas.getContext('2d')
 ctx.fillStyle='#654fcc'
 ctx.fillRect(0,0,w,h)
 ctx.scale(w/(2*W),h/(2*D))
 ctx.translate(W,D)
 stampBays(ctx,boxes,halls)
 assert.equal(ctx.globalCompositeOperation,'source-over')
 const {data}=ctx.getImageData(0,0,w,h)
 let n=0,error=0,excess=0,lost=0,extra=0
 for(let j=0;j<h;j++){
  // Keep only rectangles that could cover a centre on this scanline.
  const z=(j+.5)*2*D/h-D
  const line=pads.filter(p=>Math.abs(z-p.z)<p.d/2+.26)
  for(let i=0;i<w;i++){
   const off=(i+j*w)*4,alpha=data[off+3]
   if(alpha<162)excess++
   error=Math.max(error,Math.abs(101-data[off]),Math.abs(79-data[off+1]),Math.abs(204-data[off+2]))
   if(alpha<210)n++
   if(!line.length){
    if(alpha!==255)extra++
    continue
   }
   const x=(i+.5)*2*W/w-W
   let edge=-Infinity
   for(const p of line)edge=Math.max(edge,Math.min(p.w/2-Math.abs(x-p.x),p.d/2-Math.abs(z-p.z)))
   if(edge>.24&&alpha>165)lost++
   if(edge<-.24&&alpha!==255)extra++
  }
 }
 assert(error<=1,'RGB drift '+error)
 assert.equal(lost+extra+excess,0,[w,lost,extra,excess].join('/'))
 const value=(x,z)=>data[4*(Math.floor((x+W)*w/(2*W))+Math.floor((z+D)*h/(2*D))*w)+3]
 for(const {x,z,d} of sources)for(const s of [-1,1]){
  assert(value(x,z+s*(d/2+1))<165)
 }
 for(const {x,z,w,d} of halls)for(const s of [-1,1]){
  assert(value(x,z+s*(d/2+1))<165)
  assert(value(x+s*(w/2+1),z)<165)
  assert.equal(value(x,z),255)
 }
 for(const {x,z,s} of roofs.map(r=>r.ladder))assert(value(x,z+s*1.2)<165)
 assert.equal(value(0,0),255)
 console.log(w,h,'covered',n,'pixels, RGB drift',error)
}
