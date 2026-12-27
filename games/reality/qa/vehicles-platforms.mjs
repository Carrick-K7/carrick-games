// Follow a door's actual passage to the stop marker used by the walking
// controller. A manual choice must survive, with the landing door added.
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {db} from './vehicles-scene.mjs'
import {fleetSpecs} from '../dist/sg-coaches.js'
import {doorMask,doorProgress,setDoors,stepDoors,passage,openLandingDoor} from '../dist/sg-doors.js'
import {terminals,terminalFloor} from '../dist/sg-terminals.js'
import {pioneerStops,kerb,stopObstacle,platformAt} from '../dist/sg-kerbs.js'
import {boardingPoint,footBlock,gateX,world,uv,eastV,gates,gateAt} from '../dist/sg-boon.js'
import {busTrip,distTo,dry,inBlock} from '../dist/sg-net.js'
import {busPose} from '../dist/sg-service.js'
const {cos,sin,ceil,max,round}=Math,models=Object.keys(fleetSpecs)
const report={models,terminals:[],pioneer:[],boonLay:[],landings:0,samples:0,worstStep:0,radius:300}
const probes=[[0,0],...Array.from({length:8},(_,i)=>[.3*cos(i*Math.PI/4),.3*sin(i*Math.PI/4)])]
const mm=d=>round(1000*d)
function verify(id,bus,model,door,landing,eastGate){
 const c={...bus,model,spec:'bus',v:0,door:0,open:false}
 const other=door===0?1:0
 setDoors(c,other);stepDoors(c,.3)
 assert(!doorProgress(c,door)&&doorProgress(c,other)>0)
 assert(openLandingDoor(c,landing))
 const restored=JSON.parse(JSON.stringify(c))
 assert.equal(doorMask(restored),1<<door|1<<other,id+' '+model)
 assert.equal(doorProgress(restored,door),1)
 assert(restored.brake&&restored.v===0)
 const s=sin(c.h),a=cos(c.h)
 const exterior=passage(model,door,door?1:0)
 const x=c.x+a*exterior.x-s*exterior.z,z=c.z+s*exterior.x+a*exterior.z
 const d=distTo({x,z},landing),n=max(1,ceil(d/.05))
 const diagnostic=id+' '+model+' '+door
 for(let j=0;j<=n;j++)for(const [dx,dz] of probes){
  const X=x+(landing.x-x)*j/n+dx,Z=z+(landing.z-z)*j/n+dz
  const y=platformAt(X,Z,0)??terminalFloor(X,Z,0)??0
  // The east hall closes its free-walk area at the sill. The transfer
  // crosses the reserved strip beside the parked bus, through a signed
  // opening bounded by two posts 2.39 m apart in sg-boon-hall.js.
  const [u,v]=uv(X,Z)
  const strip=eastGate!=null&&u>69.85&&u<73&&Math.abs(v-eastV(eastGate)-2.72)<.95
  assert(dry(X,Z)&&!inBlock(X,Z,y)&&(!footBlock(X,Z)||strip)&&!stopObstacle(X,Z,y),[diagnostic,X,Z,u,v].join(' '))
  assert((c.x-X)*a+(c.z-Z)*s>1.41,diagnostic+' crosses body')
  report.samples++
 }
 report.worstStep=max(report.worstStep,mm(d/n))
 report.landings++
 return mm(d)
}
for(const t of terminals){
 const row={site:t.id,bays:t.stands.length,walk:0}
 for(const k of t.stands)for(const id of models){
  for(const [i,p] of [k.front,k.exit].entries())row.walk=max(row.walk,verify(k.key,k,id,i,p))
 }
 report.terminals.push(row)
}
const line=no=>busTrip(db.lines.find(([n,dir])=>n===no&&!dir))
const trip=line('179')
for(const stop of trip.list){
 const c=busPose(trip,stop.d)
 if(pioneerStops.includes(stop.id)){
  const k=kerb(stop.id),row={stop:stop.id,walk:0}
  for(const id of models)for(const [i,p] of [k.front,k.exit].entries())row.walk=max(row.walk,verify(k.id,c,id,i,p))
  report.pioneer.push(row)
 }
}
assert.equal(report.pioneer.length,6)
const checked=new Set()
for(const l of db.lines.filter(l=>l[3].includes('22009'))){
 const route=busTrip(l),no=route.no
 for(const stop of route.list.filter(s=>s.id==='22009'&&s.berth)){
  const key=stop.berth+(stop.alight?' end':' start')+(stop.alight&&!stop.east?' '+round(uv(stop.bay.x,stop.bay.z)[1]):'')
  if(checked.has(key))continue
  checked.add(key)
  const bus=busPose(route,stop.d)
  const [x,z]=stop.alight?world(51.6,uv(stop.bay.x,stop.bay.z)[1]):world(gateX(stop.gate),3.1)
  const p=stop.east?boardingPoint(stop.gate):{x,z}
  if(stop.gate!=null)assert.equal(gateAt(p),stop.gate)
  const gaps=models.map(id=>verify(no+' '+stop.berth,bus,id,stop.alight&&!stop.east?1:0,p,stop.east?stop.gate:null))
  report.boonLay.push({no,bay:key,walk:max(...gaps)})
 }
}
for(const i of gates.keys())assert(checked.has('B'+(i+1)+' start'))
for(const model of models){
 const c={model,spec:'bus',x:0,z:0,h:0,door:0,v:.18}
 assert(!openLandingDoor(c,{x:-3,z:0}))
 c.v=0
 assert(!openLandingDoor(c,{}))
 assert(openLandingDoor(c,{x:-3,z:0}))
 assert.equal(doorProgress(c,1),1)
 assert.equal(doorMask(c),(1<<fleetSpecs[model].doors.length)-1)
}
console.log(report)
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(report,null,1)+'\n')
