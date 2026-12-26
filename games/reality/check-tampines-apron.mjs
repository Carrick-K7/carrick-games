import assert from 'node:assert/strict'
import {saveReport} from './qa/service-check.mjs'
import {apronSweeps} from './qa/hubs-apron.mjs'
import {tampines,tampinesConcourse} from './dist/sg-tampines.js'

const report=apronSweeps('Tampines',[
 [tampines,(u,v)=>u>=-100&&u<=90&&v>=-74&&v<111],
 [tampinesConcourse,(u,v)=>u>=50&&u<190&&v>=372&&v<=451]
])
const {trials,frames,pairs,checks,mesh}=report
assert.equal(trials.length,120)
assert(frames>75000&&pairs>70000&&checks>8000000)
assert(mesh.samples>180000)
saveReport(report)
