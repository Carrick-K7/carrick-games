import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {indexData,busTrip} from './dist/sg-net.js'
global.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {runLoop}=await import('./qa/loop-driver.mjs')
const raw=k=>JSON.parse(gunzipSync(readFileSync('dist/sg/'+k+'.bin')))
const db=indexData(...['roads','blocks','land','transit','places'].map(raw),[],raw('streets'),raw('volumes'))
db.links=raw('links')
const line=db.lines.find(l=>l[0]==='179'&&l[1]===0)
const report={runs:[]}
for(const [night,auto,dt] of [[false,false,.025],[true,false,.02],[false,true,.025],[true,true,.02]]){
 const row=runLoop(busTrip(line),{night,auto,dt})
 const {seconds,wheel,calls,maxDev,maxStep,blocked,fail}=row
 report.runs.push(row)
 console.log(auto?'ride':'manual',night?'night':'day',seconds,wheel,calls.length,maxDev,maxStep,blocked.length,blocked.slice(0,4),fail.length,Math.max(...calls.map(c=>c.offset)))
}
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(report,null,1)+'\n')
for(const r of report.runs){
 assert.equal(r.calls.length,24)
 assert.deepEqual(r.calls.map(c=>c.id),line[3])
 assert(r.maxDev<1.9&&r.maxStep<.55)
 assert(r.calls.every(c=>c.offset<1))
 assert(r.wheel>9530&&r.wheel<9650)
 if(r.auto)assert(r.seconds>2100&&r.seconds<2880)
 assert.equal(r.blocked.length,0)
 assert.equal(r.fail.length,0)
}
