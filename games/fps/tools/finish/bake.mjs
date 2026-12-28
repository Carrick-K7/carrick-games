// Pack Material Maker's linear ORM green channel. One nibble per sample,
// packed in the same order used by Three's unflipped DataTexture.
import {readFileSync,writeFileSync} from 'node:fs'
import {basename} from 'node:path'
import assert from 'node:assert/strict'
import {createCanvas,loadImage} from '@napi-rs/canvas'

const [file,action]=process.argv.slice(2)
assert(file&&[undefined,'--check'].includes(action),'node tools/finish/bake.mjs <name_orm.png> [--check]')
const name=basename(file,'_orm.png')
assert(['oxide','blue','satin','grain','mould','powder'].includes(name),'Unknown surface')
const image=await loadImage(file)
assert.equal(image.width,512)
assert.equal(image.height,512)
const ctx=createCanvas(512,512).getContext('2d')
ctx.drawImage(image,0,0)
const source=ctx.getImageData(0,0,512,512).data
const size=name==='powder'?64:32,stride=image.width/size
const tile=Buffer.alloc(size*size/2),bins=new Set()
for(let j=0;j<size;j++)for(let i=0;i<size;i++){
 let sum=0
 for(let y=j*stride;y<(j+1)*stride;y++)for(let x=i*stride;x<(i+1)*stride;x++)sum+=source[4*(x+512*y)+1]
 const sample=Math.round(sum/(stride*stride*17))
 tile[size/2*j+(i>>1)]|=sample<<(4*(i&1))
 bins.add(sample)
}
assert(bins.size>=11,'Expected a varying roughness field in the green channel')
const path=new URL(name==='powder'?'../../dist/collection.js':'../../dist/models.js',import.meta.url)
const input=readFileSync(path,'utf8')
const marker=new RegExp("const "+name+"Tile='[^']*'")
assert.match(input,marker)
const output=input.replace(marker,"const "+name+"Tile='"+tile.toString('base64')+"'")
if(action)assert.equal(output===input,true,'Stale '+name+' tile')
else if(input!==output)writeFileSync(path,output)
console.log(name+' tile',tile.length,'bytes,',bins.size,'levels')
