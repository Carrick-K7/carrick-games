import assert from 'node:assert/strict'
import {Round} from '../dist/sim.js?v=2.7.0'
for(const kit of [0,5]){
 let events=0
 const r=new Round({kit,seed:36142},(type,e)=>{if(type==='shot'&&!e.a.i)events++})
 r.units=[r.p];const tick=(k={})=>r.update(1/60,k)
 let taps=0,automatic=0
 for(let i=0;i<100;i++){
  for(let j=0;r.cool>0||r.cycling||r.swap||r.reload||!r.supply[0];j++){
   if(!r.supply[0]&&!r.reserve[0]){r.reserve[0]=r.gun.mag*5;r.refill()}
   assert.ok(j<300);tick()
  }
  r.aim=i%3!==0
  const before=events
  tick({fire:true,tap:true})
  if(events===before+1)taps++
  tick()
  assert.equal(events,before+1)
  if(!r.supply[0])automatic++
 }
 assert.equal(taps,100);assert.equal(r.shots,100)
 assert.ok(automatic>0)
 for(let n=0;n<30;n++){
  for(let t=0;t<109;t++){
   if(t===19||t===70)r.aim=true
   if(t===31||t===87)r.aim=false
   if(t===37)r.select(1)
   if(t===60)r.select(0)
   tick({jump:t===2,KeyW:t<12,ShiftLeft:t<12,ArrowLeft:t%12===1})
   assert.ok(Number.isFinite(r.ads+r.magnification+r.p.pitch+r.p.yaw+r.p.y))
   assert.ok(r.ads>=0&&r.ads<=1)
  }
  assert.equal(r.slot,0);assert.ok(!r.swap&&!r.scoped&&r.ads<.005)
 }
 console.log('Kit',kit,'registered',taps,'of 100 eligible taps within one simulation tick and completed 30 movement sequences.')
}
