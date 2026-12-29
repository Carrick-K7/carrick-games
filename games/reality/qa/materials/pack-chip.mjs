// node qa/materials/pack-chip.mjs chip_albedo.png sg-chip.js
// R is a 512-square microtexture. G/B occupy one lane by eight metres.
// Average G and B only across the lane, where samples are twice as dense.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {createCanvas,loadImage} from '@napi-rs/canvas'
const [input,output]=process.argv.slice(2)
assert(input&&output)
const png=readFileSync(input)
const layer=await loadImage(png)
assert.deepEqual([layer.width,layer.height],[512,512])
const g=createCanvas(512,512).getContext('2d')
g.drawImage(layer,0,0)
const pixels=g.getImageData(0,0,512,512).data
const size=512*512,field=Buffer.alloc(size+size/2)
for(let ch=0;ch<3;ch++){
 let sum=0,sum2=0
 for(let i=0;i<size;i++){
  const a=pixels[i*4+ch]
  assert.equal(pixels[i*4+3],255)
  sum+=a;sum2+=a*a
  if(!ch)field[i]=a
  else if(!(i&1)){
   const b=pixels[i*4+ch+4]
   field[size+(i>>1)]|=Math.round((a+b)/34)<<(ch-1)*4
  }
 }
 const mean=sum/size,sd=Math.sqrt(sum2/size-mean*mean)
 assert(Math.abs(mean-[121,149,99][ch])<4&&Math.abs(sd-[56,40,51][ch])<4)
 console.log({ch,mean,sd})
}
const digest=createHash('sha256').update(png).digest('hex')
const chunks=field.toString('base64').match(/.{1,256}/g).map(s=>" '"+s+"'").join("+\n")
writeFileSync(output,'// Material Maker 1.8. See qa/materials/chip.ptex and pack-chip.mjs.\n'+
 '// R, GB4 from albedo PNG SHA-256 '+digest+'\nexport const aggregate=\n'+chunks+'\n',{flag:'wx'})
console.log(digest,field.length)
