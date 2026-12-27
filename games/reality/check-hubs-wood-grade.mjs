// The road widens at 122827 → 11369 before 46499. A change in the
// length of a later link can shift the 4 m profile samples at this seam.
// Repeat every eighth of a metre across a whole period, on the route's
// actual geometry, and check every axle against the road under it.
import assert from 'node:assert/strict'
import {busPose,route,saveReport} from './qa/service-check.mjs'
import {track,point,drivingDeck} from './dist/sg-net.js'
import {fleetSpecs} from './dist/sg-coaches.js'

const {sin,cos,abs,max}=Math
const route960=route('960e',1),stop=route960.list.find(s=>s.id==='46499')
const report={stop:stop.id,variants:[],samples:0,maxGap:0,maxRise:0}
const ways=new Set()
for(let k=0;k<32;k++){
 const from=stop.d-120-k/8,to=from+199.91
 const first=point(route960.seg,from),last=point(route960.seg,to)
 const middle=route960.seg.flatMap(s=>s.start>from&&s.start<to?[s.x,s.z]:[])
 const seg=track([first.x,first.z,...middle,last.x,last.z])
 const t={seg,total:seg.total}
 assert.equal(Math.ceil(t.total/4),50)
 for(const [model,{axles}] of Object.entries(fleetSpecs)){
  let prev,rise=0,peak=0
  for(let j=0;j<=250;j++){
   const at=stop.d-28+j/10-from,p=busPose(t,at,model)
   if(prev)rise=max(rise,abs(p.elev-prev.elev))
   prev=p
   for(const z of axles){
    const d=-z*cos(p.pitch),y=p.elev-.073-z*sin(p.pitch)
    const road=drivingDeck(p.x+d*sin(p.h),p.z-d*cos(p.h),y,p.h)
    assert(road,model+' missing deck at '+at)
    ways.add(road.s[0])
    peak=max(peak,abs(road.elev-y))
    report.samples++
   }
  }
  report.variants.push({offset:k/8,model,rise,peak})
  report.maxGap=max(report.maxGap,peak)
  report.maxRise=max(report.maxRise,rise)
  assert(peak<.04&&rise<.02,[model,k,rise,peak].join(' '))
 }
}
assert.deepEqual(ways,new Set([122827,11369]))
assert(report.samples>=152608)
saveReport(report)
console.log('Woodlands Avenue 3 · 960e',report.variants.length,report.samples,report.maxGap,report.maxRise)
