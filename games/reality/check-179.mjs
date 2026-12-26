import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {campusDay} from './qa/campus-day.mjs'
import {biologyDay} from './dist/sg-biology.js'
import {createCanvas} from '@napi-rs/canvas'
import {busTrip,distTo} from './dist/sg-net.js'
import {prepareFlow} from './dist/sg-flow.js'

global.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {masks}=await import('./dist/sg-world.js')
const {streetTraffic}=await import('./dist/sg-traffic.js')
const {runLoop}=await import('./qa/loop-driver.mjs')
const {coachClearance,intersects}=await import('./qa/coach-clearance.mjs')
const added=process.argv.includes('--biology')
const db=campusDay(masks,added?biologyDay:undefined)
const service=db.lines.find(l=>l[0]==='179'&&l[1]===0)
const testBox=[-1,1,-2,2,.2,4]
assert(intersects([[-7,1,.4],[5,0,2],[0,4,1]],testBox))
assert(!intersects([[1.3,0,.5],[3,-4,2],[6,1,.5]],testBox))

// Independent contact test against the rendered vehicle dimensions.
// Four separating axes cover adjacent lanes, diagonal and head-on motion.
const {sin,cos,abs}=Math
function contact(a,b){
 const dx=b.x-a.x,dz=b.z-a.z,bus=b.spec==='bus'
 if(abs(dx)>14||abs(dz)>14||abs(a.elev-b.elev)>2.4)return false
 const w=bus?1.29:.97,l=bus?6.25:2.45
 const s=abs(sin(a.h-b.h)),c=abs(cos(a.h-b.h))
 return abs(dx*cos(a.h)+dz*sin(a.h))<1.29+w*c+l*s&&
  abs(dx*sin(a.h)-dz*cos(a.h))<6.06+l*c+w*s&&
  abs(dx*cos(b.h)+dz*sin(b.h))<w+1.29*c+6.06*s&&
  abs(dx*sin(b.h)-dz*cos(b.h))<l+6.06*c+1.29*s
}
const extended=process.argv.includes('--extended')
const scene=extended?null:coachClearance(),runs=[]
const standard=[[false,true,.025],[true,true,.02],[false,false,.025],[true,false,.02]]
const variations=[[false,true,.033,20,10],[true,true,.025,19,20],[false,false,.02,18,12],
 [true,false,.025,18,22],[false,false,1/30,20,11],[true,false,1/60,19,19],
 [false,true,1/60,21,8],[false,false,1/60,21,17]]
for(const [night,auto,dt,date=18,hour=night?22:12] of (extended?variations:standard)){
 const id=(auto?'ride':'manual')+(night?'-night':'-day')
 // The timetable uses UTC accessors on an already shifted Singapore clock.
 const begin=Date.UTC(2026,11,date+(added?28:0),hour)
 let checks=0,steps=0,braking=0,stationary=0,previous=new Map()
 const impacts=new Map(),vehicles=new Set(),routes=new Set()
 prepareFlow()
 const traffic=(car,b,t,step)=>{
  const {coaches,cars,limit}=streetTraffic(car,b,t,begin+t*1000)
  const now=new Map()
  for(const group of [cars,coaches])for(const p of group){
   const last=previous.get(p)
   if(last)assert(distTo(last,p)<step*40+.12,'Vehicle '+(p.route||p.id)+' jumped at '+t)
   previous.delete(p)
   now.set(p,{x:p.x,z:p.z})
   if(p.spec==='bus')routes.add(p.route)
   else vehicles.add(p.id)
  }
  for(const p of previous.values())assert(distTo(car,p)>380,'Nearby vehicle disappeared')
  previous=now
  for(const group of [cars,coaches])for(const p of group){
   checks++
   const key=p.route||p.id
   if(contact(car,p)&&!impacts.has(key))impacts.set(key,{key,t,at:car.travel,x:car.x,z:car.z,h:car.h,other:[p.x,p.z,p.h]})
  }
  if(limit<car.v)braking++
  stationary=!car.open&&car.v===0?stationary+step:0
  if(stationary>120)throw Error(id+' stalled at '+car.travel+' m, stop '+(b.index+1))
  steps++
  return limit
 }
 const row=runLoop(busTrip(service),{night,auto,dt,spacing:.18,traffic,sample:p=>scene?.sample(p,id)})
 runs.push({...row,date:new Date(begin).getUTCDate(),...(added?{serviceDate:new Date(begin).toISOString().slice(0,10)}:{}),hour,dt,steps,checks,braking,cars:vehicles.size,services:[...routes],impacts:[...impacts.values()]})
 console.log(id,row.seconds,row.wheel,row.calls.length,'stops',checks,'pairs',impacts.size,'conflicts')
 if(impacts.size)console.log([...impacts.values()].slice(0,3))
 assert.deepEqual(row.calls.map(p=>p.id),service[3])
 assert(row.calls.length===(added?25:24)&&row.calls.every(c=>c.offset<1))
 assert(row.maxDev<1.9&&row.maxStep<.55&&row.wheel>9530&&row.wheel<9650)
 assert(checks>1000000&&vehicles.size>100&&routes.size>2&&braking>0)
 assert(Math.abs(steps*dt-row.seconds)<.06)
 assert.deepEqual(row.blocked,[])
 assert.deepEqual(row.fail,[])
}
const geometry=scene?.measure()
if(scene){
 console.log('179 street geometry',geometry.samples,'poses',geometry.tiles,'tiles',geometry.triangles,'triangles',geometry.contacts.length,'conflicts')
 assert(geometry.samples>200000&&geometry.triangles>1000000&&geometry.checked>1000000)
 assert.deepEqual(geometry.contacts.slice(0,4),[])
}
for(const row of runs)assert.equal(row.impacts.length,0)
const out=process.argv.slice(2).find(s=>!s.startsWith('--'))
if(out)writeFileSync(out,JSON.stringify({runs,geometry},null,1)+'\n')
