// Predefined physical extents measured from the original bank of door
// plates. Detect changes outside that receiver, at normal and macro scale.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {projection} from "./lobby-frame.mjs"
import {cameras} from './cameras.mjs'

const [base,trial,ext='png']=process.argv.slice(2)
assert(['png','jpg'].includes(ext))
const scale=ext==='png'?1.5:1,w=1280*scale,h=720*scale
const ctx=createCanvas(w,h).getContext('2d')
const poses={...cameras('mail'),...cameras('hinges')}
const hashes=[],zones=[],recess=[]
const {min,max,round}=Math
function region(project){
 // Include the retired box-shaped hood and new 19 mm projection.
 const pixels=[]
 for(const a of [-1.22,-1.19])for(const y of [.64,1.82])for(const d of [-1.69,-.4])pixels.push(project(a,y,d))
 const x=pixels.map(t=>t[0]),y=pixels.map(t=>t[1])
 const tolerance=ext==='jpg'?17:2
 return [Math.floor(min(...x))-tolerance,Math.floor(min(...y))-tolerance,Math.ceil(max(...x))+tolerance,Math.ceil(max(...y))+tolerance]
}
for(const [id,cam]of Object.entries(poses)){
 const bytes=[base,trial].map(dir=>readFileSync(join(dir,id+'.'+ext)))
 const [before,after]=bytes.map(b=>createHash('sha256').update(b).digest('hex'))
 hashes.push([id,before,after])
 const project=projection(w,h,cam),bounds=region(project)
 const [l,t,r,b]=bounds
 const pixels=[]
 for(const file of bytes){
  const img=await loadImage(file)
  assert.deepEqual([img.width,img.height],[w,h])
  ctx.drawImage(img,0,0)
  pixels.push(ctx.getImageData(0,0,w,h).data)
 }
 const [old,next]=pixels
 let changed=0,outside=0
 for(let i=0;i<old.length;i+=4){
  if(Math.abs(old[i]-next[i])+Math.abs(old[i+1]-next[i+1])+Math.abs(old[i+2]-next[i+2])<18)continue
  changed++
  const x=(i/4)%w,y=Math.floor(i/(4*w))
  if(x<l||x>r||y<t||y>b)outside++
 }
 zones.push({id,bounds,changed,outside})
 if(id.startsWith('macro')){
  // Project the mouth of the lock on the nearest column of row six.
  // The 4.2 mm recess floor is hidden from this oblique view. At the
  // centreline the aperture spans -0.75 to +2.65 mm in the face.
  const light=(shift,proud)=>{
   const xy=project(-1.213+proud,1.538,-.6535-shift)
   const [x,y]=xy.map(v=>Math.floor(v))
   assert(x>0&&x<w-1&&y>0&&y<h-1)
   const read=a=>{
    let sum=0
    for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){
     const s=4*((y+j)*w+x+k)
     sum+=.2126*a[s]+.7152*a[s+1]+.0722*a[s+2]
    }
    return round(sum*10/9)/10
   }
   return {x,y,before:read(old),after:read(next)}
  }
  recess.push({id,plug:light(.005,.008),slot:light(.00095,.008)})
 }
}
console.log(JSON.stringify({w,h,hashes,zones,recess}))
