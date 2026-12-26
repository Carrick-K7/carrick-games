import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {db} from './qa/vehicles-scene.mjs'
import {signalPhase,prepareFlow,stepTraffic} from './dist/sg-flow.js'
import {signalGroup} from './dist/sg-signals.js'
import {pedals} from './dist/driver.js'
import {drivingDeck,distTo} from './dist/sg-net.js'
const {drive}=await import('./dist/sg-service.js')
const {round,abs,atan2,cos,sin,PI}=Math
const rd=n=>round(n*1000)/1000
prepareFlow()

// All four approaches are on the actual divided crossing. It straddles
// a timing-grid boundary and the two roads are not quite perpendicular.
const arms=[]
for(const [id,x,z]of [[18457,5445.1,-4242.6],[18507,5417.9,-4239.3],[53257,5449.1,-4210.9],[53256,5424.4,-4204.2]]){
 const w=db.roads[id],pts=w[5]
 const j=pts.findIndex((a,k)=>!(k%2)&&abs(a-x)<.01&&abs(pts[k+1]-z)<.01)
 assert(j>=2&&w[3]&1)
 const h=atan2(x-pts[j-2],pts[j-1]-z)
 arms.push({id,x,z,name:db.names[w[4]],h,release:[],enter:[0,0,0]})
}
const group=signalGroup(arms[0].x,arms[0].z)
assert(group&&arms.every(a=>signalGroup(a.x,a.z)===group))
const cycle=(a,t)=>signalPhase(a.x,a.z,a.h,t)
for(let i=0;i<460;i++){
 const t=i*.1
 const [n,w,e,s]=arms.map(a=>cycle(a,t))
 assert(n===s&&w===e&&(!n||!w))
}
const groups=new Set()
for(const [x,z]of db.signals){
 const q=signalGroup(x,z)
 assert(q);groups.add(q)
 for(const t of [0,17.9,18,20.9,21,22.9,23,40.9,41,43.9,44,45.9]){
  const a=signalPhase(x,z,q.axis,t),b=signalPhase(x,z,q.axis+PI*.5,t)
  assert(!a||!b)
  assert.equal(a,signalPhase(x,z,q.axis+PI,t))
 }
}
const dt=.05,scenarios=[[0,18,18],[20,-31,33],[31,43,-42]]
let maxQueue=0,pairs=0
for(const [epoch,dx,dz]of scenarios){
 prepareFlow()
 const p={x:group.x+dx,z:group.z+dz,y:1.67,h:0}
 const waiting=new Map()
 for(let i=0;i<=460/dt;i++){
  const t=epoch+i*dt,now=Date.UTC(2026,11,21,8)+1000*t
  const list=stepTraffic(p,t,[],null,now)
  for(const a of list){
   for(const leg of a.legs){
    const b=leg.box
    if(!b||b.start!==leg.end||signalGroup(...b.light)!==group)continue
    const arm=arms.find(q=>abs(q.x-b.light[0])+abs(q.z-b.light[1])<.03)
    if(!arm)continue
    const gap=b.start-b.stop-a.d
    if(gap>38)continue
    const phase=signalPhase(...b.light,b.h,t)
    const waitingSince=waiting.get(a)
    if(gap>=-.12&&a.v<.05&&phase===0&&!waitingSince){
     waiting.set(a,{epoch,id:a.id,at:rd(t),gap:rd(gap),band:a.band})
     maxQueue=Math.max(maxQueue,gap)
    }
    if(waitingSince&&a.v>.2&&phase===2){
     const entry={...waitingSince,started:rd(t)}
     arm.release.push(entry)
     waiting.delete(a)
    }
    if(gap<-.11&&gap+a.v*dt>=-.11)arm.enter[phase]++
   }
  }
 }
}
for(const arm of arms){
 const {release,enter}=arm
 assert(release.length&&enter[2]>0&&enter[0]===0,arm.name)
 for(const b of release){
  const a=release.find(q=>q.epoch===b.epoch&&q.band===b.band&&q.gap<1&&q.started>b.at&&q.started<b.started+1&&q.gap+6<b.gap)
  if(!a)continue
  assert(b.started-a.started>=.2,'followers must wait for their lane to move')
  pairs++
 }
}
assert(maxQueue>=8&&pairs>=2)

// Enter the stop line on a held red using the real pedal and gear logic.
// Signal awareness belongs to automated traffic, never to manual braking.
const driver=[]
for(const a of arms){
 const {x,z,h,id}=a,w=db.roads[id]
 const red=Array.from({length:46},(_,t)=>t).find(t=>!cycle(a,t)&&cycle(a,t+45)===1)
 const side=w[1]*.05*(1-1/w[2])
 const initial={x:x-sin(h)*19-cos(h)*side,z:z+cos(h)*19-sin(h)*side,h,elev:.073}
 assert.equal(drivingDeck(initial.x,initial.z,0,h).s[0],id)
 const c={...initial,spec:'bus',model:'B9TL',gear:2,v:6,door:0,steer:0,travel:0}
 for(let i=0;i<144;i++){
  assert.equal(cycle(a,red+i*.025),0)
  assert.equal(drive(c,.025,pedals(c,true,false),0,false),undefined)
  assert(!c.brake&&c.v>5)
 }
 const d=distTo(initial,c)
 assert(d>19)
 driver.push({id,red,travel:rd(d),speed:rd(c.v*3.6)})
}
const record={signals:db.signals.length,groups:groups.size,group,arms,dt,scenarios,seconds:460*scenarios.length,maxQueue:rd(maxQueue),pairs,driver}
console.log('Signal groups',groups.size,'sequential starts',pairs,'manual red crossings',driver.length,arms.map(a=>a.enter))
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(record,null,1)+'\n')
