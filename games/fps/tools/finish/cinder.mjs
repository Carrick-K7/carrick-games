// Two periodic ORM.G fields exported from our Material Maker graphs.
// Coordinates below are the deformed van's REST coordinates in metres.
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {readFileSync,writeFileSync} from 'node:fs'
import {channel,frame,digest} from './channels.mjs'

const [root,mode]=process.argv.slice(2)
assert(root&&['--check','--write'].includes(mode),'node tools/finish/cinder.mjs <export folder> --write|--check')
const smoke=await channel(root,'cinder'),plate=await channel(root,'flake')
// Accumulated heat follows broad, connected regions instead of
// independent flecks. Two separable tent passes wrap the source tiles.
function veil(source,r){
 let a=source
 for(const stride of [1,1024,1,1024]){
  const b=new Float32Array(a.length)
  for(let row=0;row<1024;row++){
   const base=stride===1?row*1024:row
   let sum=0
   for(let j=-r;j<=r;j++)sum+=a[base+(j&1023)*stride]
   for(let j=0;j<1024;j++){
    b[base+j*stride]=sum/(2*r+1)
    sum+=a[base+((j+r+1)&1023)*stride]-a[base+((j-r)&1023)*stride]
   }
  }
  a=b
 }
 const dev=Math.sqrt(a.reduce((s,v)=>s+v*v,0)/a.length)
 return a.map(v=>v/dev)
}
const sheet=veil(smoke,23),flake=veil(plate,7)
const w=1024,h=512,ctx=createCanvas(w,h).getContext('2d')
const image=ctx.createImageData(w,h),rgb=image.data
const clamp=x=>Math.max(0,Math.min(1,x))
const bell=x=>Math.exp(-x*x)
const ramp=x=>clamp(.5+x)*clamp(.5+x)*(3-2*clamp(.5+x))
const mix=(a,b,t)=>a+(b-a)*t
const small=new Float64Array(64*32*3)
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
 const z=(x+.5)*5.4/w-2.7,H=2.54*(1-(y+.5)/h)
 const p=(y*2+1)*w+x
 const dust=smoke[p]*.32+sheet[p]*.68,chip=plate[p]*.61+.39*flake[p]
 const lift=plate[((y*5+217)&1023)*w+((3*x+375)&1023)]
 const scales=plate[((y*9+337)&1023)*w+((7*x+95)&1023)]
 const streak=smoke[(y+215)*w+((x*3+129)&1023)]
 const upper=ramp((H-1.22)*1.12)
 const well=bell((Math.abs(z)-1.694)/.65)*bell((H-.87)/.54)
 const seams=Math.max(...[-2.393,-1.17,-.85,.32,1.64,2.39].map(v=>bell((z-v)*134)))
 const gutter=bell((H-1.28)*97)
 const rain=bell((H-1.08)*4.6)*Math.max(0,streak-.22)
 const heat=dust*.58+streak*.095+chip*.1+1.24*upper+well*.84+.29
 const carbon=ramp((heat-.53)*1.31)
 const oxide=ramp((chip*.39+lift*.13+dust*.53+.22*rain-.088)*1.9)
 const remnant=ramp((-heat+.127*lift-.75)*4)
 const rim=bell((heat+.75-.127*lift)*7.5)
 const silver=ramp((scales*.11+chip*.27+lift*.13-.57)*5.9)*(1-.82*carbon)
 const split=Math.max(gutter,seams)
 const fleck=chip*3.5+lift*2.9+scales*3.13+streak*2.7-rain*13
 for(let i=0;i<3;i++){
  // Cool scale, oxide and ash surround islands of the old port enamel.
  let v=mix([93,95,93][i],[133,84,49][i],oxide)
  v=mix(v,[44,42,40][i],.92*carbon)
  v=mix(v,H<1.22&&H>1?[43,70,76][i]:[151,149,129][i],remnant*.71)
  v=mix(v,[151,147,139][i],silver)
  const value=(v+fleck+rim*21)*(1-.42*split)
  const j=(y*w+x)*4+i
  rgb[j]=value
  small[3*((y>>4)*64+(x>>4))+i]+=rgb[j]/256
 }
 rgb[(y*w+x)*4+3]=255
}
ctx.putImageData(image,0,0)
const web=frame(ctx.canvas.toBuffer('image/webp',89))
const table=[0x292725,0x353230,0x453f3a,0x4c4a46,0x58493f,0x515352,0x675449,0x61625f,
 0x726358,0x737573,0x8b5a3f,0x83503c,0x9e704b,0x95928b,0xa8a487,0x435557]
const mip=Buffer.alloc(small.length/6)
let mse=0
for(let i=0;i<small.length/3;i++){
 let error=Infinity,best=0
 for(const [k,col] of table.entries()){
  const diff=(small[i*3]-(col>>16))**2+(small[i*3+1]-(col>>8&255))**2+(small[i*3+2]-(col&255))**2
  if(diff<error){error=diff;best=k}
 }
 mip[i>>1]|=best<<(i%2*4)
 mse+=error
}
const rms=Math.sqrt(mse/small.length)
assert(rms<8,'Palette does not match full-size paint')
const path=new URL('../../dist/art/scorch.webp',import.meta.url)
const file=new URL('../../dist/fleet.js',import.meta.url),src=readFileSync(file,'utf8')
const data='const scaleSheet='+JSON.stringify([table,mip.toString('base64')])
assert(/^const scaleSheet=/m.test(src))
const next=src.replace(/^const scaleSheet=.*$/m,data)
if(mode==='--check'){
 assert.equal(next,src,'Regenerate field paint')
 assert(web.equals(readFileSync(path)),'Regenerate scorched finish')
}else{
 writeFileSync(path,web)
 if(next!==src)writeFileSync(file,next)
}
console.log('scorch.webp',web.length,digest(web),'base RGB RMS',rms)
