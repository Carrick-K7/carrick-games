// Replay real traffic plans on the same network used by the game.
// Lanes are numbered from the left in the current direction of travel.
import assert from 'node:assert/strict'
import {db} from './qa/vehicles-scene.mjs'
import {junctionKey,distTo,drivingDeck,inBlock} from './dist/sg-net.js'
import {prepareFlow,stepTraffic} from './dist/sg-flow.js'
import {routeOptions,advanceTurn,wayOpen,openLanes,controlOpen,turnOpen,laneChoices,deferredArrow} from './dist/sg-rights.js'
import {roadGraph,nextArcs} from './dist/sg-directions.js'
const {atan2,abs,hypot,ceil}=Math
const graph=roadGraph(),now=Date.UTC(2026,11,21,8),o=routeOptions({now})
function choices(id,to){
 const w=db.roads[id],i=graph.base[id]+(to??w[5].length-2)-2
 const result=new Map()
 nextArcs(graph,graph.arc(i),advanceTurn(0,id),o,(b,ctx,mask)=>result.set(b.id,mask))
 return Object.fromEntries(result)
}
// A repeated arrow at the widening must not close the two turn pockets.
assert.deepEqual(choices(93273),{122949:15})
// Pioneer Road North, both directions and PIE approach, including the
// interior split, the next turn pocket and two almost parallel exits.
assert.deepEqual(choices(59782,2),{59782:3,142899:12})
assert.deepEqual(choices(89521),{3915:1,61530:30})
assert.deepEqual(choices(61530),{143096:12,143141:3})
assert.deepEqual(choices(61586),{3911:6,3917:3})
assert.deepEqual(choices(105688),{37730:3})
assert.deepEqual(choices(60979),{130031:3})
assert.deepEqual(choices(30105),{51141:31})
assert.deepEqual(deferredArrow(db.roads[30105],6,1,db.roads[51141],1,.01,o,advanceTurn(0,30105)),[2,2,2,4,4])
assert.equal(openLanes(db.roads[113701],1,o),0)
assert.equal(openLanes(db.roads[113701],1,routeOptions({now:now-31*60000})),1)
assert.equal(openLanes(db.roads[113701],1,routeOptions({now,mode:'bus'})),1)
assert.deepEqual(choices(49655),{})
function inspect(p,q){
 const key=junctionKey(p.w,p.j),start=q.j-2*q.m
 assert.equal(key,junctionKey(q.w,start),'no planar shortcuts')
 assert(controlOpen(key,o))
 assert(wayOpen(p.w,p.m,o)&&wayOpen(q.w,q.m,o))
 assert(openLanes(p.w,p.m,o)&1<<p.lane)
 assert(openLanes(q.w,q.m,o)&1<<q.lane)
 assert(turnOpen(p.w,p.j,p.m,q.w,q.m,p.context,o))
 assert.equal(q.context,p.w===q.w?p.context:advanceTurn(p.context,q.w[8]))
 const a=p.w[5],b=q.w[5]
 const u=a[p.j]-a[p.j-2*p.m],v=a[p.j+1]-a[p.j-2*p.m+1]
 const dx=b[q.j]-b[start],dz=b[q.j+1]-b[start+1]
 const turn=atan2(u*dz-v*dx,u*dx+v*dz)
 assert(laneChoices(p.w,p.j,p.m,q.w,turn,o,q.m,p.context)&1<<p.lane)
 assert(hypot(p.x+p.l*p.u-q.x,p.z+p.l*p.v-q.z)<.001)
 assert.equal(p.outCurve,q.inCurve)
}
const stats={cars:0,legs:0,turns:0,bends:0,changes:0,ring:0,deck:0,samples:0,held:0}
const corners=new Set(),seen=new WeakSet()
for(const id of [61530,60979,105688,113701,30105,18457,6629,101185,143141,3987]){
 prepareFlow()
 const [x,z]=db.roads[id][5]
 const observer={x:x+7,z:z+6,y:1.67,h:0}
 let record=new Map()
 for(let i=0;i<=600;i++){
  const t=i*.15,cars=stepTraffic(observer,t,[],null,now+t*1000)
  const next=new Map()
  for(const car of cars){
   const last=record.get(car)
   if(!last)stats.cars++
   else assert(distTo(car,last)<6.2)
   record.delete(car)
   next.set(car,{x:car.x,z:car.z})
   for(let j=1;j<car.legs.length;j++){
    const p=car.legs[j-1],q=car.legs[j]
    if(seen.has(p))continue
    seen.add(p)
    inspect(p,q)
    stats.legs++
    if(p.w!==q.w)stats.turns++
    if(p.change)stats.changes++
    if(p.w.sg[8]==='roundabout')stats.ring++
    if(p.w.deck)stats.deck++
    const c=p.outCurve
    if(!c)continue
    stats.bends++
    corners.add(junctionKey(p.w,p.j))
    assert(c.r<=.44*Math.min(p.l,q.l)+.001)
    if(p.w.deck||q.w.deck)continue
    for(let k=0,n=ceil(2*c.r/.8);k<=n;k++){
     const f=k/n
     const x=c.x+c.r*(f*f*c.u-(1-f)*(1-f)*c.a)
     const z=c.z+c.r*(f*f*c.v-(1-f)*(1-f)*c.b)
     assert(drivingDeck(x,z,0,atan2(c.u,-c.v))&&!inBlock(x,z,0))
     stats.samples++
    }
   }
  }
  for(const p of record.values())assert(distTo(observer,p)>380)
  record=next
 }
}
// A real bus-lane transition must invalidate buffered future movements.
// Affected cars remain visible and obey the control until the lane reopens.
for(const id of [113701,113700,30105]){
 prepareFlow()
 const [x,z]=db.roads[id][5],p={x:x+10,z:z+8,y:1.67,h:0}
 stepTraffic(p,0,[],null,now-31*60000)
 const changed=stepTraffic(p,.05,[],null,now)
 const waiting=changed.filter(a=>Number.isFinite(a.restrictedAt))
 stats.held+=waiting.length
 for(let i=1;i<=150;i++)stepTraffic(p,.05+.1*i,[],null,now+100*i)
 for(const a of waiting)assert(a.d<=Math.max(.05,a.restrictedAt)+.4)
 stepTraffic(p,16,[],null,now+100*60000)
 for(const a of waiting)assert(!Number.isFinite(a.restrictedAt))
}
console.log('Singapore ambient flow',stats,'distinct curved vertices',corners.size)
assert(stats.legs>1500&&stats.turns>500&&stats.bends>100&&corners.size>50)
assert(stats.changes&&stats.ring&&stats.deck&&stats.samples&&stats.held)
