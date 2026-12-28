import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PNG } from 'playwright-core/lib/utilsBundle'

const { width, height, data } = PNG.sync.read(readFileSync(new URL('../src/loomSurface.png',import.meta.url)))
assert.deepEqual([width,height],[2048,2048])
const summary=[]
for (const channel of [0,1,2]) {
  let sum=0, sq=0, min=255, max=0
  for (let i=channel; i<data.length; i+=4) {
    const sample=data[i]
    sum+=sample
    sq+=sample*sample
    min=Math.min(min,sample)
    max=Math.max(max,sample)
  }
  const n=width*height, mean=sum/n, sd=Math.sqrt(sq/n-mean*mean)
  assert(Math.abs(mean-128)<.35)
  assert((channel===0 ? sd>33 && sd<35 : sd>25 && sd<31))
  assert(min>0 && max<255)
  summary.push({mean,sd})
}
// Recover the derivatives of the actual height field from the first
// channel in millimetres. Include both wrapped edges, not just the centre.
const stride=width*4
let maxError=0, seam=0
for(let y=0;y<height;y++) for(let x=0;x<width;x++){
  const i=(y*width+x)*4, first=x===0 || y===0, last=x===width-1 || y===height-1
  const dx=data[x===0?i+stride-4:i-4]-data[x===width-1?i-stride+4:i+4]
  const dy=data[y===0?i+data.length-stride:i-stride]-data[y===height-1?i-data.length+stride:i+stride]
  const u=.89*width*dx/(768*640), v=.89*height*dy/(768*576)
  const norm=Math.sqrt(1+u*u+v*v)
  const error=Math.max(Math.abs(data[i+1]-128-198*u/norm),Math.abs(data[i+2]-128-198*v/norm))
  maxError=Math.max(maxError,error)
  if(first||last) seam=Math.max(seam,error)
  assert.equal(data[i+3],255)
}
assert(maxError<2, 'normal differs from the 640 x 576 mm height field')
assert(seam<2)
console.log('PASS twill density, physical slope, sampler orientation and wrapped edges',width*height,summary,{maxError,seam})
