// Compare the same ground, sky, arrows and moving road surfaces. Do not
// realign the images or classify lane paint from the new render.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {cameras} from './cameras.mjs'

const [base,trial,ext='png']=process.argv.slice(2)
assert(['png','jpg'].includes(ext))
const scale=ext==='png'?1.5:1,w=1280*scale,h=720*scale
const c=createCanvas(w,h).getContext('2d')
const sha=data=>createHash('sha256').update(data).digest('hex')
const hashes=[],windows=[],paint=[],flow={0:[],2:[]},previous={}
const stop=new Map(),revisit=[]
const round=x=>Math.round(x*1000)/1000
const poses={...cameras('paving'),...cameras('flow')}
const light=(im,k)=>.2126*im[k]+.7152*im[k+1]+.0722*im[k+2]
function inspect(img){
 c.drawImage(img,0,0)
 return c.getImageData(0,0,w,h).data
}
for(const [name,cam] of Object.entries(poses)){
 const mode=cam[5]
 const bytes=[base,trial].map(dir=>readFileSync(join(dir,name+'.'+ext)))
 const digest=bytes.map(sha)
 hashes.push([name,...digest])
 if(!/^(dry|rain)(West|Stop|Bay|Walk)/.test(name))continue
 const pair=await Promise.all(bytes.map(b=>loadImage(b)))
 for(const image of pair)assert(image.width===w&&image.height===h)
 const images=pair.map(inspect),[a,b]=images
 // A separate approach may load a different distant tile. Check the
 // original pixels in the measured area and report the entire extent
 // of any differences between the stationary and moving captures.
 if(name.startsWith('rainWest'))stop.set(mode,images)
 if(name.startsWith('rainWalk12-')){
  const still='rainWest'+mode
  assert.deepEqual(poses[still],cam)
  for(const [i,img]of images.entries()){
   const ref=stop.get(mode)[i]
   let pixels=0,peak=0,inside=0,x0=w,y0=h,x1=-1,y1=-1
   for(let k=0;k<img.length;k+=4){
    const d=Math.max(Math.abs(ref[k]-img[k]),Math.abs(ref[k+1]-img[k+1]),Math.abs(ref[k+2]-img[k+2]))
    if(!d)continue
    const x=k/4%w,y=Math.floor(k/(4*w))
    x0=Math.min(x,x0);y0=Math.min(y,y0)
    x1=Math.max(x,x1);y1=Math.max(y,y1)
    if(x>=538*scale&&x<682*scale&&y>=542*scale&&y<638*scale)inside++
    pixels++
    peak=Math.max(peak,d)
   }
   revisit.push({still,name,side:i?'trial':'base',inside,pixels,peak,box:pixels?[x0,y0,x1,y1]:null})
  }
 }
 if(name.startsWith('rainWalk')){
  const at=Number(name.slice(8,10))
  const patch=images.map(p=>{
   const v=new Float32Array(144*96*scale**2)
   let k=0
   for(let y=542*scale;y<638*scale;y++)for(let x=538*scale;x<682*scale;x++)v[k++]=light(p,4*(x+y*w))
   return v
  })
  const means=patch.map(row=>round(row.reduce((a,b)=>a+b,0)/row.length))
  const delta=patch.map((row,i)=>!at?0:round(row.reduce((a,b,j)=>a+Math.abs(b-previous[mode][i][j]),0)/row.length))
  previous[mode]=patch
  flow[mode].push({at,means,delta})
  continue
 }
 let sky=0,max=0,changed=0,mean=0
 for(let i=0;i<w*h*4;i+=4){
  const delta=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))
  if(i<w*h){
   if(delta>3)sky++
   max=Math.max(max,delta)
  }
  if(i>=w*h*2.4){
   if(delta>3)changed++
   mean+=delta
  }
 }
 windows.push({name,sky,max,changed,mean:round(mean/(w*h*.4))})
 if(!name.includes('Bay'))continue
 const threshold=mode===2?64:145
 let count=0,lost=0,old=0,now=0,difference=0
 for(let y=Math.ceil(.61*h);y<h-2;y++)for(let x=Math.ceil(.418*w);x<w-2;x++){
  const k=4*(y*w+x),ref=light(a,k)
  if(ref<threshold||light(a,k-4)<threshold||light(a,k+4)<threshold)continue
  const v=light(b,k)
  old+=ref;now+=v;count++
  if(v<threshold*.72)lost++
  difference+=Math.abs(v-ref)
 }
 assert(count>0,name)
 paint.push({name,count,lost,old:round(old/count),now:round(now/count),difference:round(difference/count)})
}
console.log(JSON.stringify({hashes,w,h,windows,paint,flow,revisit}))
