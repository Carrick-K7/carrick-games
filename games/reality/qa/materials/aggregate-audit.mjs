// Audit the three unmodified drives in road-samples.mjs. With four
// source folders, verify every image, run FFmpeg and save a new ledger.
// With no arguments, just replay the thresholds from the stored ledger.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {gzipSync,gunzipSync} from 'node:zlib'
import {execFileSync} from 'node:child_process'
const [out,...folders]=process.argv.slice(2)
assert.equal(folders.length,out?4:0)
const digest=b=>createHash('sha256').update(b).digest('hex')
const sha=path=>digest(readFileSync(path))
const current=path=>sha(new URL('../../dist/'+path,import.meta.url))
function collect(dir){
 const branch=JSON.parse(readFileSync(join(dir,'capture.json')))
 for(const row of branch.shots){
  for(const s of Object.values(row.stills))assert.equal(sha(join(dir,s.file)),s.sha256)
  for(const s of row.motion)assert.equal(sha(join(dir,row.name,String(s.frame).padStart(3,'0')+'.png')),s.sha256)
  const raw=execFileSync('ffmpeg',['-v','error','-threads','1','-framerate','24','-i',join(dir,row.name,'%03d.png'),
   '-filter_threads','1','-vf','crop=144:96:538:542,format=yuv444p,signalstats,metadata=print:key=lavfi.signalstats.YDIF:file=-',
   '-f','null','-'],{encoding:'utf8'})
  row.delta=raw.split('\n').filter(line=>line.startsWith('lavfi.signalstats.YDIF=')).map(s=>Number(s.split('=')[1]))
 }
 return branch
}
const logs=out?folders.map(collect):JSON.parse(gunzipSync(readFileSync(new URL('aggregate.json.gz',import.meta.url))))
assert.equal(logs.length,4)
const valid=h=>assert(/^[a-f0-9]{64}$/.test(h))
for(const record of logs){
 const {serviceDay,backend,width,height,speedMPS,fps,clipFrames,shots,sha256}=record
 assert.deepEqual([serviceDay,backend,width,height,speedMPS,fps,clipFrames],['2026-12-27','CPU WASM',1280,720,8,24,72])
 assert.deepEqual(shots.map(s=>s.name),['179-m900','179-s13','marina'])
 for(const h of Object.values(sha256))valid(h)
 assert.equal(sha256['record-27111.json'],logs[0].sha256['record-27111.json'])
 for(const [i,row] of shots.entries()){
  const original=logs[0].shots[i]
  for(const k of ['road','camera','route','dir','anchor'])assert.deepEqual(row[k],original[k])
  assert.equal(row.delta.length,72);assert.equal(row.delta[0],0)
  assert.equal(row.motion.length,72)
  for(const k of ['day','night','rain']){
   const {sha256,...rest}=row.stills[k]
   valid(sha256)
   for(const [key,value]of Object.entries(rest))assert.deepEqual(value,original.stills[k][key])
  }
  for(const [k,{frame,t,at,camera,road,sha256}]of row.motion.entries()){
   assert(k===frame&&Math.abs(t-frame/24)<1e-10&&Math.abs(at-row.anchor-t*8)<1e-6)
   const ref=original.motion[k]
   assert.deepEqual([camera,road],[ref.camera,ref.road])
   valid(sha256)
   assert(Number.isFinite(row.delta[k])&&row.delta[k]>=0)
  }
  assert.equal(row.stills.day.sha256,row.motion[0].sha256)
 }
}
const [before,grain,film,final]=logs
assert.equal(before.sha256['render.wasm'],grain.sha256['render.wasm'])
assert.notEqual(before.sha256['render.wasm'],final.sha256['render.wasm'])
assert.equal(film.sha256['render.wasm'],final.sha256['render.wasm'])
if(out)for(const path of ['render.wasm','sg-road.js','sg-asphalt.js']){
 assert.equal(current(path),final.sha256[path])
}
for(let i=0;i<3;i++){
 const stats=logs.map(o=>{
  const delta=o.shots[i].delta.slice(1)
  return {mean:delta.reduce((a,b)=>a+b,0)/71,peak:Math.max(...delta)}
 })
 console.log(final.shots[i].name,'mean and maximum adjacent Y differences',stats.map(o=>[o.mean.toFixed(3),o.peak]))
 assert(stats[3].mean<stats[0].mean&&stats[3].peak<stats[0].peak)
}
if(out)writeFileSync(out,gzipSync(JSON.stringify(logs),{level:9}),{flag:'wx'})
