import assert from 'node:assert/strict'
import {junctionQueues,clearsStoppedQueue} from './dist/sg-flow.js'

// Excerpt from a night run near Pioneer Rd N. Two crossing nodes in the
// same signal box share their priority until both cars leave it. A third
// driver remains behind the line, regardless of the input iteration order.
const make=(id,x,z,h,start,earlier,ends,dirs)=>{
 const box={start,stop:16,queuedAt:earlier,light:[-14097.4,875.1],h}
 const legs=ends.map((end,i)=>({crossing:101+i,box,end,u:Math.sin(dirs[i]),v:-Math.cos(dirs[i])}))
 return {id,x,z,h,v:0,elev:.073,d:0,w:[3],legs}
}
for(const reverse of [false,true]){
 const first=make(1379,-14099.809,879.037,-2.233,-4.19,1811.975,[8.8,18.05],[-2.233,-.11])
 const second=make(1383,-14107.459,884.852,-.714,1.786,1813.55,[1.786,8.0188456],[-.72,-.714])
 const waiting=make(1387,-14085.88,864.04,-2.26,25.92,1815.6,[25.92,30.86],[-2.26,-.11])
 const queue=[first,second,waiting]
 if(reverse)queue.reverse()
 junctionQueues(queue,1954)
 assert.equal(first.giveWay,0)
 assert.equal(second.giveWay,Infinity)
 assert(waiting.giveWay>0)
 second.d=20
 junctionQueues(queue,1955)
 assert.equal(first.giveWay,Infinity)
}
console.log('Split-junction leaders both released in order, full 8.8 m yield line preserved')

// At Nanyang Drive a westbound car turns south beside the northbound
// queue. The straight line along the current nose clips an opposing car
// 6.54 m away. Its actual outgoing lane must remain physically separate.
const lane=(x,u)=>({d:0,total:27,legs:[{x,z:310.6,u,v:Math.sqrt(1-u*u),l:27,start:0,end:27}]})
const north={x:-15766.842,z:315.926,h:-.093}
assert(clearsStoppedQueue(lane(-15762.26,.097),north,6.54))
assert(!clearsStoppedQueue(lane(-15762.26,-.62),north,6.54))
assert(!clearsStoppedQueue(lane(-15766.8,.097),north,6.54))
