// Compare the game with the street, platform and building data separately.
// Each expected house number belongs to a building, not the stop label.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createCanvas} from '@napi-rs/canvas'
import {indexData,busTrip,nearRoad,worldStop,distTo,tiles,cell,pioneerDoors,pioneerWalk,inBlock,dry} from './dist/sg-net.js'
import {kerb,atKerb,stopObstacle,platformAt} from './dist/sg-kerbs.js'
import {coachGap} from './dist/sg-flow.js'
import {busPreview,busApproach} from './dist/sg-approach.js'
globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {pioneerFront}=await import('./dist/sg-streets.js')
const {masks}=await import('./dist/sg-world.js')
const {busPose,aligned,busTick}=await import('./dist/sg-service.js')
const {readSingapore}=await import('./dist/sg-journey.js')
const {coachClearance}=await import('./qa/coach-clearance.mjs')
const raw=k=>JSON.parse(gunzipSync(readFileSync('dist/'+k)))
const db=indexData(...['roads','blocks','land','transit','places'].map(k=>raw('sg/'+k+'.bin')),masks,raw('sg/streets.bin'),raw('sg/volumes.bin'))
db.links=raw('sg/links.bin')
const {roads}=raw('validation/lineage.json.gz')
const {abs,hypot,cos,sin,round}=Math
const round2=v=>round(v*100)/100
// At the return turn into Boon Lay, a stopped B9TL still blocks the
// corner of an oblique traffic lane. Regression from the 50 Hz night run.
{
 const coach={x:-12912.64,z:1133.3,h:-5.93,elev:.073}
 const path=[[-12899.82,1136.42],[-12912.81,1140.07],[-12914,1130.39],[-12913.51,1123.6]]
 let total=167.46
 const legs=path.slice(0,-1).map(([x,z],i)=>{
  const u=path[i+1][0]-x,v=path[i+1][1]-z,l=hypot(u,v),start=total
  return {x,z,u:u/l,v:v/l,l,start,end:total+=l}
 })
 const approaching={x:-12908.64,z:1138.9,h:-1.84,elev:.073,d:176.52,legs,total}
 assert(coachGap(approaching,coach)<1.5)
 assert.equal(coachGap(approaching,{...coach,elev:6.04}),Infinity)
 assert.equal(coachGap(approaching,{...coach,h:approaching.h+Math.PI}),Infinity)
}
const stations=[
 // index, stop, map way, OSM platform, services in the offline timetable, block or exit.
 [1,'22501',996,-13007.69,1360.17,3,'662A',64,16],
 [2,'22511',37727,-13322.60,1387.95,3,'658C',65,16],
 [3,'22521',11955,-13600.93,1391.08,6,'A'],
 [20,'22529',14191,-13657.85,1354.16,9,'B'],
 [21,'22519',14185,-13356.88,1354.95,4,'608',65,15],
 [22,'22509',31732,-13001.78,1329.48,4,'664C',64,16]
]
const sweep=coachClearance(),stops=[],walks=[],turns=[]
const line=n=>db.lines.find(l=>l[0]===n&&l[1]===0)
const trip=busTrip(line('179'))
{
 // A stationary 179 may not hold a 258 across the far end of a queue,
 // but retains its swept lane when it has speed to enter the junction.
 const b={...trip,at:9149,auto:false}
 const p={x:-12898.73,z:1301.24,h:-5.04,elev:.073,steer:0,v:0}
 const crossing={x:-12869.03,z:1286.32,h:-.34465,elev:.072,spec:'bus'}
 const future={...crossing,x:-12869.6,z:1284.65}
 const stopped=busPreview(p,b),moving=busPreview({...p,v:10},b)
 assert.equal(stopped.forecast.length,42)
 assert.equal(stopped.conflict(crossing)?.(future),false)
 assert.equal(moving.conflict(crossing)?.(future),true)
 assert.equal(stopped.conflict(crossing)?.({...stopped.forecast[9],spec:'bus'}),true)
}
// A 192 leaving the interchange must keep the nose of the coach off
// the adjacent car's swept exit before the right turn begins.
{
 const b=busTrip(db.lines.find(l=>l[0]==='192'&&l[3][0]==='22009'))
 b.at=413.04;b.auto=true
 const c={x:-12893.878,z:1134.249,h:-1.895,v:3.988,elev:.072}
 const corner={x:-12907.989205,z:1135.934683,a:-.950490257,b:.310754359,u:-.066631199,v:-.997777672,r:2.69977}
 const p={x:-12899.11,z:1132.928,h:-1.85,elev:.073,v:2.403,d:93.43,total:109,legs:[
  {x:-12886.28,z:1128.8,u:-.9497,v:.313,start:80.086,end:95.328551,l:15.24255},
  {x:-12900.783529,z:1133.578851,u:corner.a,v:corner.b,start:95.328551,end:102.909561,l:7.58101,outCurve:corner},
  {x:corner.x,z:corner.z,u:corner.u,v:corner.v,start:102.909561,end:109.045402,l:6.135841,inCurve:corner}
 ]}
 assert.equal(coachGap(p,c),Infinity)
 assert(busApproach(c,b,[p],2080.26)<2)
 assert(busApproach(c,b,[{...p,elev:6}],2080.26)>3.9)
}
let footSamples=0,calls=0
function walk(id,path){
 let d=0
 for(let i=1;i<path.length;i++){
  const [a,b]=path[i-1],[c,f]=path[i],l=hypot(c-a,f-b),steps=Math.ceil(l/.067)
  for(let j=0;j<=steps;j++){
   const x=a+(c-a)*j/steps,z=b+(f-b)*j/steps
   assert(dry(x,z)&&!inBlock(x,z)&&!stopObstacle(x,z),id+' '+x+' '+z)
   const r=nearRoad(x,z)
   assert(!r||r.d>r.w[1]*.05||abs(r.elev)>4,id+' road '+r?.s[0])
   sweep.walk(x,z,platformAt(x,z,0)??0,d+l*j/steps,id)
   footSamples++
  }
  d+=l
 }
 return round2(d)
}
const asPair=p=>[p.x,p.z]
for(const [index,id,way,x,z,n,name,street,levels] of stations){
 const stop=trip.list[index],k=kerb(id),p=busPose(trip,stop.d)
 assert.equal(stop.id,id)
 assert.equal(stop.street,'Jurong West St 63')
 assert.equal(stop.name,street?'Blk '+name:'Pioneer Stn Exit '+name)
 assert.equal(atKerb(k.wait),k)
 assert.equal(distTo(worldStop(id),stop),0)
 const sourceGap=round2(hypot(k.x-x,k.z-z))
 // 22501's OSM platform is about 17 metres east of the timetable pin.
 assert(sourceGap<(id==='22501'?18:8),id+' OSM distance '+sourceGap)
 const pos={index,id,name,way:roads[way],sourceGap,metres:round2(stop.d),left:round2((p.x-k.x)*cos(p.h)+(p.z-k.z)*sin(p.h)),services:[]}
 if(street){
  const candidates=[]
  for(const t of tiles.values())for(const b of t.b)if(b.sg?.number===name&&b.sg.street==='Jurong West Street '+street)candidates.push(b)
  assert.equal(candidates.length,1)
  const b=candidates[0],front=pioneerFront(b)
  assert(!b[7]&&front.number===name&&front.levels===levels)
  const face=front.edges.find(e=>e.w>5.8)
  assert(face&&cos(face.a)*(p.z-face.Z)>8&&hypot(face.X-p.x,face.Z-p.z)<100)
  assert((p.x-face.X)*cos(p.h)+(p.z-face.Z)*sin(p.h)>12)
  pos.gable=[round2(face.X),round2(face.Z),levels,street]
 }
 const lines=db.lines.filter(l=>l[3].includes(id))
 assert.equal(lines.length,n,id)
 for(const route of lines){
  const t=busTrip(route),i=t.list.findIndex(s=>s.id===id),s=t.list[i],c=busPose(t,s.d)
  const a=nearRoad(c.x,c.z,1,true)
  assert.equal(a.name,'Jurong West Street 63')
  assert.equal(a.s[0],way)
  assert.equal(s.platform,k.wait)
  assert(cos(c.h-k.yaw)>.999&&aligned(c,s)&&!aligned({...c,h:c.h+Math.PI},s))
  assert(!aligned(busPose(t,s.d-4),s))
  assert((index<10?-1:1)*sin(c.h)>.9)
  for(const [d,landing] of [[4.95,k.front],[-.14,k.exit]]){
   const door={x:c.x-cos(c.h)*1.29+sin(c.h)*d,z:c.z-sin(c.h)*1.29-cos(c.h)*d}
   assert(distTo(door,landing)<2.07)
   for(let j=0;j<=32;j++){
    const x=door.x+(landing.x-door.x)*j/32,z=door.z+(landing.z-door.z)*j/32
    assert(!stopObstacle(x,z)&&!inBlock(x,z),id)
    sweep.walk(x,z,0,d+j/32,id+'-door')
    footSamples++
   }
  }
  for(let d=s.d-24;d<=s.d+24.02;d+=.25)sweep.sample({...busPose(t,d),travel:d-s.d},id)
  const ride={...t,index:i,at:s.d-24,auto:true,wait:0}
  const car={...busPose(t,ride.at),travel:0,door:0,v:6,steer:0}
  let opens=0
  for(let j=0;j<800&&!opens;j++)busTick(car,ride,.025,()=>opens++)
  assert.equal(opens,1)
  assert(aligned(car,s)&&car.open&&car.v===0)
  pos.services.push(t.no+'/'+t.dir)
  calls++
 }
 const boarding=[asPair(k.exit),asPair(k.wait),asPair(k.front)]
 walk(id+'-boarding',boarding)
 if(!street){
  const path=name==='A'?[asPair(k.exit),[k.x,1394.59],...pioneerWalk]:
   [asPair(k.exit),[-13664.2,1354.56],[-13677.17,1352.28],[-13677.17,1349.36],pioneerDoors.B]
  const metres=walk(id+'-'+name,path)
  assert.equal(walk(id+'-return',path.toReversed()),metres)
  walks.push({id,exit:name,metres})
 }
 stops.push(pos)
}
// Turn:lanes on the three-lane approach must agree with the next stop.
for(const l of db.lines.filter(l=>l[3].includes('22521'))){
 const t=busTrip(l),i=l[3].indexOf('22521'),s=t.list[i],next=t.list[i+1]
 const right=next.id==='22451'
 assert(right||next.id==='22469')
 const lane=right?2:1
 let n=0,peak=0
 for(let d=s.d+107;d<s.d+144;d+=.2){
  const p=busPose(t,d),q=nearRoad(p.x,p.z,1,true)
  assert.equal(roads[q.s[0]],251582082)
  const left=(p.x-q.x)*q.v-(p.z-q.z)*q.u
  const width=q.w[1]*.1/q.w[2],actual=Math.floor((q.w[1]*.05-left)/width)+1
  assert.equal(actual,lane)
  assert.equal(q.w.sg[1].split('|')[actual-1],right?'right':'left')
  peak=Math.max(peak,abs(left-(2-lane)*width))
  n++
 }
 assert(peak<.41,'centreline '+peak)
 // A revision 29 save in the former lane must resume in the current
 // stop pair. Preserve the player's position on manual trips.
 const prior=busTrip(l,{...db.links}),at=prior.list[i].d+129
 const car={...busPose(prior,at),spec:'bus'}
 for(const auto of [true,false]){
  const saved=JSON.stringify({car,b:{no:l[0],dir:l[1],index:i+1,auto,at,rev:29,wait:0,stopId:next.id}})
  const back=readSingapore({read:()=>saved})
  assert.equal(back.bus.index,i+1)
  assert(distTo(back.car,auto?busPose(t,back.bus.at):car)<.001)
  if(auto)assert(distTo(back.car,car)>1.1)
 }
 turns.push({service:l[0],onto:next.id,lane,n,maxOffset:round2(peak)})
}
const geometry=sweep.measure()
const fork=tiles.get(cell(-13708,1384)).labels.filter(s=>s.fork)
assert.equal(fork.length,1)
assert.equal(fork[0].name,'Boon Lay Way')
assert.equal(fork[0].ref,'AYE')
assert.equal(fork[0].sub,'Pioneer Rd North  (NTU)')
assert(fork[0].y-.875>5.08&&fork[0].y+.875<7.07)
assert(fork[0].x> -13720&&fork[0].x< -13698&&sin(fork[0].h)<-.98)
const station=tiles.get(cell(-13643,1372.8)).metro.find(m=>m.code==='EW28')
assert.equal(station.doors.length,2)
for(const [side,name,lon,lat]of [[1,'A',103.69715537341133,1.3373446269204403],[-1,'B',103.69712945287633,1.3378316280054785]]){
 const {a,x,z}=station,d=station.doors.find(t=>t.side===side),u=d.u+side*6.56
 const X=x+u*cos(a)-d.v*sin(a),Z=z+u*sin(a)+d.v*cos(a)
 const gap=hypot(X-(lon-103.82)*111290,Z-(1.35-lat)*110575)
 assert(gap<(side>0?.02:3.76))
 assert(inBlock(X-side*6,Z))
 walks.find(q=>q.exit===name).ltaGap=round2(gap)
}
const report={calls,stops,turns,walks,footSamples,geometry}
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(report,null,1)+'\n')
console.log('EW28',calls,'calls',walks,footSamples,'foot samples',geometry.samples,'poses',geometry.contacts.length,'collisions')
assert.equal(calls,29)
assert.deepEqual(geometry.contacts.slice(0,2),[])
