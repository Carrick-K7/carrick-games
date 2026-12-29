// Explain the initial NTU-spawned frame pairs. Glass and the light
// fixtures appear in the real 256x128 coach displays at stop 13. Check
// every differing pixel against the projected surfaces in all cameras.
import assert from 'node:assert/strict'
import {readFileSync as read,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {gzipSync,gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {loadImage,createCanvas} from '@napi-rs/canvas'
import {cameras} from './cameras.mjs'
const [source,trace,output]=process.argv.slice(2)
const sha=v=>createHash('sha256').update(v).digest('hex')
const saved=f=>JSON.parse(gunzipSync(read(f)))
const local=name=>saved(new URL(name+'.json.gz',import.meta.url))
const {device,files}=local('../materials/medicine')
const first=local('../materials/medicine-first')
const ids=Object.keys(cameras('serviceedge'))
const digest=h=>assert.match(h,/^[a-f0-9]{64}$/)
function header(folder,side,expected){
 const {variant,hash,digest}=JSON.parse(read(folder+'-server.log','utf8').split('\n')[0])
 assert.equal(sha(JSON.stringify(hash)),digest)
 assert.equal(variant,side)
 assert.deepEqual({hash,digest},expected)
 const [hardware,...frames]=read(folder+'.log','utf8').trim().split('\n').map(JSON.parse)
 assert.deepEqual(hardware,device)
 return {frames,digest}
}
function within([x,y],{viewport,box,obj,cam,turn,tilt,spin,roll,scale},i){
 const [w,h]=viewport.slice(2),[c,s,a,b]=turn,[ct,st]=tilt
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity
 for(let j=0;j<8;j++){
  const X=box[j&1][0],Y=box[j>>1&1][1],Z=box[j>>2&1][2]
  const lx=X*spin[0]+Y*spin[1],ly=Y*spin[0]-X*spin[1],rz=Z*roll[0]+ly*roll[1]
  const dx=lx*a-rz*b+obj[0]-cam[0],dy=ly*roll[0]-Z*roll[1]+obj[1]-cam[1],dz=rz*a+lx*b+obj[2]-cam[2]
  const z=dx*s-dz*c,f=z*ct-dy*st
  if(f<=.095)return false
  const u=(dx*c+dz*s)*scale[0]/f,v=(dy*ct+z*st)*scale[1]/f
  const col=w*(1+(w===256?-u:u))*.5+(i>=8&&i<16?1920-256:0),row=h*(1-v)*.5
  x0=Math.min(x0,col);x1=Math.max(x1,col);y0=Math.min(y0,row);y1=Math.max(y1,row)
 }
 return x+.5>=x0&&x+.5<=x1&&y+.5>=y0&&y+.5<=y1
}
async function collect(){
 const base=join(source,'edge-base'),trial=join(source,'edge-trial'),reference=join(trace,'proof-base')
 const sessions=[header(base,'base',files.base),header(trial,'trial',files.trial),header(reference,'base',first.files.trial)]
 const canvas=createCanvas(1920,1080).getContext('2d')
 const readPixels=async bytes=>{
  const image=await loadImage(bytes)
  assert.deepEqual([image.width,image.height],[1920,1080])
  canvas.drawImage(image,0,0)
  return canvas.getImageData(0,0,1920,1080).data
 }
 const results=[]
 for(const [i,id]of ids.entries()){
  const pair=[base,trial].map(dir=>read(join(dir,id+'.png')))
  const digests=pair.map(sha)
  const row={id,digests,delta:[],panels:[]}
  results.push(row)
  if(pair[0].equals(pair[1]))continue
  const [a,b]=await Promise.all(pair.map(readPixels))
  for(let p=0;p<a.length;p+=4){
   const d=Math.max(Math.abs(a[p]-b[p]),Math.abs(a[p+1]-b[p+1]),Math.abs(a[p+2]-b[p+2]))
   if(d)row.delta.push([p/4%1920,Math.floor(p/(4*1920)),d])
  }
  const {sources,stream,values,inputs}=saved(join(reference,id+'.json.gz'))
  const commands=stream.map(r=>r.map(n=>values[n]))
  assert.equal(sha(JSON.stringify([sources,commands])),inputs)
  assert.equal(sessions[2].frames[i>>2].inputs[id].inputs,inputs)
  for(const [,count,,t,,,u,s,box]of commands){
   if(count!==12||t[0][0]!==256||t[0][1]!==128||!u.obj[0])continue
   if(Math.abs(box[0][0])<1.3||Math.abs(box[0][0])>1.6)continue
   const {obj,cam,turn,tilt,spin,roll,scale}=u
   row.panels.push({viewport:s.viewport,texture:t[2],box,obj,cam,turn,tilt,spin,roll,scale})
  }
 }
 return {sessions,results}
}
assert.equal(!!source,!!output)
assert.equal(!!trace,!!output)
const data=output?await collect():local('medicine-mirrors')
assert.deepEqual(data.sessions.map(s=>s.digest),[files.base.digest,files.trial.digest,first.files.trial.digest])
for(const [j,{frames}]of data.sessions.entries()){
 assert.equal(frames.length,17)
 for(const [i,f]of frames.entries()){
  assert.deepEqual([f.stop??13,f.w,f.h,f.group,f.j,f.msaa,f.samples,f.err,f.renderer],
   [13,1920,1080,'serviceedge',i*4,j===2,j===2?4:0,0,device.gl])
 }
}
assert.deepEqual(data.results.map(r=>r.id),ids)
const textures=new Set()
let changed=0,pixels=0,max=0
for(const {id,digests,delta,panels}of data.results){
 digests.forEach(digest)
 assert.equal(digests[0]===digests[1],delta.length===0)
 if(!delta.length)continue
 changed++
 assert.equal(panels.length,24,id)
 for(const [i,p]of panels.entries()){
  digest(p.texture);textures.add(p.texture)
  assert.deepEqual(p.viewport,i<16?[0,0,256,128]:[0,0,1920,1080])
  const [a,b]=p.box
  assert(Math.abs(a[0])>1.3&&Math.abs(a[0])<1.6&&b[0]-a[0]<.23)
  assert(a[1]>1.8&&b[1]<2.4&&a[2]<-5.7&&b[2]-a[2]<.08)
 }
 for(const point of delta){
  const [x,y,d]=point
  assert(x>=0&&x<1920&&y>=0&&y<1080&&d>=1&&d<=255)
  assert(panels.some((p,i)=>within(point,p,i)),id+' '+point)
  max=Math.max(d,max);pixels++
 }
}
assert.equal(textures.size,2)
assert(changed>0)
console.log(changed,'original NTU pairs changed',pixels,'pixels in projected mirror bounds, max code difference',max)
if(output)writeFileSync(output,gzipSync(JSON.stringify(data),{level:9}),{flag:'wx'})
