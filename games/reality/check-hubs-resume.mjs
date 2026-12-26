// Actual 2.8.0 positions on the old paths. A travelling bus may have
// passed the same stop ID on the other side of a loop.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {busPose,readSingapore,saveReport,aligned} from './qa/service-check.mjs'
import {distTo,drivingDeck,onTrack} from './dist/sg-net.js'
import {saveSingapore} from './dist/sg-journey.js'
import {coachAxles} from './dist/sg-coaches.js'

const legacy=JSON.parse(readFileSync('qa/hubs-offsets-v280.json'))
assert.equal(legacy.saved.length,110)
const report={legacy:0,manual:0,automatic:0,reloads:0,held:0,free:0,decks:0,axles:0,bySite:{},peak:0}
const roads=new Set([4925,92548,6628,8836,3961])
function onDeck(c,key){
 const q=drivingDeck(c.x,c.z,c.elev-.073,c.h)
 assert(q&&roads.has(q.s[0]),key)
 // The contact height is at each axle. At a crest the carriageway
 // can rise between them, but it must remain beneath the chassis.
 assert(c.elev+.155>q.elev+.073,key+' chassis')
 for(const a of c.spec==='bus'?coachAxles(c.model):[0]){
  const d=-a*Math.cos(c.pitch),y=c.elev-.073-a*Math.sin(c.pitch)
  const road=drivingDeck(c.x+d*Math.sin(c.h),c.z-d*Math.cos(c.h),y,c.h)
  assert(road&&roads.has(road.s[0]),key)
  const gap=Math.abs(road.elev-y)
  report.peak=Math.max(gap,report.peak)
  assert(gap<.035,key+' grade gap '+gap)
  report.axles++
 }
 report.decks++
}
for(const [no,dir,index,id,site,at,x,z,elev,h,pitch]of legacy.saved){
 const held=site==='held',ramp=!held&&site!=='before'
 const key=[no,dir,index,site].join('/')
 const pose={x,z,elev,h,pitch}
 report.bySite[site]=(report.bySite[site]||0)+1
 for(const auto of [true,false]){
  const b={no,dir,index,stopId:id,at,rev:legacy.revision,auto,wait:held?3:0,served:null}
  let s=JSON.stringify({car:{spec:'bus',...pose},b,roadRev:29})
  const journey={read:()=>s,write:value=>{s=value;return true}}
  const value=readSingapore(journey)
  assert(value,key)
  const {bus,car}=value,target=bus.list[bus.index]
  assert.equal(bus.index,index,key)
  assert.equal(target.id,id,key)
  assert.equal(bus.auto,auto,key)
  assert.equal(bus.wait,b.wait,key)
  if(held){
   assert(Math.abs(bus.at-target.d)<.01&&aligned(car,target),key+' held')
   report.held++
  }else{
   const start=bus.list[index-1].d
   assert(start<bus.at&&bus.at<target.d,key+' pair')
   const foot=onTrack(bus.seg,pose,start,target.d)
   assert(Math.abs(foot.d-bus.at)<.5,key+' odometer '+foot.d+' '+bus.at)
  }
  if(auto){
   assert(distTo(car,busPose(bus,bus.at))<.01,key+' automatic pose')
   report.automatic++
  }else{
   assert.deepEqual([car.x,car.z,car.h],[x,z,h],key+' manual pose')
   report.manual++
  }
  if(ramp)onDeck(car,key)
  assert(saveSingapore(journey,value),key)
  const fresh=readSingapore(journey)
  assert(fresh,key)
  for(const k of ['index','at','auto','wait'])assert.equal(fresh.bus[k],bus[k],key+' '+k)
  for(const k of ['x','z','elev','pitch','h'])assert.equal(fresh.car[k],car[k],key+' '+k)
  report.legacy++
  report.reloads++
 }
 if(ramp){
  const saved={car:{spec:'e200',...pose},roadRev:29}
  const q=readSingapore({read:()=>JSON.stringify(saved)})
  assert(q&&!q.bus,key)
  assert.deepEqual([q.car.x,q.car.z,q.car.h],[x,z,h],key)
  onDeck(q.car,key)
  report.free++
 }
}
assert.equal(report.legacy,220)
assert.equal(report.reloads,220)
assert.equal(report.held,82)
assert.equal(report.free,28)
assert.equal(report.decks,84)
saveReport(report)
console.log('M030 resumes',report.legacy,report.reloads,report.free,report.decks,report.peak)
