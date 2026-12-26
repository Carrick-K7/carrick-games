// Nanyang Drive → Nanyang Crescent. The slight bend ahead of the
// junction puts the approaching car in the bus's swept path sooner
// than its current heading would suggest. Both runs use lane zero.
import assert from 'node:assert/strict'
import {db} from './vehicles-scene.mjs'
import {busTrip,point,track,onTrack} from '../dist/sg-net.js'
import {laneCount} from '../dist/sg-rights.js'
import {busPose} from '../dist/sg-service.js'
import {busPreview} from '../dist/sg-approach.js'
import {coachGap} from '../dist/sg-flow.js'
const b=busTrip(db.lines.find(l=>l[0]==='179'&&l[1]===0))
assert.equal(laneCount(db.roads[73012],1),1)
assert.equal(laneCount(db.roads[73012],-1),2)
// Excerpt of the generated night traffic. Retain the varying width
// of links 73019, 73018 and 73012, including the joining point.
const legs=track([-14681.3721,599.6508,-14667.7482,585.4258,-14648.7275,567.4716,-14625.8422,544.5542])
function car(d){
 const p=point(legs,d),a=point(legs,d-1.75),q=point(legs,d+2.45)
 return {legs,d,total:legs.total,elev:.073,v:8.51,h:Math.atan2(q.x-a.x,a.z-q.z),
  x:.7*p.x+.15*(a.x+q.x),z:.7*p.z+.15*(a.z+q.z)}
}
const start={x:-14634.037,z:559.2543,h:-2.2735,elev:.072,v:2.36,steer:.0318}
const at=onTrack(b.seg,start,3090,3150).d
for(const auto of [false,true]){
 Object.assign(b,{at,auto})
 const c=auto?{...busPose(b,at,'A95'),v:2.36}:start
 const preview=busPreview(c,b)
 const p=car(9.07)
 assert(preview.priority(p)<c.v)
 assert.equal(preview.priority({...p,v:0}),undefined)
 assert.equal(preview.priority(car(4)),undefined)
 assert.equal(preview.priority(car(66)),undefined)
 // The old hold point blocked the opposing lane at both time steps.
 const late=auto?{x:-14638.58,z:562.11,h:-1.99,elev:.072,v:0}:{x:-14638.99,z:562.64,h:-1.98,elev:.072,v:0}
 assert(Number.isFinite(coachGap(car(37),late)))
 for(let d=9.07;d<=66;d+=.2){
  const other=car(d)
  assert.equal(coachGap(other,c,preview),Infinity,'opposing lane blocked at '+d)
 }
}
console.log('179 yields before the Nanyang Crescent crossing and releases both opposing approaches')
