// Each session below stopped after four of the five scenes. Keep the full
// logs separately. Compare the common scenes against the complete pairs
// without inserting any of the partial samples into the release series.
import assert from 'node:assert/strict'
import {readFileSync as read,writeFileSync as write}from'node:fs'
import {join}from'node:path'
import {gunzipSync,gzipSync}from'node:zlib'
import {createHash}from'node:crypto'
const load=name=>JSON.parse(gunzipSync(read(new URL('./'+name+'.json.gz',import.meta.url))))
const [source,target,fullname='interchange-atlas']=process.argv.slice(2)
assert(['interchange-atlas','interchange-drive'].includes(fullname))
const last=fullname==='interchange-atlas'
const keyLost=last?'pair3-trial':'pair1-trial'
const {files,device,runs}=load(fullname)
function collect(folder){
 const log=name=>read(join(folder,name),'utf8').trim().split('\n').map(s=>JSON.parse(s))
 const [server]=log(keyLost+'-server.log')
 assert.equal(server.variant,'trial')
 assert.deepEqual({hash:server.hash,digest:server.digest},files.trial)
 const [hardware,...rows]=log(keyLost+'.log')
 return {hardware,rows,digest:server.digest}
}
const record=source?collect(source):load(fullname+'-interrupted')
assert.equal(record.digest,files.trial.digest)
assert.equal(createHash('sha256').update(JSON.stringify(files.trial.hash)).digest('hex'),record.digest)
assert.deepEqual(record.hardware,device)
assert.deepEqual(record.rows.map(r=>r.scene),['city','downtown','mirrors','campus'])
assert.deepEqual(runs.map(t=>t.key),['pair1-base','pair1-trial','pair2-trial','pair2-base','pair3-base','pair3-trial'])
const median=a=>a.toSorted((x,y)=>x-y)[1]
function low(row){
 const {delta,ready,count,duration}=row
 assert.deepEqual([ready.visible,ready.w,ready.h,ready.renderer],['visible',1920,1080,device.gl])
 assert(duration>=60000&&delta.length===count&&delta.every(t=>t>0))
 assert(Math.abs(delta.reduce((x,y)=>x+y)-duration)<1)
 if(row.scene!=='city')assert(row.after.travel>row.before.travel+1)
 const tail=delta.toSorted((x,y)=>x-y).slice(-Math.ceil(count/100))
 const fps=1000*tail.length/tail.reduce((x,y)=>x+y)
 assert(Math.abs(fps-row.low)<1e-6)
 return fps
}
const misses=[]
for(const [i,sample]of record.rows.entries()){
 const gains=[[],[]]
 for(const {key,rows}of runs){
  const r=rows[i]
  assert.equal(r.scene,sample.scene)
  assert.equal(r.query,sample.query)
  gains[Number(key.endsWith('-trial'))].push(low(key===keyLost?sample:r))
 }
 const [old,trial]=gains.map(median)
 if(trial<old*.9)misses.push(sample.scene)
 console.log('partial',sample.scene,sample.count,low(sample).toFixed(1),'paired',old.toFixed(1),trial.toFixed(1))
}
if(last)assert.deepEqual(misses,['city','downtown'])
else{
 const stalled=record.rows[0]
 assert.equal(stalled.count,5838)
 assert.equal(stalled.delta.filter(dt=>dt>=3000).length,3)
 assert.equal(Math.max(...stalled.delta).toFixed(1),'3011.8')
 console.log('Including the interrupted leg in place of its full repeat would miss:',misses)
}
if(source&&target)write(target,gzipSync(JSON.stringify(record),{level:9}),{flag:'wx'})
