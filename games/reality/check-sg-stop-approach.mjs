import assert from 'node:assert/strict'
import {db,route,busPose,coachClearance,readSingapore} from './qa/service-check.mjs'
import {busTrip,nearby,distTo,inBlock} from './dist/sg-net.js'
import {prepareBusway,widening,shoulderProfile} from './dist/sg-busway.js'
import {saveSingapore} from './dist/sg-journey.js'

const spans=[
 ['925A',0,'49111','49259'],['925',1,'49251','49119'],['123',0,'14389','14381'],
 ['647',0,'28229',null,390],['174e',0,'06029'],['36',0,'02159'],['676',0,'63059'],
 ['95',0,'18309'],['123',1,'09059'],['169A',0,'46271'],['668',1,'54299'],
 ['123',1,'06159'],['960e',1,'46499'],['502',0,'09048'],['676',0,'03501']
]
const sweep=coachClearance()
let closest=0,resumes=0,maxTurn=0,minRoad=Infinity
prepareBusway()
function paved(p){
 let best=-Infinity
 nearby(p.x,p.z,t=>{
  for(const s of t.r){
   const [id,x,z,u,v,len,sy,ey]=s,w=db.roads[id]
   if(w[0]===7||w[3]&1&&Math.sin(p.h)*u-Math.cos(p.h)*v<-.25)continue
   const a=p.x-x,b=p.z-z,k=Math.max(0,Math.min(len,a*u+b*v))
   if(Math.abs(p.elev-sy-(ey-sy)*k/len)>1.5)continue
   const side=Math.sign(b*u-a*v)
   const width=w[1]*.05+Math.abs(widening(shoulderProfile(s,side),k))
   best=Math.max(best,width-Math.hypot(a-u*k,b-v*k))
  }
 },1)
 return best
}
for(const [no,dir,first,last,radius=27] of spans){
 const line=db.lines.find(l=>l[0]===no&&l[1]===dir)
 const t=route(no,dir),a=t.list.find(s=>s.id===first),b=t.list.find(s=>s.id===last)||a
 const from=last?a.d:a.d-radius,to=b.d+18,where=no+' '+first
 assert.equal(t.unmatched,0)
 assert.deepEqual(t.list.map(s=>s.id),line[3])
 const i=t.list.indexOf(b)
 const old=busTrip(line,{...db.links})
 if(no==='925A'){
  // A U-turn at the pole would miss the whole eastern limb.
  assert.equal(t.list.length,18)
  assert(b.d-a.d>940&&b.d-a.d<1030)
  assert(t.seg.some(s=>s.x> -6850&&s.z< -9280))
  assert(Math.sin(b.bay.h)<-.96)
 }
 if(no==='925')assert(b.d-a.d>940&&b.d-a.d<1070)
 if(first==='14389'){
  assert(b.d-a.d>175&&b.d-a.d<240)
  assert(t.seg.some(s=>s.x>677&&s.z>8382&&s.z<8390))
  assert(Math.sin(a.bay.h)>.94&&Math.sin(b.bay.h)<-.94)
 }
 const gap=distTo(b.bay,busPose(t,b.d,'B9TL'))
 assert(gap<.2,where+' stop drift '+gap)
 closest=Math.max(closest,gap)
 let prev
 for(let d=from;d<=to;d+=.45){
  const p=busPose(t,d,'B9TL'),road=paved(p)
  minRoad=Math.min(minRoad,road)
  assert(road>=0,where+' beyond verge at '+d+' by '+(-road))
  assert(!inBlock(p.x,p.z,p.elev),where+' inside a block at '+d)
  if(prev)maxTurn=Math.max(maxTurn,Math.acos(Math.cos(p.h-prev.h))/.45)
  prev=p
  sweep.sample({...p,travel:d},where)
 }
 // Exercise 2.8 saves on the original traces as well as round-tripping
 // the new odometer. A manual save does not snap to a corrected lane.
 for(const auto of [true,false])for(const held of [true,false]){
  const at=old.list[i].d-(held?0:21)
  const car={...busPose(old,at),spec:'bus',route:no,model:'B9TL',v:0,steer:0}
  const data={roadRev:29,car,b:{no,dir,rev:34,index:i,at,stopId:b.id,auto,wait:held?2:0}}
  const q=readSingapore({read:()=>JSON.stringify(data)})
  assert.equal(q.bus.index,i)
  assert.equal(q.bus.list[q.bus.index].id,b.id)
  assert(q.bus.at>=q.bus.list[i-1].d&&q.bus.at<=b.d)
  if(held)assert.equal(q.bus.at,b.d)
  assert(distTo(q.car,auto?busPose(t,q.bus.at):car)<.015)
  let text
  saveSingapore({write:s=>{text=s;return true}},q)
  const saved=readSingapore({read:()=>text})
  assert.equal(saved.bus.at,q.bus.at)
  assert(distTo(saved.car,q.car)<.015)
  resumes+=2
 }
}
assert(maxTurn<1/8)
const m=sweep.measure()
assert.deepEqual(m.contacts.slice(0,3),[])
assert(m.checked>100000)
console.log('Corrected stop pairs',spans.length,resumes,'restores',m.samples,'poses',m.checked,'triangle checks',
 'max drift',closest.toFixed(3),'m, min radius',(1/maxTurn).toFixed(2),'m, road margin',minRoad.toFixed(2),'m')
