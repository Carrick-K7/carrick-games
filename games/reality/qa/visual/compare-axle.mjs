// The paired control views have to be bit-identical.
import assert from 'node:assert/strict'
import {measureWheel} from './axle-motion.mjs'
const [base,trial,ext='png']=process.argv.slice(2)
const result=await measureWheel(base,trial,ext)
const {hashes}=result
assert.deepEqual(hashes.filter(([,a,b])=>a===b).map(([k])=>k),['partner0','partner2','cockpit0','cockpit2'])
console.log(JSON.stringify(result))
