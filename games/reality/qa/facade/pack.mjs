// node qa/facade/pack.mjs input-albedo.png output.js
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
const [, ,input,output,kind='glass']=process.argv
const names={glass:'reflection',slab:'concreteGrain',brushed:'hairline',rubber:'vulcanised'}
assert(Object.hasOwn(names,kind))
const bytes=readFileSync(input)
const pixels=await loadImage(bytes)
assert.deepEqual([pixels.width,pixels.height],[512,512])
const g=createCanvas(512,512).getContext('2d')
g.drawImage(pixels,0,0)
const data=g.getImageData(0,0,512,512).data
// Keep twice as many columns across the thin vertical brushing.
const width=(kind==='brushed'||kind==='rubber')?256:128,step=512/width
const luma=Buffer.alloc(width*128/2)
for(let i=0;i<width*128;i++){
 let sum=0
 for(let v=0;v<4;v++)for(let u=0;u<step;u++){
  const p=4*((i%width)*step+u+512*(Math.floor(i/width)*4+v))
  assert(data[p]===data[p+1]&&data[p]===data[p+2]&&data[p+3]===255)
  sum+=data[p]
 }
 luma[i>>1]|=Math.round(sum/(4*step*17))<<((i&1)*4)
}
const digest=createHash('sha256').update(bytes).digest('hex')
const src=luma.toString('base64').match(/.{1,120}/g).map(line=>" '"+line+"'").join("+\n")
const name=names[kind]
writeFileSync(output,'// qa/facade/'+kind+'.ptex, albedo PNG SHA-256 '+digest+'\nexport const '+name+'=\n'+src+'\n')
console.log(digest,luma.length)
