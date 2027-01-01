// The first daytime pass had a short cluster of long frames. Preserve that
// entire pass and the two failed series. The timed series relates each
// measured sweep to its independent system trace. Do not pool the series,
// discard slow frames or use system samples to adjust the observed FPS.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {cameras} from './qa/visual/cameras.mjs'

const read=path=>JSON.parse(gunzipSync(readFileSync(new URL('qa/'+path+'.json.gz',import.meta.url))))
const {device,files}=read('materials/foyer')
const first=read('visual/foyer-motion')
const {samples}=read('materials/foyer-memory')
const extra=read('visual/foyer-repeat')
assert.equal(extra.length,2)
assert.equal(samples.at(-1).key,'sweep')
const history=[{pair:first,order:['base','trial'],...samples.at(-1)},...extra]
const independent=read('visual/foyer-separated')
const seen=new Set()
const entries=Object.entries(cameras('portico'))
let last=0
function preflight({ready,trace},clock=false){
 assert.equal(ready.length,clock?10:6)
 assert(Number.isSafeInteger(trace.utc)&&Number.isSafeInteger(trace.elapsed))
 for(const [i,point]of ready.entries()){
  assert(Number.isInteger(point.consecutive)&&point.consecutive>=i+1)
  const time=Date.parse(point.t)
  assert(time>last&&time<=trace.utc)
  const {free,cpu,gpu,disk,reads}=point
  assert([free,cpu,gpu,disk,reads].every(n=>Number.isFinite(n)&&n>=0))
  assert(free>=6144&&cpu<=(clock?30:50)&&gpu<=15&&disk<=4&&reads<=1024)
  last=time
 }
 assert(trace.hist.length>10&&trace.hist.at(-1)[0]<=trace.elapsed)
 let previous=0
 for(const [offset,dt,free]of trace.hist){
  assert([offset,dt,free].every(Number.isSafeInteger))
  assert(offset>previous&&dt>0&&free>=0&&Math.abs(offset-previous-dt)<=1)
  previous=offset
 }
 last=trace.utc+trace.elapsed
 return trace.elapsed
}
function audit(series,paired,clock=false){
 const observations=[],misses=[]
 assert.equal(series.length,3)
 for(const [index,rec] of series.entries()){
  const {pair,order}=rec
  assert.deepEqual(order,index===1?['trial','base']:['base','trial'])
  const total=paired?preflight(rec):0
  assert.equal(pair.path,'portico')
  let elapsed=0
  for(const side of order){
   const limit=paired?0:preflight(rec[side],clock)
   const start=elapsed
   let end=0
   const {digest,hardware,frames}=pair[side]
   assert.equal(digest,files[side].digest)
   assert.deepEqual(hardware,device)
   assert.deepEqual(frames.map(f=>f.mode),[0,2])
   for(const f of frames){
    const {group,mode,subset,w,h,visible,renderer,err,delta,duration}=f
    assert.deepEqual([group,w,h,visible,renderer,err],['portico',1920,1080,'visible',device.gl,0])
    assert.deepEqual(subset,entries.filter(([,cam])=>cam[5]===mode))
    assert.equal(subset.length,25)
    const id=createHash('sha256').update(JSON.stringify(delta)).digest('hex')
    assert(!seen.has(id))
    seen.add(id)
    assert(delta.length>0&&delta.length<f.frames)
    let ms=0
    const slow=[],stalls=[],cycles=[0,0,0,0]
    for(const dt of delta){
     assert(Number.isFinite(dt)&&dt>0)
     // Each traversal takes three seconds. A full round trip takes six.
     assert(ms<24000)
     if(dt>=16){
      cycles[Math.floor(ms/6000)]++
      slow.push(ms+dt)
     }
     if(dt>100)stalls.push([ms,ms+dt])
     ms+=dt
    }
    assert(duration>=24000&&Math.abs(ms-duration)<.01)
    elapsed+=duration
    const sorted=delta.toSorted((a,b)=>a-b),tail=sorted.slice(-Math.ceil(sorted.length*.01))
    const median=1000/sorted[Math.ceil(sorted.length*.5)-1]
    const low=1000*tail.length/tail.reduce((s,d)=>s+d,0)
    assert.equal(median,f.median)
    assert.equal(low,f.low)
    if(median<60||low<30)misses.push([index+1,side,mode])
    if(clock){
     const {utc,hist,elapsed:span}=rec[side].trace
     const offset=f.startedAt-utc
     // The second sweep also has its own five-second warm-up.
     assert(Number.isFinite(offset)&&offset-end>=5000&&offset+duration<=span)
     end=offset+duration
     const within=hist.filter(([t])=>t>=offset&&t<=end)
     assert(within.length>0)
     const free=Math.min(...within.map(r=>r[2]))
     // A sample may finish after the sweep and still cover its final
     // frame. Compare only the overdue portion of the 200 ms timer.
     // Overlap is diagnostic. The original frame list always counts.
     const ticks=hist.filter(([t,dt])=>t>offset&&t-dt<end)
     const gap=Math.max(...ticks.map(r=>r[1]))
     const overlap=stalls.filter(([a,b])=>ticks.some(([t,dt])=>
      dt>300&&t>offset+a&&t-dt+200<offset+b))
     console.log('Host min MiB / max gap ms / coincident stalls / stalls >100 ms',
      free,gap,overlap.length,stalls.length)
    }
    const range=slow.length?[slow[0],slow.at(-1)].map(Math.round):[]
    observations.push({side,mode,median,low})
    console.log(index+1,side,mode,delta.length,median.toFixed(1),low.toFixed(1),sorted.at(-1).toFixed(1),cycles,range)
   }
   if(!paired)assert(limit>=elapsed-start+2*5000)
  }
  if(paired)assert(total>=elapsed+4*5000)
 }
 return {observations,misses}
}
const prior=audit(history,true)
const separate=audit(independent,false)
console.log('Original pairs below 60 / 30',prior.misses,separate.misses)
if(process.argv.includes('--history')){
 assert.equal(seen.size,24)
 if(prior.misses.length||separate.misses.length)process.exitCode=1
}else{
 assert.deepEqual(prior.misses,[[2,'base',0],[2,'base',2]])
 assert.deepEqual(separate.misses,[[2,'trial',0]])
 const rated=audit(read('visual/foyer-timed'),false,true)
 assert.equal(seen.size,36)
 assert.deepEqual(rated.misses,[])
 const {observations}=rated
 for(const mode of [0,2]){
  for(const key of ['median','low']){
   const middle=side=>{
    const values=observations.filter(v=>v.side===side&&v.mode===mode).map(v=>v[key])
    assert.equal(values.length,3)
    return values.sort((a,b)=>a-b)[1]
   }
   const old=middle('base'),next=middle('trial')
   console.log('Portico',mode,key,old.toFixed(1),'to',next.toFixed(1),'FPS',100*next/old,'%')
   assert(next>=(key==='median'?120:60))
   assert(next/old>=(key==='median' ? .95 : .9))
  }
 }
}
