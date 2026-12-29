// Supplement the exact single-sample test with the unmodified game
// framebuffer and a second run tracing actual 4x MSAA submissions.
// Neither speed measurements nor the strict pixel test use this hook.
import assert from 'node:assert/strict'
import {readFileSync as read,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {gzipSync,gunzipSync} from 'node:zlib'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {measureWheel} from './axle-motion.mjs'
import {cameras} from './cameras.mjs'

const screen=process.argv[2]==='--screen'
const [root,repeats,second,out]=process.argv.slice(screen?3:2)
const sha=v=>createHash('sha256').update(v).digest('hex')
const hash=s=>assert.match(s,/^[0-9a-f]{64}$/)
const saved=name=>JSON.parse(gunzipSync(read(new URL(name+'.json.gz',import.meta.url))))
const phases=['base','trial'],groups=['axle','rotation','medicine']
const fixed=['partner0','partner2','cockpit0','cockpit2']
const positive='leftTurn0'
const sample={axle:[...fixed,positive],medicine:['sill2']}
const guard=[...fixed,...Object.keys(cameras('medicine'))]
// Independent second set of default-AA submissions. Require byte-for-byte
// equality with an unmodified reference render for any difference larger
// than one output level. Keep both original captures in the record.
const witnesses={axle:['partner0','cockpit2',positive],medicine:['school1','wing2']}
const rounds=12
function readWitnesses(folder,side){
 const name='proof-'+side
 const result=reader(folder,side,name)
 const images={}
 for(const {inputs} of result.frames)for(const key of Object.keys(inputs)){
  assert(!Object.hasOwn(images,key))
  const bytes=read(join(folder,name,key+'.png'))
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[1920,1080])
  images[key]=sha(bytes)
 }
 return {...result,images}
}
function auditWitnesses(sessions){
 const seen=new Map()
 assert.equal(sessions.length,phases.length)
 const expected=Object.entries(witnesses).flatMap(([group,ids])=>{
  const keys=Array.from({length:rounds},(_,i)=>ids.map(id=>id+'-run-'+i)).flat()
  return Array.from({length:Math.ceil(keys.length/4)},(_,i)=>[group,i*4,keys.slice(i*4,i*4+4)])
 })
 for(const [side,{digest,hardware,frames,images}]of sessions.entries()){
  assert.equal(digest,files[phases[side]].digest)
  assert.deepEqual(hardware,device)
  assert.deepEqual(Object.keys(images),expected.flatMap(v=>v[2]))
  assert.equal(frames.length,expected.length)
  for(const [k,f]of frames.entries()){
   const [group,j,ids]=expected[k]
   assert.deepEqual([f.group,f.j,f.msaa,f.samples,f.w,f.h,f.err,f.renderer],[group,j,true,4,1920,1080,0,device.gl])
   assert.deepEqual(Object.keys(f.inputs),ids)
   for(const key of ids){
    const id=key.split('-run-')[0]
    assert(Object.hasOwn(cameras(group),id))
    const {inputs,rgba,vertices,draws}=f.inputs[key]
    hash(inputs);hash(rgba);hash(images[key])
    assert(Number.isSafeInteger(vertices)&&Number.isSafeInteger(draws)&&vertices>draws&&draws>0)
    if(!seen.has(key))seen.set(key,[inputs,vertices,draws,rgba,images[key]])
    else{
     const [before,count,calls,pixels,png]=seen.get(key)
     if(id===positive){
      assert.notEqual(inputs,before)
      assert(vertices>count)
      assert.notEqual(rgba,pixels)
      assert.notEqual(images[key],png)
     }else assert.deepEqual([inputs,vertices,draws],[before,count,calls],key)
    }
   }
  }
 }
 assert.equal(seen.size,rounds*5)
 return new Set(Object.values(witnesses).flat().filter(id=>id!==positive))
}
const poses={...cameras('axle'),...cameras('rotation')}
function traceCameras(group,selection=sample,count=6){
 const rows=cameras(group)
 return Object.fromEntries(Array.from({length:count},(_,i)=>
  selection[group].map(id=>[id+'-run-'+i,rows[id]])).flat())
}
if(root==='--cameras'){
 assert(!out&&sample[repeats]&&(!second||second==='witness'))
 const views=second?traceCameras(repeats,witnesses,rounds):traceCameras(repeats)
 writeFileSync(1,JSON.stringify({basis:'4de2f0be9f49e7663548274d5773c10fa4a96720',city:'sg',group:repeats,cameras:views}))
 process.exit(0)
}
assert.equal(!!root,!!out)
assert.equal(!!repeats,!!out)
assert.equal(!!second,!!out)
const study=screen?'axle-screen':'axle'
const {device,files}=saved('../materials/'+study)
function reader(folder,variant,tag){
 const path=join(folder,tag)
 const meta=JSON.parse(read(path+'-server.log','utf8').split('\n')[0])
 assert.equal(sha(JSON.stringify(meta.hash)),meta.digest)
 assert.deepEqual({digest:meta.digest,hash:meta.hash},files[variant])
 assert.equal(meta.variant,variant)
 const [hardware,...frames]=read(path+'.log','utf8').trim().split('\n').map(JSON.parse)
 return {digest:meta.digest,hardware,frames}
}
async function collect(){
 const paths=phases.map(s=>join(root,'axle-'+s+'-gpu'))
 const direct=phases.map(s=>reader(root,s,'axle-'+s+'-gpu'))
 const trace=phases.map(s=>readWitnesses(repeats,s))
 const wheel=await measureWheel(...paths,'png')
 const controls=[]
 const g=createCanvas(1920,1080).getContext('2d')
 const raster=async b=>{
  const image=await loadImage(b)
  assert.deepEqual([image.width,image.height],[1920,1080])
  g.drawImage(image,0,0)
  return g.getImageData(0,0,1920,1080).data
 }
 for(const id of guard){
  const pair=paths.map(p=>read(join(p,id+'.png')))
  const digests=pair.map(sha)
  let count=0,max=0
  if(!pair[0].equals(pair[1])){
   const [a,b]=await Promise.all(pair.map(raster))
   for(let i=0;i<a.length;i+=4){
    const d=Math.max(...[0,1,2,3].map(k=>Math.abs(b[i+k]-a[i+k])))
    if(d){count++;max=Math.max(max,d)}
   }
  }
  controls.push({id,digests,count,max})
 }
 const camerasUsed=Object.fromEntries(Object.keys(sample).map(g=>[g,traceCameras(g)]))
 const extra=phases.map(side=>readWitnesses(second,side))
 const poses=Object.fromEntries(Object.keys(witnesses).map(g=>[g,traceCameras(g,witnesses,rounds)]))
 return {direct,trace,wheel,controls,camerasUsed,extra,poses}
}
const data=root?await collect():saved(study+'-samples')
const {direct,trace,wheel,controls,camerasUsed}=data
const additional=auditWitnesses(data.extra)
assert.deepEqual(data.poses,Object.fromEntries(Object.keys(witnesses).map(g=>[g,traceCameras(g,witnesses,rounds)])))
const records=[{},{}]
for(const [runs,probe] of [[direct,false],[trace,true]]){
 assert.equal(runs.length,2)
 const views=probe?Object.keys(sample):groups
 const batches=views.flatMap(group=>{
  const shots=Object.keys(probe?traceCameras(group):cameras(group))
  if(probe)assert.deepEqual(camerasUsed[group],traceCameras(group))
  return Array.from({length:Math.ceil(shots.length/4)},(_,i)=>[group,i*4,shots.slice(i*4,i*4+4)])
 })
 for(const [side,{hardware,frames,digest}]of runs.entries()){
  assert.deepEqual(hardware,device)
  assert.equal(digest,files[phases[side]].digest)
  assert.equal(frames.length,batches.length)
  if(probe){
   assert.deepEqual(Object.keys(runs[side].images),batches.flatMap(b=>b[2]))
   Object.values(runs[side].images).forEach(hash)
  }
  for(const [k,f]of frames.entries()){
   const [group,j,ids]=batches[k]
   assert.deepEqual([f.group,f.j,f.w,f.h,f.err,f.renderer],[group,j,1920,1080,0,device.gl])
   assert.deepEqual([f.msaa,f.samples],[true,4])
   if(!probe)continue
   assert.deepEqual(Object.keys(f.inputs),ids)
   for(const id of ids){
    const p=f.inputs[id]
    hash(p.inputs);hash(p.rgba)
    assert(Number.isSafeInteger(p.draws)&&Number.isSafeInteger(p.vertices)&&p.draws>0&&p.vertices>p.draws)
    records[side][id]=p
   }
  }
 }
}
let same=0,distinct=0
for(const [id,before] of Object.entries(records[0])){
 const after=records[1][id]
 if(id.startsWith(positive+'-')){
  assert.notEqual(before.inputs,after.inputs)
  assert.notEqual(before.rgba,after.rgba)
  assert(after.vertices>before.vertices)
  distinct++
 }else{
  assert.deepEqual([before.inputs,before.draws,before.vertices],[after.inputs,after.draws,after.vertices],id)
  same++
 }
}
assert.deepEqual([same,distinct],[30,6])
assert.deepEqual([wheel.w,wheel.h],[1920,1080])
assert.deepEqual(wheel.hashes.map(r=>r[0]),Object.keys(poses))
for(const [id,a,b]of wheel.hashes){
 hash(a);hash(b)
 if(!fixed.includes(id))assert.notEqual(a,b)
 else assert.deepEqual([a,b],controls.find(c=>c.id===id).digests)
}
assert.deepEqual(wheel.signs.map(s=>s.name),['board0','board2'])
assert(wheel.signs.every(s=>s.changed===0&&s.bright>1920*1080*.008))
assert.deepEqual(Object.keys(wheel.tracks),['0','2'])
assert.equal(wheel.travel.length,2)
for(const [i,rows] of Object.values(wheel.tracks).entries()){
 const t=wheel.travel[i]
 const delta=k=>rows.at(-1)[k]-rows[0][k]
 assert.deepEqual(rows.map(r=>r.frame),Array.from({length:25},(_,j)=>j))
 assert(rows.every((r,j)=>r.count>18&&Math.abs(r.px-r.cx)<3&&Math.abs(r.py-r.cy)<3&&(!j||rows[j-1].px<r.px)))
 assert(rows[12].py>rows[0].py+66&&rows[12].py>rows.at(-1).py+97.5)
 assert(Math.abs(t.actual-delta('px'))<.011&&Math.abs(t.expected-delta('cx'))<.011)
 assert(t.rotation===90&&t.expected>437&&t.expected<439&&Math.abs(t.actual-t.expected)<4.5)
}
assert.deepEqual(controls.map(c=>c.id),guard)
// Preserve the rejected third study, including the two sets of raw
// witnesses. The same assertions below must still fail for this file.
if(screen){
 const {digests:[base,trial],count,max}=controls[0]
 const matches=(batch,index,hash)=>Object.entries(batch[index].images)
  .filter(([key,png])=>key.startsWith('partner0-run-')&&hash===png).length
 assert.equal(count,10)
 assert(max>1)
 assert.deepEqual([matches(trace,1,base),matches(trace,0,trial)],[0,5])
 assert.deepEqual([matches(data.extra,1,base),matches(data.extra,0,trial)],[1,11])
 console.log('Third study, partner0 pixels and peak',count,max)
 if(out)writeFileSync(out,gzipSync(JSON.stringify(data),{level:9}),{flag:'wx'})
}
for(const {id,digests,count,max} of controls){
 assert.equal(digests.length,2)
 digests.forEach(hash)
 assert(Number.isSafeInteger(count)&&count>=0)
 assert.equal(digests[0]===digests[1],count===0)
 if(!count)assert.equal(max,0)
 else{
  assert(additional.has(id),id)
  assert(count<=20&&max>=1,id)
  if(max>1){
   // Both endpoints must recur as entire original PNGs on the
   // opposite build. No alternate colour tolerance is inferred.
   for(const [side,target]of digests.entries()){
    const reverse=Object.entries(trace[1-side].images).filter(([name])=>name.startsWith(id+'-run-'))
    assert.equal(reverse.length,6)
    assert(reverse.some(([,png])=>png===target),id+' has no matching opposite-build frame')
   }
   const exact=Object.entries(data.extra[0].images).filter(([name,png])=>name.startsWith(id+'-run-')&&png===digests[1])
   assert(exact.length>=2,id+' production candidate missing in repeated original renders')
   console.log(id,count,'pixels, maximum',max,'candidate matches',exact.length,'whole original frames')
  }
 }
}
console.log('Production frame pairs',wheel.hashes.length+guard.length-fixed.length,'rotation',wheel.travel.map(t=>t.actual))
console.log('4x MSAA controls',controls.filter(r=>r.count).map(r=>[r.id,r.count,r.max]),'matched input pairs',same,'positive pairs',distinct)
if(out&&!screen)writeFileSync(out,gzipSync(JSON.stringify(data),{level:9}),{flag:'wx'})
