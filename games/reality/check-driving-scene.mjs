// The game loads the settings button before the loader element. Reproduce
// this intermediate DOM without giving the probe a chance to create a GL
// context on a fresh 300 x 150 canvas.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {runInNewContext} from 'node:vm'
import drivingScene from './qa/materials/driving-scene.cjs'

const gl={getExtension:()=>({UNMASKED_RENDERER_WEBGL:1}),getParameter:n=>n===1?'hardware':null}
let probes=0
const city={width:300,height:150,getContext(){probes++;return gl}}
const elements={settings:{offsetWidth:90},city}
const page={
 performance:{timeOrigin:1},
 document:{getElementById:key=>elements[key],visibilityState:'visible'},
 window:{}
}
const probe=()=>runInNewContext('('+drivingScene.toString()+')(0)',page)
assert.equal(probe(),'loading')
const loader=elements.loader={hidden:false,offsetWidth:0}
assert.equal(probe(),'loading')
const state=page.window.realityRecovery={failed:false}
assert.equal(probe(),'loading')
loader.hidden=true
state.failed=true
assert.equal(probe().failed,true)
state.failed=false
page.performance.timeOrigin=0
assert.equal(probe(),'previous page')
page.performance.timeOrigin=2
loader.offsetWidth=1280
assert.equal(probe(),'loading')
assert.equal(probes,0)
loader.offsetWidth=0
// A genuinely completed but wrongly sized frame still fails validation.
const small=probe()
assert.deepEqual([small.w,small.h],[300,150])
city.width=1920;city.height=1080
const ready=probe()
assert.deepEqual([ready.w,ready.h,ready.visible,ready.renderer],[1920,1080,'visible','hardware'])
assert.equal(probes,2)
console.log('Driving measurements require a new page, a successful first paint and its actual canvas size')

// Keep the unsuccessful B203 baseline with its three complete time series.
// It reached a default-size canvas on navigation four. No elapsed sample
// from it can complete or replace a full five-scene pass.
const read=name=>JSON.parse(gunzipSync(readFileSync(new URL('./qa/materials/'+name+'.json.gz',import.meta.url))))
const {rows,device,digest,leg,stopped,gate,gpu}=read('cloud-start')
const reference=read('cloud-clock')
assert.equal(leg,'pair1-base')
assert.equal(digest,reference.files.base.digest)
assert.equal(createHash('sha256').update(JSON.stringify(reference.files.base.hash)).digest('hex'),digest)
assert.deepEqual(device,reference.device)
assert.deepEqual(stopped,{scene:'campus',ready:{visible:'visible',w:300,h:150,renderer:device.gl}})
assert.deepEqual(rows.map(r=>r.scene),['city','downtown','mirrors'])
assert.deepEqual(gate.map(v=>v.consecutive),[1,2])
assert.equal(gpu.length,142)
assert.equal(gpu.filter(([,use])=>use>=90).length,71)
assert.equal(reference.runs.length,6)
function checkSeries(rows){
 let total=0,pauses=0
 for(const [i,r]of rows.entries()){
  const {ready,count,duration,delta}=r
  assert.deepEqual([ready.visible,ready.w,ready.h,ready.renderer],['visible',1920,1080,device.gl])
  assert.equal(count,delta.length)
  assert(delta.every(t=>Number.isFinite(t)&&t>0)&&duration>=60000)
  assert(Math.abs(delta.reduce((a,b)=>a+b)-duration)<.01)
  const sorted=delta.toSorted((a,b)=>a-b),tail=sorted.slice(-Math.ceil(count*.01))
  assert.equal(sorted.at(-1),r.longest)
  assert.equal(1000/sorted[Math.ceil(count*.5)-1],r.median)
  assert(Math.abs(1000*tail.length/tail.reduce((a,b)=>a+b)-r.low)<1e-6)
  for(const pass of reference.runs){
   const row=pass.rows[i]
   assert.equal(row.scene,r.scene)
   assert.equal(row.query,r.query)
   assert.deepEqual(row.ready,ready)
   assert.notDeepEqual(row.delta,delta)
  }
  total+=count
  pauses+=delta.filter(t=>t>=500).length
 }
 return [total,pauses]
}
const [total,pauses]=checkSeries(rows)
assert.deepEqual([total,pauses],[19623,8])
console.log('Partial baseline archived separately',total,'intervals,',pauses,'at least 500 ms')

// The next series stopped during the fourth run, between mirrors and
// the end of campus. A CDP timeout provides no timings for that scene.
// Check the partial series on its own, never pool its rows into reference.
const interrupted=read('cloud-timeout')
assert.equal(interrupted.reason,'Error: Timeout Runtime.evaluate')
assert.deepEqual(interrupted.device,reference.device)
assert.deepEqual(interrupted.runs.map(r=>r.key),reference.runs.slice(0,4).map(r=>r.key))
let lastStart=0,elapsed=0,longFrames=0
const pressure=[]
for(const [n,leg]of interrupted.runs.entries()){
 const {key,digest,start,done,gate,monitor,rows,gpu}=leg
 const side=key.split('-')[1]
 assert.equal(digest,reference.files[side].digest)
 assert(start>lastStart&&start>=Date.parse(gate.at(-1).t))
 assert(n===3?done===null:done>start)
 lastStart=start
 assert.equal(rows.length,n===3?3:5)
 assert.equal(gpu.length,[222,203,180,234][n])
 assert(gpu.every(([,load])=>load>=0&&load<=100))
 if(n===0)assert.equal(monitor,null)
 else{
  const {utc,hist,partial}=monitor
  assert.equal(Boolean(partial),n===1)
  let below=0
  for(const [i,[time,dt,free]]of hist.entries()){
   assert(Number.isFinite(utc+time)&&dt>0&&free>=0)
   if(i)assert(time>hist[i-1][0])
   if(partial)assert(utc+time>=start&&utc+time<done)
   if(free<1024)below+=dt
  }
  pressure.push(below)
 }
 const [count,stalls]=checkSeries(rows)
 elapsed+=count
 longFrames+=stalls
}
assert.deepEqual(pressure,[64974,223350,165996])
assert.deepEqual([elapsed,longFrames],[121760,47])
console.log('Interrupted run kept separate',elapsed,'intervals,',longFrames,'at least 500 ms')

// External termination can occur between navigations. Keep complete rows
// for diagnosis and require a separate five-scene candidate measurement.
function checkPartial(name,key,counts,observations,limit){
 const partial=read(name)
 assert.equal(partial.code,143)
 assert.equal(partial.key,key)
 assert.deepEqual(partial.device,reference.device)
 assert.equal(partial.digest,reference.files.trial.digest)
 assert.equal(partial.gpu.length,observations)
 assert(partial.gpu.every(([,load])=>load>=0&&load<=100))
 assert.equal(partial.gate.length,6)
 assert(partial.gate.every(r=>r.free>=6144&&r.gpu<=15&&r.cpu<=50&&r.disk<=4&&r.reads<=1024))
 assert.deepEqual(partial.rows.map(r=>r.count),counts)
 const total=counts.reduce((n,q)=>n+q,0)
 assert.deepEqual(checkSeries(partial.rows),[total,0])
 assert(partial.rows.every(r=>r.longest<limit))
 console.log(name,'excluded',total,'intervals before termination')
 return partial.rows
}
checkPartial('cloud-interrupted','pair2-trial',[7801,7767,7764,7684],160,40)
const [{idleClock}]=checkPartial('cloud-resumed','pair1-trial',[7864],71,40)
assert.equal(idleClock.url,'about:blank')
assert.equal(idleClock.visible,'visible')
assert(idleClock.duration>=5000&&idleClock.intervals.every(v=>v>0))
assert(Math.abs(idleClock.intervals.reduce((a,b)=>a+b,0)-idleClock.duration)<.01)
