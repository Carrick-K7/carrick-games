// The southern bus approach and the car-park ramp run almost parallel.
// Both roads must remain driveable where their rendered strips overlap.
import assert from 'node:assert/strict'
import {db,round,saveReport} from './qa/service-check.mjs'
import {drivingDeck,inBlock,lowRoof} from './dist/sg-net.js'
const ramp=db.roads[52778].deck
assert.equal(ramp.length,4)
const stats={upper:0,lower:0,overlap:0,clearance:Infinity,gradient:0}
const ordered=[52778,141005,141006]
let previous
for(const id of ordered)for(const s of db.roads[id].deck){
 const [,x,z,u,v,len,lo,hi]=s,h=Math.atan2(u,-v)
 if(previous)assert(Math.hypot(previous[0]-x,previous[1]-z,previous[2]-lo)<.01)
 previous=[x+u*len,z+v*len,hi]
 stats.gradient=Math.max(stats.gradient,Math.abs(lo-hi)/len)
 for(let d=.1;d<len;d+=.2){
  const X=x+u*d,Z=z+v*d,y=lo+(hi-lo)*d/len
  const q=drivingDeck(X,Z,y,h)
  assert(q&&Math.abs(q.elev-y)<.01&&!inBlock(X,Z,y))
  stats.upper++
 }
}
assert(stats.gradient<.0911)
assert(Math.abs(previous[2]-db.roads[109980].deck[0][6])<.001)
assert(Math.abs(previous[2]-db.roads[109981].deck.at(-1)[7])<.001)
for(const id of [143596,143780]){
 const a=db.roads[id][5]
 for(let j=2;j<a.length;j+=2){
  const x=a[j-2],z=a[j-1],h=Math.atan2(a[j]-x,z-a[j+1])
  const length=Math.hypot(a[j]-x,a[j+1]-z)
  for(let d=.01;d<length;d+=.25)for(const offset of [-1.62,1.62]){
   const X=x+d*Math.sin(h)+offset*Math.cos(h),Z=z-d*Math.cos(h)+offset*Math.sin(h)
   const q=drivingDeck(X,Z,0,h)
   assert(q&&Math.abs(q.elev)<.001&&!inBlock(X,Z,0)&&!lowRoof(X,Z,0,1.29),[id,j,d,offset,X,Z,q?.elev].join(' '))
   stats.lower++
   for(const [,a,b,u,v,l,lo,hi] of ramp){
    const t=(X-a)*u+(Z-b)*v
    if(t<0||t>l||Math.abs((X-a)*v-(Z-b)*u)>2.51+1.29)continue
    const under=lo+(hi-lo)*t/l-.32
    stats.clearance=Math.min(stats.clearance,under)
    stats.overlap++
   }
  }
 }
}
assert(stats.upper>300&&stats.lower>1200&&stats.overlap>45&&stats.clearance>4.95)
console.log('Bukit Batok garage',stats.upper,'upper',stats.lower,'street',stats.overlap,'overlaps, minimum headroom',round(stats.clearance))
saveReport(stats)
