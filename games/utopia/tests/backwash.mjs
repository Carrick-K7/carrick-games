import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PNG } from 'playwright-core/lib/utilsBundle'

const {width:w,height:h,data}=PNG.sync.read(readFileSync(new URL('../src/backwash.png',import.meta.url)))
assert.deepEqual([w,h],[2048,1024])
const cell=(x,z)=>data[4*((x+w)%w+w*((z+h)%h))]/255
const pitch=1440/w
let mean=0,m2=0,low=0,high=0,seams=0,peak=0,lean=0
for(let z=0;z<h;z++)for(let x=0;x<w;x++){
  const i=(z*w+x)*4,c=cell(x,z)
  const dx=1.2*(cell(x-1,z)-cell(x+1,z))/(2*pitch)
  const dz=1.2*(cell(x,z-1)-cell(x,z+1))/(2*pitch)
  const scale=140/Math.hypot(dx,dz,1)
  const a=data[i+1]-128,b=data[i+2]-128
  peak=Math.max(peak,Math.abs(a-scale*dx),Math.abs(b-scale*dz))
  assert(a*a+b*b<140*140&&data[i+3]===255)
  if(!x){assert.equal(cell(w-1,z),c);seams++}
  if(!z){assert.equal(cell(x,h-1),c);seams++}
  const wet=.391-.162*c,dry=.932-.173*c
  assert(wet>.228&&wet<dry&&dry<.933)
  if(c<.169)low++
  if(c>.831)high++
  mean+=c;m2+=c*c;lean+=Math.hypot(a,b)/140
}
const count=w*h
mean/=count;lean/=count
const dev=Math.sqrt(m2/count-mean**2)
assert(peak<.5001&&mean>.3&&mean<.7)
assert(dev>.107&&dev<.265&&lean>.051)
assert(low>count*.003&&high>count*.003)
console.log('PASS two-axis sand tiling, grain height, norm encoding and wet/dry roughness',{count,mean,dev,lean,peak,seams,low,high})
