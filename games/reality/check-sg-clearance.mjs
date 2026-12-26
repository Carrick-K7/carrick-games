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
