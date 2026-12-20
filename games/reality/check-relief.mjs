import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createCanvas} from '@napi-rs/canvas'
import {indexData,busTrip} from './dist/sg-net.js'
import {groundAt,incline,hillFrame} from './dist/sg-relief.js'
globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {busPose,drive}=await import('./dist/sg-service.js')
const {masks}=await import('./dist/sg-world.js')
const {gradeContact}=await import('./qa/grade-contact.mjs')
const load=k=>JSON.parse(gunzipSync(readFileSync('dist/sg/'+k+'.bin')))
const db=indexData(...['roads','blocks','land','transit','places'].map(load),masks,load('streets'),load('volumes'))
db.links=load('links')
const {sin,cos,hypot,abs,max,min}=Math
const round=x=>Number(x.toFixed(5))
const toTrip=id=>busTrip(db.lines.find(l=>l[0]===id&&!l[1]))
const {crossings}=JSON.parse(readFileSync('dist/validation/relief.json'))
const result={controls:crossings.length,routes:{},runs:[]}
assert.equal(groundAt(0,0),0)
assert.equal(hillFrame(0,.073,0),null)
assert.equal(incline(0,0,1),0)

function rotate([x,y,z],[h,p,s]){
 const right=x*cos(s)+y*sin(s),up=y*cos(s)-x*sin(s)
 const depth=z*cos(p)+up*sin(p)
 return [right*cos(h)-depth*sin(h),up*cos(p)-z*sin(p),depth*cos(h)+right*sin(h)]
}
function checkAngles(f,h){
 for(const spin of [-3.01,-.03,0,1.16,Math.PI])for(const pitch of [-.2,0,.12]){
  const normal=[h,pitch,spin]
  const v=[1.315,2.308,-5.92]
  const expected=f.vector(...rotate(v,normal)),actual=rotate(v,f.angles(...normal))
  assert(actual.every((x,i)=>abs(x-expected[i])<1e-9))
 }
}
for(const [line,d,id,x,z,height,error] of crossings){
 const trip=toTrip(line),pose=busPose(trip,d)
 assert(hypot(pose.x-x,pose.z-z)<.3,line+' contour '+id+' moved at '+d)
 const level=groundAt(x,z),residual=level-height
 assert(abs(residual-error)<.00051&&abs(residual)<1.2)
 if(level>.001){
  const frame=hillFrame(x,.073,z)
  const local=frame.local(...frame.point(x+.3,2.073,z-2.94))
  assert(local.every((v,i)=>abs(v-[.3,2,-2.94][i])<1e-9))
  checkAngles(frame,pose.h)
 }
}
const scene=gradeContact()
for(const id of ['179','199']){
 const b=toTrip(id)
 let up=-Infinity,down=Infinity,peak=0,jump=0,steps=0,samples=0
 let last=null
 for(let d=0;d<b.total;d+=.5){
  const p=busPose(b,d),y=groundAt(p.x,p.z),a=incline(p.x,p.z,p.h)
  peak=max(peak,y);up=max(up,a);down=min(down,a)
  if(last!==null)jump=max(jump,abs(last-y))
  last=y;steps++
  if(y>.01){scene.sample(p,d,id);samples++}
 }
 result.routes[id]={peak:round(peak),up:round(up),down:round(down),jump:round(jump),steps,samples}
 assert(peak>39&&peak<47&&up>.04&&down<-.04&&max(up,-down)<.11&&jump<.08)
}
result.contact=scene.measure()
console.log(result.routes,'tyres',result.contact.samples,'missing',result.contact.gaps.length)
assert(result.contact.samples>140000&&result.contact.triangles>200000)
assert.deepEqual(result.contact.gaps.slice(0,4),[])
assert(result.contact.high<.058&&result.contact.low>.005)

// Start, hold the brake, climb in low gear and coast or brake downhill.
// Compare the same controls in both directions on the same slope.
const bus=toTrip('179')
for(const d of [3168,4700,5298]){
 const start=busPose(bus,d),pitch=incline(start.x,start.z,start.h)
 if(abs(pitch)<.018)continue
 function run(reverse,v,throttle,brake){
  const car={...start,spec:'bus',travel:0,door:0,v,steer:0,h:start.h+(reverse?Math.PI:0)}
  car.pitch=reverse?-start.pitch:start.pitch
  for(let i=0;i<40;i++)drive(car,.0125,throttle,0,brake)
  assert.equal(car.brake,brake)
  return round(car.v)
 }
 const asc=pitch<0
 for(const reverse of [false,true])assert.equal(run(reverse,0,0,true),0)
 const row={d,pitch:round(pitch),ascending:run(asc,0,1,false),descending:run(!asc,0,1,false),
  coastUp:run(asc,4,0,false),coastDown:run(!asc,4,0,false),
  brakingUp:run(asc,8,0,true),brakingDown:run(!asc,8,0,true)}
 assert(row.ascending>0&&row.descending-row.ascending>.15)
 assert(row.coastDown-row.coastUp>.15)
 assert(row.brakingDown<8&&row.brakingDown-row.brakingUp>.15)
 result.runs.push(row)
}
console.log('Grade acceleration',result.runs)
assert(result.runs.length>=2)
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(result,null,1)+'\n')
