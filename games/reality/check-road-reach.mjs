// Decode each published row as a consumer would. Check lane masks and
// dangling ends before a fresh complete traversal of all four modes.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {survey} from './qa/roads-reach.mjs'
const data=JSON.parse(gunzipSync(readFileSync('qa/roads-reach.json.gz')))
const rows=[
 ['car',575486,673238,324408,448488,451665,1628],
 ['taxi',575513,673280,324452,448528,451706,1628],
 ['bus',501550,579560,322317,389165,392028,2335],
 ['foot',749670,918522,467854,532869,532869,6706]
]
function stream(mode,key){
 const a=Buffer.from(data[mode][key],'base64')
 if(mode==='taxi'||mode==='bus'){
  const car=Buffer.from(data.car[key],'base64')
  for(let i=0;i<Math.min(a.length,car.length);i++)a[i]^=car[i]
 }
 return a
}
for(const [mode,count,moves,core,inside,outside,islands]of rows){
 const {summary:q,islands:list}=data[mode]
 assert.equal(q.count,count)
 assert.equal(q.moves,moves)
 assert.equal(q.weak,islands)
 assert.equal(list.length,islands)
 const tags=stream(mode,'status'),ends=stream(mode,'blocked')
 assert.equal(tags.length,q.n)
 assert.equal(ends.length,q.n)
 let open=0,main=0,enter=0,leave=0
 const why=[{},{}]
 for(let i=0;i<tags.length;i++){
  const t=tags[i]
  if(!t){assert(!ends[i]);continue}
  assert(t&1)
  open++
  if(t&32){assert.equal(t&88,24);main++}
  if(t&8)enter++
  if(t&16)leave++
  for(const k of [0,1]){
   const reason=ends[i]>>(4*k)&15
   assert.equal(reason===0,Boolean(t&(2<<k)))
   if(!reason)continue
   const name=data.reasons[reason]
   assert(name)
   why[k][name]=(why[k][name]||0)+1
  }
 }
 assert.deepEqual([open,main,enter,leave],[count,core,inside,outside])
 assert.deepEqual(q.why,why)
 for(const [i,size]of list){
  assert(size>0&&tags[i]&1)
  assert.equal(tags[i]&56,0)
 }
 const turns=stream(mode,'turns')
 assert.equal(turns.length,q.entries*2)
 if(mode==='foot'){
  assert(q.peakMM<=340)
  assert.equal(q.entries,0)
  for(let i=2;i<tags.length;i++){
   const forward=tags[i],backward=tags[i^1]
   assert.equal(Boolean(forward&8),Boolean(backward&16))
   assert.equal(Boolean(forward&2),Boolean(backward&4))
   assert.equal(ends[i]&15,ends[i^1]>>4)
  }
  continue
 }
 assert(q.peakMM<=1.1)
 let taken=0,examined=0
 for(let i=0;i<turns.length;i+=2){
  const value=turns.readUInt16LE(i)
  if(!value)continue
  ++examined
  if(value>>15)assert(data.reasons[value&32767])
  else taken++
 }
 assert.equal(examined,q.examined)
 assert.equal(taken,q.moves)
 for(const [i]of q.short)assert(tags[i]&1)
}
survey(data)
