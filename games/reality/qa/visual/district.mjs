// Project every changed pixel in the three westward approaches back onto
// JM16. Other streets retain the initial survey's one-code-value check.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gzipSync,gunzipSync} from 'node:zlib'
import {join} from 'node:path'
import {cameras} from './cameras.mjs'
import {jmLocal,jm16} from '../../dist/sg-jm16.js'

const [folder,out]=process.argv.slice(2)
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const load=name=>JSON.parse(gunzipSync(readFileSync(new URL(name+'.json.gz',import.meta.url))))
const w=1920,h=1080
const {sin,cos,tan,abs,max,min,floor}=Math
const shots=cameras('sg')
const near=/^(sg-jp|sg-bus-179-s1|sg-bus-179-s22)-[02]$/
function volume([x,y,z,yaw,pitch,,fov]){
 const {u,v}=jmLocal(x,z),f=h*.5/tan(fov*.5)
 const horizontal=sin(yaw),north=cos(yaw),cp=cos(pitch),sp=sin(pitch)
 // Flat district. Allow the outer trim and anchoring at the four corners.
 const origin=[u,y,v],bounds=[[-40.6,40.6],[-.12,16.37],[-.32,33.57]]
 return (pixel,i=.5,j=.5)=>{
  const l=(pixel%w+i-w*.5)/f,t=(h*.5-floor(pixel/w)-j)/f
  const depth=cp+t*sp,dy=t*cp-sp
  const dx=l*north+depth*horizontal,dz=l*horizontal-depth*north
  const axis=[dx*jm16.c+dz*jm16.s,dy,dx*jm16.s-dz*jm16.c]
  let lo=0,hi=Infinity
  for(let j=0;j<3;j++){
   const a=(bounds[j][0]-origin[j])/axis[j],b=(bounds[j][1]-origin[j])/axis[j]
   lo=max(lo,min(a,b));hi=min(hi,max(a,b))
  }
  return hi>=lo
 }
}
async function capture(){
 const {loadImage,createCanvas}=await import('@napi-rs/canvas')
 const g=createCanvas(w,h).getContext('2d')
 const output={rows:[]}
 for(const side of ['base','trial']){
  const prefix=join(folder,'labels-'+side)
  const {digest,hash,variant}=JSON.parse(readFileSync(prefix+'-server.log','utf8').split('\n')[0])
  assert.equal(variant,side)
  assert.equal(digest,sha(JSON.stringify(hash)))
  const [device,...batches]=readFileSync(prefix+'.log','utf8').trim().split('\n').map(s=>JSON.parse(s))
  output[side]={device,digest,batches}
 }
 for(const [id,cam]of Object.entries(shots)){
  const imgs=['base','trial'].map(side=>readFileSync(join(folder,'labels-'+side,id+'.png')))
  for(const b of imgs)assert.deepEqual([b.readUInt32BE(16),b.readUInt32BE(20)],[w,h])
  const [before,after]=imgs.map(sha),changes=[]
  if(before!==after){
   const pixels=[]
   for(const img of imgs){
    g.drawImage(await loadImage(img),0,0)
    pixels.push(g.getImageData(0,0,w,h).data)
   }
   const [a,b]=pixels
   let last=-1
   for(let i=0;i<w*h;i++){
    const k=i*4
    const d=max(abs(a[k]-b[k]),abs(a[k+1]-b[k+1]),abs(a[k+2]-b[k+2]))
    if(d){changes.push(i-last,d);last=i}
   }
  }
  output.rows.push({id,cam,before,after,changes})
 }
 return output
}
assert.equal(!!folder,!!out)
const data=folder?await capture():load('deck-district')
const {files,device}=load('../materials/deck')
for(const side of ['base','trial']){
 const q=data[side]
 assert.deepEqual(q.device,device)
 assert.equal(q.digest,files[side].digest)
 assert.equal(q.batches.length,50)
 for(const [i,b]of q.batches.entries())
  assert.deepEqual([b.group,b.j,b.w,b.h,b.renderer,b.err],['sg',i*4,w,h,device.gl,0])
}
assert.deepEqual(data.rows.map(r=>[r.id,r.cam]),Object.entries(shots))
let identical=0,projected=0,edge=0,noise=0,views=0
for(const {id,cam,before,after,changes}of data.rows){
 assert([before,after].every(x=>/^[a-f0-9]{64}$/.test(x)))
 assert.equal(before===after,!changes.length)
 if(!changes.length)identical++
 const inside=near.test(id)?volume(cam):null
 let last=-1,count=0
 for(let k=0;k<changes.length;k+=2){
  const step=changes[k],difference=changes[k+1]
  assert(Number.isInteger(step)&&step>0)
  assert(Number.isInteger(difference)&&difference>=1&&difference<=255)
  last+=step
  assert(last<w*h)
  if(inside){
   // The WebGL context uses multisampling. Keep edge coverage separate
   // from centres. Never enlarge the box or include an adjoining pixel.
   if(!inside(last)){
    const intersects=[0,.5,1].some(i=>[0,.5,1].some(j=>inside(last,i,j)))
    assert(intersects,id+' outside 659 at '+last%w+','+floor(last/w))
    edge++
   }
   projected++
  }else{
   assert.equal(difference,1,id)
   noise++
  }
  count++
 }
 if(inside){
  assert(count>0,id)
  views++
 }
}
assert.equal(views,6)
assert.equal(data.rows.length,200)
console.log({identical,views,projected,edge,noise})
if(out)writeFileSync(out,gzipSync(JSON.stringify(data),{level:9}),{flag:'wx'})
