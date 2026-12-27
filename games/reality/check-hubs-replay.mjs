// Drive both sides of every disputed call. Staff can drive Airline Road.
// A passenger in the unrestricted game must stop at Police Pass Off.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {route,runLoop,coachClearance,saveReport,readSingapore,busPose,aligned} from './qa/service-check.mjs'
import {firstBoarding,departureState} from './dist/sg-dispatch.js'
import {saveSingapore} from './dist/sg-journey.js'
import {cargoStop} from './dist/sg-airline.js'

const rows=JSON.parse(readFileSync('qa/hubs-offsets.json')).calls
const sweep=coachClearance(),changed=new Set(['22009','51011','07551'])
const report={swept:0,drives:[],samples:0,saves:0,gate:0,empty:0,peakOffset:0,peakDeviation:0}
for(const [id,no,dir,index,previous,next]of rows)for(const auto of [false,true]){
 const trip=route(no,dir),call=trip.list[index],label=[id,no,dir,index,+auto].join('/')
 assert.equal(call.id,id)
 assert.equal(trip.list[index-1]?.id??null,previous)
 assert.equal(trip.list[index+1]?.id??null,next)
 const empty=id==='44989',first=firstBoarding(trip)
 const from=Math.max(0,index-1),through=Math.min(trip.list.length-1,empty&&auto?first+1:index+1)
 const expected=trip.list.slice(empty?first:from,through+1).map(q=>q.id)
 if(empty){
  const state=departureState(trip,0,auto,null)
  assert.equal(state.at,auto?trip.list[first].d:0)
  assert.equal(expected[0],'44069')
  report.empty++
 }
 // Include the entire incoming and outgoing links for every affected
 // service. Different lengths produce different vertical sample phases.
 const sample=changed.has(id)?car=>sweep.sample(car,label):undefined
 if(sample)report.swept++
 const row=runLoop(trip,{from,through,dt:1/60,auto,night:auto,sample})
 assert.deepEqual(row.calls.map(q=>q.id),expected,label)
 assert.deepEqual(row.blocked,[],label);assert.deepEqual(row.fail,[],label)
 assert(row.maxStep<.47&&row.maxDev<1.9&&row.calls.every(c=>c.offset<1),label)
 report.samples+=row.samples/10
 report.peakDeviation=Math.max(report.peakDeviation,row.maxDev)
 report.peakOffset=Math.max(report.peakOffset,...row.calls.map(q=>q.offset))
 report.drives.push({label,from,through,...row})
 const i=empty?first:index,s=trip.list[i]
 const car={...busPose(trip,s.d),route:no,spec:'bus',open:true,door:1,v:0}
 const bus=Object.assign(trip,{index:i,auto,at:s.d,wait:4,served:null,finished:false})
 let state
 const journey={read:()=>state,write:value=>{state=value;return true}}
 assert(saveSingapore(journey,{car,bus}))
 const restored=readSingapore(journey)
 assert(restored&&restored.bus.no===no&&restored.bus.dir===dir,label)
 const stop=restored.bus.list[restored.bus.index]
 if(auto&&cargoStop(id)){
  assert.equal(stop.id,'95131',label)
  assert(restored.bus.finished)
  report.gate++
 }else{
  assert.equal(restored.bus.index,i,label)
  assert.equal(stop.id,s.id,label)
  assert.equal(stop.berth,s.berth,label)
 }
 assert(aligned(restored.car,stop),label)
 report.saves++
}
assert.equal(report.drives.length,258)
assert.equal(report.empty,4)
assert.equal(report.gate,6)
assert.equal(report.saves,258)
assert.equal(report.swept,82)
report.geometry=sweep.measure()
saveReport(report)
const {samples,checked,contacts}=report.geometry
console.log('M030 amended geometry',report.swept,samples,checked,contacts.length)
assert(samples>140000&&checked>5000000)
assert.deepEqual(contacts.slice(0,6),[])
console.log('M030 drives',report.drives.length,'poses',report.samples,'max deviation',report.peakDeviation,
 'max stop offset',report.peakOffset,'restores',report.saves,'restricted visitors',report.gate)
