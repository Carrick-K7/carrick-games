import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PNG} from 'playwright-core/lib/utilsBundle'

const {width:w,height:h,data}=PNG.sync.read(readFileSync(new URL('../src/sward.png',import.meta.url)))
assert.deepEqual([w,h],[2048,1024])
const sample=(x,y)=>data[4*((x+w)%w+w*((y+h)%h))]/255
const pitch=2400/w
let err=0,mean=0,second=0,thatch=0,peaks=0,seams=0,lean=0
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=4*(y*w+x),c=sample(x,y)
  const a=2.43*(sample(x-1,y)-sample(x+1,y))/(2*pitch)
  const b=2.43*(sample(x,y-1)-sample(x,y+1))/(2*pitch)
  const n=140/Math.hypot(a,b,1)
  const u=data[i+1]-128,v=data[i+2]-128
  err=Math.max(err,Math.abs(u-a*n),Math.abs(v-b*n))
  assert(u*u+v*v<140*140&&data[i+3]===255)
  if(x===0){assert.equal(c,sample(w-1,y));seams++}
  if(y===0){assert.equal(c,sample(x,h-1));seams++}
  mean+=c
  second+=c*c
  if(c<.148)thatch++
  if(c>.639)peaks++
  lean+=Math.hypot(u,v)/140
}
const pixels=w*h
mean/=pixels
const dev=Math.sqrt(second/pixels-mean**2)
assert(mean>.235&&mean<.317&&dev>.17&&dev<.245)
assert(thatch>pixels*.2&&peaks>pixels*.069)
assert(err<1.29,err)
assert(lean/pixels>.082)
console.log('PASS turf fibre height, tangent axes, texture seams and slope', {pixels,seams,mean,dev,err,thatch,peaks,lean:lean/pixels})
