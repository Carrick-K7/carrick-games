import assert from 'node:assert/strict'
import {checkTerminal} from './qa/check-terminal.mjs'
import {saveReport,round,db,route,busPose} from './qa/service-check.mjs'
import {distTo,worldStop} from './dist/sg-net.js'

const runs=[['925A',0],['950',0],['965',0],['967',0],['950',1],['961',1],['965',1]]
const report=checkTerminal('47009',16,runs,{
 call(row){
  if(row.no==='950'&&row.dir===1){
   const link=db.links['46541-47009']
   const orig={x:link.at(-2)/10,z:link.at(-1)/10}
   row.old=round(distTo(orig,worldStop('47009')))
   assert.equal(row.old,89.69)
   assert(row.pinGap<32)
  }
 }
})
for(const [code,x,z,node]of [['B1',-3805.92,-9661.81,14205856858],['B2',-3832.1,-9652.38,14205856857],['B3',-3858.29,-9642.96,14205856860]]){
 const p=report.platforms.find(p=>p.label===code)
 p.node=node;p.gap=round(Math.hypot(x-p.wait[0],z-p.wait[1]))
 assert(p.gap<6)
}
for(const no of ['169A','960e','161']){
 const b=route(no,db.lines.find(l=>l[0]===no&&l[3][0]==='46009')[1])
 assert(busPose(b,0).elev< -7)
}
saveReport(report)
assert.deepEqual(report.geometry.contacts,[])
