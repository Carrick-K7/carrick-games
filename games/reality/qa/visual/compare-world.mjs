// SHA-256 and spatial extent of the difference, in pixel coordinates.
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
import {cameras} from './cameras.mjs'
const [group,base,trial,ext='png']=process.argv.slice(2)
if(!['png','jpg'].includes(ext)||!base||!trial)throw Error('Pass scene, before, after and png|jpg')
const sha=data=>createHash('sha256').update(data).digest('hex')
const poses=cameras(group),rows=[]
const w=ext==='png'?1920:1280,h=w*9/16
const context=createCanvas(w,h).getContext('2d')
async function pixels(bytes){
 const img=await loadImage(bytes)
 assert(img.width===w&&img.height===h)
 context.drawImage(img,0,0)
 return context.getImageData(0,0,w,h).data
}
for(const [id,cam] of Object.entries(poses)){
 const [a,b]=[base,trial].map(path=>readFileSync(join(path,id+'.'+ext)))
 const before=sha(a),after=sha(b)
 let count=0,diff=0,left=w,right=-1,top=h,bottom=-1
 if(before!==after){
  const p=await pixels(a),q=await pixels(b)
  for(let i=0;i<p.length;i+=4){
   const d=Math.max(Math.abs(p[i]-q[i]),Math.abs(p[i+1]-q[i+1]),Math.abs(p[i+2]-q[i+2]))
   if(!d)continue
   const x=(i/4)%w,y=Math.floor(i/4/w)
   count++;diff+=d
   left=Math.min(left,x);right=Math.max(right,x)
   top=Math.min(top,y);bottom=Math.max(bottom,y)
  }
 }
 rows.push({id,cam,before,after,count,diff,region:count?[left,top,right,bottom]:null})
}
console.log(JSON.stringify({group,ext,w,h,total:rows.length,changed:rows.filter(s=>s.count).map(r=>r.id),rows}))
