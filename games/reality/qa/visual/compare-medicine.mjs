// A laboratory light is seen through two different planes. Only the
// camera follows terrain. The datum of the building stays constant.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {cameras} from './cameras.mjs'
import {groundAt} from '../../dist/sg-relief.js'

const [base,trial,ext='png']=process.argv.slice(2)
assert(['png','jpg'].includes(ext))
const w=ext==='png'?1920:1280,h=w*9/16,scale=h/720
const ctx=createCanvas(w,h).getContext('2d')
const hashes=[],tracks={0:[],2:[]},signs=[]
const round=n=>Math.round(n*100)/100
const poses={...cameras('medicine'),...cameras('driveby')}
for(const [name,cam]of Object.entries(poses)){
 const bytes=[base,trial].map(dir=>readFileSync(join(dir,name+'.'+ext)))
 const [before,after]=bytes.map(b=>createHash('sha256').update(b).digest('hex'))
 hashes.push([name,before,after])
 const images=await Promise.all(bytes.map(b=>loadImage(b)))
 for(const img of images)assert.deepEqual([img.width,img.height],[w,h])
 if(name.startsWith('s13')){
  const values=images.map(img=>{
   ctx.drawImage(img,0,0)
   return ctx.getImageData(0,0,Math.floor(.52*w),h).data
  })
  let bright=0,changed=0
  const [a,b]=values
  for(let i=0;i<a.length;i+=4){
   if(b[i]>165&&b[i+1]>167&&b[i+2]>150)bright++
   if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>20)changed++
  }
  signs.push({name,changed,bright})
 }
 if(!name.startsWith('lab'))continue
 const frame=Number(name.slice(3,5)),u=-21.16+frame*.15,pitch=cam[4]
 const f=h*.5/Math.tan(cam[6]*.5),c=Math.cos(pitch),s=Math.sin(pitch)
 const span=53.61203223158025/18,d=8.25+1.41
 const dy=7.655+41.672584535060885-cam[1]-groundAt(cam[0],cam[2])
 const z=d*c-dy*s
 const cx=w*.5+f*(-6.75*span-u)/z,cy=h*.5-f*(dy*c+d*s)/z
 const left=Math.round(cx-.581*f/z),top=Math.round(cy-6*scale)
 const width=Math.round(1.162*f/z),height=Math.round(12*scale)
 ctx.drawImage(images[1],0,0)
 const pixels=ctx.getImageData(left,top,width,height).data
 let count=0,sum=0,vertical=0
 for(let i=0;i<pixels.length;i+=4){
  if(pixels[i]>121&&pixels[i+1]>145&&pixels[i+2]>132){
   count++
   sum+=left+(i/4)%width+.5
   vertical+=top+Math.floor((i/4)/width)+.5
  }
 }
 const px=sum/count,py=vertical/count
 assert(count>100*scale*scale&&Math.abs(px-cx)<3*scale&&Math.abs(py-cy)<2*scale,name)
 tracks[cam[5]].push({frame,cx:round(cx),cy:round(cy),px:round(px),py:round(py),count,error:round(px-cx)})
}
const travel=[]
assert.equal(hashes.length,75)
assert(hashes.every(([,a,b])=>a!==b))
assert.deepEqual(signs.map(r=>r.name),['s130','s132'])
assert(signs.every(r=>r.bright>w*h*.008&&r.changed===0))
for(const rows of Object.values(tracks)){
 assert.equal(rows.length,25)
 assert(rows.every((r,i)=>!i||r.px<rows[i-1].px))
 const delta=rows.at(-1).px-rows[0].px,expected=rows.at(-1).cx-rows[0].cx
 const flat=expected*(8.25+1.41)/(8.25+.209)
 assert(Math.abs(delta-expected)<4&&Math.abs(delta)<Math.abs(flat)*.91)
 travel.push({actual:round(delta),expected:round(expected),facade:round(flat)})
}
console.log(JSON.stringify({hashes,tracks,travel,signs,w,h}))
