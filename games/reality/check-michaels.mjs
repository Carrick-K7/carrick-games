import assert from 'node:assert/strict'
import {checkTerminal} from './qa/check-terminal.mjs'
import {route,saveReport} from './qa/service-check.mjs'
import {distTo,worldStop} from './dist/sg-net.js'
const report=checkTerminal('52499',15,[
 ['21',0],['21',1],['124',1],['124',0],['125',0],['125',0,'both','arrival'],
 ['129',0],['129',1],['131',1],['131',0],['186',0],['186',1],['21',0,'both',66,2]
])
report.originalOffset=+distTo(worldStop('52499'),{x:3971.8,z:2603.5}).toFixed(2)
assert.equal(report.originalOffset,58.03)
report.departures=[]
for(const c of report.calls){
 const t=route(c.no,c.dir)
 if(!c.index){
  assert(t.reverseEnd>15&&t.reverseEnd<37)
  assert(t.list[1].id==='52451'&&t.list[1].d<490)
  report.departures.push([t.no,c.stand,+t.reverseEnd.toFixed(2),+t.list[1].d.toFixed(2)])
 }
}
assert.equal(report.departures.length,8)
assert(report.drives.filter(r=>r.calls[0].id==='52499').every(r=>r.reverse>15))
saveReport(report)
assert.deepEqual(report.geometry.contacts,[])
