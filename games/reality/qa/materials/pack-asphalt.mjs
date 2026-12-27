// Usage from games/reality: node qa/materials/pack-asphalt.mjs <Blender albedo PNG> <output.js>
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {createCanvas,loadImage} from '@napi-rs/canvas'

const [, ,input,output]=process.argv
assert(input&&output)
const source=readFileSync(input)
const image=await loadImage(source)
assert.equal(image.width,512)
assert.equal(image.height,512)
const ctx=createCanvas(512,512).getContext('2d')
ctx.drawImage(image,0,0)
const data=ctx.getImageData(0,0,512,512).data
// A lane repeats over 8 m of travel. Average each horizontal pair once,
// then store two 4-bit lightness samples per byte. The cool grey tint
// is constant, so no other channels or external image decoder are needed.
const samples=Buffer.alloc(256*512/2)
let clipped=0,total=0
for(let i=0;i<samples.length*2;i++){
 const j=i*8
 for(const k of [j,j+4]){
  assert.equal(data[k+3],255)
  assert(Math.abs(data[k+1]-data[k]-4)<=1&&Math.abs(data[k+2]-data[k]-8)<=1)
 }
 const tone=(data[j]+data[j+4])/2
 const q=Math.round((tone-52)/5)
 if(q<0||q>15)clipped++
 samples[i>>1]|=Math.max(0,Math.min(15,q))<<((i&1)*4)
 total+=tone
}
const mean=total/(256*512)
assert(mean>86&&mean<94&&clipped<600)
const digest=createHash('sha256').update(source).digest('hex')
const literal=samples.toString('base64').match(/.{1,128}/g).map(line=>" '"+line+"'").join("+\n")
writeFileSync(output,'// Material Maker 1.8. See qa/materials/asphalt.ptex and pack-asphalt.mjs.\n'+
 '// Albedo PNG SHA-256 '+digest+'\nexport const asphaltGrain=\n'+literal+'\n')
console.log({digest,mean,clipped,packedBytes:samples.length})
