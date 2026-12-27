import assert from 'node:assert/strict'
import {route,runLoop,saveReport} from './service-check.mjs'
import {nearby,onTrack,point} from '../dist/sg-net.js'
import {busApproach} from '../dist/sg-approach.js'
import {signalPhase} from '../dist/sg-flow.js'
import {createWorld,visitStreetMeshes} from '../dist/sg-world.js'
import {setCollector} from '../dist/render.js'

export function checkHeads(id,line,tests){
 const tiles=new Set(),heads=[]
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
 const trials=[]
 // Test against the rendered signal cycle, without fixing a stop time.
 for(const [no,dir,h,entry]of tests){
  const head=heads.find(s=>Math.abs(s.h-h)<.1)
  assert(head,'Missing '+id+' signal '+h)
  const t=route(no,dir),i=entry?t.list.findLastIndex(q=>q.id===id)-1:t.list.findIndex(q=>q.id===id)
  assert(i>=0&&i<t.list.length-1,[no,dir,i,id].join('/'))
  const gate=onTrack(t.seg,line,t.list[i].d,t.list[i+1].d)
  const approach=point(t.seg,gate.d-10)
  const bearing=Math.atan2(head.X-approach.x,approach.z-head.Z)
  assert(Math.cos(bearing-approach.h)>.82&&Math.cos(head.h-approach.h)>.98)
  for(let time=0;time<120;time+=.25){
   assert.equal(signalPhase(line.x,line.z,head.h,time),signalPhase(line.x,line.z,approach.h,time))
  }
  let reds=0
  for(const offset of [0,13,26,39]){
   const b=route(no,dir)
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
   trials.push({no,dir,h,offset,held:+held.toFixed(2),stoppedAt,moved,clear})
  }
  assert(reds>0,no+' never held at red')
 }
 console.log(id,'signal',trials.length,'crossings',trials.filter(t=>t.held>1).length,'red holds and green restarts')
 saveReport({line,heads,trials})
}
