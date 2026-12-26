// The SMRT change is a dated overlay on top of the 26-Dec-2026 LTA XML.
// Check old and new trips against their own lists, including the duplicate
// first/last 22009 and the separate 27231 start on 179B.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createCanvas} from '@napi-rs/canvas'
import {biologyDay,biologyCode,activateBiology} from './dist/sg-biology.js'
import {busTrip,distTo,point,onTrack} from './dist/sg-net.js'
import {timetable,serviceBoard,nextCall,selectedRun,pace,dayMS} from './dist/sg-dispatch.js'
import {boardingChoice,boardingRun,datedLine} from './dist/sg-detour.js'
import {campusDay} from './qa/campus-day.mjs'
import {kerb} from './dist/sg-kerbs.js'
globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {masks}=await import('./dist/sg-world.js')
const {readSingapore,saveSingapore}=await import('./dist/sg-journey.js')
const {busPose,aligned}=await import('./dist/sg-service.js')
const raw=JSON.parse(gunzipSync(readFileSync('dist/sg/transit.bin')))
const original=raw[1].filter(l=>['179','179A','179B'].includes(l[0]))
assert(!activateBiology(raw,null,biologyDay-1))
assert(!raw[0]['27111'])
const db=campusDay(masks,biologyDay)
assert.equal(db.lines.length,804)
assert.equal(db.lines.reduce((n,l)=>n+l[3].length,0),26963)
assert.deepEqual([...db.stopServices.get('27111')].sort(),['179','179A','179B'])
assert.equal(db.blocks[120476].shelter,'27111')
const k=kerb('27111')
assert(distTo(k.wait,{x:-15721,z:601.55})<.5)
const term=Date.UTC(2027,0,11),cases=[],totals={restored:0,roundtrips:0,first:0,last:0,manual:0,prior:0}
function restored(s){
 const old=readSingapore({read:()=>JSON.stringify(s)})
 assert(old&&old.bus)
 totals.restored++
 let saved
 assert(saveSingapore({write:q=>{saved=q;return true}},old))
 const again=readSingapore({read:()=>saved})
 assert.equal(again.bus.index,old.bus.index)
 assert.equal(again.bus.at,old.bus.at)
 assert.equal(again.bus.list.length,old.bus.list.length)
 assert.equal(again.bus.detour,old.bus.detour)
 assert(distTo(old.car,again.car)<.001)
 totals.roundtrips++
 return again
}
for(const [no,dir,,source]of original){
 const l=db.lines.find(a=>a[0]===no&&a[1]===dir),row=timetable(no,dir)
 const modern=busTrip(l),i=l[3].indexOf('27111')
 assert.deepEqual(l[3].slice(i-1,i+2),['27221','27111','27231'])
 const historic=busTrip(datedLine(l,{day:biologyDay-dayMS}))
 assert.deepEqual(historic.list.map(s=>s.id),source)
 assert.equal(historic.detour,biologyCode)
 assert.deepEqual(l[3].filter(id=>id!=='27111'),source)
 assert(!historic.unmatched&&!modern.unmatched)
 assert(Math.abs(historic.total-modern.total)<1)
 assert.equal(datedLine(l,{day:biologyDay}),l)
 const boarding=boardingRun(l,biologyDay-dayMS+10*3600000,i)
 assert(boarding.day>=(no==='179'?biologyDay:term))
 assert(boardingChoice(modern,i,biologyDay-60000).closed)
 assert(!boardingChoice(modern,i,biologyDay).closed)
 const stop=modern.list[i],pose=busPose(modern,stop.d)
 assert(aligned(pose,stop)&&stop.platform===k.wait)
 const plan=pace(modern),previous=pace(historic)
 assert.deepEqual(plan.filter((_,j)=>i!==j),previous)
 assert(plan[i]>plan[i-1]&&plan[i]<plan[i+1])
 for(const part of row.partial||[]){
  assert.equal(l[3][part.index],part.origin)
  assert.equal(historic.ordinals[source.indexOf(part.origin)],part.index)
 }
 if(no==='179'){
  const day=biologyDay-dayMS
  assert.equal(serviceBoard(row,day).at(-1).minute,1440)
  const midnight={day,m:1440,ts:biologyDay}
  const j=source.indexOf('27231'),stop=historic.list[j]
  const car={...busPose(historic,stop.d),spec:'bus',route:no,v:0,door:1,open:true}
  const b={no,dir,rev:34,approachRev:1,index:j,auto:true,wait:2,at:stop.d,stopId:'27231',departure:midnight}
  const s=readSingapore({read:()=>JSON.stringify({car,b,roadRev:29,virtualTime:biologyDay+1500000})})
  assert.equal(s.bus.detour,biologyCode)
  assert.equal(s.bus.departure.day,day)
  assert.equal(s.bus.index,j)
  assert.equal(s.bus.list[j].id,'27231')
  assert.equal(s.bus.list.length,24)
  assert(!s.bus.list.some(p=>p.id==='27111'))
 }
 if(no==='179B'){
  const early=nextCall(row,term+917*60000,i+1)
  assert.equal(early.origin,'27231')
  assert.equal(early.start,i+1)
  assert.equal(early.at,term+917*60000)
  assert(!selectedRun(row,early,i))
 }
 for(const [j,stop]of historic.list.entries())for(const auto of [false,true]){
  const saved={no,dir,rev:34,approachRev:1,index:j,auto,served:auto?null:j,
   wait:auto?3:0,at:stop.d,stopId:stop.id,finished:j===source.length-1}
  const car={...busPose(historic,stop.d),spec:'bus',route:no,v:0,door:1,open:true}
  const now=restored({car,b:saved,roadRev:29})
  const target=now.bus.list[now.bus.index]
  assert.equal(now.bus.index,j>=i?j+1:j)
  assert.equal(target.id,stop.id)
  assert(Math.abs(now.bus.at-target.d)<.001)
  assert(distTo(car,now.car)<.1)
  if(!auto)assert.equal(now.bus.served,now.bus.index)
  if(j===0)totals.first++
  if(j===source.length-1)totals.last++
  // A selected historical service remains a continuous operating day.
  const day=Date.UTC(2026,10,10),d=serviceBoard(row,day)[0]
  const old=restored({car,b:{...saved,departure:{day,m:d.minute,ts:day+d.minute*60000}},roadRev:29})
  assert.equal(old.bus.list.length,source.length)
  assert.equal(old.bus.index,j)
  assert.equal(old.bus.departure.day,day)
  totals.prior++
 }
 const at=onTrack(historic.seg,k.wait).d
 for(const delta of [-163,-72,-17,14,180])for(const auto of [true,false]){
  const p=busPose(historic,at+delta)
  const car={...p,x:p.x+(auto?0:.43),spec:'bus',route:no,v:0}
  const b={no,dir,rev:34,approachRev:1,auto,at:at+delta,index:i,stopId:'27231',wait:0,served:i-1}
  const now=restored({car,b,roadRev:29})
  assert.equal(now.bus.index,delta<0?i:i+1)
  assert(distTo(now.car,auto?point(modern.seg,now.bus.at):car)<.36)
  if(!auto){assert.equal(now.car.h,car.h);totals.manual++}
 }
 for(const auto of [true,false]){
  const car={...pose,spec:'bus',route:no,v:0}
  const at=restored({car,b:{no,dir,index:i,rev:34,ntuRev:1,approachRev:1,auto,wait:2,at:stop.d,stopId:'27111'}})
  assert.equal(at.bus.index,i)
  assert(aligned(at.car,stop))
 }
 cases.push({no,calls:l[3].length,previous:source.length,index:i,metres:+modern.total.toFixed(3),
  at:+stop.d.toFixed(3),serviceDay:new Date(boarding.day).toISOString().slice(0,10)})
}
// A 60 Hz January daytime run used to deadlock opposite the 179 near
// Nanyang Crescent. At the last safe yield point, let the approaching
// car keep its lane. Release after the car has cleared the turn.
{
 const {busPreview,busApproach}=await import('./dist/sg-approach.js')
 const b=busTrip(db.lines.find(l=>l[0]==='179'))
 Object.assign(b,{auto:true,at:3117.08})
 const c={...busPose(b,b.at),v:0,spec:'bus'}
 const p={x:-14646.73,z:565.47,h:.78,v:8.34,elev:.073,legs:[]}
 const preview=busPreview(c,b)
 assert.equal(preview.conflict(p),undefined)
 assert.equal(busApproach(c,b,[p],1701.4,preview),0)
 for(const d of [0,2,4,6,8,10,12,14,16,18,20]){
  const x=p.x+d*Math.sin(p.h)-c.x,z=p.z-d*Math.cos(p.h)-c.z
  const across=Math.abs(x*Math.cos(p.h)+z*Math.sin(p.h))
  assert(across>1.04+1.51*Math.abs(Math.cos(c.h-p.h))+6.67*Math.abs(Math.sin(c.h-p.h)))
 }
 assert(busApproach(c,b,[{...p,x:-14625,z:545}],1704,preview)>3)
}
assert.equal(totals.restored,224)
console.log('NTU 27111',cases,totals)
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify({cases,totals},null,1)+'\n')
