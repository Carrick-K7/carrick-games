// Offline only. Exports are monochrome linear roughness packed in ORM.G.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {createCanvas} from '@napi-rs/canvas'
import {channel,tile,frame,digest} from './channels.mjs'

const [root,mode]=process.argv.slice(2)
assert(root&&['--write','--check'].includes(mode),'node tools/finish/yard.mjs <export folder> --write|--check')
const url=new URL('../../dist/harbor-water.js',import.meta.url)
const source=readFileSync(url,'utf8')
// Low-frequency streaks in the node export can leave a long transition
// at a repeat. Cross-fade a second phase over the affected edge only.
// The replacement phase never crosses its own wrap in the blend strip.
function loopStreaks(a){
 const n=1024,b=new Float32Array(a.length)
 for(let y=0;y<n;y++){
  const v=Math.min(1,Math.min(y+.5,n-.5-y)/192)
  const t=v*v*(3-2*v),gain=1/Math.sqrt(t*t+(1-t)*(1-t))
  for(let x=0;x<n;x++){
   const i=y*n+x
   b[i]=gain*(t*a[i]+(1-t)*a[((y+459)&1023)*n+x])
  }
 }
 return b
}
const fields={}
let result=source
for(const name of ['runoff','chips']){
 const key='const '+name+'Tile='
 fields[name]=await channel(root,name)
 if(name==='runoff')fields[name]=loopStreaks(fields[name])
 const p=tile(fields[name],128,2.95)
 const pattern=new RegExp(key+"'[^']*'",'g')
 assert.equal(result.match(pattern)?.length,1)
 result=result.replace(pattern,key+"'"+p+"'")
}
if(mode==='--check')assert(result===source,'Rebuild yard fields with --write')
else if(result!==source)writeFileSync(url,result)

// One repeat spans 3.39 metres. The stone beds are periodic even where
// a chip crosses both borders. No fixed sun direction in the base colour.
const W=2048,M=W-1,seed=new Float32Array(W*W),tone=new Float32Array(W*W)
let state=0x78d40ab1
const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
const limit=(n,a,b)=>Math.max(a,Math.min(n,b))
const sample=(a,x,y)=>{
 const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,k=i&1023,l=(k+1)&1023
 const row=(j&1023)<<10,next=((j+1)&1023)<<10
 return (a[row+k]*(1-u)+a[row+l]*u)*(1-v)+(a[next+k]*(1-u)+a[next+l]*u)*v
}
const {chips,runoff}=fields
for(let y=0;y<W;y++)for(let x=0;x<W;x++){
 const i=y*W+x,sx=x*.5,sy=y*.5
 const mix=sample(runoff,sx,sy),stone=sample(chips,sx,sy)
 seed[i]=3.4*mix+6.6*stone+3.8*sample(chips,y+77,x-17)+8*(rand()-.5)
}
// Bedded stones with a flatter facet, an irregular polygonal boundary,
// a narrow dark recess in the binder and occasional oxidised grains.
function spread(count,min,max,contrast){
 for(let t=0;t<count;t++){
  const x=rand()*W,y=rand()*W,c=Math.cos(t*2.4),s=Math.sin(t*2.4)
  const radius=min+(max-min)*rand()**1.65,minor=radius*(.43+rand()*.5)
  const box=Math.ceil(radius*1.36+1)
  const light=(rand()-.273)*contrast,warm=rand()>.89?13+rand()*7:(rand()-.54)*6.2
  const cut=.42+.37*rand(),tilt=rand()-.5
  for(let j=-box;j<=box;j++)for(let k=-box;k<=box;k++){
   const u=Math.floor(x)+k,v=Math.floor(y)+j,dx=u-x,dy=v-y
   const a=(c*dx+s*dy)/radius,b=(c*dy-s*dx)/minor
   const along=Math.abs(a+.137*b),across=Math.abs(b-.094*a)
   const edge=Math.max(along,across,along*.77+across*cut+.19*a*b)
   if(edge>=1.31)continue
   const i=(u&M)+((v&M)<<11)
   const rim=limit((1.31-edge)*minor,0,1),face=limit((1-edge)*minor,0,1)
   seed[i]=seed[i]*(1-.48*face)-(rim-face)*12+face*(light+tilt*4.7*a)
   tone[i]=tone[i]*(1-face)+face*warm
  }
 }
}
spread(344000,1.01,3.4,22)
spread(82400,2.34,6.78,24)
spread(3140,4.64,9.3,27)
const canvas=createCanvas(W,W),ctx=canvas.getContext('2d'),image=ctx.createImageData(W,W)
const out=image.data
for(let i=0;i<seed.length;i++){
 const v=limit(seed[i]+4*(rand()-.5),-32,33)
 out[4*i]=84+v+tone[i]*.79
 out[4*i+1]=90+v
 out[4*i+2]=93+v*.99-tone[i]*.87
 out[4*i+3]=255
}
ctx.putImageData(image,0,0)
const encoded=frame(canvas.toBuffer('image/webp',87))
const surface=new URL('../../dist/art/ground.webp',import.meta.url)
console.log('ground.webp',encoded.length,digest(encoded))
if(mode==='--check')assert(encoded.equals(readFileSync(surface)),'Stale asphalt')
else writeFileSync(surface,encoded)
