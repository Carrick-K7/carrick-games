// Woodlands ITH. Keep the legacy stop and halfway saves independent of
// the path under test. Compare each call, including 911/912/913 returns.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {db,route,busPose,aligned,coachClearance,readSingapore,runLoop,saveReport} from './qa/service-check.mjs'
import {saveSingapore} from './dist/sg-journey.js'
import {busTrip,distTo,drivingDeck,hubDepth} from './dist/sg-net.js'
import {woodBerths} from './dist/sg-wood-data.js'
import {woodInterior,prepareWoodlands} from './dist/sg-woodlands.js'
import {setCollector} from './dist/render.js'

const legacy=JSON.parse(readFileSync('qa/hubs-wood-v280.json'))
const inside=coachClearance(),outside=coachClearance(),seen=new Set()
const wood=id=>id==='46008'||id==='46009'
const report={calls:[],ramps:[],drives:[],legacy:0,current:0,wrong:0,assigned:0,far:0}
const entries=[]
for(const l of db.lines){
 if(!l[3].some(wood))continue
 const trip=busTrip(l)
 for(const [index,s]of trip.list.entries())if(wood(s.id))entries.push([trip.no,trip.dir,index,s.id,s.berth??null])
}
assert.deepEqual(entries,legacy.calls.map(q=>q.slice(0,5)))
assert.equal(entries.length,71)
assert.equal(legacy.ramps.length,74)

function restore([no,dir,index,id],at,x,z,elev,h,held){
 for(const auto of [false,true]){
  const b={no,dir,index,at,stopId:id,rev:legacy.revision,auto,wait:held?4:0,served:null}
  let state=JSON.stringify({b,roadRev:29,car:{spec:'bus',x,z,elev,h,pitch:0}})
  const journey={read:()=>state,write:value=>{state=value;return true}}
  const value=readSingapore(journey)
  assert(value)
  const {bus,car}=value,target=bus.list[index]
  assert.equal(bus.index,index);assert.equal(target.id,id)
  assert.equal(bus.auto,auto)
  if(held){
   assert.equal(bus.at,target.d)
   assert(aligned(car,target))
  }else{
   assert(bus.at>bus.list[index-1].d&&bus.at<target.d)
   assert(woodInterior(car))
   const deck=drivingDeck(car.x,car.z,car.elev-.073,car.h)
   assert(deck&&db.roads[deck.s[0]].b1)
   assert(Math.abs(deck.elev+.073-car.elev)<.04)
  }
  if(!auto)assert.deepEqual([car.x,car.z,car.h],[x,z,h])
  else assert(distTo(car,busPose(bus,bus.at))<.01)
  report.legacy++
  assert(saveSingapore(journey,value))
  assert.equal(JSON.parse(state).b.woodRev,1)
  const fresh=readSingapore(journey)
  for(const k of ['index','at','wait','auto'])assert.equal(fresh.bus[k],bus[k])
  for(const k of ['x','z','h','elev'])assert.equal(fresh.car[k],car[k])
  report.current++
 }
}
for(const q of legacy.ramps){
 const [no,dir,index,id,at,x,z,elev,h]=q
 restore([no,dir,index,id],at,x,z,elev,h,false)
 report.ramps.push([no,dir,index,id])
}
for(const q of legacy.calls){
 const [no,dir,index,id,berth,gap,at,x,z,elev,h]=q
 const trip=route(no,dir),s=trip.list[index],p=busPose(trip,s.d)
 const label=[no,dir,index].join('/')
 assert.equal(+distTo(s,s.bay).toFixed(1),gap,label)
 assert(Math.abs(p.elev-hubDepth-.072)<.002&&distTo(p,{x,z})<.02,label)
 assert(aligned(p,s))
 for(const wrong of [{...p,elev:.073},{...p,h:p.h+Math.PI},{...p,x:p.x+2.5}]){
  assert(!aligned(wrong,s),label);report.wrong++
 }
 if(berth){
  const [[X,Z],services]=woodBerths[berth.slice(1)]
  assert(services.split(' ').includes(no))
  assert(Math.hypot(p.x-X/10,p.z-Z/10)<.02)
  report.assigned++
 }
 if(gap>42){assert(berth);report.far++}
 restore(q,at,x,z,elev,h,true)
 report.calls.push({no,dir,index,id,berth,gap,x:p.x,z:p.z,elev:p.elev})
 const from=Math.max(0,index-1),through=Math.min(trip.list.length-1,index+1)
 const signature=trip.path.slice(2*trip.list[from].bay.i,2*(trip.list[through].bay.i+2)).join(',')
 // Identical centreline, origin pose and travel limits yield the same
 // swept body. Drive every service and clip each distinct path twice.
 const measure=!seen.has(signature)
 seen.add(signature)
 for(const auto of [false,true]){
  let switches=0,last
  const sample=c=>{
   const underground=woodInterior(c)
   if(last!=null&&last!==underground)switches++
   last=underground
   if(measure)(underground?inside:outside).sample(c,label+'/'+Number(auto))
  }
  const row=runLoop(route(no,dir),{from,through,dt:1/60,auto,night:auto,sample})
  assert.deepEqual(row.calls.map(p=>p.id),trip.list.slice(from,through+1).map(s=>s.id),label)
  assert.deepEqual(row.blocked,[],label);assert.deepEqual(row.fail,[],label)
  assert(row.maxStep<.47&&row.maxDev<1.9&&row.calls.every(c=>c.offset<1),label)
  assert.equal(switches,through-from,label)
  report.drives.push({label,measure,switches,...row})
 }
}
assert.equal(report.far,24);assert.equal(report.assigned,42)
assert.equal(report.legacy,290);assert.equal(report.current,290)
assert.equal(report.drives.length,142)
assert(seen.size>=30)
const meshes=[]
setCollector(batch=>meshes.push(batch))
try{prepareWoodlands()}finally{setCollector(null)}
assert.equal(meshes.length,2)
// drawWorld returns immediately when the underground mesh is selected.
// On the surface it draws the portals and the surrounding streets.
report.interior=inside.measureScene(visit=>visit(meshes[0],'interior'))
report.street=outside.measure(visit=>visit(meshes[1],'portal'))
report.paths=seen.size
saveReport(report)
for(const scene of [report.interior,report.street]){
 assert(scene.samples>50000&&scene.checked>1000000)
 assert.equal(scene.contacts.length,0,JSON.stringify(scene.contacts.slice(0,3)))
}
console.log('Woodlands ITH',report.calls.length,report.assigned,report.far,report.drives.length,report.paths,
 report.legacy,report.current,report.interior.samples,report.street.samples,report.interior.checked+report.street.checked)
