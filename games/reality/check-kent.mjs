import assert from 'node:assert/strict'
import {checkTerminal} from './qa/check-terminal.mjs'
import {route,saveReport,round,db,busPose} from './qa/service-check.mjs'
import {distTo,worldStop,inBlock} from './dist/sg-net.js'
import {terminal} from './dist/sg-terminals.js'
const id='16009',runs=[
 ['95',0],['95',0,'both','arrival'],['10',0],['10',1],['33',0],['33',1],
 ['201',0],['201',0,'both','arrival'],['200',0,'both',21,2]
]
const report=checkTerminal(id,14,runs)
const original=round(distTo(worldStop(id),{x:-5619.4,z:6148.8}))
assert.equal(original,44.41)
report.old=original
report.originalCalls=['10/0','33/1','151/1','200/0','201/0','200A/0','33A/0','95B/0']
assert(report.calls.every(q=>q.pinGap<12&&q.stand==='KRT'))
const t=route('95')
assert(distTo(busPose(t,0),busPose(t,t.total))<.05)
assert(Math.cos(busPose(t,0).h-busPose(t,t.total).h)>.999)
assert.equal(terminal(id).stands.length,1)
const b=db.blocks[103003]
assert(inBlock(b[5],b[6],0))
report.lounge=[103003,round(b[5]),round(b[6])]
saveReport(report)
assert.deepEqual(report.geometry.contacts,[])
