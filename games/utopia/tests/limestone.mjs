import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PNG } from 'playwright-core/lib/utilsBundle'
import { labels } from '../src/kit.ts'
import { grid } from '../src/signAtlas.ts'
import { hotelNames, towerNames } from '../src/shops.ts'

const {width,height,data}=PNG.sync.read(readFileSync(new URL('../src/limestone.png',import.meta.url)))
assert.deepEqual([width,height],[2048,1024])
const step=3200/width
assert.equal(step,1600/height)
const offset=Array.from({length:256},(_,c)=>{
  const s=(c-128)/255
  return .89*s-.64*Math.max(-s-.091,0)
})
let sum=0,sq=0,peak=0,wrap=0,smooth=1,matte=0,deep=0,crest=0
for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const address=(u,v)=>offset[data[4*((v&(height-1))*width+(u&(width-1)))]]
  const i=(width*y+x)*4,code=data[i]
  sum+=code;sq+=code*code
  assert.equal(data[i+3],255)
  const s=(code-128)/255
  const rough=Math.min(.86,Math.max(.28,.431-.58*s+.74*Math.max(-s-.091,0)))
  smooth=Math.min(smooth,rough)
  matte=Math.max(matte,rough)
  deep=Math.min(deep,offset[code])
  crest=Math.max(crest,offset[code])
  const u=(address(x-1,y)-address(x+1,y))/(2*step)
  const v=(address(x,y-1)-address(x,y+1))/(2*step)
  const scale=640/Math.sqrt(1+u*u+v*v)
  const error=Math.max(Math.abs(data[i+1]-128-scale*u),Math.abs(data[i+2]-128-scale*v))
  peak=Math.max(peak,error)
  if(!x||!y||x===width-1||y===height-1)wrap=Math.max(wrap,error)
}
const samples=width*height
const mean=sum/samples,sd=Math.sqrt(sq/samples-mean*mean)
assert(peak<.501 && Math.abs(mean-128)<.1 && sd>17.9 && sd<18.1)
assert(crest>.262 && deep<-.68 && deep>-.7)
assert(matte===.86 && smooth===.28)
console.log('PASS mineral density, normal orientation, seam, height in mm and roughness',samples,{mean,sd,peak,wrap,deep,crest,smooth,matte})

assert.deepEqual(labels.slice(106,112),towerNames)
assert.deepEqual(labels.slice(112,115),hotelNames)
for(const count of [1,labels.length,128,129,256]){
  const {width,height,columns}=grid(count)
  assert(width<=4096&&height<=4096)
  const cells=new Set()
  for(let i=0;i<count;i++){
    const u=(i%columns+.5)/columns, v=1-(Math.floor(i/columns)+.5)/32
    const x=width*u,y=height*(1-v)
    assert(x>=256&&x<=width-256&&y>=64&&y<=height-64)
    assert.equal(x%512,256)
    assert.equal(y%128,64)
    cells.add(x+width*y)
  }
  assert.equal(cells.size,count)
}
assert.throws(()=>grid(257),RangeError)
console.log('PASS stable sign identifiers, per-cell gutters and maximum grid',labels.length,grid(labels.length))
