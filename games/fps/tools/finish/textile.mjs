// Carrick field jacket. The ink masks and thread relief are separate.
// Keep the dye variation independent of the warp and fill at all mip levels.
import {createCanvas} from '@napi-rs/canvas'
import {readFileSync,writeFileSync} from 'node:fs'
import {digest,frame,channel,tile} from './channels.mjs'
import assert from 'node:assert/strict'

const [root,mode]=process.argv.slice(2)
assert(root&&['--write','--check'].includes(mode),'node tools/finish/textile.mjs <export folder> --write|--check')
const ink=await channel(root,'lichen'),fibres=await channel(root,'selvedge'),grip=await channel(root,'grip')
const N=2048,canvas=createCanvas(N,N),c=canvas.getContext('2d')
const image=c.createImageData(N,N),rgb=image.data
const dry=[104,94,78],lichen=[83,83,65],canvasGreen=[67,70,56]
const soil=[84,70,59],shale=[47,49,43],dust=[123,112,93]
const ramp=x=>Math.min(1,Math.max(0,.5+x))
// Reconstruct continuous pigment from the smaller source before
// thresholding. Nearest samples produce double-height jumps at wraps.
function expand(src){
 const dst=new Float32Array(N*N)
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const i=x>>1,j=y>>1,lo=j*1024,hi=((j+(y&1))&1023)*1024,right=(i+(x&1))&1023
  dst[y*N+x]=(src[lo+i]+src[lo+right]+src[hi+i]+src[hi+right])*.25
 }
 return dst
}
const stain=expand(ink),threads=expand(fibres)
const at=(field,x,y)=>field[((y&2047)<<11)+(x&2047)]
let seed=22589
const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5
const sin=new Float32Array(N)
for(let i=0;i<N;i++)sin[i]=Math.sin(i*Math.PI*2/N)
for(let y=0;y<N;y++)for(let x=0;x<N;x++){
 const u=at(threads,x,y),v=at(threads,y*2+624,x*2+1438)
 const p=x+Math.round(32*sin[(y*2+x)&2047]+18*sin[(y*5)&2047]+8*at(stain,y+1624,x+562))
 const q=y+Math.round(30*sin[(x-y)&2047]+18*sin[(x*4+y)&2047]+6*at(stain,y+1436,x+82))
 const pigment=at(stain,p,q)+.21*at(stain,p*2-100,q*2)+.022*u
 const islands=at(stain,1002-p,q+356)+.25*at(stain,p*3+210,q*2-610)+.024*v
 const cinders=at(stain,p*2,q*3+210)+.29*at(stain,p*5,q*6)+.035*u
 const tone=at(stain,p+866,1462-q)*.52+.41*at(stain,p*2-116,q*3)
 const olive=ramp(6*(pigment+.28)),dark=ramp(8*(pigment-.76))
 const brown=ramp(5*(islands-.61)),charcoal=ramp(7*(cinders-.46))*ramp(6*(tone-.39))
 const sand=ramp(7*(tone-.71))*ramp(9*(-cinders-.22))
 // Interrupted twill. A doubled yarn bounds each ripstop square. The
 // printed layer contains just enough structure for the software renderer.
 const warp=sin[(x*512-142+Math.round(30*u))&2047],fill=sin[(y*512-147+Math.round(29*v))&2047]
 const phase=sin[((x+y)*128)&2047]
 const thread=(warp*(.55+.4*phase)+fill*(.55-.4*phase))*4.2
 const selvage=Math.min((x+31)&63,(y+31)&63)
 const guard=selvage<3?-3:selvage<5?2:0
 const dye=1.65*u+1.35*v+thread+guard+7*rnd()+2.2*tone
 const base=(y*N+x)*4
 for(let a=0;a<3;a++){
  let color=dry[a]+olive*(lichen[a]-dry[a])
  color+=(canvasGreen[a]-color)*dark
  color+=(soil[a]-color)*brown
  color+=(shale[a]-color)*charcoal
  color+=(dust[a]-color)*sand
  rgb[base+a]=color+dye
 }
 rgb[base+3]=255
}
c.putImageData(image,0,0)
const output=frame(canvas.toBuffer('image/webp',88))
const asset=new URL('../../dist/art/ripstop.webp',import.meta.url)
if(mode==='--write')writeFileSync(asset,output)
else assert.equal(digest(readFileSync(asset)),digest(output),'Stale fabric pigment')
console.log(output.length,digest(output))
const path=new URL('../../dist/finish.js',import.meta.url)
let content=readFileSync(path,'utf8')
for(const [key,value] of [['fibre',tile(fibres,64,6.2)],['grip',tile(grip,64,6.7)]]){
 const marker=new RegExp('const '+key+"Tile='[^']*'")
 assert.match(content,marker)
 content=content.replace(marker,"const "+key+"Tile='"+value+"'")
}
if(mode==='--write')writeFileSync(path,content)
else assert.equal(content===readFileSync(path,'utf8'),true,'Stale fabric microstructure')
