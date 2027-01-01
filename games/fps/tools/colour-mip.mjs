// The archive keys and original source files stay fixed. Table
// entries are Lanczos radius and WebP quality, selected against both colour
// error and local luminance derivatives. Leave the shared sky untouched.
import {loadImage,createCanvas} from '@napi-rs/canvas'
const opening={
 plate:[3,77],
 graphite:[3,81],
 cement:[3,72],
 ripstop:[3,75],
 oxide:[3,77],
 hide:[3,77],
 alloy:[2,81],
 grain:[3,81],
 patina:[3,81],
 airframe:[3,81],
 pier:[2,62],
 recovery:[3,77],
 'ak47-base':[3,62],
 'mosin-base':[3,62]
}
const standard={
 ground:[3,74],
 plate:[3,83],
 graphite:[3,83],
 cement:[3,74],
 ripstop:[3,77],
 oxide:[3,80],
 hide:[2,83],
 alloy:[3,83],
 grain:[3,80],
 patina:[3,83],
 airframe:[3,83],
 pier:[3,66],
 recovery:[2,74],
 'ak47-base':[2,74],
 'mosin-base':[2,70]
}

export async function colourMip(key,src,width,small,models){
 const recipe=(small?opening:standard)[key]
 if(!recipe&&key!=='operator')return
 const image=await loadImage(src)
 const {width:w,height:h}=image
 const c=createCanvas(w,h).getContext('2d')
 c.drawImage(image,0,0)
 const rgba=c.getImageData(0,0,w,h).data
 if(key==='operator')return webp(uniformPixels(rgba,w,h,models),w,h,small?70:72)
 const [radius,q]=recipe
 const height=Math.round(h*width/(2*w))*2
 const tile=key==='ripstop'
 const pixels=resize(rgba,w,h,width,height,radius,tile)
 return webp(tile?balanceCloth(pixels,width):pixels,width,height,q)
}
import {execFileSync} from 'node:child_process'
import {srgb} from './colour-difference.mjs'

const encode=v=>Math.max(0,Math.min(255,Math.round(255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055))))

// The three views share a sheet. Include all four authored rigs and keep
// every texel inside each UV triangle's bounding box, including edge samples.
export function uniformDistance(models,width,height){
 if(![width,height].every(n=>Number.isInteger(n)&&n>0&&n<65535))throw Error('Invalid uniform sheet size')
 const d=new Uint16Array(width*height).fill(65535)
 let found=0
 for(const {material,g} of Object.values(models).flat()){
  if(material!=='uniform')continue
  found++
  const {array:uv}=g.attributes.uv,{array:index}=g.index
  for(let k=0;k<index.length;k+=3){
   const a=index[k]*2,b=index[k+1]*2,c=index[k+2]*2
   const x0=Math.floor(width*Math.min(uv[a],uv[b],uv[c]))
   const x1=Math.floor(width*Math.max(uv[a],uv[b],uv[c]))
   const y0=Math.floor(height*(1-Math.max(uv[a+1],uv[b+1],uv[c+1])))
   const y1=Math.floor(height*(1-Math.min(uv[a+1],uv[b+1],uv[c+1])))
   if(!(x0>=0&&x1<width&&y0>=0&&y1<height))throw Error('Uniform UV outside sheet')
   for(let y=y0;y<=y1;y++)d.fill(0,y*width+x0,y*width+x1+1)
  }
 }
 if(!found)throw Error('Missing uniform surface')
 // Chebyshev distance to a sampled texel. A box filter extends diagonally.
 for(const step of [1,-1]){
  for(let y=step>0?0:height-1;y>=0&&y<height;y+=step){
   const prev=y-step
   for(let x=step>0?0:width-1;x>=0&&x<width;x+=step){
    const i=y*width+x,j=prev*width+x
    if(x-step>=0&&x-step<width)d[i]=Math.min(d[i],1+d[i-step])
    if(prev>=0&&prev<height)d[i]=Math.min(d[i],1+Math.min(d[j],x?d[j-1]:65535,x+1<width?d[j+1]:65535))
   }
  }
 }
 return d
}

// Preserve the original pixel grid. Do not spend WebP coefficients on
// fine detail outside any rig's UVs. Preserve two neighbouring texels for
// interpolation and bump taps, and widen that guard for coarser bands.
// Filter one linear channel at a time, then emit BGRA for the encoder.
export function uniformPixels(rgba,w,h,models){
 if(rgba.length!==w*h*4)throw Error('Invalid uniform pixels')
 const d=uniformDistance(models,w,h),pixels=Buffer.alloc(rgba.length,255)
 let a=new Float32Array(d.length),b=new Float32Array(d.length)
 const horizontal=new Float32Array(d.length)
 for(let k=0;k<3;k++){
  for(let i=0;i<d.length;i++)a[i]=srgb[rgba[4*i+k]]
  for(const s of [1,2,4]){
   for(let i=0;i<d.length;i++){
    const x=i%w,l=i-Math.min(x,s),r=i+Math.min(w-1-x,s)
    horizontal[i]=(a[l]+a[r]+2*a[i])*.25
   }
   for(let y=0;y<h;y++){
    const up=w*Math.min(y,s),down=w*Math.min(h-1-y,s)
    for(let i=y*w;i<(y+1)*w;i++){
     const soft=(horizontal[i-up]+horizontal[i+down]+2*horizontal[i])*.25
     const mix=Math.min(1,Math.max(0,(d[i]-1-s)/s))
     b[i]=a[i]+mix*(soft-a[i])
    }
   }
   const swap=a;a=b;b=swap
  }
  for(let i=0;i<d.length;i++)pixels[4*i+2-k]=d[i]<=2?rgba[4*i+k]:encode(a[i])
 }
 return pixels
}

// On this cloth the vertical join is much stronger than the same
// step in the master after block compression. Share light between
// the two edge columns only. Preserve the mean and all inner texels.
export function balanceCloth(bgra,width){
 const stride=4*width
 if(!Number.isInteger(width)||width<1||bgra.length%stride)throw Error('Invalid cloth width')
 for(let left=0;left<bgra.length;left+=stride){
  const right=left+stride-4
  for(let k=0;k<3;k++){
   const a=srgb[bgra[left+k]],b=srgb[bgra[right+k]]
   const share=(b-a)*.375
   bgra[left+k]=encode(a+share)
   bgra[right+k]=encode(b-share)
  }
 }
 return bgra
}

// Pixel footprints, including fractional end taps. The continuous Lanczos
// kernel is evaluated at source-texel centres in destination-pixel units.
function contributions(n,m,lobes,repeat){
 const product=n/m
 const sinc=x=>Math.abs(x)<1e-9?1:Math.sin(Math.PI*x)/(Math.PI*x)
 return Array.from({length:m},(_,j)=>{
  const lo=j*product,hi=(j+1)*product,c=(lo+hi)*.5
  const taps=[]
  let total=0
  // A wrapping cloth continues across both boundaries. Fold the filter
  // taps across the seam before normalization. Atlases retain their edge.
  const support=Math.max(1,lobes)*product
  const first=Math.floor(c-support),end=c+support
  const limit=repeat?end:Math.min(n,end)
  for(let i=repeat?first:Math.max(0,first);i<limit;i++){
   const x=(i+.5-c)/product
   const scale=lobes?Math.abs(x)<lobes?sinc(x)*sinc(x/lobes):0:Math.max(0,Math.min(hi,i+1)-Math.max(lo,i))
   if(scale){taps.push([repeat?((i%n)+n)%n:i,scale]);total+=scale}
  }
  return taps.map(([i,a])=>[i,a/total])
 })
}

export function resize(px,w,h,width,height,lobes=2,repeat=false){
 const xTaps=contributions(w,width,lobes,repeat),yTaps=contributions(h,height,lobes,repeat)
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
