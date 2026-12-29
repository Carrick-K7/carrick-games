// A small periodic volume. Density and incident light are integrated
// through its depth, once per viewing cell, outside the game.
import {createCanvas} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {digest} from './channels.mjs'
const mode=process.argv[2]
assert(['--check','--write'].includes(mode))
const size=256,N=32,n=N-1
const clamp=x=>Math.max(0,Math.min(1,x))
const smooth=x=>x*x*(3-2*x)
const data=new Float32Array(N**3)
let seed=20773
for(let j=0;j<data.length;j++){
 seed=Math.imul(seed,1664525)+1013904223>>>0
 data[j]=seed/2147483648-1
}
function noise(x,y,z){
 const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z)
 const x0=i&n,x1=(i+1)&n,y0=(j&n)*N,y1=((j+1)&n)*N
 const a=x0+y0,b=x1+y0,c=x0+y1,d=x1+y1
 const u=smooth(x-i),v=smooth(y-j),w=smooth(z-k)
 const front=(k&n)*N*N,back=((k+1)&n)*N*N
 const lo=(data[a+front]*(1-u)+data[b+front]*u)*(1-v)+(data[c+front]*(1-u)+data[d+front]*u)*v
 const hi=(data[a+back]*(1-u)+data[b+back]*u)*(1-v)+(data[c+back]*(1-u)+data[d+back]*u)*v
 return lo*(1-w)+hi*w
}
function billow(x,y,z){
 const s=noise(x*1.61+1,y*2.3,z*2.5)
 const a=x+s*.27,b=y+.41*s,c=z-s*.36
 return noise(a,b,c)+.54*noise(2.11*a,2*b+3,2.37*c)+.29*noise(4.03*b,4.5*c+3.1,4.81*a)+
  .138*noise(9*a,9.81*b,9.11*c)+.084*noise(17*b,21*a,19*c)
}

// Integrate towards the viewer. RGB is unassociated for normal blending,
// so little tongues at the outside of a flame keep their colour in motion.
function cell(k,rgba){
 const base=(k>>3)*size,side=(k&7)*size
 const fire=k<16,blast=k>=16&&k<32,high=k>=32&&k<48,salt=k>=56
 const t=(k&15)/16,theta=t*Math.PI*2
 const dx=Math.cos(theta)*1.27,dy=Math.sin(theta)*1.27
 const age=blast?t*16/15:0
 for(let j=0;j<size;j++){
  const y=1-(j+.5)/size,v=2*y-1
  for(let i=0;i<size;i++){
   const x=2*(i+.5)/size-1
   if(fire?Math.max(Math.abs(x),Math.abs(v))>.983:x*x+v*v>.985)continue
   let opacity=0,r=0,g=0,b=0
   const taper=.625-y*.48,skew=fire?x-.18*y*Math.sin(6*y+theta)-.131*y:x
   const spread=Math.max(.1,taper)
   const envelope=fire?Math.hypot(skew/spread,(y-.353)*1.6):Math.hypot(x,v)
   if(envelope>1.8)continue
   for(let z=-.96;z<.976;z+=.08){
    let density,heat,shade
    if(fire){
     const radius=Math.hypot(skew/spread,z/(spread*.84))
     if(radius>1.5)continue
     const h=y*4.3
     // Travel through a closed orbit in the noise volume. Two displaced
     // octaves advect upwards without a cut between frames 15 and 0.
     const q=billow(4*x+.39*dx,Math.sin(h-theta)*1.3+2.33*y,Math.cos(h-theta)*1.3+z*3.6)
     const curl=.56*q+noise(4*x+.64*dx,h*.9-.57*dy,z*4.1)*.29
     const d=.85-radius*.67-.68*y+curl
     density=clamp(2.2*d)*clamp(5.9*(1-y))*clamp(15*(y-.036))*.429
     heat=clamp(.348+d*.91-y*.45+.095*dy)
     shade=.16
    }else{
     const radius=Math.hypot(x,v,z)
     if(radius>1.01)continue
     const phase=blast?4.73*age:k*1.619
     const q=billow(x*2.81+phase*.32,v*2.87-phase*.411,z*2.82+phase*.343)
     const macro=noise(x*1.37-phase*.29,v*1.48,z*1.64+phase*.6)
     const cover=.643-radius+.215*q+.124*macro
     density=clamp(cover*3.74)*.216
     shade=clamp(.46+.38*v-.19*x-.19*z+.34*q+.14*macro)
     if(blast){
      density*=clamp(2-1.28*age)
      heat=clamp(.961+.71*q+.29*macro-.48*radius-1.04*age)
     }else{
      heat=0
      if(salt)density=clamp((cover-.042)*2.4)*.103
     }
    }
    if(density<=0)continue
    r*=1-density;g*=1-density;b*=1-density
    if(fire||blast){
     // Dark exhaust sits between the hotter lobes instead of adding
     // every layer to the framebuffer as white light.
     const q=clamp(heat*4.6)
     const shadow=blast?(48+shade*97):39
     r+=density*(shadow+(255-shadow)*q)
     g+=density*((shadow-8)*(1-q)+(36+209*heat**1.05)*q)
     b+=density*((shadow-14)*(1-q)+(3+147*heat**3.08)*q)
    }else{
     const shadow=salt?143+104*shade:high?60+168*shade:90+146*shade
     r+=density*(shadow+9*shade)
     g+=density*shadow
     b+=density*(shadow+4-13*shade)
    }
    opacity+=density*(1-opacity)
   }
   if(opacity<.004)continue
   const idx=((base+j)*2048+side+i)*4
   const rim=fire?Math.min((.985-Math.abs(x))*6,(.985-Math.abs(v))*5,
    (y-.035-.058*Math.cos(11*x+dy)-.024*Math.sin(22*x+dx))*6.4):(.986-x*x-v*v)*3.79
   const a=opacity*smooth(clamp(rim))
   rgba[idx]=r/opacity;rgba[idx+1]=g/opacity;rgba[idx+2]=b/opacity;rgba[idx+3]=255*a
  }
 }
}
const cv=createCanvas(2048,2048),ctx=cv.getContext('2d'),image=ctx.createImageData(2048,2048)
for(let k=0;k<64;k++)cell(k,image.data)
ctx.putImageData(image,0,0)
const buf=cv.toBuffer('image/webp',91)
const path=new URL('../../dist/art/plumes.webp',import.meta.url)
console.log('Volume',digest(buf),buf.length)
if(mode==='--write')writeFileSync(path,buf)
else assert.equal(digest(readFileSync(path)),digest(buf))

// A launch mip for the slow connection, software and data saver paths.
// Average in premultiplied space. The four banks use independent palettes.
const m=256,pixels=[],bytes=Buffer.alloc(m*m/2),pal=[]
for(let j=0;j<m;j++)for(let i=0;i<m;i++){
 const sums=[0,0,0,0]
 for(let y=0;y<8;y++)for(let x=0;x<8;x++){
  const k=((8*j+y)*2048+8*i+x)*4
  const a=image.data[k+3]
  for(let c=0;c<3;c++)sums[c]+=a*image.data[k+c]/(64*255)
  sums[3]+=a/64
 }
 pixels.push(sums)
}
const distance=(p,q)=>(p[3]-q[3])**2*1.5+(p[0]-q[0])**2+.8*(p[1]-q[1])**2+.37*(p[2]-q[2])**2
let error=0
for(let i=0;i<4;i++){
 const lo=i*m*m/4,hi=lo+m*m/4
 const take=pixels.slice(lo,hi)
 const centers=[[0,0,0,0]]
 while(centers.length<16){
  let best=-1,pick
  for(const p of take){
   const d=Math.min(...centers.map(q=>distance(p,q)))
   if(d>best){best=d;pick=p}
  }
  centers.push(pick.slice())
 }
 for(let n=0;n<22;n++){
  const next=centers.map(()=>[0,0,0,0,0])
  for(let j=lo;j<hi;j++){
   const p=pixels[j]
   let best=Infinity,index=-1
   for(let k=0;k<16;k++){
    const d=distance(p,centers[k])
    if(d<best){best=d;index=k}
   }
   const q=next[index]
   q[4]++
   for(let k=0;k<4;k++)q[k]+=p[k]
   if(n===21){
    bytes[j>>1]|=index<<((j&1)*4)
    error+=best
   }
  }
  if(n===21)break
  for(let k=1;k<16;k++)if(next[k][4])centers[k]=next[k].slice(0,4).map(v=>v/next[k][4])
 }
 for(const [r,g,b,a] of centers){
  pal.push(...[r,g,b].map(v=>a>0?Math.round(v*255/a):0),Math.round(a))
 }
}
const rms=Math.sqrt(error/(m*m*3.67))
console.log('Volume mip',digest(bytes),rms)
assert(rms<9)
const output=new URL('../../dist/plume-mip.js',import.meta.url)
const source=`// Generated by tools/finish/volume.mjs. 32 pixels per cell, four bits per pixel.
export const palette=${JSON.stringify(pal)}
export const mip='${bytes.toString('base64')}'
`
if(mode==='--write')writeFileSync(output,source)
else assert.equal(readFileSync(output,'utf8'),source)
