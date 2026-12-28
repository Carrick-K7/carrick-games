// Recheck the delivered pilot record against the locked poses, material test
// and turntable. Does not rewrite fixtures or manufacture any screenshots.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {cameras} from './cameras.mjs'

const record=name=>JSON.parse(gunzipSync(readFileSync(new URL(name+'.json.gz',import.meta.url))))
const {shots,pilot,survey,webgl,wasm,models,base,version,preOptimization,earlySurvey,subset}=record('lobby-211')
assert.equal(base,'4de2f0be9f49e7663548274d5773c10fa4a96720')
assert.equal(version,'2.11.0')
const {files,device}=record('../materials/lobby-pool')
const earlier=record('../materials/lobby-lazy')
assert.deepEqual(earlier.files.base,files.base)
assert.deepEqual(Object.keys(preOptimization),['review-gpu','staged-sg','staged-sz'])
assert(Object.values(preOptimization).every(v=>v===earlier.files.trial.digest))
for(const [label,{hardware,digest}]of Object.entries(shots)){
 const original=label==='base'||label.startsWith('original-')
 assert.deepEqual(hardware,device)
 assert.equal(digest,files[original?'base':'trial'].digest)
}
const sha=/^[0-9a-f]{64}$/
for(const batch of [...survey,...earlySurvey,webgl,wasm]){
 const {rows,changed,group,w,h}=batch,poses=cameras(group)
 assert.deepEqual([w,h],batch===wasm?[1280,720]:[1920,1080])
 assert.deepEqual(rows.map(r=>r.id),Object.keys(poses))
 assert.deepEqual(changed,rows.filter(r=>r.count>0).map(r=>r.id))
 for(const row of rows){
  assert.deepEqual(row.cam,poses[row.id])
  assert(sha.test(row.before)&&sha.test(row.after))
  assert.equal(row.before===row.after,row.count===0)
  assert(row.count>=0&&row.diff>=row.count&&row.diff<=row.count*255)
 }
 if(group==='hall')assert.equal(changed.length,18)
 else if(earlySurvey.includes(batch)){
  assert(rows.every(r=>r.count===r.diff))
  assert.equal(rows.reduce((n,r)=>n+r.count,0),group==='sg'?23:1)
 }else{
  // Compare the full route with the full route, the subset with the
  // subset. A changed approach can affect the residency of distant LODs.
  const again=subset[group]
  assert.deepEqual(again.map(r=>r.k),changed)
  for(const {k,hash,full,recheck}of again){
   const row=rows.find(r=>r.id===k)
   assert.deepEqual(hash.slice(0,2),[row.before,row.after])
   assert(hash.every(s=>sha.test(s)))
   for(const sample of [full,recheck]){
    assert.equal(sample.count,sample.pixels.length)
    assert.equal(sample.max,Math.max(0,...sample.pixels.map(p=>p[2])))
   }
   assert.equal(full.count,row.count)
   assert.equal(full.pixels.reduce((n,t)=>n+t[2],0),row.diff)
   if(group==='sg')assert(full.max<=1&&recheck.max<=1)
   else{
    assert.equal(hash[2],hash[3])
    assert.equal(recheck.count,0)
    if(k.includes('fountain')){
     assert(full.max<=6)
     assert(full.pixels.every(([x,y])=>x>=1109&&x<=1111&&y>=552&&y<=555))
    }else assert(full.max<=1)
   }
  }
  assert.equal(rows.reduce((n,r)=>n+r.count,0),group==='sg'?71:13)
 }
}
const poses={...cameras('street'),...cameras('hall'),...cameras('slide')}
assert.deepEqual(pilot.hashes.map(r=>r[0]),Object.keys(poses))
const same=[]
for(const [name,before,after]of pilot.hashes){
 assert(sha.test(before)&&sha.test(after))
 if(before===after)same.push(name)
 const row=webgl.rows.find(r=>r.id===name)
 if(row)assert.deepEqual([before,after],[row.before,row.after])
}
assert.deepEqual(same,Object.keys(cameras('street')).filter(k=>!k.startsWith('B')))
for(const period of ['day','night']){
 const [flat,real]=pilot.tracks[period]
 for(const xs of [flat,real]){
  assert.equal(xs.length,25)
  assert(xs.every((v,i)=>!i||v<xs[i-1]))
 }
 const drift=xs=>xs[0]-xs.at(-1)
 assert(drift(flat)>780&&drift(flat)<805)
 assert(drift(real)>375&&drift(real)<390)
}
const fit=JSON.parse(readFileSync(new URL('./studio-mm.json',import.meta.url)))
assert.deepEqual(Object.keys(models).sort(),Object.keys(fit).sort())
const hashes=new Set()
for(const {rows} of Object.values(models)){
 assert.equal(rows.length,8)
 for(const {bounds:[l,t,r,b],n,sha256}of rows){
  assert(Math.min(l,t,1279-r,719-b)>=79)
  assert(sha.test(sha256)&&n>0)
  hashes.add(sha256)
 }
}
assert.equal(hashes.size,216)
console.log('2.11.0 record: 320 control pairs, 84 WebGL pairs, 18 WASM pairs and 216 studio views verified')
