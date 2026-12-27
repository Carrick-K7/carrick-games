// Pack Material Maker's linear ORM green channel. One nibble per sample,
// packed in the same order used by Three's unflipped DataTexture.
import {readFileSync,writeFileSync} from 'node:fs'
import {basename} from 'node:path'
import assert from 'node:assert/strict'
import {createCanvas,loadImage} from '@napi-rs/canvas'

const [file,action]=process.argv.slice(2)
assert(file&&[undefined,'--check'].includes(action),'node tools/finish/bake.mjs <name_orm.png> [--check]')
const name=basename(file,'_orm.png')
assert(['oxide','blue','satin','grain','mould'].includes(name),'Unknown surface')
const image=await loadImage(file)
assert.equal(image.width,512)
assert.equal(image.height,512)
const ctx=createCanvas(512,512).getContext('2d')
ctx.drawImage(image,0,0)
const source=ctx.getImageData(0,0,512,512).data
const tile=Buffer.alloc(512),bins=new Set()
for(let j=0;j<32;j++)for(let i=0;i<32;i++){
 let sum=0
 for(let y=j*16;y<j*16+16;y++)for(let x=i*16;x<i*16+16;x++)sum+=source[4*(x+512*y)+1]
 const sample=Math.round(sum/(256*17))
 tile[16*j+(i>>1)]|=sample<<(4*(i&1))
 bins.add(sample)
}
assert(bins.size>=11,'Expected a varying roughness field in the green channel')
const path=new URL('../../dist/models.js',import.meta.url)
const input=readFileSync(path,'utf8')
const marker=new RegExp("const "+name+"Tile='[^']*'")
assert.match(input,marker)
const output=input.replace(marker,"const "+name+"Tile='"+tile.toString('base64')+"'")
if(action)assert.equal(output===input,true,'Stale '+name+' tile')
else if(input!==output)writeFileSync(path,output)
console.log(name+' tile',tile.length,'bytes,',bins.size,'levels')
