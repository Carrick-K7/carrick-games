// Instrumented diagnostic on the eager-sign revision, not the later
// delivery with streamed signage. Results stay bound to those files.
// A recurring 4× MSAA variation outside the interchange. Keep the failed
// sequence intact, then compare matched GPU submissions and complete images.
// No tolerance, masking or replacement of any pixel in the original pair.
import assert from 'node:assert/strict'
import {readFileSync as read,writeFileSync as write,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {gzipSync,gunzipSync} from 'node:zlib'
import {checkInterchange} from './interchange-audit.mjs'
import {cameras} from './cameras.mjs'
import {readBrass,validateBrass} from './interchange-series.mjs'
import {series,validateSeries} from './repeat.mjs'

const sha=b=>createHash('sha256').update(b).digest('hex')
const saved=name=>JSON.parse(gunzipSync(read(new URL(name+'.json.gz',import.meta.url))))
const get=file=>JSON.parse(read(file))
const sides=['base','trial'],steps=['first','reverse','long']
const runs=['a-base','a-trial','b-trial','b-base','c-base','c-trial','d-trial','d-base']
const reference=cameras('tailor'),platform=cameras('boon')
const matchShot={brass0:reference.brass0,brass2:reference.brass2,control:platform['b03-line-0'],west:platform['b03-line-2']}
function paired(){
 const poses={}
 for(let j=0;j<4;j++)for(const [id,pos]of Object.entries(matchShot))poses[id+'-run-'+j]=pos
 return {city:'sg',group:'tailor',cameras:poses}
}
function daylight(){
 const poses={}
 for(let j=0;j<1024;j++)poses['brass-'+j]=reference.brass0
 return {city:'sg',group:'tailor',distinct:true,cameras:poses}
}

const [original,diagnostic,probe,run,packages,output]=process.argv.slice(2)
if(original==='--poses'){
 const data=diagnostic==='paired'?paired():diagnostic==='daylight'?daylight():null
 assert(data&&!probe)
 write(1,JSON.stringify(data))
 process.exit(0)
}
if(original)assert(probe&&run&&diagnostic&&packages)
else assert(!diagnostic&&!probe&&!run&&!packages&&!output)
function acquire(dir,id,side,compact){
 const file=join(dir,id)
 const [hardware,...batches]=read(file+'.log','utf8').trim().split('\n').map(JSON.parse)
 const {variant,hash,digest}=JSON.parse(read(file+'-server.log','utf8').split('\n')[0])
 assert.equal(variant,side)
 assert.equal(sha(JSON.stringify(hash)),digest)
 const keep=new Set(),frames=[]
 for(const row of batches)for(const [name,input]of Object.entries(row.inputs)){
  if(!compact||!keep.has(input.png)){
   const png=sha(read(join(file,name+'.png')))
   if(compact)assert.equal(png,input.png)
   keep.add(png)
   frames.push([name,png])
  }
 }
 assert.deepEqual(readdirSync(file).sort(),frames.map(([id])=>id+'.png').sort())
 return {hardware,digest,batches,frames}
}

function builds(side){
 const suffixes=['interchange-'+side+'-gpu','iterate-'+side,'reverse-'+side,'long/iterate-'+side]
 const pack=suffixes.map(name=>{
  const log=read(join(packages,name+'-server.log'),'utf8').trim().split('\n')
  const {variant,hash,digest,localBuild}=JSON.parse(log[0])
  assert.equal(variant,side)
  assert.deepEqual({hash,digest},files[side])
  const {html,result}=localBuild
  for(const name of ['singapore.html','render.js']){
   const expected='served '+result.base+name+' '+(html[name]??hash[name])
   assert(log.includes(expected),expected)
  }
  assert(!log.some(v=>v.startsWith('MISS ')))
  return localBuild
 })
 for(const entry of pack)assert.deepEqual(entry,pack[0])
 return pack[0]
}
function capture(){
 assert.deepEqual(get(join(run,'study.json')),daylight())
 const {city,group,cameras:poses}=get(join(probe,'../stream-'+probe.split(/[\\/]/).filter(Boolean).at(-1)+'.json'))
 assert.deepEqual({city,group,cameras:poses},paired())
 return {
  packed:{repeat:readBrass(packages),rows:get(join(packages,'interchange-control.json')).rows,
   station:get(join(packages,'interchange-png.json')).hashes},
  original:readBrass(original),trace:readBrass(diagnostic),
  controls:get(join(original,'interchange-control.json')).rows,
  hall:get(join(original,'interchange-png.json')),
  built:Object.fromEntries(sides.map(s=>[s,builds(s)])),
  matched:Object.fromEntries(sides.map(s=>[s,acquire(probe,'inputs-'+s,s,false)])),
  light:Object.fromEntries(runs.map(id=>[id,acquire(run,id,id.split('-')[1],true)]))
 }
}

function inspect(raw,side,names,compact){
 const {hardware,digest,batches,frames}=raw
 assert.deepEqual(hardware,device)
 assert.equal(digest,files[side].digest)
 assert.deepEqual(batches.map(row=>row.j),Array.from({length:names.length/4},(_,i)=>i*4))
 const samples=[]
 const known=new Set(),unique=[]
 const hashOK=h=>assert.match(h,/^[a-f0-9]{64}$/)
 for(const {w,h,renderer,group,err,msaa,samples:count,inputs}of batches){
  assert.deepEqual([w,h,renderer,group,err,msaa,count],[1920,1080,device.gl,'tailor',0,true,4])
  for(const [id,input]of Object.entries(inputs)){
   const {draws,vertices,rgba,inputs:state}=input
   assert.equal(id,names[samples.length])
   assert(Number.isInteger(draws)&&draws>0&&Number.isInteger(vertices)&&vertices>=3*draws)
   hashOK(rgba);hashOK(state)
   const png=compact?input.png:frames[samples.length][1]
   hashOK(png)
   if(!compact||!known.has(png))unique.push([id,png])
   known.add(png)
   samples.push({state,draws,vertices,png,rgba})
  }
 }
 assert.equal(samples.length,names.length)
 assert.deepEqual(unique,frames)
 return samples
}

function compare(left,right,changed=false){
 const command=({state,draws,vertices})=>[state,draws,vertices]
 if(changed){
  assert.notEqual(left.state,right.state)
  assert.notEqual(left.rgba,right.rgba)
  assert.notEqual(left.png,right.png)
 }else assert.deepEqual(command(left),command(right))
}

const {device,files}=saved('../materials/interchange-atlas')
const evidence=original?capture():saved('interchange-readback')
const {original:initial,trace,matched,light,controls,hall,built}=evidence
const {repeat,rows,station}=evidence.packed
assert.equal(files.trial.digest,'a71cb6c6e4576c012e8e7f8a3cbd32c9f99e64d9ff0fe38ad12d300e49932b38')
assert.deepEqual(station,hall.hashes)
assert.deepEqual(rows.map(row=>row.id),Object.keys(reference))
for(const r of rows)if(!['brass0','brass2'].includes(r.id)){
 assert.equal(r.count,0)
 assert.equal(r.diff,0)
 assert.equal(r.before,r.after)
}
checkInterchange(hall,{...cameras('boon'),...cameras('rail')})
assert.deepEqual(controls.map(r=>r.id),Object.keys(reference))
for(const r of controls){
 assert.equal(r.before,r.after)
 assert.equal(r.count,0)
 assert.equal(r.diff,0)
 assert.match(r.before,/^[0-9a-f]{64}$/)
}
for(const side of sides){
 const {source,inputs,result,html,count}=built[side]
 assert.equal(source,files[side].digest)
 assert.equal(inputs,Object.keys(files[side].hash).length)
 assert.equal(result.id,'reality')
 assert.equal(result.version,side==='base'?'2.16.0':'2.16.1')
 assert.match(result.revision,/^[0-9a-f]{40}$/)
 assert.match(result.digest,/^[0-9a-f]{64}$/)
 assert.equal(result.base,'/reality/releases/'+result.version+'/'+result.revision+'/')
 assert.equal(count,side==='base'?3600:3602)
 assert.deepEqual(Object.keys(html).sort(),['bantian.html','index.html','milestones.html','singapore.html'])
 for(const [name,h]of Object.entries(html)){
  assert.notEqual(h,files[side].hash[name])
  assert.match(h,/^[a-f0-9]{64}$/)
 }
}
assert.equal(built.base.result.digest,'6d7971fbbe83918fbbe7703fddae65c7f1a0550a2c63c67020dd7e52e3854734')
assert.equal(built.trial.result.revision,built.base.result.revision)
assert.deepEqual(Object.keys(matched),sides)
assert.deepEqual(Object.keys(light),runs)

// The original 48-pair result really does fail. Preserve its short and
// reverse series and require the unmodified assertion to still reject it.
validateSeries(initial.reverse,device,files,controls)
const modes=[0,2]
const support=run=>Object.fromEntries(modes.map(mode=>[mode,new Set(
 run.frames.filter(([id])=>id.endsWith('-'+mode)).map(([,sum])=>sum))]))
const referenceSet=support(initial.reverse.base)
const originalSets={base:new Set(),trial:new Set()}
let missing=0
for(const k of steps){
 const n=k==='long'?48:12
 assert.deepEqual(initial[k].info,series(n))
 for(const side of sides){
  const source=initial[k][side]
  assert.deepEqual(source.hardware,device)
  assert.equal(source.digest,files[side].digest)
  assert.deepEqual(source.batches.map(({j})=>j),Array.from({length:n/2},(_,i)=>4*i))
  for(const row of source.batches)assert.deepEqual(
   [row.w,row.h,row.group,row.samples,row.msaa,row.err,row.renderer],
   [1920,1080,'tailor',4,true,0,device.gl])
  assert.deepEqual(source.frames.map(v=>v[0]),Object.keys(initial[k].info.cameras))
  for(const [id,h]of source.frames){
   const mode=initial[k].info.cameras[id][5]
   if(!referenceSet[mode].has(h)){
    assert.equal(k,'long')
    assert.equal(mode,0)
    assert.equal(side,'trial')
    missing++
   }
   if(mode===0)originalSets[side].add(h)
  }
 }
}
assert.equal(missing,1)
assert.throws(()=>validateBrass(initial,device,files,controls),e=>
 e.code==='ERR_ASSERTION'&&e.actual instanceof Set&&e.expected instanceof Set&&
 e.actual.size===4&&e.expected.size===3)
// The instrumented short replay also has a distinct failure: in the
// original version's night view the reverse run returned only two states.
assert.throws(()=>validateBrass(trace,device,files,controls),e=>
 e.code==='ERR_ASSERTION'&&e.actual instanceof Set&&e.expected instanceof Set&&
 e.actual.size===2&&e.expected.size===3)
assert.equal(support(trace.reverse.base)[2].size,2)
assert.equal(support(trace.reverse.trial)[2].size,3)
for(const key of steps){
 assert.deepEqual(trace[key].info,series(key==='long'?48:12))
 for(const s of sides)for(const mode of modes){
  const seen=support(trace[key][s])[mode]
  for(const hash of seen)assert(referenceSet[mode].has(hash))
  if(key==='long')assert.deepEqual(seen,referenceSet[mode])
 }
}
// The built product is checked separately with the original controls.
validateBrass(repeat,device,files,rows)

const shots=Object.keys(paired().cameras)
const [old,now]=sides.map(side=>inspect(matched[side],side,shots,false))
for(const [i,name]of shots.entries())compare(old[i],now[i],!name.startsWith('brass'))
console.log('Matched GPU controls',shots.length/2,'pairs unchanged,',shots.length/2,'B3 positive controls changed')

// A native framebuffer and a PNG belong to the same exposure only if
// the pair was actually observed. No recombination across a tile seam.
const byPNG=new Map(),byFrame=new Map()
function bind(row){
 for(const [table,k,v]of [[byPNG,row.png,row.rgba],[byFrame,row.rgba,row.png]]){
  if(table.has(k))assert.equal(table.get(k),v)
  else table.set(k,v)
 }
}
const full={base:new Set(),trial:new Set()}
let pairs=0
for(const key of steps){
 const data=trace[key],ids=Object.keys(data.info.cameras)
 const [left,right]=sides.map(side=>inspect(data[side],side,ids,false))
 for(let i=0;i<ids.length;i++){
  compare(left[i],right[i])
  bind(left[i]);bind(right[i]);pairs++
  if(data.info.cameras[ids[i]][5]===0){
   full.base.add(left[i].png)
   full.trial.add(right[i].png)
  }
 }
}
assert.equal(pairs,144)
for(const [i,key]of shots.entries())if(key.startsWith('brass')){
 bind(old[i]);bind(now[i])
}
console.log('Day and night, matched submissions',pairs)
const sets={base:new Map(),trial:new Map()}
const keys=Object.keys(daylight().cameras)
for(const prefix of ['a','b','c','d']){
 const [a,b]=sides.map(side=>inspect(light[prefix+'-'+side],side,keys,true))
 for(let j=0;j<keys.length;j++){
  compare(a[j],b[j])
  for(const [side,sample]of [['base',a[j]],['trial',b[j]]]){
   bind(sample)
   const totals=sets[side]
   totals.set(sample.png,(totals.get(sample.png)||0)+1)
  }
 }
}
for(const side of sides){
 const totals=sets[side]
 assert.equal([...totals.values()].reduce((n,x)=>n+x,0),4096)
 const other=side==='base'?'trial':'base'
 for(const h of [...originalSets[other],...full[other]])assert(totals.has(h),side+' did not reproduce '+h)
 console.log(side,4096,[...totals].map(([h,n])=>h.slice(0,12)+' × '+n).join(', '))
}
assert.deepEqual(new Set(sets.base.keys()),new Set(sets.trial.keys()))
if(output)write(output,gzipSync(JSON.stringify(evidence),{level:9}),{flag:'wx'})
