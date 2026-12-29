// Survey a fixed luminaire in the front row of block 659. Its centre
// travels less than a flat image matched at the mid-point of the walk.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {cameras} from './cameras.mjs'

const [base,trial,ext='png']=process.argv.slice(2)
assert(['png','jpg'].includes(ext))
const w=ext==='png'?1920:1280,h=w*9/16,scale=h/720
const ctx=createCanvas(w,h).getContext('2d')
const hashes=[],tracks={0:[],2:[]},signs=[]
const round=n=>Math.round(n*100)/100
const poses={...cameras('deck'),...cameras('frontage')}
for(const [name,cam]of Object.entries(poses)){
 const bytes=[base,trial].map(dir=>readFileSync(join(dir,name+'.'+ext)))
 const [before,after]=bytes.map(b=>createHash('sha256').update(b).digest('hex'))
 hashes.push([name,before,after])
 const images=await Promise.all(bytes.map(b=>loadImage(b)))
 for(const img of images)assert.deepEqual([img.width,img.height],[w,h])
 if(name.startsWith('label')){
  const values=images.map(img=>{
   ctx.drawImage(img,0,0)
   return ctx.getImageData(Math.round(.388*w),Math.round(.331*h),Math.round(w*.226),Math.round(h*.096)).data
  })
  let bright=0,changed=0
  const [a,b]=values
  for(let i=0;i<a.length;i+=4){
   if(b[i]>198&&b[i+1]>193&&b[i+2]>178)bright++
   if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>20)changed++
  }
  signs.push({name,changed,bright})
 }
 if(!name.startsWith('track'))continue
 const frame=Number(name.slice(5,7)),u=10.95-frame*.305,pitch=cam[4]
 const f=h*.5/Math.tan(cam[6]*.5),c=Math.cos(pitch),s=Math.sin(pitch)
 const a=(80.6623208195762-.36)/11
 const x=a*1.252,dy=9.72-.244-cam[1],d=10.31+7.02*.255
 const depth=d*c-dy*s
 const cx=w*.5+f*(x-u)/depth,cy=h*.5-f*(dy*c+d*s)/depth
 const half=Math.ceil(f*a*.152/depth),gap=Math.ceil(6*scale)
 const left=Math.round(cx)-half,top=Math.round(cy)-gap
 ctx.drawImage(images[1],0,0)
 const pixels=ctx.getImageData(left,top,2*half,2*gap).data
 let count=0,sum=0,height=0
 for(let i=0;i<pixels.length;i+=4){
  if(pixels[i]>203&&pixels[i+1]>193&&pixels[i+2]>139){
   count++
   sum+=left+(i/4)%(2*half)+.5
   height+=top+Math.floor((i/4)/(2*half))+.5
  }
 }
 const px=sum/count,py=height/count
 assert(count>=130*scale*scale&&Math.abs(px-cx)<1.8*scale&&Math.abs(py-cy)<1.8*scale,name)
 tracks[cam[5]].push({frame,cx:round(cx),cy:round(cy),px:round(px),py:round(py),count,error:round(px-cx)})
}
const travel=[]
assert.deepEqual(hashes.filter(([,a,b])=>a===b).map(([name])=>name),['marked0','marked2'])
assert.equal(hashes.length,79)
assert.deepEqual(signs.map(q=>q.name),['label0','label2'])
for(const {bright,changed} of signs){
 assert(bright>w*h*.008)
 assert.equal(changed,0,'Block number')
}
for(const rows of Object.values(tracks)){
 assert.equal(rows.length,25)
 assert(rows.every((r,i)=>!i||r.px>rows[i-1].px))
 const delta=rows.at(-1).px-rows[0].px,expected=rows.at(-1).cx-rows[0].cx
 const flat=expected*(10.31+7.02*.255)/(10.31-.118)
 assert(Math.abs(delta-expected)<2*scale&&delta<flat*.86)
 travel.push({actual:round(delta),expected:round(expected),facade:round(flat)})
}
console.log(JSON.stringify({hashes,tracks,travel,signs,w,h}))
