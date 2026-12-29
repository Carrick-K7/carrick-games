// Read the colour of a balancing mark on the sidewall. A stationary tyre
// decal cannot follow the measured arc through the front wheel housing.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {cameras} from './cameras.mjs'

export async function measureWheel(base,trial,ext){
 assert(['png','jpg'].includes(ext))
 const w=ext==='png'?1920:1280,h=w*9/16,scale=h/720
 const ctx=createCanvas(w,h).getContext('2d')
 const hashes=[],tracks={0:[],2:[]},signs=[]
 const round=n=>Math.round(n*100)/100
 const poses={...cameras('axle'),...cameras('rotation')}
 for(const [name,cam]of Object.entries(poses)){
  const bytes=[base,trial].map(dir=>readFileSync(join(dir,name+'.'+ext)))
  const [before,after]=bytes.map(b=>createHash('sha256').update(b).digest('hex'))
  hashes.push([name,before,after])
  const images=await Promise.all(bytes.map(b=>loadImage(b)))
  for(const img of images)assert.deepEqual([img.width,img.height],[w,h])
  if(name.startsWith('board')){
   // Stop shelter, front passenger door and destination unchanged.
   const values=images.map(img=>{
    ctx.drawImage(img,0,0)
    return ctx.getImageData(0,0,w,Math.round(h*.44)).data
   })
   let bright=0,changed=0
   const [a,b]=values
   for(let i=0;i<a.length;i+=4){
    if(b[i]+b[i+1]+b[i+2]>331)bright++
    if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>20)changed++
   }
   signs.push({name,changed,bright})
  }
  if(!name.startsWith('spin'))continue
  const frame=Number(name.slice(4,6)),mode=cam[5]
  const pitch=cam[4],c=Math.cos(pitch),s=Math.sin(pitch)
  const phase=frame*Math.PI/48
  assert(Math.abs(cam[8].travel-.498*phase)<1e-8)
  const d=3.08-1.083-.141
  const y=.498-.68-.291*Math.cos(phase)-.248*Math.sin(phase)
  const z=-.248*Math.cos(phase)+.291*Math.sin(phase)
  const f=h*.5/Math.tan(cam[6]*.5)/(d*c-y*s)
  const cx=w*.5+f*z,cy=h*.5-f*(y*c+d*s)
  const r=Math.ceil(7*scale),u=Math.round(cx)-r,v=Math.round(cy)-r
  ctx.drawImage(images[1],0,0)
  const pixels=ctx.getImageData(u,v,r*2,r*2).data
  let count=0,sum=0,vertical=0
  for(let i=0;i<pixels.length;i+=4){
   const [red,green]=[pixels[i],pixels[i+1]]
   if(mode===2?red>31&&green>37:red>113&&green>105){
    count++
    sum+=u+(i/4)%(2*r)+.5
    vertical+=v+Math.floor((i/4)/(2*r))+.5
   }
  }
  const px=sum/count,py=vertical/count
  assert(count>8*scale*scale&&Math.abs(px-cx)<2*scale&&Math.abs(py-cy)<2*scale,name)
  tracks[mode].push({frame,cx:round(cx),cy:round(cy),px:round(px),py:round(py),count,error:round(px-cx)})
 }
 const travel=[]
 assert.equal(hashes.length,77)
 assert.deepEqual(signs.map(r=>r.name),['board0','board2'])
 assert(signs.every(r=>r.bright>w*h*.008&&r.changed===0))
 for(const rows of Object.values(tracks)){
  assert.equal(rows.length,25)
  assert(rows.every((r,i)=>!i||r.px>rows[i-1].px))
  const delta=rows.at(-1).px-rows[0].px,expected=rows.at(-1).cx-rows[0].cx
  assert(Math.abs(delta-expected)<3*scale)
  assert(rows[12].py>rows[0].py+44*scale&&rows[12].py>rows[24].py+65*scale)
  travel.push({actual:round(delta),expected:round(expected),rotation:90})
 }
 return {hashes,tracks,travel,signs,w,h}
}
