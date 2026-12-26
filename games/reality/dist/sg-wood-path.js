// © OpenStreetMap contributors, ODbL. The survey traces cross at lane
// centrelines. Reserve a 12 m coach's swept path at the two B1 corners
// and follow the turns on the adjoining avenues before the next pole.
import {turns} from './sg-stand-plan.js'

const below=[
 [-39079,-95720,10.7],[-38950,-95354,10.7],
 [-39017,-95344,10.4],[-38816,-94954,12],
 [-37201,-96004,21]
]
const above=[
 [-36503,-96986,11.7],[-34702,-97538,12.1],
 [-34745,-97381,13],[-34464,-97439,12],[-34521,-97601,12],
 [-34664,-97173,17],[-34730,-97233,16],[-34839,-97247,17],
 [-41000,-94630,12],[-39019,-100719,12],
 [-41904,-93469,12],[-40962,-94308,12],[-40862,-94196,12]
]
const cache=new WeakMap()
function metres(a){
 let total=0
 for(let i=2;i<a.length;i+=2)total+=Math.hypot(a[i]-a[i-2],a[i+1]-a[i-1])
 return total/10
}
function ramp(a,d){
 let length=0
 for(let i=2;i<a.length;i+=2){
  length+=Math.hypot(a[i]-a[i-2],a[i+1]-a[i-1])
  if(Math.abs(length/10-d)<.15)return i
 }
 return -1
}
function underground(a,berth){
 // Swing to the outside of the 143617 junction, retaining the straight
 // loading position at B14. B10 then doubles back onto 143709.
 if(berth>=9&&a[2]===-39058&&a[3]===-95711){
  a.splice(2,2,-38834,-95798,-39079,-95720)
  if(berth===10&&a[6]===-38939&&a[7]===-95374)a.splice(6,2,-38950,-95354)
 }
 return turns(a,below)
}
function avenue(a){
 // Northbound on Ave 2, the bus-only slip 944202744 branches before
 // the Ave 7 lights at the zebra 8742005773. East-west arrivals instead
 // enter from Ave 7 via 174286676. Both meet the ramp at the same node.
 const split=a.indexOf(-34619)
 if(split>=0&&a[split+1]===-97056&&a.at(-2)===-35054&&a.at(-1)===-97195)
  a.splice(split+2,a.length-split-4,-34664,-97173,-34730,-97233,-34839,-97247)
 // Use the full junction apron before steering into Ave 7 and Ave 2.
 const square=a.indexOf(-36492)
 if(square>0&&a[square+1]===-97003)a.splice(square,2,-36503,-96986)
 const north=a.indexOf(-34718)
 if(north>0&&a[north+1]===-97548)a.splice(north,2,-34702,-97538)
 return turns(a,above)
}
// Work on the corrected surface link. Several earlier arrivals went past
// the ramp twice. Splitting at the grade break keeps the same portal even
// if a surface correction changes the length of the first or last leg.
export function woodPath(shift,link){
 const cached=cache.get(shift)
 if(cached&&link.length===cached.source.length&&link.every((v,i)=>v===cached.source[i]))return cached
 const [,d,berth]=shift
 const i=ramp(link,d>0?d:metres(link)+d)
 if(i<0)return {link,level:d}
 const rampSide=d>0?link.slice(0,i+2):link.slice(i)
 const street=d>0?link.slice(i):link.slice(0,i+2)
 const b1=underground(rampSide,berth),road=avenue(street)
 const result={source:link,link:d>0?b1.concat(road.slice(2)):road.concat(b1.slice(2)),level:Math.sign(d)*metres(b1)}
 cache.set(shift,result)
 return result
}
