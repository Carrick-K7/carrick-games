// Rebuild the shared neutral alloy tint and its linear relief master from
// the two Material Maker graphs. The source is periodic in both axes.
// Highlights come from the normal and roughness maps under the scene lights.
import {createCanvas} from '@napi-rs/canvas'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {digest,frame,channel,tile} from './channels.mjs'

const [root,mode]=process.argv.slice(2)
assert(root&&['--write','--check'].includes(mode),'node tools/finish/blacken.mjs <export folder> --write|--check')
const W=2048,H=1024,N=1024,mask=N-1
const etch=await channel(root,'etch'),wash=await channel(root,'wash')
const finish=createCanvas(W,H),ctx=finish.getContext('2d')
const image=ctx.createImageData(W,H),rgb=image.data
const at=(a,x,y)=>a[(y&mask)*N+(x&mask)]
const along=(a,x,y)=>x&1?.5*(at(a,x>>1,y)+at(a,(x>>1)+1,y)):at(a,x>>1,y)
let seed=762895
const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5
// Hairlines are sparse and short. Break up the long lathe lines with
// irregular polishing passes of different lengths. The crop wraps exactly.
const wear=new Float32Array(W*H)
for(let i=0;i<1987;i++){
 const x=rnd()*W,y=rnd()*H,theta=rnd()*(i%6?.155:2.3)
 const length=5+Math.floor((rnd()+.5)**2.4*153),value=(rnd()>.19?1:-1)*(17+(rnd()+.5)*46)
 const dx=Math.cos(theta),dy=Math.sin(theta)
 for(let j=0;j<=length;j++){
  const u=x+j*dx,v=y+j*dy,k=Math.floor(v),f=v-k
  const a=value*Math.sin(Math.PI*j/length)*(.75+rnd()*.55)
  const id=Math.floor(u)&(W-1)
  wear[(k&mask)*W+id]+=a*(1-f)
  wear[((k+1)&mask)*W+id]+=a*f
 }
}
// Sanding leaves short overlapping strokes. Avoid identical horizontal
// lines across the full receiver by changing direction and tapering both ends.
for(let i=0;i<38500;i++){
 const x=rnd()*W,y=rnd()*H,angle=rnd()*.17
 const length=8+Math.floor((rnd()+.5)**2*85),value=22*rnd()
 for(let j=0;j<length;j++){
  const v=y+j*angle,k=Math.floor(v),f=v-k
  const a=value*Math.sin(Math.PI*j/length),id=(Math.floor(x)+j)&(W-1)
  wear[(k&mask)*W+id]+=a*(1-f)
  wear[((k+1)&mask)*W+id]+=a*f
 }
}
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
 const k=y*W+x
 const film=along(wash,x,y),haze=at(wash,x+719,y+147)
 const stria=along(etch,x,y),peen=at(etch,x+227,y-107)
 const mottling=2.65*film+1.4*haze,grain=3.6*stria+1.7*peen
 const tone=197.6+mottling+grain+wear[k]+rnd()*9
 rgb[k*4]=tone-3+.92*haze
 rgb[k*4+1]=tone
 rgb[k*4+2]=tone+3.8-.7*haze
 rgb[k*4+3]=255
}
ctx.putImageData(image,0,0)
const output=frame(finish.toBuffer('image/webp',92))
const asset=new URL('../../dist/art/patina.webp',import.meta.url)
if(mode==='--write')writeFileSync(asset,output)
else assert.equal(digest(readFileSync(asset)),digest(output),'Stale alloy tint')
console.log(output.length,digest(output))

// Average 8x8 and 16x16 blocks before quantizing. Relief and colour share the
// brushed pattern. Broad burnish remains independent of the surface normal.
const path=new URL('../../dist/finish.js',import.meta.url)
let content=readFileSync(path,'utf8')
for(const [key,value] of [['etch',tile(etch,128,5.5)],['wash',tile(wash,64,3.6)]]){
 const marker=new RegExp('const '+key+"Tile='[^']*'")
 assert.match(content,marker)
 content=content.replace(marker,"const "+key+"Tile='"+value+"'")
}
if(mode==='--write')writeFileSync(path,content)
else assert.equal(content===readFileSync(path,'utf8'),true,'Stale alloy relief')
