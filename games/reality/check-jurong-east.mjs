import assert from 'node:assert/strict'
import {checkTerminal} from './qa/check-terminal.mjs'
import {saveReport,round,route} from './qa/service-check.mjs'
import {distTo,worldStop} from './dist/sg-net.js'
const report=checkTerminal('28009',37,[
 ['51',1],['51',0],['52',1],['334',0],['98',0],['41',0],['49',0],['143',1],
 ['197',1],['197',0],['333',0],['333',0,'both','arrival'],['98',0,'both','arrival'],
 ['334',0,'both','arrival'],['49',0,'both','arrival'],['66',0,'both','arrival']
],{adjacent:true})
report.originalOffset=round(distTo(worldStop('28009'),{x:-8857.8,z:1914.6}))
report.shifted=report.calls.filter(c=>c.index&&c.no!=='197'&&c.no!=='333')
assert.equal(report.originalOffset,46.46)
assert.equal(report.shifted.length,15)
assert.equal(report.platforms.length,11)
assert(report.calls.every(c=>c.stand.startsWith(c.index?'A':'B')))
assert.equal(route('51',1).list[0].berth,'B1')
assert.equal(route('51').list.at(-1).berth,'A1')
assert.equal(report.walks.filter(w=>w.key.startsWith('bridge')&&w.metres>79).length,2)
report.pairs=report.drives.reduce((n,r)=>n+r.neighbours.pairs,0)
report.margin=Math.min(...report.drives.flatMap(r=>Object.values(r.neighbours.nearest).map(a=>a[0])))
saveReport(report)
assert(report.margin>.2)
assert.deepEqual(report.geometry.contacts,[])
