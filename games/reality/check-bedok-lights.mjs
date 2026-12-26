import assert from 'node:assert/strict'
import {route,runLoop,saveReport} from './qa/service-check.mjs'
import {nearby,onTrack,point} from './dist/sg-net.js'
import {busApproach} from './dist/sg-approach.js'
import {signalPhase} from './dist/sg-flow.js'
import {createWorld,visitStreetMeshes} from './dist/sg-world.js'
import {setCollector} from './dist/render.js'

const line={x:12076.4,z:2737.7},tiles=new Set(),heads=[]
nearby(line.x,line.z,o=>{if(o.s.some(([x,z])=>Math.hypot(x-line.x,z-line.z)<.1))tiles.add(o)})
assert.equal(tiles.size,1)
setCollector(a=>a)
try{
 createWorld()
 visitStreetMeshes(tiles,(mesh,kind,X,Y,Z,h)=>{
  if(kind==='street'||kind==='landmark'){mesh.clear();return}
  if(kind==='signal'&&[...tiles][0].lights.some(([u,v,,x,z])=>u===X&&v===Z&&Math.hypot(x-line.x,z-line.z)<.1)){
   heads.push({X,Y,Z,h})
  }
 })
}finally{setCollector(null)}
const head=heads.find(s=>Math.abs(s.h+.24)<.1)
assert(head,'Missing northbound bus signal')
const trials=[]
// Exercise an ordinary left and right turn, and both through services.
// Test against the rendered signal cycle, without fixing a stop time.
for(const no of ['7','14','60','69']){
 const t=route(no),i=t.list.findIndex(q=>q.id==='84009')
 const gate=onTrack(t.seg,line,t.list[i].d,t.list[i+1].d)
 const approach=point(t.seg,gate.d-10)
 const bearing=Math.atan2(head.X-approach.x,approach.z-head.Z)
 assert(Math.cos(bearing-approach.h)>.82&&Math.cos(head.h-approach.h)>.98)
 for(let time=0;time<120;time+=.25){
  assert.equal(signalPhase(line.x,line.z,head.h,time),signalPhase(line.x,line.z,approach.h,time))
 }
 let reds=0
 for(const offset of [0,13,26,39]){
  const b=route(no)
  let held=0,moved=0,clear=false,stoppedAt
  const run=runLoop(b,{auto:true,night:true,dt:1/60,from:i,through:i+1,sample(){},traffic(c,b,time,dt){
   const d=gate.d-b.at
   if(d>70||d<0)return Infinity
   const phase=signalPhase(line.x,line.z,head.h,time+offset)
   const speed=busApproach(c,b,[],time+offset)
   if(phase===0&&c.v<.01&&d>9&&d<12){
    held+=dt;stoppedAt=d
    assert.equal(speed,0)
   }
   if(held>1&&d<10&&c.v>.1&&!moved){assert.equal(phase,2);moved++}
   if(d<1.5&&c.v>.1)clear=true
   return speed
  }})
  assert.deepEqual(run.blocked,[])
  assert.deepEqual(run.fail,[])
  assert(clear&&run.calls[1].id===b.list[i+1].id)
  if(held>1){assert.equal(moved,1);reds++}
  trials.push({no,offset,held:+held.toFixed(2),stoppedAt,moved,clear})
 }
 assert(reds>0,no+' never held at red')
}
console.log('Bedok signal',trials.length,'crossings',trials.filter(t=>t.held>1).length,'red holds and green restarts')
saveReport({line,head,trials})
