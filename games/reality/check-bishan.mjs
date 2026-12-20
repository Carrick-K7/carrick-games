import assert from 'node:assert/strict'
import {checkTerminal} from './qa/check-terminal.mjs'
import {saveReport,round} from './qa/service-check.mjs'
import {inBlock,worldStop,distTo} from './dist/sg-net.js'
import {bishan} from './dist/sg-bishan.js'
const report=checkTerminal('53009',23,[
 ['50',0],['50',1],['52',0],['53',0],['53',0,'both','arrival'],['54',0],
 ['55',0],['56',0],['56',1],['58',0],['410W',0]
])
const original=round(distTo(worldStop('53009'),{x:3378.1,z:-27.9}))
assert.equal(original,57.59)
report.originalOffset=original
report.shifted=report.calls.filter(c=>!c.index&&['50','52','55','55B','57','58','59'].includes(c.no))
assert.equal(report.shifted.length,7)
assert(report.calls.every(c=>c.pinGap<41&&c.stand.startsWith('B')&&(+c.stand[1]<=2)===(c.index>0)))
const {x,z}=bishan.entry
assert(!inBlock(x,z,.15)&&inBlock(x-6,z,.15)&&inBlock(x,z,4.5))
report.rail={source:1699512719,exit:'D',x,z,hall:25531,link:report.walks[1].metres}
saveReport(report)
assert.deepEqual(report.geometry.contacts,[])
