import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PNG } from 'playwright-core/lib/utilsBundle'
const {width:w,height:h,data}=PNG.sync.read(readFileSync(new URL('../src/asphalt.png',import.meta.url)))
assert.deepEqual([w,h],[2048,1024])
const pitch=3200/w
const r=(x,y)=>data[4*((x+w)%w+w*((y+h)%h))]
const height=Array.from({length:256},(_,v)=>.23+1.172*v/255-.28*(v/255)**2)
const z=(x,y)=>height[r(x,y)]
let peak=0,mean=0,meanSq=0,dx=0,dy=0,dark=0,stone=0,min=1,max=0
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=4*(y*w+x),v=r(x,y)/255
  const u=(z(x-1,y)-z(x+1,y))/(2*pitch)
  const t=(z(x,y-1)-z(x,y+1))/(2*pitch)
  const a=242/Math.hypot(u,t,1)
  peak=Math.max(peak,Math.abs(data[i+1]-128-u*a),Math.abs(data[i+2]-128-t*a))
  const dry=.808-.257*v
  max=Math.max(dry,max);min=Math.min(dry,min)
  dx+=Math.abs(u);dy+=Math.abs(t)
  mean+=v;meanSq+=v*v
  if(v<.36)dark++
  if(v>.65)stone++
  assert.equal(data[i+3],255)
  if(x===0)assert.equal(r(x-1,y),r(x,y))
  if(y===0)assert.equal(r(x,y-1),r(x,y))
}
mean/=w*h;meanSq/=w*h
const std=Math.sqrt(meanSq-mean*mean)
assert(peak<.50001)
assert(min>=.55 && max<.77)
assert(Math.abs(mean-.4663)<.007 && std>.16 && std<.21)
assert(dark>.31*w*h && stone>.17*w*h)
assert(Math.abs(dx/dy-1)<.09)
console.log('PASS dry aggregate fractions, isotropy, relief, encoded slopes and both periodic seams',
  {pixels:w*h,mean,std,min,max,peak,axes:dx/dy,dark,stone})
