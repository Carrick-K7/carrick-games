// Preserve the exported vein pattern at full spatial resolution. All colour,
// lighting and contact variation are evaluated separately on the game side.
import {createCanvas,loadImage} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
const [source,destination]=process.argv.slice(2)
const bytes=readFileSync(source)
const image=await loadImage(bytes),w=512
assert.deepEqual([image.width,image.height],[w,w])
const ctx=createCanvas(w,w).getContext('2d')
ctx.drawImage(image,0,0)
const pixels=ctx.getImageData(0,0,w,w).data,grain=Buffer.alloc(w*w)
let mean=0,second=0,low=255,high=0
const levels=new Set()
for(let i=0;i<grain.length;i++){
 const k=4*i,y=grain[i]=pixels[k]
 assert(y===pixels[k+1]&&y===pixels[k+2]&&pixels[k+3]===255)
 mean+=y/grain.length;second+=y*y/grain.length
 low=Math.min(low,y);high=Math.max(high,y);levels.add(y)
}
const deviation=Math.sqrt(second-mean*mean)
const sha=createHash('sha256').update(bytes).digest('hex')
console.log({sha,low,high,mean,deviation,levels:levels.size})
assert(levels.size>=80&&deviation>8&&deviation<65&&low>0&&high<255)
const chunks=grain.toString('base64').match(/.{1,116}/g)
writeFileSync(destination,'// qa/facade/travertine.ptex · albedo SHA-256 '+sha+'\nexport const vein=\n'+
 chunks.map(part=>" '"+part+"'").join('+\n')+'\n',{flag:'wx'})
