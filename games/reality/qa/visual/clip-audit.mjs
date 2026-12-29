// Verify the actual commands for the main view and both mirrors. A drop
// is legal only when an entire vertex block is outside ONE clip plane.
// Everything left, including uniforms, attributes, texture uploads and
// shader inputs, has to be the same in the same order on the actual GPU.
import assert from 'node:assert/strict'
import {readFileSync as read,writeFileSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {cameras} from './cameras.mjs'
const wheel=process.argv[2]==='--wheels'
const [root,native,out]=process.argv.slice(wheel?3:2)
const sha=data=>createHash('sha256').update(data).digest('hex')
const fingerprint=x=>sha(JSON.stringify(x))
const unpack=file=>JSON.parse(gunzipSync(read(file)))
const saved=name=>unpack(new URL(name+'.json.gz',import.meta.url))
const layout=[[3,5126,false,32,0],[2,5126,false,32,12],[3,5126,false,32,20]]
const {device,files}=saved(wheel?'../materials/axle-screen':'../materials/medicine')
const first=saved(wheel?'../materials/axle-berth':'../materials/medicine-first')
const inputs={base:first.files.trial,trial:files.trial}
assert.deepEqual(first.device,device)
assert.deepEqual(first.files.base,files.base)
const fileKeys=Object.keys(inputs.base.hash)
assert.deepEqual(fileKeys,Object.keys(inputs.trial.hash))
assert.deepEqual(fileKeys.filter(k=>inputs.base.hash[k]!==inputs.trial.hash[k]),[wheel?'sg-fleet.js':'sg-traffic.js'])
const ids=Object.keys(cameras('serviceedge'))
const order=['base','trial']
const valid=v=>assert.match(v,/^[a-f0-9]{64}$/)
const finite=(v,n)=>assert(Array.isArray(v)&&v.length===n&&v.every(Number.isFinite))

function margin([,count,box,obj,cam,turn,spin,roll,tilt,scale]){
 assert(Number.isSafeInteger(count)&&count>=3&&count%3===0)
 for(const p of [obj,cam,...box])finite(p,3)
 finite(turn,4)
 for(const p of [spin,roll,tilt,scale])finite(p,2)
 assert(scale.every(x=>x>0))
 assert(box.length===2&&box[0].every((x,j)=>x<=box[1][j]))
 const [c,s,a,b]=turn,[cc,ss]=spin,[rc,rs]=roll,[ct,st]=tilt
 const tx=1/scale[0],ty=1/scale[1],nx=Math.hypot(tx,1),ny=Math.hypot(ty,1)
 // The vertex shader rotates each part around its own axes before
 // adding the local world origin. Evaluate the eight enclosing corners,
 // including the low back corner of the underbody shadow.
 const distances=[Infinity,Infinity,Infinity,Infinity,Infinity]
 for(let i=0;i<8;i++){
  const X=box[i&1][0],Y=box[i>>1&1][1],Z=box[i>>2&1][2]
  const lx=X*cc+Y*ss,ly=Y*cc-X*ss,rz=Z*rc+ly*rs
  const dx=lx*a-rz*b+obj[0]-cam[0],dy=ly*rc-Z*rs+obj[1]-cam[1],dz=rz*a+lx*b+obj[2]-cam[2]
  const z=dx*s-dz*c,f=z*ct-dy*st,h=dx*c+dz*s,v=dy*ct+z*st
  const q=[-f,(h-f*tx)/nx,(-h-f*tx)/nx,(v-f*ty)/ny,(-v-f*ty)/ny]
  for(let k=0;k<5;k++)distances[k]=Math.min(distances[k],q[k])
 }
 const clearance=Math.max(...distances)
 assert(clearance>.01,'clip guard '+clearance)
 return clearance
}
// A box straddling the border must never pass, even if its centre is
// outside. Likewise for a large box covering the entire viewport.
const probe=(x,range)=>[0,3,[[-range,-1,-1],[range,1,1]],[x,0,-10],[0,0,0],[1,0,1,0],[1,0],[1,0],[1,0],[1,1]]
assert.throws(()=>margin(probe(10.5,1)),/clip guard/)
assert.throws(()=>margin(probe(0,22)),/clip guard/)
assert(margin(probe(-16,1))>2.8)
function session(side,dir=join(root,'proof-'+side)){
 const h=JSON.parse(read(dir+'-server.log','utf8').split('\n')[0])
 assert.equal(h.variant,side)
 assert.equal(fingerprint(h.hash),h.digest)
 assert.deepEqual({hash:h.hash,digest:h.digest},inputs[side])
 const [hardware,...batches]=read(dir+'.log','utf8').trim().split('\n').map(JSON.parse)
 return {hardware,digest:h.digest,batches}
}
function readTrace(side,id,meta){
 const {stream,values,sources,...row}=unpack(join(root,'proof-'+side,id+'.json.gz'))
 assert.deepEqual(meta,row)
 const entries=stream.map(list=>list.map(i=>values[i]))
 assert.equal(fingerprint([sources,entries]),row.inputs)
 assert.equal(entries.length,row.draws)
 assert.equal(entries.reduce((n,e)=>n+e[1],0),row.vertices)
 return {program:fingerprint(sources),entries}
}
// Record the first, uninstrumented driver readbacks separately. Their
// pixels are diagnostic data, never a substitute for the exact PNG test.
async function readNative(){
 const {createCanvas,loadImage}=await import('@napi-rs/canvas')
 const ctx=createCanvas(1920,1080).getContext('2d')
 const dir=side=>join(native,'edge-'+side)
 const driver=order.map(side=>session(side,dir(side)))
 const images=[]
 for(const id of ids){
  const keys=[],planes=[]
  for(const side of order){
   const bytes=read(join(dir(side),id+'.png'))
   const img=await loadImage(bytes)
   assert.deepEqual([img.width,img.height],[1920,1080])
   ctx.drawImage(img,0,0)
   keys.push(sha(bytes))
   planes.push(ctx.getImageData(0,0,1920,1080).data)
  }
  const [a,b]=planes,levels={}
  for(let p=0;p<a.length;p+=4){
   assert.equal(a[p+3],b[p+3])
   const d=Math.max(Math.abs(a[p]-b[p]),Math.abs(a[p+1]-b[p+1]),Math.abs(a[p+2]-b[p+2]))
   if(d)levels[d]=(levels[d]??0)+1
  }
  images.push({id,keys,levels})
 }
 return {driver,images}
}
async function capture(){
 const sessions=order.map(side=>session(side))
 const result=[]
 for(const [n,id]of ids.entries()){
  const [a,b]=order.map((side,i)=>readTrace(side,id,sessions[i].batches[n>>2].inputs[id]))
  assert.equal(a.program,b.program)
  const retained=[],omitted=[]
  let j=0
  for(const [k,row] of a.entries.entries()){
   if(j<b.entries.length&&JSON.stringify(row)===JSON.stringify(b.entries[j])){
    retained.push(row);j++;continue
   }
   const [mode,count,,,,format,p,,box]=row
   assert.equal(mode,4)
   assert.deepEqual(format,layout)
   const skip=[k,count,box,p.obj,p.cam,p.turn,p.spin,p.roll,p.tilt,p.scale]
   try{margin(skip)}catch(error){
    console.error(id,k,j,p.obj,'different fields',row.map((v,i)=>JSON.stringify(v)===JSON.stringify(b.entries[j]?.[i])?null:i).filter(v=>v!==null))
    throw error
   }
   omitted.push(skip)
  }
  assert.equal(j,b.entries.length,id)
  assert.deepEqual(retained,b.entries,id)
  result.push({id,program:a.program,retained:fingerprint(retained),trial:fingerprint(b.entries),omitted})
 }
 return {sessions,result,...await readNative()}
}
assert.equal(!!root,!!out)
assert.equal(!!native,!!out)
const q=root?await capture():saved(wheel?'axle-clips':'medicine-clips')
assert.equal(q.sessions.length,2)
assert.equal(q.driver.length,2)
assert.deepEqual(q.images.map(o=>o.id),ids)
let changed=0,dots=0,maximum=0
for(const {keys,levels} of q.images){
 assert.equal(keys.length,2)
 keys.forEach(valid)
 assert.equal(keys[0]===keys[1],Object.keys(levels).length===0)
 if(keys[0]!==keys[1])changed++
 for(const [d,n] of Object.entries(levels)){
  assert(Number.isInteger(+d)&&+d>0&&+d<=255)
  assert(Number.isSafeInteger(n)&&n>0&&n<=1920*1080)
  maximum=Math.max(maximum,+d);dots+=n
 }
}
console.log('First native pass, non-identical pairs, pixels, peak channel delta',changed,dots,maximum)
assert.equal(ids.length,68)
for(const [side,{hardware,digest,batches}] of q.sessions.entries()){
 const driver=q.driver[side]
 assert.deepEqual([driver.hardware,driver.digest,driver.batches.length],[hardware,digest,batches.length])
 assert.deepEqual(hardware,device)
 assert.equal(digest,inputs[order[side]].digest)
 assert.equal(batches.length,17)
 for(const [i,g]of batches.entries()){
  const {inputs:traced,...plain}=g
  assert.deepEqual(driver.batches[i],plain)
  assert.deepEqual([g.group,g.j,g.w,g.h,g.err,g.renderer,g.msaa,g.samples],['serviceedge',i*4,1920,1080,0,device.gl,true,4])
  const names=ids.slice(i*4,i*4+4)
  assert.deepEqual(Object.keys(g.inputs),names)
  assert.deepEqual(Object.keys(g.calls),names)
  for(const id of names){
   const {draws,vertices,rgba,inputs}=g.inputs[id]
   assert.deepEqual(g.calls[id],[draws,vertices])
   assert(draws>0&&vertices>draws)
   valid(rgba);valid(inputs)
  }
 }
}
assert.deepEqual(q.result.map(r=>r.id),ids)
assert.equal(new Set(q.result.map(r=>r.program)).size,1)
let count=0,vertices=0,min=Infinity,kept=0
for(const [i,{id,program,retained,trial,omitted}]of q.result.entries()){
 valid(program);valid(retained)
 assert.equal(retained,trial)
 const [a,b]=q.sessions.map(s=>s.batches[i>>2].calls[id])
 let n=0,last=-1
 for(const row of omitted){
  assert(Number.isSafeInteger(row[0])&&row[0]>last&&row[0]<a[0])
  if(wheel){
   // Only an entire measured near or middle wheel is eligible.
   assert([10400,11360,3100,3580].includes(row[1]/3))
   for(const [x,y,z]of row[2])assert(Math.abs(x)<.18&&Math.abs(y)<.5&&Math.abs(z)<.5)
  }
  last=row[0]
  n+=row[1];min=Math.min(min,margin(row))
 }
 assert.deepEqual([a[0]-b[0],a[1]-b[1]],[omitted.length,n])
 count+=omitted.length;vertices+=n;kept+=b[0]
}
assert(count>0&&vertices>0)
console.log('4x MSAA, unchanged retained calls',kept,'removed',count,'vertices',vertices,'minimum clearance (m)',min)
if(out)writeFileSync(out,gzipSync(JSON.stringify(q),{level:9}),{flag:'wx'})
