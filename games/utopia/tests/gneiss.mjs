import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PNG} from 'playwright-core/lib/utilsBundle'

const {width:w,height:h,data}=PNG.sync.read(readFileSync(new URL('../src/gneiss.png',import.meta.url)))
assert.deepEqual([w,h],[2048,1024])
const sample=(x,y)=>data[4*((x+w)%w+w*((y+h)%h))]/255
const pitch=2800/w
let err=0,mean=0,second=0,mica=0,quartz=0,seams=0,lean=0
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=4*(y*w+x),c=sample(x,y)
  const a=2.71*(sample(x-1,y)-sample(x+1,y))/(2*pitch)
  const b=2.71*(sample(x,y-1)-sample(x,y+1))/(2*pitch)
  const n=127/Math.hypot(a,b,1)
  const u=data[i+1]-128,v=data[i+2]-128
  err=Math.max(err,Math.abs(u-a*n),Math.abs(v-b*n))
  assert(u*u+v*v<127*127&&data[i+3]===255)
  if(x===0){assert.equal(c,sample(w-1,y));seams++}
  if(y===0){assert.equal(c,sample(x,h-1));seams++}
  mean+=c
  second+=c*c
  if(c<.217)mica++
  if(c>.679)quartz++
  lean+=Math.hypot(u,v)/127
}
const pixels=w*h
mean/=pixels
const dev=Math.sqrt(second/pixels-mean**2)
assert(mean>.39 && mean<.48 && dev>.12 && dev<.18)
assert(mica>pixels*.04 && quartz>pixels*.04)
assert(err<1.55,err)
assert(lean/pixels>.092)
console.log('PASS gneiss mineral contrast, joint height, seam and normal orientation',
  {pixels,seams,mean,dev,err,mica,quartz,lean:lean/pixels})
