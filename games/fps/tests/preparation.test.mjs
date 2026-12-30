import assert from 'node:assert/strict'
import {once} from '../dist/preparation.js?v=2.22.40'
import {createResolutionController} from '../dist/resolution-controller.js?v=2.22.40'
import {createRenderDiagnostics} from '../dist/render-diagnostics.js?v=2.22.40'
let calls=0
const fn=()=>++calls
const a=once('a',fn)
assert.equal(a,once('a',fn));assert.equal(await a,1)
assert.equal(await once('a',fn),1);assert.equal(calls,1)
await assert.rejects(once('b',()=>Promise.reject(Error('missing'))),/missing/)
assert.equal(await once('b',fn),2)
let aborted=false
await assert.rejects(once('slow',signal=>new Promise(()=>signal.addEventListener('abort',()=>aborted=true)),4),/超时/)
assert(aborted);assert.equal(await once('slow',fn),3)
const budget={min:.52,max:1.12}
for(const improves of [true,false]){
 const c=createResolutionController()
 let scale=c.next(.94,.032,.85,budget)
 assert(Math.abs(scale-.752)<1e-5)
 for(let n=0;n<3;n++)scale=c.next(scale,improves?.016:.032,.85,budget)
 assert(Math.abs(scale-(improves?.752:.94))<1e-5)
 if(!improves)assert.equal(c.next(scale,.033,.8,budget),.94)
 assert.equal(c.next(scale,NaN,.8,budget),scale)
}
const none=createRenderDiagnostics({})
none.begin(true);none.end();assert.equal(none.gpuMs,-1)
let ready=false,reads=0,deleted=0
const gl={getExtension:name=>name.includes('timer')?{TIME_ELAPSED_EXT:10,GPU_DISJOINT_EXT:11}:null,
 getParameter:i=>i===11?false:'test',createQuery:()=>({}),beginQuery(){},endQuery(){},
 QUERY_RESULT_AVAILABLE:1,QUERY_RESULT:2,getQueryParameter(q,p){
  if(p===1)return ready
  assert(ready);reads++;return 2500000
 },deleteQuery(){deleted++}}
// Resolve the adapter only on demand unless the saved F8 option is on.
// Priming the label must never start a timer query inside scene setup.
let opens=0,labels=0
const probe={getContext(){
 opens++
 return {getExtension:()=>null,getParameter:()=>{labels++;return 'adapter'}}
}}
const disabled=createRenderDiagnostics(probe)
disabled.begin(false)
assert.equal(opens,0)
const early=createRenderDiagnostics(probe,true)
assert.equal(early.device,'adapter')
early.begin(true);early.end()
assert.equal(labels,1)
disabled.begin(true)
assert.equal(disabled.device,'adapter')
assert.equal(opens,2)
const run=createRenderDiagnostics({getContext:()=>gl})
for(let i=0;i<20;i++){run.begin(true);run.end()}
assert.equal(reads,0);ready=true
for(let i=0;i<6;i++){run.begin(true);run.end()}
assert.equal(run.gpuMs,2.5);run.clear();assert.equal(run.gpuMs,-1);assert.equal(deleted,3)
console.log('Request coalescing, failure retry, abort, resolution rollback and asynchronous timer passed.')
