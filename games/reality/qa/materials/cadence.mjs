// The desktop uses a variable frame cadence. Compare raw interval
// distributions without resampling or modifying the release thresholds.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'

const read=name=>JSON.parse(gunzipSync(readFileSync(new URL('./'+name+'.json.gz',import.meta.url))))
const name=process.argv[2]??'cloud'
assert(/^[a-z][a-z0-9-]+$/.test(name))
const {runs,device,files}=read(name)
const {alias,samples,pause}=read(name+'-memory')
assert.equal(alias,name)
assert.equal(samples.length,7)
assert.equal(runs.length,6)
const middle=v=>v.toSorted((a,b)=>a-b)[Math.ceil(v.length/2)-1]
function stats(intervals,duration){
 assert(intervals.length>0&&intervals.every(v=>Number.isFinite(v)&&v>0))
 assert(Math.abs(intervals.reduce((n,v)=>n+v,0)-duration)<.01)
 const ms=middle(intervals)
 const fixed=intervals.filter(dt=>Math.abs(dt-1000/144)<.16).length
 return [Number(ms.toFixed(1)),Number((100*fixed/intervals.length).toFixed(1))]
}
const old=name==='cloud-clock'
if(!old){
 const negative=read('cloud-clock')
 assert.deepEqual(negative.device,device)
 assert.deepEqual(negative.files,files)
 for(const run of negative.runs)for(const {rows}of runs)for(const [i,r]of rows.entries()){
  assert.deepEqual([r.scene,r.query],[run.rows[i].scene,run.rows[i].query])
  assert.notDeepEqual(r.delta,run.rows[i].delta)
 }
}
// A session ended after the first baseline, before its candidate started.
// Account for the gap separately from every browser frame.
if(pause){
 const {trial,observerExit}=pause
 assert.equal(observerExit,143)
 assert.equal(trial.length,149)
 let previous=samples[0].trace.utc+samples[0].trace.elapsed
 for(const {t,free,consecutive}of trial){
  const time=Date.parse(t)
  assert(previous<time&&time<Date.parse(samples[1].ready[0].t))
  assert(Number.isInteger(free)&&free>=0&&free<6144&&consecutive===0)
  previous=time
 }
 assert.equal(Math.max(...trial.map(r=>r.free)),5097)
 assert.deepEqual(runs[0].rows.map(r=>r.count),[8640,8638,8636,8639,8627])
 console.log('Pre-navigation readings during pause',trial.length)
}
// Keep timestamps on their own clock. Windows measures the preflight
// and the memory trace in ms. WSL writes whole-second start/done stamps.
// Require both independent timelines to span the entire driving sample.
let latest=0,previousEnd=0
for(const [i,{key,ready,start,done,trace}]of samples.entries()){
 assert.equal(key,i===6?'sweep':runs[i].key)
 assert.equal(ready.length,6)
 for(const [j,r]of ready.entries()){
  assert(Number.isFinite(r.free)&&r.free>=6144&&r.gpu!=null&&r.gpu<=15&&r.cpu<=50&&r.disk<=4&&r.reads<=1024)
  assert(r.consecutive>=j+1)
  const t=Date.parse(r.t)
  assert(t>latest)
  latest=t
 }
 const {utc,hist,elapsed}=trace
 assert(hist.length>10&&elapsed>=hist.at(-1)[0]&&utc>=latest)
 let below=0
 for(const [k,[time,dt,free]]of hist.entries()){
  assert(dt>0&&free>=0&&Number.isInteger(free))
  assert(!k||time>hist[k-1][0])
  if(free<1024)below+=dt
 }
 if(i===6){console.log('sweep',below,'ms below 1024 MiB');continue}
 const {rows}=runs[i]
 assert(start>previousEnd&&start<done&&done===Date.parse(runs[i].done))
 const recorded=rows.reduce((ms,row)=>ms+row.duration,0)
 assert(Math.min(done,utc+elapsed)-Math.max(start,utc)>=recorded)
 previousEnd=done
 latest=utc+elapsed
 assert.equal(rows.length,5)
 assert.deepEqual(rows.map(r=>r.scene),['city','downtown','mirrors','campus','underground'])
 const idle=rows[0].idleClock
 let before=null
 if(old)assert.equal(idle,undefined)
 else{
  assert.equal(idle.url,'about:blank')
  assert.equal(idle.visible,'visible')
  assert(idle.duration>=5000)
  before=stats(idle.intervals,idle.duration)
 }
 assert(rows.slice(1).every(r=>r.idleClock===undefined))
 const scene=rows.map(r=>{
  const {delta,duration,count}=r
  assert(duration>=60000&&delta.length===count)
  assert.equal(r.median,1000/middle(delta))
  return stats(delta,duration)
 })
 console.log(JSON.stringify({key,before,scene,below}))
}
