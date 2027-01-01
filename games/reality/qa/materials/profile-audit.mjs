// Recompute the paired trial from actual frame intervals. Use the same
// slowest-one-percent definition as qa/desktop-frames.cjs, including stalls.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'

const sample=process.argv[2]??'desktop'
const sites={
 interchange:['index.html','sg-boon-fixtures.js','sg-boon-hall.js','sg-occlusion.js','sg-world.js'],
 foyer:['cloud-counter.js','cloud-foyer-art.js','cloud-foyer.js','cloud-park.js','cloud-travertine.js','index.html'],
 geometry:['detail-mesh.js','index.html','sg-cassette.js','sg-hardware.js','sg-lift-art.js','sg-mail.js','sg-vestibule.js','sg-world.js'],
 cloud:['cloud-bakehouse.js','cloud-oak.js','cloud-oven-art.js','cloud-park.js','cloud-pastries.js','geo.js','index.html','retail.js'],
 tarmac:['index.html','render.js','render.wasm','sg-aggregate.js','sg-busway.js','sg-chip.js','sg-road.js'],
 axle:['index.html','render.js','sg-a22-press.js','sg-a22-running.js','sg-fleet.js','sg-rubber.js'],
 'medicine-first':['index.html','sg-ntu-envelope.js','sg-ntu-light.js','sg-world.js'],
 medicine:['index.html','sg-ntu-envelope.js','sg-ntu-light.js','sg-traffic.js','sg-world.js'],
 deck:['index.html','sg-fleet.js','sg-hills.js','sg-jm16-light.js','sg-jm16-upper.js','sg-locals.js','sg-mscp.js','sg-world.js'],
 window:['geo.js','index.html','sg-aperture.js','sg-entry.js','sg-hardware.js','sg-interior.js','sg-jacket.js',
  'sg-lift-art.js','sg-pull.js','sg-tailor-art.js','sg-tailor.js','sg-world.js']
}
if(['axle-first','axle-berth','axle-screen'].includes(sample))sites[sample]=sites.axle
if(['tarmac-first','tarmac-berth'].includes(sample))sites[sample]=sites.tarmac
if(sample==='window-early')sites[sample]=sites.window
if(sample==='window-radius')sites[sample]=sites.window
if(sample==='deck-signs')sites[sample]=sites.deck.filter(f=>f!=='sg-hills.js')
if(['deck-radial','deck-first','deck-reserve'].includes(sample))sites[sample]=sites.deck.filter(f=>f!=='sg-fleet.js'&&f!=='sg-hills.js')
if(sample==='tarmac-clock')sites[sample]=sites.tarmac
if(sample==='interchange-eager')sites[sample]=sites.interchange
if(sample==='interchange-atlas')sites[sample]=sites.interchange
// The two earlier station profiles predate the world-space box test.
if(sample==='interchange'||sample==='interchange-drive')sites[sample]=['index.html','render.js',...sites.interchange.slice(1,3),'sg-map.js',...sites.interchange.slice(3)]
if(sample==='cloud-clock')sites[sample]=sites.cloud
if(sample==='geometry-eager')sites[sample]=sites.geometry
const site=Object.hasOwn(sites,sample)
assert(site||['desktop','initial','detail','streets','lobby','lobby-first','lobby-lazy','lobby-pool','lobby-cull'].includes(sample))
const raw=readFileSync(new URL('./'+sample+'.json.gz',import.meta.url))
const {device,runs,files,post}=JSON.parse(gunzipSync(raw))
assert.equal(device.w,1920)
assert.equal(device.h,1080)
assert(device.gl.includes('RTX 5070'))
assert.deepEqual(runs.map(r=>r.key),['pair1-base','pair1-trial','pair2-trial','pair2-base','pair3-base','pair3-trial'])
// The final arcade arrival direction changed after the paired trials.
// Keep the extra five scenes separate from the paired medians.
const measured=[...runs]
if(site||sample.startsWith('lobby')){
 for(const {hash,digest} of [files.base,files.trial]){
  assert.equal(createHash('sha256').update(JSON.stringify(hash)).digest('hex'),digest)
 }
 const names=new Set([...Object.keys(files.trial.hash),...Object.keys(files.base.hash)])
 assert.deepEqual([...names].filter(k=>files.trial.hash[k]!==files.base.hash[k]).sort(),site?sites[sample]:[
  'index.html',...(['lobby','lobby-pool','lobby-cull'].includes(sample)?['render.js']:[]),
  'sg-aperture.js','sg-brushed.js','sg-entry.js',
  ...(sample==='lobby'?['sg-grade-cache.js','sg-grades.js']:[]),
  'sg-lift-art.js','sg-lift-panel.js',
  ...(['lobby','lobby-cull'].includes(sample)?['sg-map.js']:[]),'sg-streets.js','sg-vestibule.js','sg-world.js',
  ...(sample==='lobby'?['sg/profiles.bin','singapore.html','singapore.js']:[])
 ])
}
if(sample==='streets'){
 assert.equal(post.key,'post-trial')
 for(const {hash,digest} of [files.base,files.trial,files.post]){
  assert.equal(createHash('sha256').update(JSON.stringify(hash)).digest('hex'),digest)
 }
 const names=Object.keys(files.trial.hash)
 assert.deepEqual(Object.keys(files.post.hash),names)
 assert.deepEqual(names.filter(k=>files.trial.hash[k]!==files.post.hash[k]),['sg-arrival.js'])
 measured.push(post)
}
const scenes=['city','downtown','mirrors','campus','underground']
const round=x=>Math.round(x*10)/10
const middle=xs=>xs.slice().sort((a,b)=>a-b)[1]
for(const name of scenes){
 const sets={base:[],trial:[],post:[]}
 const queries=new Set()
 for(const {key,rows} of measured){
  assert.deepEqual(rows.map(r=>r.scene),scenes)
  const {delta,count,duration,ready,query,before,after}=rows.find(r=>r.scene===name)
  assert.equal(ready.visible,'visible')
  assert.equal(ready.renderer,device.gl)
  assert(ready.w===device.w&&ready.h===device.h)
  assert.equal(delta.length,count)
  assert(duration>=24000&&delta.every(t=>t>0))
  if(site||sample==='lobby')assert(duration>=60000)
  assert(Math.abs(delta.reduce((s,t)=>s+t)-duration)<1)
  if(name!=='city')assert(after.travel>before.travel+1)
  queries.add(query)
  const sorted=delta.slice().sort((a,b)=>a-b),tail=sorted.slice(-Math.ceil(count*.01))
  const median=1000/sorted[Math.ceil(count*.5)-1]
  const low=1000*tail.length/tail.reduce((s,t)=>s+t)
  const group=key===post?.key?'post':key.split('-')[1]
  sets[group].push([median,low])
 }
 assert.equal(queries.size,1)
 const [original,trial]=[sets.base,sets.trial].map(set=>[0,1].map(i=>middle(set.map(r=>r[i]))))
 const change=trial.map((n,i)=>n/original[i])
 const goal=trial[0]>=60&&trial[1]>=30
 const retained=change[0]>=.95&&change[1]>=.9
 console.log(name,original.map(round),trial.map(round),change.map(k=>round((k-1)*100)),{goal,retained})
 if(!goal||!retained)process.exitCode=1
 if(sets.post.length){
  const [median,low]=sets.post[0]
  console.log('  final',round(median),round(low))
  if(median<60||low<30)process.exitCode=1
 }
}
