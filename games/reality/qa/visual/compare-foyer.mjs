// Two depths in one walk. Use the dark vertical strokes of the bronze B
// and the centre pair of door stiles. Do not replace a sample with a
// model projection when the outline is occluded.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {cameras} from './cameras.mjs'

const [base,trial,ext='png']=process.argv.slice(2)
assert(['jpg','png'].includes(ext))
const scale=ext==='jpg'?1:1.5,w=1280*scale,h=720*scale
const ctx=createCanvas(w,h).getContext('2d')
const round=n=>Math.round(n*100)/100
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const poses={...cameras('foyer'),...cameras('portico')}
const hashes=[],tracks={0:[],2:[]},signs=[]
for(const [id,cam]of Object.entries(poses)){
 const pair=[base,trial].map(dir=>readFileSync(join(dir,id+'.'+ext)))
 const [before,after]=pair.map(sha)
 assert.notEqual(before,after,id)
 hashes.push([id,before,after])
 const images=await Promise.all(pair.map(bytes=>loadImage(bytes)))
 for(const img of images)assert.deepEqual([img.width,img.height],[w,h])
 ctx.drawImage(images[1],0,0)
 if(id.startsWith('directory')){
  // Check both the left (3B) and the right (Chinese and English) area.
  const panels=[]
  for(const [left,right]of [[.18,.384],[.404,.817]]){
   const x=Math.floor(w*left),dx=Math.floor(w*right)-x
   const y=Math.floor(h*.365),dy=Math.floor(h*.284)
   const data=ctx.getImageData(x,y,dx,dy).data
   let ink=0,dark=0,min=255,max=0
   for(let k=0;k<data.length;k+=4){
    const a=.2126*data[k]+.7152*data[k+1]+.0722*data[k+2]
    if(a>164)ink++
    if(a<88)dark++
    min=Math.min(min,a)
    max=Math.max(max,a)
   }
   panels.push({x,y,w:dx,h:dy,ink,dark,range:round(max-min)})
  }
  signs.push({id,panels})
 }
 if(!id.startsWith('reveal'))continue
 const frame=Number(id.slice(6,8)),offset=-.544+.07*(frame-12)
 const f=h*.5/Math.tan(cam[6]*.5)
 assert(Math.abs(cam[4])<1e-12)
 function stroke(x,y,plane,rx,ry,threshold){
  const cx=w*.5+(x-offset)*f/(4.8-plane),cy=h*.5-(y-1.67)*f/(4.8-plane)
  const x0=Math.floor(cx-rx*scale),y0=Math.floor(cy-ry*scale)
  const dx=2*rx*scale,dy=2*ry*scale
  const data=ctx.getImageData(x0,y0,dx,dy).data
  let count=0,sum=0,lo=w,hi=0,contrast=0
  for(let j=0;j<dy;j++){
   let min=255,max=0
   for(let i=0;i<dx;i++){
    const k=(j*dx+i)*4
    const luma=.2126*data[k]+.7152*data[k+1]+.0722*data[k+2]
    min=Math.min(min,luma)
    max=Math.max(max,luma)
    if(luma>=threshold)continue
    const pos=x0+i+.5
    count++;sum+=pos
    lo=Math.min(lo,pos);hi=Math.max(hi,pos)
   }
   contrast+=max-min
  }
  assert(count>0,id)
  return {cx:round(cx),px:round(sum/count),error:round(sum/count-cx),
   count,span:hi-lo+1,contrast:round(contrast/dy)}
 }
 const letter=stroke(-1.196,2.267,-5.4245,12,5,115)
 const seam=stroke(0,2.913,-.011,15,6,81)
 tracks[cam[5]].push({frame,...letter,seam})
}
const travel=Object.values(tracks).map(rows=>{
 const delta=(items,k)=>round(items.at(-1)[k]-items[0][k])
 const seams=rows.map(r=>r.seam)
 return {expected:delta(rows,'cx'),actual:delta(rows,'px'),
  door:delta(seams,'px'),glassPlane:delta(seams,'cx')}
})
console.log(JSON.stringify({w,h,hashes,tracks,travel,signs}))
