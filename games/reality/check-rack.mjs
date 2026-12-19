import {createCanvas} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
global.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {routes,prepareNetwork}=await import('./dist/network.js')
const {assignments}=await import('./dist/bus-fleet.js')
const {knuckle}=await import('./dist/dynamics.js')
const {board,operate,doorControl}=await import('./route-fixture.mjs')
const {prepareSignals}=await import('./dist/signals.js')
prepareNetwork();prepareSignals()
const deg=180/Math.PI
let passes=0,tally=0,minLeft=0,maxRight=0,peakDive=0,peakRoll=0
for(let r of routes)for(let m of assignments[r.no]){
 const c={redStop:true};board(c,r,0,true,m.code)
 let dt=1/24,t=0,left=0,right=0,prev=0,seen=new Set()
 const sample=r.no==='M198'&&m.code==='K8'&&!r.rev
 while(!c.bus.done&&t<1800){
  operate(c,dt,t,{})
  if(c.bus.dwell&&c.bus.front>.85&&(m.single||c.bus.rear>.85))seen.add(c.bus.index)
  if(c.bus.front>.002||c.bus.rear>.002)assert.equal(c.v,0)
  if(m.single)assert.equal(c.bus.rear,0)
  const a=c.wheelAngle*deg
  assert(Number.isFinite(a))
  assert(Math.abs(a-prev)<31.1,'Steering jump')
  const x=knuckle(c,m,-m.track/2),y=knuckle(c,m,m.track/2)
  assert(Math.sign(x)===Math.sign(c.wheelAngle)&&Math.sign(x)===Math.sign(y))
  if(Math.abs(x)>.005)assert(c.wheelAngle>0?y>x:x<y)
  left=Math.min(left,a);right=Math.max(right,a)
  peakDive=Math.max(peakDive,Math.abs(c.pitch)*deg)
  peakRoll=Math.max(peakRoll,Math.abs(c.roll)*deg)
  if(sample&&Math.round(t/dt)%12===0&&Math.abs(a)>20)console.log('bend',t.toFixed(1),c.bus.index,c.bus.at.toFixed(1),a.toFixed(),(c.v*3.6).toFixed())
  prev=a;t+=dt
 }
 assert(c.bus.done)
 for(let i=0;i<48;i++)operate(c,dt,t+i*dt,{})
 assert.equal(c.bus.front,1)
 assert.equal(c.bus.rear,Number(!m.single))
 assert(Math.abs(c.wheelAngle)<.015)
 seen.add(c.bus.index)
 assert.equal(seen.size,r.stops.length)
 tally+=seen.size
 if(sample)console.log('M198',left,right)
 minLeft=Math.min(minLeft,left);maxRight=Math.max(maxRight,right)
 passes++
 board(c,r,0,false,m.code)
 if(m.single){doorControl(c,'rear',null,()=>{});assert(!c.bus.rearCmd)}
 doorControl(c,'both',null,()=>{})
 assert(!c.bus.frontCmd&&!c.bus.rearCmd)
}
console.log({passes,tally,minLeft,maxRight,peakDive,peakRoll})

