import assert from 'node:assert/strict'
import {db,route,round,saveReport,busPose,readSingapore,platformCheck,coachClearance} from './qa/service-check.mjs'
import {busTrip,distTo,nearRoad,worldStop,point} from './dist/sg-net.js'
import {kerb,diversionWalks,platformAt,atKerb} from './dist/sg-kerbs.js'

// Map and platform references are independent. Retain both in the report.
const sites=[
 ['51011',165577,2293.81,2450.16,410478705,2224.03,2420.67,'2025-10-26',14,94125,16.8],
 ['07551',164039,3852.1,5338.59,1363277812,3853.49,5252.83,'2025-11-05',7,89048,0]
]
const sweep=coachClearance(),stops=[]
let walking=0,migrations=0
for(const [id,lta,a,b,osm,x,z,edited,count,road,oldAdvance]of sites){
 const k=kerb(id),pin=worldStop(id),calls=platformCheck(sweep,id,count)
 const poleGap=round(distTo(k.wait,{x,z}))
 assert(distTo(pin,{x:a,z:b})<.5&&poleGap<4)
 const {path,label,metres}=diversionWalks.find(w=>w.id===id)
 for(const line of [path,path.toReversed()]){
  let travelled=0
  for(let j=1;j<line.length;j++){
   const [x,z]=line[j-1],[X,Z]=line[j],length=Math.hypot(X-x,Z-z),steps=Math.ceil(length/.07)
   for(let i=0;i<=steps;i++){
    const u=x+(X-x)*i/steps,v=z+(Z-z)*i/steps
    sweep.walk(u,v,platformAt(u,v,0)??0,travelled+length*i/steps,id+' walk')
    walking++
   }
   travelled+=length
  }
  assert.equal(Math.round(travelled),metres)
 }
 const traces=new Set()
 for(const {line,dir,i,before,after} of calls){
  const t=route(line,dir),s=t.list[i],c=busPose(t,s.d)
  assert.equal(nearRoad(c.x,c.z,1,true).w[8],road)
  assert.equal(s.id,id)
  const start=s.d+k.advance-oldAdvance,old=point(t.seg,start)
  // Check both previous map locations without extrapolating through
  // intervening calls. A driver in motion must retain the original pose.
  for(const auto of [true,false])for(const wait of [0,3]){
   const at=start-(wait?0:60),car={...busPose(t,at),spec:'bus'}
   const foot=wait?{...old,y:1.67}:null
   const b={no:line,dir,index:i,stopId:id,rev:31,at,wait,auto}
   const q=readSingapore({read:()=>JSON.stringify({car,foot,b,roadRev:29})})
   assert.equal(q.bus.index,i)
   if(wait&&auto){
    assert.equal(q.bus.at,s.d)
    assert(distTo(q.car,c)<.01)
    assert.equal(atKerb(q.foot)?.id,id)
   }else{
    assert.equal(q.bus.at,at)
    assert(distTo(q.car,car)<.01)
   }
   migrations++
  }
  if(traces.has(before+' '+after))continue
  traces.add(before+' '+after)
  for(let d=Math.min(s.d-95,start-66);d<=s.d+95;d+=.25){
   sweep.sample({...busPose(t,d),travel:round(d-s.d)},line+' '+id)
  }
 }
 const t=busTrip(db.lines.find(l=>l[3].includes(id))),s=t.list.find(q=>q.id===id)
 const original=round(distTo(pin,s.originalBay)),waitToPin=round(distTo(pin,k.wait))
 stops.push({id,lta,osm,edited,poleGap,original,waitToPin,road,metres,label,calls,traces:traces.size})
}
const geometry=sweep.measure()
console.log('Diversions',walking,migrations,geometry.samples,geometry.contacts.length)
saveReport({stops,walking,migrations,geometry})
assert.deepEqual(geometry.contacts.slice(0,4),[])
assert(geometry.samples>7000&&walking>2200&&migrations===84)
