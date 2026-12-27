// node qa/facade/pack.mjs input-albedo.png output.js
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
const [, ,input,output,kind='glass']=process.argv
assert(kind==='glass'||kind==='slab')
const bytes=readFileSync(input)
const pixels=await loadImage(bytes)
assert.deepEqual([pixels.width,pixels.height],[512,512])
const g=createCanvas(512,512).getContext('2d')
g.drawImage(pixels,0,0)
const data=g.getImageData(0,0,512,512).data
const luma=Buffer.alloc(128*128/2)
for(let i=0;i<128*128;i++){
 let sum=0
 for(let v=0;v<4;v++)for(let u=0;u<4;u++){
  const p=4*((i%128)*4+u+512*((i>>7)*4+v))
  assert(data[p]===data[p+1]&&data[p]===data[p+2]&&data[p+3]===255)
  sum+=data[p]
 }
 luma[i>>1]|=Math.round(sum/(16*17))<<((i&1)*4)
}
const digest=createHash('sha256').update(bytes).digest('hex')
const src=luma.toString('base64').match(/.{1,120}/g).map(line=>" '"+line+"'").join("+\n")
const name=kind==='glass'?'reflection':'concreteGrain'
writeFileSync(output,'// qa/facade/'+kind+'.ptex, albedo PNG SHA-256 '+digest+'\nexport const '+name+'=\n'+src+'\n')
console.log(digest,luma.length)
