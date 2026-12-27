import assert from 'node:assert/strict'
import {coachGap} from './dist/sg-flow.js'
const {sin,cos}=Math

// Two almost parallel lanes on Clementi Rd near x -5439, z 3489.
// A car already ahead of the centre can clear the bus in slow traffic,
// but new passes, higher speeds and any physical conflict must still wait.
const coach={x:0,z:0,h:-.2,elev:.073,v:2.1,spec:'bus',model:'A95-3'}
function alongside(side,lead=3.52,h=-.25,v=3.8){
 const u=sin(h),r=-cos(h)
 const x=side*cos(coach.h)+lead*sin(coach.h),z=side*sin(coach.h)-lead*cos(coach.h)
 return {x,z,h,v,elev:.073,d:50,total:100,legs:[{x:x-u*50,z:z-r*50,u,v:r,start:0,end:100,l:100}]}
}
assert.equal(coachGap(alongside(2.71),coach),Infinity)
assert(coachGap(alongside(2.71,-2),coach)<5)
assert(coachGap(alongside(2.69,3.52,-.25,9),coach)<2)
assert.equal(coachGap(alongside(2.23),coach),0)
assert.equal(coachGap(alongside(2.71,3.52,-.42),coach),0)
assert.equal(coachGap(alongside(1.32,8.13),coach),0)
console.log('Clear side passage, tighter merges, faster approaches and tail clearance passed')

// The tail of a turning car can sweep into an otherwise clear adjacent
// lane. A following coach must hold BEFORE entering that sweep, on either
// side, without making a second reservation against the departing car.
const {busApproach}=await import('./dist/sg-approach.js')
for(const sign of [-1,1]){
 const side=sign*2.58
 const arc={x:side,z:-4,a:0,b:-1,u:sign,v:0,r:3}
 const car={v:3,x:side,z:0,h:0,elev:3,d:50,total:90,legs:[
  {start:0,end:54,x:side,z:50,u:0,v:-1,l:54,outCurve:arc},
  {start:54,end:90,x:side,z:-4,u:sign,v:0,l:36,inCurve:arc}
 ]}
 const bus={x:0,z:11,h:0,v:4.8,elev:3,spec:'bus'}
 const forecast=Array.from({length:24},(_,i)=>({...bus,z:bus.z-i-1,s:0,c:1,dist:i+1}))
 assert.equal(coachGap(car,bus),Infinity,'present position leaves room to turn')
 assert.equal(coachGap(car,forecast[4]),0,'advancing a bus length would block the car')
 assert.equal(busApproach(bus,{},[car],0,{forecast}),0,'stop short of the turn')
 const through={...car,legs:[{start:0,end:90,x:side,z:50,u:0,v:-1,l:90}]}
 assert.equal(busApproach(bus,{},[through],0,{forecast}),Infinity,'straight lanes stay open')
 assert.equal(busApproach(bus,{},[{...car,elev:.07}],0,{forecast}),Infinity,'independent decks')
}
console.log('Inside lane turn reservations on both sides and clear through lanes passed')

// Two lanes at the NTU approach merge into one roundabout lane. When
// the coach pulls alongside it can trap the saloon as its steering turns
// in, then strike the stopped vehicle with the coach's rear overhang.
for(const sign of [-1,1]){
 const side=sign*3.8,u=-sign*.79,v=-Math.sqrt(1-u*u)
 const arc={x:side,z:-9.3,a:0,b:-1,u,v,r:1.93}
 const car={v:4.8,x:side,z:-4.8,h:0,elev:3,d:50,total:74.5,legs:[
  {start:0,end:54.5,x:side,z:45.2,u:0,v:-1,l:54.5,outCurve:arc,funnel:true},
  {start:54.5,end:74.5,x:side,z:arc.z,u,v,l:20,inCurve:arc}
 ]}
 const c={x:0,z:0,h:0,v:4.18,elev:3,spec:'bus'},b={auto:true}
 const forecast=Array.from({length:24},(_,i)=>({...c,z:-i-1,s:0,c:1,dist:i+1}))
 assert.equal(coachGap(car,c),Infinity)
 assert(coachGap(car,forecast[3])<3)
 assert.equal(busApproach(c,b,[car],0,{forecast}),Infinity,'service braking before a direct hazard')
 assert(b.following<c.v,'let the merging car finish its turn')
 assert(busApproach(c,{auto:false},[car],0,{forecast})<c.v,'warn a manual driver')
 const parallel={...car,legs:[{...car.legs[0],funnel:false},car.legs[1]]}
 for(const other of [parallel,{...car,elev:0}]){
  assert.equal(busApproach(c,b,[other],0,{forecast}),Infinity)
  assert.equal(b.following,Infinity)
 }
 assert.equal(busApproach(c,b,[{...car,x:0,z:-7}],0,{forecast}),0,'immediate hazard still brakes')
}
console.log('Roundabout entry merges on both sides and direct emergency braking passed')
