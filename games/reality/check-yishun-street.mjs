import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {readSingapore,aligned,coachClearance,platformCheck,route,saveReport,driveCheck} from './qa/service-check.mjs'
import {tiles,worldStop,distTo,onTrack,point} from './dist/sg-net.js'
import {kerb,atKerb} from './dist/sg-kerbs.js'
import {terminal,standAt} from './dist/sg-terminals.js'
import {yishun} from './dist/sg-yishun.js'

const sweep=coachClearance(),calls=[],drives=[]
const prior=JSON.parse(readFileSync('qa/hubs-v280.json'))
let migrations=0
function reload(id,call,held){
 const key=([no,dir,i])=>no===call.line&&dir===call.dir&&i===call.i
 const [no,dir,index,at,x,z,elev,h]=(held?prior.stops:prior.inbound)[id].find(key)
 for(const auto of [false,true]){
  const b={no,dir,index,at,stopId:id,auto,rev:33,approachRev:1,wait:auto&&held?4.6:0,
   served:!auto&&held?index:null,finished:held&&!call.after}
  const car={x,z,elev,h,spec:'bus',route:no,v:0,open:held,door:+held}
  const state=readSingapore({read:()=>JSON.stringify({roadRev:29,car,b})})
  const q=state.bus.list[index]
  assert.equal(state.bus.index,index)
  assert.equal(q.id,id)
  assert.equal(state.bus.auto,auto)
  assert.equal(state.bus.finished,b.finished)
  assert(distTo(state.car,car)<(auto?.04:.0001))
  if(held)assert(aligned(state.car,q)&&Math.abs(state.bus.at-q.d)<.001)
  else assert(Math.abs(q.d-state.bus.at-33.5)<.08,[id,no,q.d,state.bus.at])
  migrations++
 }
}
for(const [id,n,name]of [['59072',8,'Yishun Stn Exit E'],['59073',13,'Opp Yishun Stn']]){
 const k=kerb(id),pin=worldStop(id)
 assert.equal(pin.name,name)
 assert.equal(terminal(id),undefined)
 assert(!standAt(k.wait)&&!atKerb({...k.wait,y:7.7}))
 assert(distTo(yishun.entry,k.wait)>49)
 const rendered=[...tiles.values()].flatMap(o=>o.t.filter(s=>s[4]===id))
 assert.equal(rendered.length,1)
 assert.deepEqual(rendered[0].slice(0,2),[k.wait.x,k.wait.z])
 for(const r of platformCheck(sweep,id,n)){
  const {line:no,dir,i}=r,b=route(no,dir)
  assert(!b.list[i].stand&&!b.list[i].berth)
  assert.equal(distTo(b.list[i],pin),0)
  assert(distTo(b.list[i].bay,k.wait)<4.3)
  if(r.before==='59099'){
   // First southbound through lane. The new lane at the left is
   // reserved for turns, even when approaching a roadside stop.
   const past=onTrack(b.seg,{x:1721.2,z:-8911.9},b.list[i-1].d,b.list[i].d)
   assert(past.dist<.15&&Math.cos(point(b.seg,past.d).h)<-.99)
  }
  calls.push({id,...r})
  reload(id,r,true);reload(id,r,false)
  for(const auto of [false,true])drives.push(driveCheck(sweep,route(no,dir),i-1,Math.min(i+1,b.list.length-1),auto,auto))
 }
}
assert.equal(kerb('59009'),undefined)
for(const s of yishun.stands)assert(!atKerb(s.wait))
assert.equal(calls.filter(c=>c.after==='59009').length,10)
assert.equal(migrations,84)
const geometry=sweep.measure()
console.log('Yishun Avenue 2',calls.length,'street calls,',drives.length,'drives,',geometry.samples,'poses,',geometry.contacts.length,'contacts,',migrations,'restores')
assert.deepEqual(geometry.contacts,[])
saveReport({calls,drives,geometry,migrations})
