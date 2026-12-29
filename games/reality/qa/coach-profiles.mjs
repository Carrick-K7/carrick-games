// Bake the original grade algorithm over the pinned network. Keep inactive
// 179 paths for older service days. Each day gets fresh mutable road tiles.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {gzipSync,gunzipSync} from 'node:zlib'
import {createCanvas} from '@napi-rs/canvas'
import {campusDay} from './campus-day.mjs'
import {biologyDay} from '../dist/sg-biology.js'
import {busTrip,point,nearby,busHeight} from '../dist/sg-net.js'
import {serviceProfile} from '../dist/sg-grades.js'
import {installRoadProfiles,roadProfile,alignmentKey} from '../dist/sg-grade-cache.js'

const script=fileURLToPath(import.meta.url)
const [mode,out]=process.argv.slice(2)
const pick=(...args)=>execFileSync(process.execPath,[script,...args],{encoding:'utf8',maxBuffer:12e6})
const raw=()=>JSON.parse(gunzipSync(readFileSync('dist/sg/profiles.bin')))

// Independent broad phase. Keep the 3 by 3 tile order and enough overlap
// for the widest eligible strip. The shipped busHeight is checked at every
// sample and between samples, so a narrower set cannot silently pass.
const cells=new Map()
function candidates(x,z){
 const i=Math.floor(x/30),j=Math.floor(z/30),key=i+65536*j
 if(cells.has(key))return cells.get(key)
 const a=[]
 nearby(x,z,t=>{for(const s of t.r){
  const X=s[1],Z=s[2],u=X+s[3]*s[5],v=Z+s[4]*s[5]
  if(Math.max(X,u)<i*30-25||Math.min(X,u)>i*30+55||
     Math.max(Z,v)<j*30-25||Math.min(Z,v)>j*30+55)continue
  a.push(s)
 }})
 cells.set(key,a)
 return a
}
function pack(heights){
 const spans=[]
 for(let i=0;i<heights.length;i++)if(heights[i]!==0){
  const start=i
  while(heights[i+1])i++
  const bytes=Buffer.alloc(4*(i-start+1))
  for(let j=start;j<=i;j++)bytes.writeFloatLE(heights[j],4*(j-start))
  spans.push(start,bytes.toString('base64'))
 }
 return spans
}
async function scan(active,test){
 globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
 const {masks}=await import('../dist/sg-world.js')
 const db=campusDay(masks,active?biologyDay:undefined)
 const rows=[],lines=active?db.lines:db.lines.filter(l=>['179','179A','179B'].includes(l[0]))
 const cached=test?raw():null
 const keyObject={}
 if(test)installRoadProfiles(keyObject,cached)
 let samples=0,nonzero=0
 for(const line of lines){
  const trip=busTrip(line)
  assert(trip)
  const {heights,step}=serviceProfile(trip,point,candidates,db.roads)
  const key=alignmentKey(trip),runs=pack(heights)
  const row=[key,trip.total,heights.length-1,runs.length/2,runs]
  if(test){
   const grade=roadProfile(keyObject,trip)
   assert(grade,'Missing profile '+key)
   assert.equal(grade.step,step)
   assert.deepEqual(grade.heights,heights)
   assert.equal(roadProfile(keyObject,{...trip,detour:'trial'}),undefined)
   assert.equal(roadProfile(keyObject,{...trip,path:trip.path.with(0,trip.path[0]+.013)}),undefined)
   for(let i=0;i<heights.length;i++){
    if(heights[i]!==0)nonzero++
    for(const offset of [0,.5]){
     const t=Math.min(trip.total,step*(i+offset)),d=t/step,j=Math.min(heights.length-2,Math.floor(d))
     assert.equal(busHeight(trip,t),grade.heights[j]+(grade.heights[j+1]-grade.heights[j])*(d-j))
    }
   }
  }
  rows.push(row)
  samples+=heights.length
 }
 if(test){
  installRoadProfiles(db.roads,cached)
  for(const l of lines){
   const t=busTrip(l)
   const fail=()=>{throw Error('Did not use profile '+t.no+'/'+t.dir)}
   assert.deepEqual(serviceProfile(t,fail,fail,db.roads),roadProfile(keyObject,t))
  }
  return {lines:lines.length,samples,nonzero,keys:rows.map(r=>r[0])}
 }
 return rows
}
if(mode==='--rows'||mode==='--verify'){
 const active=out==='active'
 assert(active||out==='archive')
 process.stdout.write(JSON.stringify(await scan(active,mode==='--verify')))
}else if(mode==='--bake'){
 assert(out,'Choose a fresh output file')
 const rows=['active','archive'].flatMap(day=>JSON.parse(pick('--rows',day)))
 assert.equal(rows.length,new Set(rows.map(r=>r[0])).size)
 writeFileSync(out,gzipSync(JSON.stringify(rows),{level:9}),{flag:'wx'})
 console.log(rows.length,'route alignments')
}else{
 assert.equal(mode,undefined)
 const keys=[]
 for(const day of ['active','archive']){
  const {lines,samples,nonzero,keys:k}=JSON.parse(pick('--verify',day))
  assert.equal(lines,day==='active'?804:3)
  keys.push(...k)
  console.log(day,lines,'alignments,',samples,'samples,',nonzero,'nonzero')
 }
 assert.deepEqual(raw().map(r=>r[0]),keys)
}
