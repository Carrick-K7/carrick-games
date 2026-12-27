import assert from 'node:assert/strict'
import {db,busPose,route} from './qa/service-check.mjs'
import {drive} from './dist/sg-service.js'
import {fleetSpecs} from './dist/sg-coaches.js'
import {track,drivingDeck} from './dist/sg-net.js'

const {sin,cos,abs,max}=Math
let samples=0,peak=0
function measure(c,{axles}){
 for(const z of axles){
  const d=-z*cos(c.pitch),y=c.elev-.073-z*sin(c.pitch)
  const road=drivingDeck(c.x+d*sin(c.h),c.z-d*cos(c.h),y,c.h)
  assert(road)
  const gap=abs(road.elev-y)
  assert(gap<.033,[road.s[0],c.x,c.z,z,gap].join(' '))
  peak=max(peak,gap);samples++
 }
}
// Cross each of the two steep PIE crests manually and automatically.
// Use the actual adjoining deck vertices, independently of stop changes.
for(const [from,to] of [[8841,6629],[6629,8842]]){
 const approach=db.roads[from].deck.slice(-3),exit=db.roads[to].deck.slice(0,4)
 const seg=track([...approach,...exit].flatMap(s=>[s[1],s[2]]))
 const t={seg,total:seg.total},at=seg[3].start
 for(const [model,spec]of Object.entries(fleetSpecs)){
  const car={...busPose(t,at-5,model),spec:'bus',model,v:6,door:0,steer:0,travel:0}
  let frames=0
  for(;car.travel<10&&frames<210;frames++){
   drive(car,1/60,.5,0,false)
   measure(car,spec)
   measure(busPose(t,at-5+car.travel,model),spec)
  }
  assert(frames>72&&frames<210,model+' stalled')
 }
}
// At the Changi fork route 36 follows an intermediate service profile.
// Nearest-deck sampling alone would introduce a discontinuous step.
const b=route('36')
let prev=busPose(b,52194)
for(let at=52194.1;at<52212;at+=.1){
 const p=busPose(b,at)
 assert(abs(p.elev-prev.elev)<.023,[at,p.elev,prev.elev].join(' '))
 prev=p
}
console.log('PIE coach axle checks',samples,'largest vertical error (m)',peak)
