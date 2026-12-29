import {createCanvas,loadImage} from '@napi-rs/canvas'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {channel,digest} from './channels.mjs'
import {deposits} from '../../dist/deposits.js'

const [root,mode]=process.argv.slice(2)
assert(root&&['--check','--write'].includes(mode),'node tools/finish/deposits.mjs <ORM directory> --write|--check')
const cinder=await channel(root,'cinder'),fleck=await channel(root,'flake')
const c=createCanvas(1024,1024),ctx=c.getContext('2d')
const field=(i,j,k)=>k?fleck[i+1024*j]:cinder[i+1024*j]*.71+cinder[(i>>1)+1024*(j>>1)]*.43
const a=deposits(ctx,512,field)
const buf=c.toBuffer('image/webp',91)
const file=new URL('../../dist/art/deposits.webp',import.meta.url)
const result=await loadImage(buf)
assert.equal(result.width,1024);assert.equal(result.height,1024)
ctx.clearRect(0,0,1024,1024)
ctx.drawImage(result,0,0)
const b=ctx.getImageData(0,0,1024,1024)
let count=0,err=0
const totals=[0,0,0,0]
for(let i=0;i<1024*1024;i++){
 const x=i&1023,y=i>>10,alpha=b.data[4*i+3]
 assert.equal(alpha,a.data[4*i+3])
 if(alpha<=16)continue
 assert((x&511)>1&&(x&511)<510&&(y&511)>1&&(y&511)<510)
 totals[(x>>9)+(y>>9)*2]++
 for(let j=0;j<3;j++){
  const d=(a.data[4*i+j]-b.data[4*i+j])*alpha/255
  err+=d*d;count++
 }
}
const rms=Math.sqrt(err/count)
console.log(digest(buf),buf.length,totals,rms)
assert(totals.every(n=>n>49000&&n<200000))
assert(rms<5.2)
if(mode==='--write')writeFileSync(file,buf)
else assert.equal(digest(readFileSync(file)),digest(buf))
