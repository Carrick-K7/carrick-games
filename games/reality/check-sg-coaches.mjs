import assert from 'node:assert/strict'
import {coachAxles,coachLaunch,coachPlate,fleetSpecs} from './dist/sg-coaches.js'
const models=['B9TL','A95','A95-3','A22','Citaro','K230UB','BC12A04','LCK6126EVG']
assert.deepEqual(Object.keys(fleetSpecs).sort(),models.toSorted())
const seen=new Set()
for(const model of models){
 const axles=coachAxles(model)
 assert.equal(axles.length,models.indexOf(model)<3?3:2)
 assert(axles[0]<0&&axles[1]>0&&axles[1]-axles[0]>5)
 assert.deepEqual(axles,axles.toSorted((a,b)=>a-b))
 assert(coachLaunch[model]>1&&coachLaunch[model]<2.5)
 for(let i=0;i<24;i++){
  const run='179/0/'+(Date.UTC(2026,11,21,7)+i*180000)
  const number=coachPlate(model,run)
  assert.match(number,/^(SG|SBS) \d{4} [A-Z]$/)
  assert.equal(number,coachPlate(model,run))
  assert(!seen.has(number),number)
  seen.add(number)
 }
}
assert.deepEqual(coachAxles(),coachAxles('A22'))
console.log(models.length,'coach axle layouts and',seen.size,'repeatable game registrations')
