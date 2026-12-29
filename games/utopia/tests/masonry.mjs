import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PNG} from 'playwright-core/lib/utilsBundle'

const {width:w,height:h,data}=PNG.sync.read(readFileSync(new URL('../src/brick.png',import.meta.url)))
assert.deepEqual([w,h],[2048,1024])
const pitch=2400/w
assert.equal(1200/h,pitch)
const field=Array.from({length:256},(_,code)=>{
  const x=code/255
  const t=Math.min(1,Math.max(0,(x-.205)/.293)),face=t*t*(3-2*t)
  return {height:2.82*face+.84*x,rough:.83*(1-face)+(.682-.309*(x-.675))*face}
})
const red=(x,y)=>data[4*((x+w)%w+w*((y+h)%h))]
const depth=(x,y)=>field[red(x,y)].height
let peak=0,lowest=1,highest=0,pale=0,face=0
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=4*(x+y*w)
  assert(data[i+3]===255)
  const du=(depth(x-1,y)-depth(x+1,y))/(pitch*2)
  const dv=(depth(x,y-1)-depth(x,y+1))/(pitch*2)
  const a=148/Math.hypot(du,dv,1)
  peak=Math.max(peak,Math.abs(data[i+1]-128-du*a),Math.abs(data[i+2]-128-dv*a))
  const rough=field[data[i]].rough
  lowest=Math.min(lowest,rough);highest=Math.max(highest,rough)
  if(data[i]<53)pale++
  if(data[i]>130)face++
  if(!x)assert.equal(red(-1,y),red(x,y))
  if(!y)assert.equal(red(x,-1),red(x,y))
}
assert(peak<.5001 && lowest>.61 && highest<=.831)
assert(pale>w*h*.102 && face>w*h*.727)
let bonds=0
for(let row=0;row<16;row++)for(let col=0;col<10;col++){
  const x=Math.round((col+.5*(row%2))*w/10),y=(row+.5)*h/16
  assert(red(x,y)<59)
  assert(red(x+94,y)>119)
  assert(red(x+94,y-h/32)<59)
  assert(depth(x+94,y)-depth(x,y)>2.82)
  bonds++
}
console.log('PASS brick courses, half-lap, relief, edge pixels, normals and roughness',
  {bonds,pixels:w*h,peak,lowest,highest,pale,face})
