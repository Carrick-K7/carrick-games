import assert from 'node:assert/strict'
import {saveReport} from './qa/service-check.mjs'
import {apronSweeps} from './qa/hubs-apron.mjs'
import {yishun} from './dist/sg-yishun.js'

const report=apronSweeps('Yishun',[
 [yishun,(u,v)=>u>=-112&&u<=104&&v>=-4&&v<134]
])
const {trials,frames,pairs,checks,mesh}=report
assert.equal(trials.length,112)
assert(frames>180000&&pairs>80000&&checks>6000000)
assert(mesh.samples>280000)
saveReport(report)
