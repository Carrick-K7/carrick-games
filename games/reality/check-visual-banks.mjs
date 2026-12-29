// The review poses are retained snapshots. Changing a building must not
// silently move its observer or resize its inspection stage.
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {cameras} from './qa/visual/cameras.mjs'
const pinned={
 sg:'704bcaf4d07717f364a21dac721aa31302005127a9380e374664faa40a1d7a14',
 sz:'d958db7f0639677f2a330be613f7995c8f7e6ad5982c9be237838dcba966b97b',
 street:'05f68ac6d436a5a82fdc2d98941f5d6665dd800e57e642e651ca55a290c464de'
}
for(const [key,locations] of Object.entries({sg:100,sz:60,street:9})){
 const bytes=readFileSync('qa/visual/'+key+'-poses.json')
 assert.equal(createHash('sha256').update(bytes).digest('hex'),pinned[key])
 const shots=cameras(key),poses=new Set()
 assert.equal(Object.keys(shots).length,locations*2)
 for(const [name,cam] of Object.entries(shots)){
  assert(/^[A-Za-z0-9_-]+$/.test(name))
  assert(cam.length===8&&cam.every(Number.isFinite)&&cam[6]>0)
  assert([0,2].includes(cam[5]))
  if(cam[5]===2)continue
  const night=shots[name.slice(0,-1)+'2']
  assert.deepEqual(night,cam.with(5,2))
  poses.add(JSON.stringify(cam))
 }
 assert.equal(poses.size,locations)
}
const fit=JSON.parse(readFileSync('qa/visual/studio-mm.json'))
for(const [city,amount] of Object.entries({sg:12,sz:15})){
 const ids=Object.keys(fit).filter(s=>s.startsWith(city+'-'))
 assert.equal(ids.length,amount)
 for(const id of ids)assert(fit[id].length===3&&fit[id].every(q=>Number.isInteger(q)&&q>0))
}
console.log('Visual fixtures: 160 city poses, nine street poses, 27 vehicle envelopes')
