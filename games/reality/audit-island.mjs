import {readFileSync} from 'node:fs';import{gunzipSync} from 'node:zlib'
import {indexData,busTrip,marks,inBlock,nearRoad,point,dry,inside,track,worldStop,distTo} from './dist/sg-net.js'
const raw=k=>JSON.parse(gunzipSync(readFileSync('dist/sg/'+k+'.bin')))
const db=indexData(...['roads','blocks','land','transit','places'].map(raw),[],raw('streets'));db.links=raw('links')
const line=(no,d=0)=>db.lines.find(l=>l[0]==no&&l[1]===d),trip=(no,d=0)=>busTrip(line(no,d)),p=(...x)=>console.log(...x),rd=a=>Number(a.toFixed(1)),r=a=>a.map(rd)
import assert from 'node:assert/strict'
import {writeFileSync,mkdirSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {stations} from './dist/sg-stations.js'
import {lots} from './dist/parking.js'
import {timetable,vehicle,runsOn,fullRosters} from './dist/sg-dispatch.js'
import {priorityWays} from './dist/sg-priority.js'
import {assignments} from './dist/sg-assignments.js'
const dir=process.argv[2]||'dist/validation'
mkdirSync(dir,{recursive:true})
const snapshot='2026-12-19',sg='https://github.com/cheeaun/sgbusdata'
const put=(name,data)=>writeFileSync(dir+'/'+name+'.json.gz',gzipSync(JSON.stringify(data),{level:8}))
// Reproduce the 19 December ledger, including the original 2,522
// candidates and supplementary bus links. Current motor and local access
// roads are audited separately in qa/roads-inventory.py and check-road-access.
const historical=db.roads.slice(0,db.accessStart)
const roadCounts={},access=[],bounds=[],nodes=new Map(),other=new Map(),wayCount=historical.length-priorityWays().length
assert.equal(wayCount,143584)
assert.equal(historical.length,144063)
assert.equal(historical.length+db.roads.filter(w=>w.spur).length,db.roads.length)
const tag=(x,z)=>Math.round(x*10)+Math.round(z*10)*1e6
function insert(m,k,n){if(!m.has(k))m.set(k,new Set);m.get(k).add(n)}
function accessFor(w){
 if(w[8]>=wayCount||w.sg?.[16]==='busway')return 'bus'
 if(w[3]&16)return 'restricted'
 if(w[0]===7)return 'walk'
 if(w[0]<=5)return 'motor'
 return 'unknown'
}
let major=0,arcs=0,edges=0,gradeSeparated=0
const byGrade=new Map(),side=new Map(),baseOnly=new Set()
function node(x,z,h){
 const k=tag(x,z),id=h+'@'+k
 if(!byGrade.has(id))byGrade.set(id,{x,z,h,in:0,out:0,roads:new Set()})
 return byGrade.get(id)
}
for(const w of historical){
 const a=w[5],k=accessFor(w)
 const c=roadCounts[k]??={n:0,metres:0}
 c.n++;c.metres+=w[7]
 access.push(k)
 if(k!=='motor'){
  for(let j=0;j<a.length;j+=2){
   const key=tag(a[j],a[j+1])
   insert(other,key,k)
   if(w[8]<wayCount)baseOnly.add(key)
  }
  continue
 }
 major++
 // First pass reproduces the legacy x/z-only baseline. Second pass separates
 // interior bridge and tunnel vertices. Keep joins at ramp ends for review.
 const level=w[3]&2?'b'+w[6]:w[3]&4?'t'+w[6]:'g'
 const at=j=>node(a[j],a[j+1],j===0||j===a.length-2?'g':level)
 for(let j=2;j<a.length;j+=2){
  const x=a[j-2],z=a[j-1],u=a[j],v=a[j+1],s=tag(x,z),e=tag(u,v)
  if(e===s)continue
  insert(nodes,s,e);insert(nodes,e,s)
  const first=at(j-2),last=at(j)
  first.roads.add(w[8]);last.roads.add(w[8])
  first.out++;last.in++;arcs++;edges++
  if(!(w[3]&1)){last.out++;first.in++;arcs++}
  if(level!=='g')gradeSeparated++
  if(!side.has(s))side.set(s,[x,z,w[8]])
  if(!side.has(e))side.set(e,[u,v,w[8]])
 }
}
for(const [k,n] of nodes)if(n.size===1){
 const [x,z,id]=side.get(k)
 bounds.push([id,rd(x),rd(z),db.names[db.roads[id][4]],Array.from(other.get(k)||[]),'pending'])
}
const cut=[]
for(const n of byGrade.values())if(!n.in||!n.out)cut.push([rd(n.x),rd(n.z),n.h,n.in,n.out,Array.from(n.roads)])
const ends=bounds.filter(s=>s[4].length)
for(const c of Object.values(roadCounts))c.metres=rd(c.metres)
const terminals=[]
const entries=[
 ...db.places.map(([name,zh,kind,x,z])=>[name,rd(x),rd(z),kind,'unknown']),
 ...Object.entries(db.stops).map(([id,[x,z,name]])=>[id+' '+name,rd(x),rd(z),'stop','walk']),
 ...stations.flatMap(([code,name,,x,z,a,,,exits])=>exits.map(([u,v])=>[code+' '+name,rd(x+Math.cos(a)*u-Math.sin(a)*v),rd(z+Math.sin(a)*u+Math.cos(a)*v),'metro','walk'])),
 ...lots.sg.map(l=>[l.id,l.x,l.z,'simulatedCarPark','motor']),
 ...marks.map(m=>[m.name,rd(m.x),rd(m.z),'landmark',m.concourse?'walk':'unknown'])
]
const keys=new Set,roots=new Set,exact=new Set,atRisk=[],dated=[]
let given=0,identified=0,stationCalls=0
const records=db.lines.map(l=>{
 const [no,d,title,ids]=l,r=timetable(no,d),key=no+'/'+d,a=assignments[no]
 assert(!keys.has(key));keys.add(key);roots.add(no.replace(/[A-Za-z]+$/,''))
 const t=busTrip(l)
 assert(t&&t.list.length===ids.length)
 const rows=[Date.UTC(2026,11,21),Date.UTC(2026,11,19),Date.UTC(2026,11,20)].map((ts,i)=>{
  const departures=runsOn(r,ts).map(m=>{
   const v=vehicle(no,m,d,ts);given++
   if(v.grade==='trip')identified++
   else atRisk.push([key,i,m,v.grade])
   return [m,v.grade,v.specific??null]
  })
  return {day:['weekday','saturday','sunday'][i],window:r.windows?.[i]??null,departures,frequency:r.bands?.[i]??null}
 })
 if(r.eve)dated.push(key)
 if(rows.some(q=>q.departures.length))exact.add(no)
 if(['160','170','170X','950'].includes(no)){
  const stop=d===0?ids.at(-1):ids[0]
  assert.equal(stop,d===0?'46101':'46109')
  terminals.push({no,d,stop,name:db.stops[stop][2]})
 }
 stationCalls+=ids.length
 return {no,d,title,kind:/^\d+$/.test(no)?'numeric':'suffix',from:ids[0],to:ids.at(-1),stops:ids,
 length:rd(t.total),operator:a.operator,days:rows,offsets:r.offsets,eveningExceptions:r.eve??null,
 snapshot,validThrough:null,routeSource:sg,serviceSource:r.lta?'https://www.lta.gov.sg/map/busService/bus_route_xml/'+no+'.xml':'https://data.busrouter.sg/v1/firstlast.min.json',fleetSource:a.source||null,operatorSource:a.operatorSource??null,photoSource:r.photoSource||a.photoSource||null,review:r.review??null}
})
const unique=new Set(records.map(v=>v.no))
const numeric=new Set(records.filter(v=>v.kind==='numeric').map(v=>v.no))
const remaining=new Map
for(const l of db.lines)for(const s of busTrip(l).list)if(!s.berth&&distTo(s,s.bay)>42){
 const r=remaining.get(s.id)||{id:s.id,name:s.name,visits:[],peak:0}
 if(s.platform)r.platform={type:'estimate',position:[rd(s.platform.x),rd(s.platform.z)],originalOffset:rd(distTo(s,s.originalBay)),boardingOffset:rd(distTo(s.platform,s.bay))}
 r.visits.push([l[0],l[1],rd(distTo(s,s.bay))]);r.peak=Math.max(r.peak,r.visits.at(-1)[2]);remaining.set(s.id,r)
}
const counts={snapshot,roadCounts,roadSegments:access.length,major,edges,arcs,gradeSeparated,
 deadEnds:bounds.length,otherRoadClass:ends.length,flaggedByDirection:cut.length,
 entries:entries.length,unknownEntries:entries.filter(r=>r[4]==='unknown').length,
 zones:db.zones.length,areas:new Set(db.zones.map(q=>q[1])).size,
 stops:Object.keys(db.stops).length,calls:stationCalls,lines:unique.size,numeric:numeric.size,suffix:unique.size-numeric.size,
 roots:roots.size,directions:keys.size,exactServices:exact.size,given,identified,exceptionRows:dated.length,
 reviewStops:[...remaining.values()].map(r=>[r.id,r.name,r.visits.length,r.peak]).sort((a,b)=>b[2]-a[2]),
 samplesWithModels:[...fullRosters],domesticTerminals:terminals}
assert.equal(access.length,historical.length)
assert.equal(keys.size,804)
assert.equal(given,626)
assert.equal(terminals.length,8)
assert.equal(bounds.length,2522)
counts.baseContacts=ends.filter(r=>baseOnly.has(tag(r[1],r[2]))).length
counts.extraBusOnly=ends.filter(r=>!baseOnly.has(tag(r[1],r[2])))
assert.equal(counts.baseContacts,544)
assert.equal(counts.extraBusOnly.length,3)
assert.equal(stationCalls,26960)
const source='OSM contributors, ODbL 1.0, 2026-12-16T21:21:18Z. Derived classifications for game access only. No island ferry or cross-border road inferred.'
put('roads',{source,roadIds:access,entryColumns:['name','x','z','type','access'],entries,ends:bounds,directed:cut,zones:db.zones})
put('bus',{source,scope:'Singapore only. Stop order, local service-day minutes and vehicle evidence as of snapshot. Missing means unknown.',records,atRisk,remaining:[...remaining.values()]})
writeFileSync(dir+'/counts.json',JSON.stringify(counts,null,1)+'\n')
p(JSON.stringify(counts).slice(0,740))
