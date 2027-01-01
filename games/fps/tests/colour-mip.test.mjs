import assert from 'node:assert/strict'
import {de00,lab,srgb} from '../tools/colour-difference.mjs'
import {inspect} from '../tools/mip-study.mjs'
import {resize,balanceCloth,uniformDistance,uniformPixels} from '../tools/colour-mip.mjs'

// Analytic sources test the filter separately from the original-image
// comparison. Read RGBA, emit raw BGRA for ffmpeg. A linear midpoint encodes
// to 188. Solid colour must keep its tint at the edges.
const black=[0,0,0,255],white=[255,255,255,255],half=[188,188,188,255]
const pair=Uint8Array.from([...black,...white])
for(const lobes of [2,3]){
 for(const [w,h] of [[1,2],[2,1]])assert.deepEqual([...resize(pair,w,h,1,1,lobes)],half)
 const tile=Array.from({length:35},()=>[37,101,235,255]).flat()
 const flat=resize(tile,7,5,4,3,lobes)
 for(let i=0;i<flat.length;i+=4)assert.deepEqual([...flat.subarray(i,i+4)],[235,101,37,255])
 // A centred highlight must have mirror symmetry under fractional scaling.
 const sweep=Array.from({length:17},(_,i)=>i===8?white:black).flat()
 const out=resize(sweep,17,1,7,1,lobes)
 assert(out[12]>out[8]&&out[12]>out[16])
 for(let i=0;i<3;i++)assert.equal(out[i*4],out[(6-i)*4])
}
assert.throws(()=>resize([1,2,3,127],1,1,1,1),/Transparent texel/)

// Cloth repeats on a continuous UV sheet. The central image of a
// three-by-three repeat is an independent reference for both seams and corners.
for(const [w,h,width,height] of [[13,11,5,4],[12,15,4,5]])for(const lobes of [2,3]){
 const pixels=(nx,ny)=>Uint8Array.from({length:nx*ny*4},(_,i)=>{
  const x=(i>>2)%nx%w,y=Math.floor(i/(nx*4))%h
  return i%4===3?255:(x*17+y*35+((i%4)*x*y*13))&255
 })
 const src=pixels(w,h)
 const tiled=resize(src,w,h,width,height,lobes,true)
 const limited=resize(src,w,h,width,height,lobes)
 const wide=resize(pixels(3*w,3*h),3*w,3*h,3*width,3*height,lobes)
 assert.notDeepEqual(tiled,limited)
 for(let y=0;y<height;y++){
  const start=4*((y+height)*3*width+width)
  assert.deepEqual(tiled.subarray(y*width*4,(y+1)*width*4),wide.subarray(start,start+4*width))
 }
}

// Only the first and last columns can exchange light. Check a
// black-to-white step, a reversed seam, a constant and a narrow tile.
{
 const row=[12,179,66,255,21,80,228,255]
 const source=Buffer.from([...black,...row,...white,...white,...row,...black,...row,...row])
 const balanced=balanceCloth(Buffer.from(source),4)
 for(let y=0;y<3;y++){
  const i=y*16
  assert(balanced.subarray(i+4,i+12).equals(source.subarray(i+4,i+12)))
  assert.equal(balanced[i+3],255);assert.equal(balanced[i+15],255)
  for(let k=0;k<3;k++){
   const sum=p=>srgb[p[i+k]]+srgb[p[i+k+12]]
   assert(Math.abs(sum(balanced)-sum(source))<.009)
  }
 }
 assert.deepEqual([...balanced.subarray(0,4)],[165,165,165,255])
 assert.deepEqual([...balanced.subarray(12,16)],[207,207,207,255])
 assert.equal(balanced[0],balanced[28])
 assert.equal(balanced[12],balanced[16])
 const tile=Buffer.from(row)
 for(const w of [0,-1,1.5,3])assert.throws(()=>balanceCloth(tile,w),/cloth width/)
 assert(balanceCloth(Buffer.from(tile),1).equals(tile))
}

const norm=(a,b,precision=5e-5)=>assert(Math.abs(a-b)<precision,[a,b].join(' vs '))
for(const [i,x] of lab(1,1,1).entries())norm(x,i?0:100)
for(const x of lab(0,0,0))norm(x,0)
// Published CIEDE2000 implementation check pairs, Sharma, Wu & Dalal.
for(const [first,second,dist] of [
 [[50,2.6772,-79.7751],[50,0,-82.7485],2.0425],
 [[50,3.1571,-77.2803],[50,0,-82.7485],2.8615],
 [[50,2.8361,-74.0200],[50,0,-82.7485],3.4412],
 [[50,0,0],[50,-1,2],2.3669],
 [[60.2574,-34.0099,36.2677],[60.4626,-34.1751,39.4387],1.2644]
]){
 norm(de00(first,second),dist)
 norm(de00(second,first),dist)
 norm(de00(second,second),0)
}

// Map UVs from the bottom of an odd-height sheet. The protected region
// includes two rings around the union of every part on every rig.
{
 const w=23,h=15
 const patch=(x,y,X,Y)=>({material:'uniform',g:{
  attributes:{uv:{array:[[x,y],[X,y],[x,Y]].flatMap(([i,j])=>[(i+.5)/w,1-(j+.5)/h])}},
  index:{array:[0,1,2]}
 }})
 const models={far:[patch(3,1,6,3)],near:[{material:'other'},patch(14,10,18,13)]}
 const d=uniformDistance(models,w,h)
 const input=Buffer.alloc(4*w*h,255)
 for(let i=0;i<w*h;i++)input.set(i%2?[20,105,77]:[232,105,124],4*i)
 const out=uniformPixels(input,w,h,models)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x
  const distance=Math.min(Math.max(0,3-x,x-6,1-y,y-3),Math.max(0,14-x,x-18,10-y,y-13))
  assert.equal(d[i],distance)
  assert.equal(out[i*4+3],255)
  assert.equal(out[i*4+1],105)
  if(distance<=2)for(let k=0;k<3;k++)assert.equal(out[4*i+k],input[4*i+2-k])
  if(distance>5)assert(out[4*i+2]>20&&out[4*i+2]<232)
 }
 assert.throws(()=>uniformDistance({},w,h),/Missing uniform/)
 assert.throws(()=>uniformDistance({a:[patch(3,0,w,7)]},w,h),/outside sheet/)
 assert.throws(()=>uniformPixels(input.subarray(1),w,h,models),/Invalid uniform/)
}

const data=await inspect()
assert.equal(data.length,34)
let total=0,peak=0,tail=0
for(const {name,colour,energy,alignment,level,seams} of data){
 if(name==='ripstop'){
  assert(energy>.87&&alignment>.87,level+' cloth structure')
  assert.equal(seams.length,2)
  for(const {ratio,loss} of seams){
   assert(Math.abs(ratio-1)<.22,level+' seam contrast '+ratio)
   assert(loss<4.15,level+' seam error '+loss)
  }
  for(const {median,p95} of colour){
   assert(median<1.3&&p95<3.3,level+' cloth colour')
  }
 }else assert.equal(seams,undefined)
 if(name==='operator'){
  assert(energy>.70&&alignment>.75,level+' uniform detail')
  for(const {median,p95} of colour)assert(median<.6&&p95<1.4,level+' uniform colour')
 }
 assert(energy>.28&&energy<1.1,name+' contrast '+energy)
 assert(alignment>.28,name+' spatial alignment '+alignment)
 for(const {count,median,p95} of colour){
  total+=count
  peak=Math.max(peak,median)
  tail=Math.max(tail,p95)
  assert(median<=(level==='opening'?2.15:1.75),name+' '+level+' '+median)
  assert(p95<=(level==='opening'?6.8:4.7),name+' '+level+' '+p95)
 }
}
assert.equal(total,34*(24*24+64*64))
console.log({total,peak,tail})
if(process.argv.includes('--detail'))console.log(JSON.stringify(data))
