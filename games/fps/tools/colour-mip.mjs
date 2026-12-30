// The archive keys and original source files stay fixed. Table
// entries are Lanczos radius and WebP quality, selected against both colour
// error and local luminance derivatives. Leave the shared sky untouched.
import {loadImage,createCanvas} from '@napi-rs/canvas'
const opening={
 plate:[3,77],
 graphite:[3,81],
 cement:[3,72],
 ripstop:[3,81],
 oxide:[3,77],
 hide:[3,77],
 alloy:[2,81],
 grain:[3,81],
 patina:[3,81],
 airframe:[3,81],
 pier:[2,62],
 operator:[3,66],
 recovery:[3,77],
 'ak47-base':[3,62],
 'mosin-base':[3,62]
}
const standard={
 ground:[3,74],
 plate:[3,83],
 graphite:[3,83],
 cement:[3,74],
 ripstop:[2,83],
 oxide:[3,80],
 hide:[2,83],
 alloy:[3,83],
 grain:[3,80],
 patina:[3,83],
 airframe:[3,83],
 pier:[3,66],
 operator:[3,66],
 recovery:[2,74],
 'ak47-base':[2,74],
 'mosin-base':[2,70]
}

export async function colourMip(key,src,width,small){
 const recipe=(small?opening:standard)[key]
 if(!recipe)return
 const [radius,q]=recipe
 const image=await loadImage(src)
 const {width:w,height:h}=image
 const height=Math.round(h*width/(2*w))*2
 const c=createCanvas(w,h).getContext('2d')
 c.drawImage(image,0,0)
 return webp(resize(c.getImageData(0,0,w,h).data,w,h,width,height,radius),width,height,q)
}
import {execFileSync} from 'node:child_process'
import {srgb} from './colour-difference.mjs'

// Pixel footprints, including fractional end taps. The continuous Lanczos
// kernel is evaluated at source-texel centres in destination-pixel units.
function contributions(n,m,lobes){
 const product=n/m
 const sinc=x=>Math.abs(x)<1e-9?1:Math.sin(Math.PI*x)/(Math.PI*x)
 return Array.from({length:m},(_,j)=>{
  const lo=j*product,hi=(j+1)*product,c=(lo+hi)*.5
  const taps=[]
  let total=0
  for(let i=Math.max(0,Math.floor(c-Math.max(1,lobes)*product));i<Math.min(n,c+Math.max(1,lobes)*product);i++){
   const x=(i+.5-c)/product
   const scale=lobes?Math.abs(x)<lobes?sinc(x)*sinc(x/lobes):0:Math.max(0,Math.min(hi,i+1)-Math.max(lo,i))
   if(scale){taps.push([i,scale]);total+=scale}
  }
  return taps.map(([i,a])=>[i,a/total])
 })
}

export function resize(px,w,h,width,height,lobes=2){
 const xTaps=contributions(w,width,lobes),yTaps=contributions(h,height,lobes)
 const tmp=new Float32Array(3*width*h),dst=Buffer.alloc(width*height*4,255)
 for(let j=0;j<h;j++)for(let i=0;i<width;i++){
  let r=0,g=0,b=0
  for(const [k,weight] of xTaps[i]){
   const p=(j*w+k)*4
   if(px[p+3]!==255)throw Error('Transparent texel in colour mip')
   r+=weight*srgb[px[p]]
   g+=weight*srgb[px[p+1]]
   b+=weight*srgb[px[p+2]]
  }
  const q=(j*width+i)*3
  tmp[q]=r;tmp[q+1]=g;tmp[q+2]=b
 }
 const encode=v=>Math.max(0,Math.min(255,Math.round(255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055))))
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  let r=0,g=0,b=0
  for(const [k,weight] of yTaps[y]){
   const p=(k*width+x)*3
   r+=weight*tmp[p]
   g+=weight*tmp[p+1]
   b+=weight*tmp[p+2]
  }
  const i=(y*width+x)*4
  dst[i]=encode(b);dst[i+1]=encode(g);dst[i+2]=encode(r)
 }
 return dst
}

function webp(data,w,h,q){
 return execFileSync('ffmpeg',['-loglevel','error','-nostdin','-threads','1','-filter_threads','1',
  '-f','rawvideo','-pixel_format','bgra','-video_size',w+'x'+h,'-i','pipe:0',
  '-threads','1','-frames:v','1','-c:v','libwebp','-pix_fmt','bgra','-quality',String(q),'-compression_level','6','-f','image2pipe','pipe:1'],
  {input:data,timeout:10000,killSignal:'SIGKILL',maxBuffer:8<<20})
}
