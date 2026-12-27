import assert from 'node:assert/strict'
import {junctionQueues,clearsStoppedQueue,coachGap} from './dist/sg-flow.js'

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
 // Old 24-stop night service, near 7,654 m. At exactly 8.8 m both
 // drivers can still brake for the exit. The second driver is already
 // committed at the near node and needs room to leave it first.
 second.legs[0].end=2.566948
 second.legs[1].end=8.8
 junctionQueues(queue,1954.1)
 assert.equal(first.giveWay,0)
 assert.equal(second.giveWay,Infinity)
 // On the outbound approach the other driver has *also* crossed
 // a node, but its previous crossing was on another road.
 first.legs.unshift({...first.legs[0],crossing:99,end:-3.505})
 second.legs[0].end=.266
 first.v=1
 junctionQueues(queue,1954.15)
 assert.equal(second.giveWay,0)
 first.v=0
 junctionQueues(queue,1954.2)
 assert.equal(first.giveWay,0)
 assert.equal(second.giveWay,Infinity)
 // At a 25 ms step the other nose got 1.26 m beyond the line and
 // was held by the crossing car itself, 8.31 m ahead in its path.
 first.x=-14100.8;first.z=879.81;first.legs[1].end=7.5369
 second.x=-14106.79;second.z=885.65;second.legs[0].end=2.5669
 junctionQueues(queue,1954.3)
 assert.equal(second.giveWay,Infinity)
 second.x-=4
 junctionQueues(queue,1954.4)
 assert.equal(second.giveWay,0)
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

// At the Boon Lay approach a stopped 192 was being passed on its
// right. Its neighbour turned under the nose, detected the blocked
// sweep too late, and stopped in front of both the coach and the 179.
const corner={x:-12907.989205,z:1135.934683,a:-.950490257,b:.310754359,u:-.066631199,v:-.997777672,r:2.69977}
const coach={x:-12896.95243,z:1135.28088,h:-1.88718214,v:0,elev:.072}
const turning={h:-1.88718214,v:3.2,elev:.073,d:96.973,total:109,legs:[
 {x:-12900.783529,z:1133.578851,u:corner.a,v:corner.b,start:95.328551,end:102.909561,l:7.58101,outCurve:corner},
 {x:corner.x,z:corner.z,u:corner.u,v:corner.v,start:102.909561,end:109.045402,l:6.135841,inCurve:corner}
]}
for(let delta=0;delta<.25;delta+=.01){
 const d=turning.d+delta,t=d-turning.legs[0].start+.105
 const car={...turning,d,x:turning.legs[0].x+t*corner.a,z:turning.legs[0].z+t*corner.b}
 const gap=coachGap(car,coach)
 assert(gap>1.9&&gap<2.4)
 assert.equal(coachGap(car,{...coach,x:coach.x+1}),Infinity)
}

// 179 after stop 27321 at 22:00. At 2,820.75 m the outside vehicle
// has passed the coach centre. Its tail clears by 17 cm at the apex.
// The bus must wait for it. An encroaching or moving bus still blocks it.
{
 const bus={x:-14467.13232,z:340.96927,h:-1.505774,v:0,elev:.073}
 const points=[[-14465.45045,338.24595],[-14470.12347,337.58983],[-14475.57519,338.49845],[-14486.88321,340.49987]]
 let total=0
 const legs=points.slice(1).map(([X,Z],i)=>{
  const [x,z]=points[i],l=Math.hypot(X-x,Z-z),start=total
  return {x,z,l,u:(X-x)/l,v:(Z-z)/l,start,end:total+=l}
 })
 const [a,b]=legs
 a.outCurve=b.inCurve={x:b.x,z:b.z,a:a.u,b:a.v,u:b.u,v:b.v,r:.962914}
 const outside={x:-14471.69288,z:337.86922,h:-1.707934,d:a.l+1.486296,v:0,elev:.073,total,legs}
 assert.equal(coachGap(outside,bus),Infinity)
 assert.equal(coachGap(outside,{...bus,v:2}),0)
 assert.equal(coachGap(outside,{...bus,z:bus.z-.25}),0)
 assert.equal(coachGap(outside,bus,{conflict:()=>()=>true}),0)
}

// On the approach to NTU on the 25-stop service. A car follows
// a bend across a stopped coach's nose. A blocked exit still holds it.
{
 const coach={x:-14409.157224,z:462.916636,h:-.413107,elev:.072,v:0}
 const path=[[-14411.381727,449.364106],[-14414.716019,458.861784],
  [-14417.878042,468.857859],[-14429.143,486.518]]
 const legs=[]
 let total=0
 for(let i=1;i<path.length;i++){
  const [x,z]=path[i-1],u=path[i][0]-x,v=path[i][1]-z,l=Math.hypot(u,v)
  legs.push({x,z,u:u/l,v:v/l,l,start:total,end:total+l})
  total+=l
 }
 const car={x:-14412.923731,z:453.756481,h:-2.803970,elev:.073,v:0,d:4.550183,total,legs}
 assert.equal(coachGap(car,coach),Infinity)
 assert.equal(coachGap(car,{...coach,x:coach.x-1}),0)
 assert.equal(coachGap(car,{...coach,v:2}),0)
 assert.equal(coachGap(car,coach,{conflict:()=>()=>true}),0)
}

// 19 Dec, 22:00. The approaching saloon is still 9.695 m ahead along
// its own lane. The stopped bus is angled away and leaves 4.033 m.
{
 const bus={x:-14637.326416,z:561.762374,h:-2.1254,v:0,elev:.073}
 const car={x:-14647.030963,z:565.772619,h:.784695,v:0,elev:.073,d:0,total:30}
 car.legs=[{...car,start:0,end:30,l:30,u:Math.sin(car.h),v:-Math.cos(car.h)}]
 assert.equal(coachGap(car,bus),Infinity)
 assert.equal(coachGap(car,{...bus,x:bus.x-1}),0)
 assert.equal(coachGap(car,{...bus,v:1}),0)
}

// A stationary 199 blocks the car on the first entry to the roundabout.
// Its priority at the next entry would otherwise hold up the car in front
// of the 179. The 199 itself needs the 179 to clear the opposing bend.
{
 const blocked={id:752,x:0,z:0,h:0,w:[3],v:0,elev:.073,d:0,total:32,legs:[
  {x:0,z:0,start:0,end:15.18,l:15.18,u:0,v:-1,crossing:100,junction:{start:4.88,stop:10.4}},
  {x:0,z:-15.18,start:15.18,end:32,l:16.82,u:0,v:-1}
 ]}
 const near={id:689,x:-10.29,z:-15.18,h:Math.PI/2,w:[3],v:0,elev:.073,d:0,
  legs:[{u:1,v:0,end:10.29,crossing:100,junction:{start:10.29,stop:10.4}}]}
 const coach={spec:'bus',x:0,z:-9.9,h:0,v:0,elev:.073}
 junctionQueues([near,blocked],982)
 assert.equal(near.giveWay,0)
 junctionQueues([near,blocked],983,[coach])
 assert.equal(near.giveWay,Infinity)
 junctionQueues([blocked,near],984,[{...coach,elev:5.5}])
 assert.equal(near.giveWay,0)
 junctionQueues([near,blocked],985,[{...coach,v:3}])
 assert.equal(near.giveWay,0)
}
