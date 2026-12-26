// The last express leg of 854e uses a short, curved flyover. Check the
// complete ascent, span and descent against the actual pavement mesh.
import assert from 'node:assert/strict'
import {runLoop,route,saveReport,db} from './qa/service-check.mjs'
import {gradeContact} from './qa/grade-contact.mjs'
import {drivingDeck} from './dist/sg-net.js'
const scene=gradeContact(),trials=[]
const [start]=db.roads[3987].deck,end=db.roads[8959].deck.at(-1)
for(const auto of [false,true]){
 const b=route('854e'),from=b.list.length-2
 assert.deepEqual(b.list.slice(from).map(q=>q.id),['72019','84009'])
 const roads=new Set()
 const r=runLoop(b,{night:auto,auto,from,through:from+1,dt:1/60,sample(c){
  if(c.x<start[1]||c.x>11300||c.z>Math.max(start[2],end[2]+end[4]*end[5])+2)return
  const q=drivingDeck(c.x,c.z,c.elev-.073,c.h)
  assert(q,'854e deck')
  if(![3987,8958,8959].includes(q.s[0]))return
  roads.add(q.s[0])
  scene.sample(c,c.travel,'854e/'+Number(auto))
 }})
 assert.deepEqual([...roads],[3987,8958,8959])
 assert.deepEqual(r.blocked,[])
 assert.deepEqual(r.fail,[])
 assert.equal(r.calls[1].id,'84009')
 trials.push({auto,roads:[...roads]})
}
const mesh=scene.measure()
console.log('854e PIE wheel projections',mesh.samples,mesh.low,mesh.high,mesh.gaps.length)
assert(mesh.samples>6000)
assert.deepEqual(mesh.gaps,[])
saveReport({trials,mesh})
