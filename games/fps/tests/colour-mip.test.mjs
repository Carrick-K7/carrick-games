import assert from 'node:assert/strict'
import {de00,lab} from '../tools/colour-difference.mjs'
import {inspect} from '../tools/mip-study.mjs'
import {resize} from '../tools/colour-mip.mjs'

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

const data=await inspect()
assert.equal(data.length,34)
let total=0,peak=0,tail=0
for(const {name,colour,energy,alignment,level} of data){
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
