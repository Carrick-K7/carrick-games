// A repeat check for the two brass close-ups on the RTX 5070. The same
// executable produces more than one PNG from an identical camera.
// Require the entire set of byte-exact images to recur on BOTH sides.
// Never mask a pixel, round a channel, or replace the original pair.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {cameras} from './cameras.mjs'

const ref=cameras('tailor')
const sha=b=>createHash('sha256').update(b).digest('hex')
export function series(n=12){
 const cameras={}
 for(let i=0;i<n;i++)for(const mode of [0,2])cameras['warm'+i+'-'+mode]=ref['brass'+mode]
 return {city:'sg',group:'tailor',cameras}
}
export function readSeries(root,label='iterate',n=12){
 const info=series(n)
 const source=JSON.parse(readFileSync(join(root,'warm.json')))
 assert.deepEqual([source.city,source.group,source.cameras],Object.values(info))
 const take=side=>{
  const path=join(root,label+'-'+side)
  const [hardware,...batches]=readFileSync(path+'.log','utf8').trim().split('\n').map(s=>JSON.parse(s))
  const {variant,hash,digest}=JSON.parse(readFileSync(path+'-server.log','utf8').split('\n')[0])
  assert.equal(variant,side)
  assert.equal(sha(JSON.stringify(hash)),digest)
  const frames=Object.keys(info.cameras).map(name=>[name,sha(readFileSync(join(path,name+'.png')))])
  return {hardware,digest,batches,frames}
 }
 return {info,base:take('base'),trial:take('trial')}
}
export function validateSeries(repeat,device,files,rows){
 assert.deepEqual(repeat.info,series())
 const sets={}
 for(const key of ['base','trial']){
  const {digest,batches,frames,hardware}=repeat[key]
  assert.deepEqual(hardware,device)
  assert.equal(digest,files[key].digest)
  assert.deepEqual(batches.map(q=>q.j),[0,4,8,12,16,20])
  for(const {group,renderer,w,h,err} of batches)
   assert.deepEqual([group,renderer,w,h,err],['tailor',device.gl,1920,1080,0])
  assert.deepEqual(frames.map(r=>r[0]),Object.keys(repeat.info.cameras))
  const setsByMode=sets[key]=[new Set(),null,new Set()]
  for(const [name,sum]of frames){
   assert(/^[0-9a-f]{64}$/.test(sum))
   setsByMode[repeat.info.cameras[name][5]].add(sum)
  }
 }
 for(const mode of [0,2]){
  const row=rows.find(r=>r.id==='brass'+mode)
  assert.deepEqual(sets.base[mode],sets.trial[mode])
  assert.equal(sets.base[mode].size,3)
  for(const sum of [row.before,row.after])assert(sets.base[mode].has(sum))
  assert.equal(row.count,row.diff)
  console.log('brass',mode,'first pair',row.count,'pixels, identical repeated SHA-256 sets',sets.base[mode].size)
 }
}
