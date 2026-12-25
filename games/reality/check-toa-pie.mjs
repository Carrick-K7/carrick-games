// Drive each service using the PIE loop. Measure contact with the actual
// asphalt mesh under each tyre on the approach, crossing and descent.
import assert from 'node:assert/strict'
import {runLoop,route,saveReport} from './qa/service-check.mjs'
import {gradeContact} from './qa/grade-contact.mjs'
import {drivingDeck} from './dist/sg-net.js'
const scene=gradeContact(),trials=[]
for(const no of ['139','143','145','139A'])for(const auto of [false,true]){
 const b=route(no),roads=new Set()
 assert.deepEqual(b.list.slice(0,2).map(q=>q.id),['52009','52079'])
 const run=runLoop(b,{night:auto,auto,from:0,through:1,dt:1/60,sample(c){
  if(c.z<2050||c.z>2300||c.x<2877||c.x>2975)return
  const q=drivingDeck(c.x,c.z,c.elev-.073,c.h)
  assert(q,no+' misses PIE')
  roads.add(q.s[0])
  scene.sample(c,c.travel,no+'/'+Number(auto))
 }})
 for(const id of [129979,8841,6629,8842,11017])assert(roads.has(id),no+' skips '+id)
 assert.deepEqual(run.blocked,[])
 assert.deepEqual(run.fail,[])
 assert.equal(run.calls[1].id,'52079')
 trials.push({no,auto,roads:[...roads]})
}
const mesh=scene.measure()
assert(mesh.samples>39000)
assert.deepEqual(mesh.gaps,[])
saveReport({trials,mesh})
console.log('Toa Payoh PIE wheel projections',mesh.samples,'range (m)',mesh.low,mesh.high)
