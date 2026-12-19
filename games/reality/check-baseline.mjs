import {strict as assert} from 'node:assert'
import {readFileSync as read} from 'node:fs'
import {createHash} from 'node:crypto'
import {createCanvas} from '@napi-rs/canvas'
import {frameDuration} from './dist/journey.js'
import {progress} from './dist/progress.js'
const base=JSON.parse(read('qa/v230/baseline.json'))
const sha=f=>createHash('sha256').update(read(f)).digest('hex')
for(const [f,v]of base.recordings)assert.equal(sha('qa/v230/'+f),v)
assert(read('qa/v230/results.log','utf8').includes('pass 804 end-to-end trips 26960 calls'))
for(const [f,v]of Object.entries(base.checksums))if(sha(f)!==v)console.log('Changed vs 2.3.0',f)
global.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {distanceStep}=await import('./dist/sg-service.js')
let worst=0,checks=0
const profiles=[...[12,30,60,120,144].map(n=>[1000/n]),[8,360,21,715,1720,9,15,380,69,15]]
for(const steps of profiles)for(const k of [30,60]){
 let clock=0,t=0,idx=0,x=0,z=0
 const trial={h:1.2436,v:k/3.6}
 while(t<60000){
  const next=Math.min(60000,t+steps[idx++%steps.length])
  let dt=frameDuration(t,next)
  t=next
  while(dt>1e-9){
   const slice=Math.min(dt,.028),[a,b]=distanceStep(trial,trial.v,0,slice)
   x+=a;z+=b;clock+=slice;dt-=slice
  }
 }
 const error=Math.abs(Math.hypot(x,z)-k/3.6*60)
 assert(error<1e-5&&Math.abs(clock-60)<1e-6)
 worst=Math.max(error,worst);checks++
}
console.log('SG constant speed trials',checks,'largest absolute error (m)',worst)
// Exercise the actual save-owner callbacks with three independent event queues.
// A simulated storage adapter makes delayed background writes deterministic.
const storage=new Map()
global.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}
function open(city,legacy){
 const events={},scope={hidden:false}
 global.document=scope
 global.window={addEventListener(k,cb){events[k]=cb}}
 const api=progress(city,legacy)
 return Object.fromEntries(Object.entries({read:api.read,write:api.write,focus:()=>events.pointerdown({isTrusted:true}),
   key:(e)=>events.keydown(e),hide:()=>scope.hidden=true,show:()=>scope.hidden=false})
   .map(([k,fn])=>[k,(...args)=>{global.document=scope;return fn(...args)}]))
}
for(const city of ['sz','sg']){
 const old=city==='sz'?'carrick.city.journey.v1':'carrick.sg.2'
 const save=base.fixtures[city],json=JSON.stringify(save)
 storage.set(old,json)
 const a=open(city,old);assert.equal(a.read(),json);assert(a.write(json));a.hide()
 const b=open(city,old);assert.equal(b.read(),json)
 const active={...save,car:{...save.car,travel:8846.1}}
 const current=JSON.stringify(active)
 assert(b.write(current))
 // Old binary keeps writing to its legacy key, former owner wakes in the background.
 for(let n=0;n<180;n++){storage.set(old,'stale');a.focus();assert(!a.write('older'))}
 a.show()
 for(const e of [{isTrusted:false},{isTrusted:true,repeat:true},{isTrusted:true,ctrlKey:true}]){a.key(e);assert(!a.write('stale'))}
 assert.equal(open(city,old).read(),current)
 a.focus();assert(a.write(current));assert(!b.write('old'))
 const restored=JSON.parse(open(city,old).read())
 assert.deepEqual(active,restored)
 assert.equal(storage.get('carrick.reality.last'),city==='sg'?'1':'0')
}
assert.equal(JSON.parse(storage.get('carrick.reality.sg.1')).car.parked,'WDL-02')
assert.equal(JSON.parse(storage.get('carrick.reality.sz.1')).car.parked,'CLD-03')
console.log('Two independent save slots, migration, 360 deferred ownership races, trusted input and reopen passed')
