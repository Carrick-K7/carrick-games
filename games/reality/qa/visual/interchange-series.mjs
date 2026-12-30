// Default four-sample control. Keep the original pair, the short discovery
// run, the reversed 12-pair replication and every sample from a longer run.
// A centre-sampled exact match is checked separately by site-audit.mjs.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {series,readSeries,validateSeries} from './repeat.mjs'

export function readBrass(root){
 return {
  first:readSeries(root),
  reverse:readSeries(root,'reverse'),
  long:readSeries(join(root,'long'),'iterate',48)
 }
}

export function validateBrass(repeats,device,files,rows){
 const {first,reverse,long}=repeats
 function frames(run,n){
  assert.deepEqual(run.info,series(n))
  for(const side of ['base','trial']){
   const s=run[side]
   assert.deepEqual(s.hardware,device)
   assert.equal(s.digest,files[side].digest)
   assert.deepEqual(s.batches.map(a=>a.j),Array.from({length:n/2},(_,i)=>4*i))
   for(const {group,renderer,w,h,samples,msaa,err}of s.batches)
    assert.deepEqual([group,renderer,w,h,samples,msaa,err],['tailor',device.gl,1920,1080,4,true,0])
   assert.deepEqual(s.frames.map(a=>a[0]),Object.keys(run.info.cameras))
   for(const [,h]of s.frames)assert.match(h,/^[a-f0-9]{64}$/)
  }
 }
 frames(first,12)
 frames(reverse,12)
 frames(long,48)
 // Keep the unmodified gate on the independent reverse-order capture.
 validateSeries(reverse,device,files,rows)
 function sums(run,side,mode){
  return run[side].frames.filter(([id])=>run.info.cameras[id][5]===mode).map(a=>a[1])
 }
 for(const mode of [0,2]){
  const expected=new Set(sums(reverse,'base',mode))
  const unique=[]
  for(const side of ['base','trial']){
   const short=sums(first,side,mode),extended=sums(long,side,mode)
   assert.equal(short.length,12)
   assert.equal(extended.length,48)
   // A previously seen hash must also have recurred in both new runs
   // on both releases. One new byte value in any of them is a failure.
   for(const h of short)assert(expected.has(h))
   for(const start of [0,24])assert.deepEqual(new Set(extended.slice(start,start+24)),expected)
   unique.push(new Set(short).size)
  }
  console.log('brass',mode,'initial unique',unique,'reversed 12 and two 24-pair halves match all',expected.size,'hashes')
 }
}
