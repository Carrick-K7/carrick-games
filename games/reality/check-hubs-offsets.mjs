// Recover every historical call independently from the two frozen reports.
// The same line can call at a terminal at both ends or in mid-loop.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {db,busPose,aligned,saveReport} from './qa/service-check.mjs'
import {busTrip,distTo} from './dist/sg-net.js'
import {atBay,kerb} from './dist/sg-kerbs.js'
import {docked} from './dist/sg-terminals.js'
import {cargoService,restrictedCall,visitorsEnd} from './dist/sg-airline.js'
import {depot,depotGate} from './dist/sg-depots.js'
import {firstBoarding,departureState} from './dist/sg-dispatch.js'
import {woodBerths} from './dist/sg-wood-data.js'
const ledger=JSON.parse(readFileSync('qa/hubs-offsets.json'))
const key=(id,no,dir)=>[id,no,dir].join('/'),round=t=>+t.toFixed(1)
const source=new Map(),pending=new Set()
const wood=JSON.parse(readFileSync('qa/hubs-wood-v280.json')).calls.filter(q=>q[4]&&q[5]>42)
const record={counts:{},historical:[],wood:[],current:[]}
function load(name){
 const bytes=readFileSync('dist/validation/'+name)
 assert.equal(createHash('sha256').update(bytes).digest('hex'),ledger.sha256[name])
 return JSON.parse(name.endsWith('.gz')?gunzipSync(bytes):bytes)
}
const {remaining}=load('bus.json.gz')
for(const {id,visits,platform} of remaining)for(const [no,dir,gap]of visits){
 const k=key(id,no,dir)
 assert(!source.has(k),k)
 source.set(k,{gap,original:id==='51011'?platform.originalOffset:gap})
}
assert.equal(source.size,109)
const {interchange}=load('record-2.5.0.json')
for(const q of interchange.corrected){
 const k='22009/'+q.service
 assert(!source.has(k),k)
 source.set(k,{gap:q.originalOffset,original:q.originalOffset,old:q.old,role:q.role})
}
assert.equal(source.size,129)
assert.equal(ledger.threshold,42)
assert.equal(ledger.calls.length,129)
assert.equal(wood.length,24)
// The chassis averages the track either side of a through stop. Yishun
// B3/B7 arrive on a bend, so verify the measured pose against its own
// door threshold as well as the independently registered stop centre.
function onBay(p,s){
 const through=s.id==='59009'&&['B3','B7'].includes(s.berth)
 return aligned(p,s)&&distTo(p,s.bay)<(through?.35:.22)
}
const live=new Map()
for(const line of db.lines){
 const t=busTrip(line),ids=line[3]
 for(const [i,s]of t.list.entries()){
  const id=s.id,k=key(id,t.no,t.dir),ref=source.get(k)
  if(ref){
   const j=Math.max(0,i-1),seq=line.ordinals?.[j]??j
   const link=db.links[[t.no,t.dir,seq].join('/')]||db.links[ids[j]+'-'+ids[j+1]]
   assert(link,k)
   const x=link.at(i?-2:0)/10,z=link.at(i?-1:1)/10
   const raw=round(distTo(s,{x,z}))
   if(raw>42){
    assert(!live.has(k),k+' duplicate old endpoint')
    live.set(k,{s,t,i,x,z,raw})
   }
  }
  const distance=distTo(s,s.bay)
  if(distance<=42)continue
  const pose=busPose(t,s.d)
  assert(onBay(pose,s),k)
  let type
  if(s.stand){
   assert(docked(pose,s.stand)&&s.berth===s.stand.label,k)
   type='stand'
  }else if(id==='22009'){
   assert(s.berth&&(s.alight||s.gate!=null),k)
   type='boon'
  }else if(id==='46009'||id==='46008'){
   assert(s.berth,k)
   const [[X,Z],services]=woodBerths[s.berth.slice(1)]
   assert(services.split(' ').includes(t.no)&&pose.elev< -7&&Math.hypot(pose.x-X/10,pose.z-Z/10)<.02,k)
   const before=wood.find(a=>a[0]===t.no&&a[1]===t.dir&&a[2]===i&&a[3]===id)
   assert(before&&before[4]===s.berth&&before[5]===round(distance),k)
   record.wood.push([id,t.no,t.dir,i,s.berth,before[5]])
   type='wood'
  }else if(s.platform){
   assert(kerb(id)?.wait===s.platform&&atBay(pose,s),k)
   type='kerb'
  }else if(depot(id)&&i===0){
   assert(firstBoarding(t)===1&&depotGate({...t,at:0}),k)
   type='empty'
  }else pending.add([k,i].join('/'))
  record.current.push([id,t.no,t.dir,i,type,s.berth??null,round(distance)])
 }
}
assert.equal(live.size,129)
for(const row of ledger.calls){
 const [id,no,dir,index,from,to,originalGap,rawGap,rawX,rawZ,resolution,pinGap,status]=row
 const k=key(id,no,dir),ref=source.get(k)
 assert(ref&&live.has(k),k)
 const {s,t,i,x,z,raw}=live.get(k)
 live.delete(k)
 assert.deepEqual([index,from,to],[i,t.list[i-1]?.id??null,t.list[i+1]?.id??null],k)
 assert.deepEqual([originalGap,rawGap,rawX,rawZ,pinGap],[ref.gap,raw,x,z,round(distTo(s,s.bay))],k)
 assert.equal(ref.original,raw,k)
 if(ref.old){assert.deepEqual(ref.old,[x,z]);assert.equal(ref.role,s.berth)}
 const c=busPose(t,s.d),shift=distTo({x,z},s.bay)
 assert(onBay(c,s),k)
 if(id==='44989'){
  assert.equal(status,'非载客点')
  assert.equal(resolution,'44069')
  assert.equal(firstBoarding(t),1)
  const visitor=departureState(t,0,true,null),driver=departureState(t,0,false,null)
  assert.equal(t.list[visitor.index].id,resolution)
  assert(visitor.at===t.list[1].d&&driver.at===0&&driver.index===1&&!driver.wait)
  assert(depotGate({...t,...driver})&&!depotGate({...t,...visitor}))
 }else if(id==='51011'||id==='07551'){
  assert.equal(status,'已证实站台偏移')
  const [X,Z]=id==='51011'?[2224.03,2420.67]:[3853.49,5252.83]
  assert.equal(resolution,id==='51011'?'Thomson Rd':'Rochor Rd')
  assert(atBay(c,s)&&s.originalBay&&distTo(s.originalBay,{x,z})<.1,k)
  assert(Math.hypot(s.platform.x-X,s.platform.z-Z)<4)
 }else{
  assert.equal(status,'已修路径')
  assert(shift>1,k+' unchanged endpoint')
  if(id==='95061'){
   assert.equal(resolution,'Airline Rd')
   assert(cargoService(no)&&restrictedCall(s)&&atBay(c,s)&&pinGap<2)
   const checkpoint=t.list.findIndex(q=>q.id==='95131')
   assert(checkpoint>=0&&checkpoint<i&&visitorsEnd(t.list[checkpoint],t.list[checkpoint+1]))
  }else{
   assert.equal(resolution,s.berth,k)
   assert(!aligned({...c,h:c.h+Math.PI},s),k)
   assert(id==='22009'||s.stand&&docked(c,s.stand),k)
  }
 }
 record.counts[status]=(record.counts[status]||0)+1
 record.historical.push({id,no,dir,index,from,to,originalGap,rawGap,shift:round(shift),pinGap,resolution,status})
}
assert.equal(live.size,0)
assert.deepEqual(record.counts,{'已修路径':106,'已证实站台偏移':21,'非载客点':2})
assert.equal(record.wood.length,24)
record.pending=[...pending]
assert.deepEqual(record.pending,[])
saveReport(record)
console.log('M030',record.historical.length,record.counts,'Woodlands',record.wood.length,
 'all current >42m',record.current.length,'unresolved',record.pending.length)
