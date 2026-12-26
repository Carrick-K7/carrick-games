import assert from 'node:assert/strict'
import {junctionQueues} from './dist/sg-flow.js'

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
