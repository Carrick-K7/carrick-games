// Measure the small pendant over the service counter against the printed
// sign and the door plane. The centre upright covers the middle frame.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {cameras} from './cameras.mjs'

const [base,trial,ext='png']=process.argv.slice(2)
assert(['png','jpg'].includes(ext))
const scale=ext==='png'?1.5:1,w=1280*scale,h=720*scale
const ctx=createCanvas(w,h).getContext('2d')
const hashes=[],tracks={0:[],2:[]},signs=[]
const poses={...cameras('b203'),...cameras('walkway')}
const round=n=>Math.round(n*100)/100
for(const [name,cam]of Object.entries(poses)){
 const bytes=[base,trial].map(dir=>readFileSync(join(dir,name+'.'+ext)))
 const [before,after]=bytes.map(b=>createHash('sha256').update(b).digest('hex'))
 assert.notEqual(before,after,name)
 hashes.push([name,before,after])
 const images=await Promise.all(bytes.map(b=>loadImage(b)))
 for(const img of images)assert.deepEqual([img.width,img.height],[w,h])
 if(name.startsWith('signboard')){
  const pixels=images.map(img=>{
   ctx.drawImage(img,0,0)
   return ctx.getImageData(w*.172,h*.21,w*.57,h*.237).data
  })
  let changed=0,bright=0
  for(let i=0;i<pixels[0].length;i+=4){
   const [a,b]=pixels
   if(b[i]>183&&b[i+1]>164&&b[i+2]>122)bright++
   if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>20)changed++
  }
  signs.push({name,changed,bright})
 }
 if(!name.startsWith('walk'))continue
 const frame=Number(name.slice(4,6)),s=(frame-12)/12
 const pitch=cam[4],v=7.56+2.218-cam[1],d=1.584+2.186
 const f=h*.5/Math.tan(cam[6]*.5),depth=d*Math.cos(pitch)-v*Math.sin(pitch)
 const cx=w*.5-f*s/depth,cy=h*.5-f*(v*Math.cos(pitch)+d*Math.sin(pitch))/depth
 const r=round(16*scale),u=Math.round(cx)-r,t=Math.round(cy)-4*scale
 ctx.drawImage(images[1],0,0)
 const data=ctx.getImageData(u,t,2*r,8*scale).data
 let n=0,sum=0
 for(let k=0;k<data.length;k+=4){
  const red=data[k],g=data[k+1],b=data[k+2]
  if(Math.min(red,g,b)>201&&Math.max(red,g,b)-Math.min(red,g,b)<38){
   n++;sum+=u+(k/4)%(r*2)+.5
  }
 }
 const px=n?sum/n:null
 tracks[cam[5]].push({frame,cx:round(cx),cy:round(cy),px:n?round(px):null,n,error:n?round(px-cx):null})
}
assert.equal(hashes.length,71)
assert.deepEqual(signs.map(r=>r.name),['signboard0','signboard2'])
assert(signs.every(r=>r.changed===0&&r.bright>w*h*.008))
const travel=[]
for(const rows of Object.values(tracks)){
 const visible=rows.filter(r=>r.frame!==12)
 assert.equal(rows.length,25)
 assert(rows[12].n<20*scale**2)
 assert(visible.every((r,j)=>r.n>40*scale**2&&Math.abs(r.error)<2*scale&&(!j||r.px<visible[j-1].px)))
 const near=visible.at(-1),far=visible[0]
 const actual=near.px-far.px,expected=near.cx-far.cx
 const flat=expected*(1.584+2.186)/(1.584-.013)
 assert(Math.abs(actual-expected)<3&&Math.abs(actual)<Math.abs(flat)*.45)
 travel.push({count:visible.length,actual:round(actual),expected:round(expected),glassPlane:round(flat)})
}
console.log(JSON.stringify({hashes,tracks,travel,signs,w,h}))
