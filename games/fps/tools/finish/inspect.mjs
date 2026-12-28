// Measure the unlit source maps and the actual linear GPU textures.
// Sampling normals before normalScale distinguishes art from a scene gain.
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'
import * as T from '../../dist/vendor/three.module.js'
import {finish} from '../../dist/finish.js'

const planes=['uniform','cloth','weave','rescue','airframe','metal','blued','silver','painted','edge','walnut','soft','rubber','shellac']
const hash=a=>createHash('sha256').update(a).digest('hex')
export function variation(data,w,h,c=1){
 let sum=0,squared=0,du=0,dv=0,seamU=0,seamV=0,rowChange=0,clipped=0
 const n=w*h,histogram=new Uint32Array(256)
 for(let y=0;y<h;y++){
  let row=0
  for(let x=0;x<w;x++){
   const i=(x+w*y)*4+c,value=data[i]
   const u=Math.abs(value-data[x===w-1?i-4*(w-1):i+4])
   const d=value-data[y===h-1?i-4*w*(h-1):i+4*w],v=Math.abs(d)
   sum+=value;squared+=value*value;du+=u;dv+=v
   if(x===w-1)seamU+=u
   if(y===h-1)seamV+=v
   clipped+=value===0||value===255
   row+=d;histogram[value]++
  }
  rowChange+=(row/w)**2
 }
 const q=p=>{
  let count=0
  for(let i=0;i<256;i++)if((count+=histogram[i])>=p*n)return i
 }
 const mean=sum/n
 return {mean,sd:Math.sqrt(Math.max(0,squared/n-mean*mean)),quantiles:[q(.1),q(.5),q(.9)],clipped,
  bands:Math.sqrt(rowChange/h),du:du/n,dv:dv/n,seamU:seamU/h,seamV:seamV/w}
}
function normalStats(image){
 const {width,height,data}=image
 let min=2,max=0,x=0,y=0,u=0,v=0,minZ=1
 for(let i=0;i<data.length;i+=4){
  const a=data[i]/127.5-1,b=data[i+1]/127.5-1,c=data[i+2]/127.5-1
  const l=Math.hypot(a,b,c)
  min=Math.min(min,l);max=Math.max(max,l);minZ=Math.min(minZ,c)
  x+=a;y+=b;u+=a*a;v+=b*b
 }
 const n=width*height
 return {min,max,minZ,x:x/n,y:y/n,rmsX:Math.sqrt(u/n),rmsY:Math.sqrt(v/n)}
}
export async function inspectFinish(){
 const m=Object.fromEntries(planes.map(k=>[k,new T.MeshStandardMaterial()]))
 finish(m)
 const sources={},profiles={},tints={}
 for(const [key,mat] of Object.entries(m)){
  const {normalMap:n,roughnessMap:r}=mat
  const fingerprint=hash(n.image.data)
  sources[fingerprint]??={size:n.image.width,bytes:n.image.data.byteLength+r.image.data.byteLength,
   rough:hash(r.image.data),height:normalStats(n.image),response:variation(r.image.data,r.image.width,r.image.height)}
  profiles[key]={source:fingerprint,normalGain:mat.normalScale.x,channel:n.channel,
   independent:n!==r,linear:n.colorSpace===T.NoColorSpace&&r.colorSpace===T.NoColorSpace,
   tiled:[n,r].every(t=>t.wrapS===T.RepeatWrapping&&t.wrapT===T.RepeatWrapping&&t.generateMipmaps)}
 }
 for(const key of ['patina','grain','hide','ripstop','oxide','alloy']){
  const src=readFileSync(new URL('../../dist/art/'+key+'.webp',import.meta.url)),im=await loadImage(src)
  const {width,height}=im,c=createCanvas(width,height).getContext('2d')
  c.drawImage(im,0,0)
  const {data}=c.getImageData(0,0,width,height)
  tints[key]={width,height,bytes:src.length,digest:hash(src),...variation(data,width,height)}
 }
 return {profiles,sources,tints}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log(JSON.stringify(await inspectFinish(),null,1))
