import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {lots,pose,slot} from './dist/parking.js'
import {parkingGuide,referenceFor} from './dist/parking-guide.js'
const poses=[]
assert.deepEqual(Object.keys(parkingGuide).sort(),('NUS NTU SEN BAY ECP ORC PGL WDL SIN BNL JM16 W57 VAN CLD YMG HUA XUE GYY THS').split(' ').sort())
for(const [city,list]of Object.entries(lots))for(const l of list){
 const row=referenceFor(l)
 assert.equal(row.reviewed,l.id==='JM16'?'2026-12-27':'2026-12-26')
 assert(row.entry.length>6&&row.rule.length>5)
 if(city==='sg'){
  assert(Number.isFinite(row.gap)&&row.gap<420)
  assert(row.point.slice(2).every(id=>/^[nw]\d+$/.test(id)))
 }else{
  assert.equal(row.gap,null);assert.equal(row.height,null)
 }
 if(l.id==='JM16'){
  assert.equal(row.height,2.15)
  assert(l.approach&&row.rule.includes('仅模拟一层'))
  assert.deepEqual(row.point.slice(2),['w97801932','w1571989983','w1571989982','w1571989984'])
  continue // the saved 2.8.0 reference below predates this lot
 }
 for(const i of [1,2,3])for(const m of [false,true])for(const n of [false,true])poses.push([city,slot(l,i),m,n,pose(l,i,m,n)])
}
assert.equal(parkingGuide.W57[3],2.15)
assert.equal(parkingGuide.SIN[3],null,'old airport signage must not become a current restriction')
assert.equal(poses.length,204)
// a523a93c, parking.js in 2.8.0. Three bays times both orientations,
// both the start of the manoeuvre and its end. No current survey input.
assert.equal(createHash('sha256').update(JSON.stringify(poses)).digest('hex'),'5e8dad91e5c6558d98947d1aec2c5e14e388ef82bcc1b4af1a5338adf97b5a13')
console.log('17 original lots, 51 bays, 204 saved and manoeuvre poses unchanged since 2.8.0')
