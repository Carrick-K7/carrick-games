// Material Maker 1.8. Keep every radial vessel across the board,
// combine adjacent rows along the fibres in the 512 × 512 export.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {createCanvas,loadImage} from '@napi-rs/canvas'
const [source,out]=process.argv.slice(2)
const file=readFileSync(source)
const image=await loadImage(file)
const sha=createHash('sha256').update(file).digest('hex')
assert.deepEqual([image.width,image.height],[512,512])
const g=createCanvas(512,512).getContext('2d')
g.drawImage(image,0,0)
const p=g.getImageData(0,0,512,512).data
const luma=Buffer.alloc(512*256)
let avg=0,variance=0
for(let y=0;y<256;y++)for(let x=0;x<512;x++){
 const k=4*(1024*y+x)
 for(const t of [k,k+2048])assert(p[t]===p[t+1]&&p[t]===p[t+2]&&p[t+3]===255)
 const f=luma[y*512+x]=Math.round((p[k]+p[k+2048])*.5)
 avg+=f/luma.length;variance+=f*f/luma.length
}
const sd=Math.sqrt(variance-avg**2)
assert(avg>60&&avg<200&&sd>10&&sd<65)
console.log({sha,avg,sd})
const lines=luma.toString('base64').match(/.{1,120}/g)
writeFileSync(out,'// qa/facade/oak.ptex · albedo SHA-256 '+sha+'\nexport const grain=\n'+lines.map(l=>" '"+l+"'").join('+\n')+'\n')
