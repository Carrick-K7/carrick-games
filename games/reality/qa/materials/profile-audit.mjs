// Recompute the paired trial from actual frame intervals. Use the same
// slowest-one-percent definition as qa/desktop-frames.cjs, including stalls.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'

const sample=process.argv[2]??'desktop'
assert(['desktop','initial','detail'].includes(sample))
const raw=readFileSync(new URL('./'+sample+'.json.gz',import.meta.url))
const {device,runs}=JSON.parse(gunzipSync(raw))
assert.equal(device.w,1920)
assert.equal(device.h,1080)
assert(device.gl.includes('RTX 5070'))
assert.deepEqual(runs.map(r=>r.key),['pair1-base','pair1-trial','pair2-trial','pair2-base','pair3-base','pair3-trial'])
const scenes=['city','downtown','mirrors','campus','underground']
const round=x=>Math.round(x*10)/10
const middle=xs=>xs.slice().sort((a,b)=>a-b)[1]
for(const name of scenes){
 const sets={base:[],trial:[]}
 const queries=new Set()
 for(const {key,rows} of runs){
  assert.deepEqual(rows.map(r=>r.scene),scenes)
  const {delta,count,duration,ready,query,before,after}=rows.find(r=>r.scene===name)
  assert.equal(ready.visible,'visible')
  assert.equal(ready.renderer,device.gl)
  assert(ready.w===device.w&&ready.h===device.h)
  assert.equal(delta.length,count)
  assert(duration>=24000&&delta.every(t=>t>0))
  assert(Math.abs(delta.reduce((s,t)=>s+t)-duration)<1)
  if(name!=='city')assert(after.travel>before.travel+1)
  queries.add(query)
  const sorted=delta.slice().sort((a,b)=>a-b),tail=sorted.slice(-Math.ceil(count*.01))
  const median=1000/sorted[Math.ceil(count*.5)-1]
  const low=1000*tail.length/tail.reduce((s,t)=>s+t)
  sets[key.split('-')[1]].push([median,low])
 }
 assert.equal(queries.size,1)
 const [original,trial]=[sets.base,sets.trial].map(set=>[0,1].map(i=>middle(set.map(r=>r[i]))))
 const change=trial.map((n,i)=>n/original[i])
 const goal=trial[0]>=60&&trial[1]>=30
 const retained=change[0]>=.95&&change[1]>=.9
 console.log(name,original.map(round),trial.map(round),change.map(k=>round((k-1)*100)),{goal,retained})
 if(!goal||!retained)process.exitCode=1
}
