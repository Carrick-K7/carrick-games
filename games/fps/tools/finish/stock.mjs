// Original Carrick FPS walnut, pressed hide and moulded polymer.
// Rebuild from four periodic, monochrome Material Maker fields.
import {createCanvas} from '@napi-rs/canvas'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {digest,frame,channel,tile} from './channels.mjs'

const [root,mode]=process.argv.slice(2)
assert(root&&['--write','--check'].includes(mode),'node tools/finish/stock.mjs <export folder> --write|--check')
const figure=await channel(root,'figure'),vessels=await channel(root,'vessels')
const hide=await channel(root,'nubuck'),resin=await channel(root,'resin')
const N=1024,M=N-1,W=N*2,TAU=Math.PI*2
const clip=(x,a,b)=>Math.max(a,Math.min(b,x))
let seed=2719301
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const sample=(field,x,y)=>{
 const u=Math.floor(x),v=Math.floor(y),s=x-u,t=y-v
 const next=(u+1)&M,left=u&M,row=(v&M)*N,down=((v+1)&M)*N
 return (1-t)*(field[row+left]*(1-s)+field[row+next]*s)+t*(field[down+left]*(1-s)+field[down+next]*s)
}
function image(name,w,h,quality,paint){
 const c=createCanvas(w,h),ctx=c.getContext('2d'),pixels=ctx.createImageData(w,h)
 paint(pixels.data)
 // The WebP predictor restarts at the image edge. Keep the narrow
 // outermost interval continuous after quantization on both axes.
 const join=(l,r,gain)=>{
  for(let k=0;k<3;k++){
   const d=gain*(pixels.data[r+k]-pixels.data[l+k])
   pixels.data[l+k]+=d;pixels.data[r+k]-=d
  }
 }
 for(let k=0;k<h;k++)join(4*k*w,4*((k+1)*w-1),.22)
 for(let k=0;k<w;k++)join(k*4,(k+w*(h-1))*4,.15)
 ctx.putImageData(pixels,0,0)
 const out=frame(c.toBuffer('image/webp',quality))
 const url=new URL('../../dist/art/'+name+'.webp',import.meta.url)
 if(mode==='--write')writeFileSync(url,out)
 else assert.equal(digest(out),digest(readFileSync(url)),'Stale '+name)
 console.log(name,out.length,digest(out))
}
// Vanishing cathedrals and open pores. Carry the fine streaks through
// the same bends as the slower growth pattern. All sampling is periodic.
const relief=new Float32Array(N*N),pores=new Float32Array(N*N)
for(let n=0;n<18400;n++){
 const x=Math.floor(rand()*N),y=rand()*N,j=Math.floor(y),f=y-j
 const slope=(rand()-.5)*.11,L=2+Math.floor(rand()**2*14),k=.32+.68*rand()
 for(let step=0;step<L;step++){
  const h=k*Math.sin(Math.PI*(step+.5)/L),row=j+Math.floor(f+step*slope)
  const v=f+step*slope-Math.floor(f+step*slope),i=(x+step)&M
  pores[(row&M)*N+i]+=h*(1-v)
  pores[((row+1)&M)*N+i]+=h*v
 }
}
image('grain',W,N,94,rgb=>{
 const wave=Float32Array.from({length:W},(_,x)=>Math.sin(x*TAU/W))
 for(let y=0;y<N;y++)for(let x=0;x<W;x++){
  const u=x*.5
  const twist=wave[(x*3+y*2)&2047]+.54*wave[(x*5-2*y)&2047]
  const p=y+37*wave[(x+2*y)&2047]+19*wave[(x*2-2*y)&2047]+8*twist
  const body=sample(figure,u,p),curl=sample(figure,u+750,p-269)
  const v=p+2.2*body+1.2*curl+31*wave[(x*2+y*2)&2047]-.5*wave[(x*9+y*4)&2047]
  const flow=sample(vessels,u,v),ray=sample(vessels,u*2+916,v*3+83)
  const ring=sample(figure,u,v*2),reverse=sample(figure,u*3+202,v*2+718)
  const phase=v*TAU*17/N+.42*ring+.58*body+.23*curl
  const band=Math.sin(phase),border=(.5+.5*Math.sin(phase+.49))**12
  const edge=(.5+.5*Math.sin(phase*2+.7*body+.7*curl))**18
  const pore=sample(pores,u,v)*clip(1+.24*flow,.54,1.54)
  const fibres=5.1*ray+7.1*(rand()-.5)
  const value=clip(10.7*body+5*curl+5.2*ring+6.3*flow+2.4*reverse+fibres-49*pore-26*(border-.189)-17*(edge-.148)-6*band,-107,67)
  const i=(y*W+x)*4
  rgb[i]=176+value*1.1+1.5*body
  rgb[i+1]=163+value
  rgb[i+2]=148+.91*value+1.9*ring
  rgb[i+3]=255
  relief[y*N+(x>>1)]+=.5*(.39*flow+.18*ray+.14*ring-.53*(border-.19)-.55*(edge-.148)-2.21*pore)
 }
})

// Pressed leather on the reinforced panels. Thin branching creases follow
// warped cell boundaries. Small pits and the duller valleys share a mask.
const nap=new Float32Array(N*N)
image('hide',N,N,92,rgb=>{
 const sides=82,spots=Array.from({length:sides*sides},()=>[rand(),rand(),rand()-.5])
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const i=y*N+x,base=hide[i],fine=sample(hide,x*3+135,y*4+71)
  const u=sides*(x+1.16*base+3.25*sample(figure,x*3,y*4))/N
  const v=sides*(y+1.07*sample(hide,y+431,x+151)+3.4*sample(figure,y*2,x*2))/N
  const px=Math.floor(u),py=Math.floor(v)
  let one=8,two=8,stamp=0
  for(let q=py-1;q<=py+1;q++)for(let p=px-1;p<=px+1;p++){
   const point=spots[((q+sides)%sides)*sides+((p+sides)%sides)]
   const d=(u-p-point[0])**2+(v-q-point[1])**2
   if(d<one){two=one;one=d;stamp=point[2]}
   else if(d<two)two=d
  }
  const edge=Math.max(0,1-5.67*(Math.sqrt(two)-Math.sqrt(one)))
  const dry=sample(figure,x*4+527,y*2+917)
  const ridge=Math.max(0,1-3.94*Math.sqrt(one))
  const depth=.34*base-1.51*edge+.93*stamp+.21*fine+.73*ridge
  nap[i]=depth
  const color=clip(15.5*(depth+.18)+3.1*dry+9*(rand()-.5)+1.8*fine,-34,42)
  rgb[4*i]=47+color;rgb[4*i+1]=46+.98*color;rgb[4*i+2]=43+.92*color
  rgb[4*i+3]=255
 }
})
const path=new URL('../../dist/finish.js',import.meta.url)
let content=readFileSync(path,'utf8')
for(const [key,value] of [['walnut',tile(relief,128,8.9)],['hide',tile(nap,64,8.1)],['resin',tile(resin,64,6.8)]]){
 const marker=new RegExp('const '+key+"Tile='[^']*'")
 assert.match(content,marker)
 content=content.replace(marker,"const "+key+"Tile='"+value+"'")
}
if(mode==='--write')writeFileSync(path,content)
else assert.equal(content===readFileSync(path,'utf8'),true,'Stale stock relief')
