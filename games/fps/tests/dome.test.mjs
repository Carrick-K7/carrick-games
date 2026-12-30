import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {skyBelt,paintProbe,highAir} from '../dist/daylight.js?v=2.22.40'

const prior=globalThis.document
let poles=0,ring=0,error=0
try{
 globalThis.document={createElement:()=>createCanvas(1,1)}
 for(const [width,h] of [[2172,724],[512,171],[32,32]]){
  // Alternating luminous and black bars expose the clamped-texel artifact.
  const input=createCanvas(width,h),c=input.getContext('2d')
  for(let x=0;x<width;x+=8){
   c.fillStyle=x%16?'#000':'#fff'
   c.fillRect(x,0,8,h)
  }
  const belt=skyBelt(input),q=belt.getContext('2d')
  const at=(ctx,x,y)=>Array.from(ctx.getImageData(x,y,1,1).data)
  for(let x=0;x<belt.width;x+=3){
   assert.deepEqual(at(q,x,0),[...highAir(0),255])
   poles++
  }
  const mid=q.getImageData(0,Math.floor(h*.31),belt.width,1).data
  assert(mid.some((v,i)=>i%4===0&&v===0)&&mid.some((v,i)=>i%4===0&&v===255))
  const probe=createCanvas(1024,512).getContext('2d')
  paintProbe(probe,belt)
  const top=256-512*.933/2.74
  for(let y=0;y<Math.floor(top);y++){
   const expected=highAir(1-(y+.5)/top)
   for(let x=0;x<1024;x+=17){
    const px=at(probe,x,y)
    assert.equal(px[3],255)
    for(let i=0;i<3;i++)error=Math.max(error,Math.abs(px[i]-expected[i]))
    ring++
   }
  }
 }
}finally{
 if(prior===undefined)delete globalThis.document
 else globalThis.document=prior
}
assert.deepEqual(highAir(0),[51,83,114])
assert.deepEqual(highAir(1),[35,66,99])
assert(error<=2,error)
console.log(poles,'azimuths at cap,',ring,'probe samples, maximum channel error',error)
