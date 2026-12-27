// Mirrored B/C openings. Observe the unmodified simulation without consuming RNG.
import assert from 'node:assert/strict'
import {Round} from '../dist/sim.js'
import {dist} from '../dist/world.js'
const trials=Number(process.argv[2]||2)
assert(Number.isInteger(trials)&&trials>0)
const median=l=>l.length?+l.slice().sort((a,b)=>a-b)[Math.floor(l.length/2)].toFixed(2):null
for(const phase of [1,2]){
 const arrivals=[],again=[],delays=[],redirect=[],hold=[],sides=[new Set(),new Set()]
 let changes=0,engaged=0
 for(let i=0;i<trials;i++)for(const team of [0,1]){
  const seed=3593+971*i
  const r=new Round({format:0,level:1,team,seed})
  r.phase=phase;r.zone=r.zones[phase]
  const stats=new Map()
  for(const a of r.units)r.spawn(a,true)
  const open=a=>({life:a.deaths,since:r.time,lane:a.lane,stop:0,x:a.x,z:a.z})
  for(let j=0;j<42*60&&r.phase===phase&&!r.over;j++){
   r.update(1/60,{})
   if(r.phase!==phase)break
   for(const a of r.units){
    if(!a.i||a.hp<=0)continue
    let record=stats.get(a)
    if(!record||record.life!==a.deaths){record=open(a);stats.set(a,record)}
    if(a.blockedLane&&!record.blocked){
     record.detour??=r.time;changes++
    }
    record.blocked=a.blockedLane
    if(a.target?.hp>0&&!record.contact){
     record.contact=true
     if(a.deaths)again.push(r.time-record.since)
     engaged++
    }
    if(record.entered)continue
    if(dist(a,r.zone)<r.zone.r+4){
     record.entered=true
     sides[a.team].add(a.lane)
     const elapsed=r.time-record.since
     arrivals.push(elapsed)
     if(record.detour)redirect.push(r.time-record.detour)
     else delays.push(elapsed)
    }
    // A hold at a goal or while firing is intentional. Only count an
    // approach blocked in a 1.2 m pocket with no target or active posture.
    if(a.target||!a.goal||dist(a,a.goal)<1.1||dist(a,record)>.6){
     if(record.stop>=180)hold.push([seed,a.i,Math.round(record.x),Math.round(record.z),record.stop])
     record.x=a.x;record.z=a.z;record.stop=0
    }else record.stop++
   }
  }
  for(const [a,q] of stats)if(q.stop>=180&&!q.entered&&a.hp>0)hold.push([seed,a.i,Math.round(q.x),Math.round(q.z),q.stop])
 }
 const lanes=sides.map(q=>q.size)
 console.log(JSON.stringify({sector:'ABC'[phase],rounds:2*trials,lanes,arrivals:arrivals.length,medianSeconds:median(arrivals),
  clean:median(delays),changes,afterDetour:median(redirect),engaged,respawnToContact:median(again),held:hold.length,longestFrames:Math.max(0,...hold.map(v=>v[4])),locations:hold.slice(0,8)}))
 assert(lanes.every(n=>n>=3)&&arrivals.length>trials*10&&engaged>trials*10,'Inaccessible sector')
}
