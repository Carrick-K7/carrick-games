// Verify a feature of the actual garment in through-glass PNGs or WASM
// JPEGs. A wall painted with the same design moves at a different speed.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {cameras} from './cameras.mjs'

const [base,trial,ext='png']=process.argv.slice(2)
assert(['png','jpg'].includes(ext))
const w=ext==='png'?1920:1280,h=w*9/16
const ctx=createCanvas(w,h).getContext('2d')
const hashes=[],tracks={0:[],2:[]},signs=[]
const poses={...cameras('tailor'),...cameras('arcade')}
const round=n=>Math.round(n*100)/100
for(const [name,cam]of Object.entries(poses)){
 const bytes=[base,trial].map(dir=>readFileSync(join(dir,name+'.'+ext)))
 const [before,after]=bytes.map(b=>createHash('sha256').update(b).digest('hex'))
 assert.notEqual(before,after,name)
 hashes.push([name,before,after])
 const images=await Promise.all(bytes.map(b=>loadImage(b)))
 for(const img of images)assert.deepEqual([img.width,img.height],[w,h])
 if(name.startsWith('sign')){
  const pixels=images.map(img=>{
   ctx.drawImage(img,0,0)
   return ctx.getImageData(w*.31,h*.24,w*.38,h*.057).data
  })
  let changed=0,bright=0
  for(let i=0;i<pixels[0].length;i+=4){
   const [a,b]=pixels
   if(b[i]>191&&b[i+1]>191&&b[i+2]>160)bright++
   if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>20)changed++
  }
  signs.push({name,changed,bright})
  assert(bright>w*h*.01,'Keep the light address plaque readable '+name)
  assert.equal(changed,0,'Address plaque pixels changed '+name)
 }
 if(!name.startsWith('arc'))continue
 // Fixed centre of the red tie near its knot. The camera path is parallel
 // to the shop. Predict the occluding mullions in the glass plane.
 const frame=Number(name.slice(3,5)),s=1.08-frame*.09
 const [x,y,z]=[-.412,1.669,-1.706],pitch=cam[4],v=y-cam[1],d=1.36-z
 const f=h*.5/Math.tan(cam[6]*.5),depth=d*Math.cos(pitch)-v*Math.sin(pitch)
 const cx=w*.5+f*(x-s)/depth,cy=h*.5-f*(v*Math.cos(pitch)+d*Math.sin(pitch))/depth
 const glass=s+(x-s)*(1.36-.108)/d
 const u=Math.round(cx)-10,t=Math.round(cy)-11
 ctx.drawImage(images[1],0,0)
 const data=ctx.getImageData(u,t,20,22).data
 let n=0,sum=0
 for(let k=0;k<data.length;k+=4){
  const r=data[k],g=data[k+1],b=data[k+2]
  if(r>95&&r>g*1.32&&r>b*1.54&&g>b*1.04){
   n++;sum+=u+(k/4)%20+.5
  }
 }
 const px=n?sum/n:null
 tracks[cam[5]].push({frame,glass:round(glass),cx:round(cx),px:n?round(px):null,n,error:n?round(px-cx):null})
}
const travel=[]
assert.equal(hashes.length,67)
assert.deepEqual(signs.map(s=>s.name),['sign0','sign2'])
for(const rows of Object.values(tracks)){
 const visible=rows.filter(r=>Math.abs(r.glass)>.03&&Math.abs(r.glass)<.8)
 assert.equal(rows.length,25)
 assert.equal(visible.length,23)
 for(const [i,r]of visible.entries()){
  assert(r.n>=9&&Math.abs(r.error)<3,'Tie centroid '+JSON.stringify(r))
  if(i)assert(r.px>visible[i-1].px)
 }
 const near=visible.at(-1),far=visible[0]
 const actual=near.px-far.px
 const expect=near.cx-far.cx
 const flat=expect*(1.36+1.706)/(1.36-.108)
 assert(Math.abs(actual-expect)<4&&actual<flat*.45)
 travel.push({count:visible.length,actual:round(actual),expected:round(expect),glassPlane:round(flat)})
}
console.log(JSON.stringify({hashes,tracks,travel,signs,w,h}))
