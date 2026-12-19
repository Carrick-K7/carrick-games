import './load-groceries.mjs'
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
global.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {routes,prepareNetwork,platforms,pose,marketDoor,markets}=await import('./dist/network.js')
const {prepareSignals}=await import('./dist/signals.js')
const {operate,board,doorControl}=await import('./route-fixture.mjs')
const {makeCity,hits,road}=await import('./dist/city.js')
const {initPaint,nightWindows}=await import('./dist/paint.js')
const {clearance}=await import('./dist/dynamics.js')
const {busFor}=await import('./dist/bus-fleet.js')
const {population,traffic,simulateTraffic,clearArrival}=await import('./dist/actors.js')
const {setCollector}=await import('./dist/render.js')
const live=process.argv.includes('live')
prepareNetwork();prepareSignals()
if(live){
 setCollector(b=>{b.clear()})
 initPaint();nightWindows();makeCity()
 const {shopLayout,prepareShops}=await import('./dist/shop-model.js')
 prepareShops()
 for(const [i,m] of markets.entries()){
  const room=shopLayout(i);assert(room.obstacles.length>15)
  console.log(m.name,room.zones.map(z=>z.name).join(' '),room.spawn,room.obstacles[0])
  for(let j=1;j<=9;j++){const [x,z]=marketDoor(i,j);assert(!hits(x,z,.36))}
 }
 population()
}
let total=0
for(let r of routes){
 if(process.env.LINES&&!process.env.LINES.split(',').includes(r.no))continue
 if(process.argv.includes('more')&&!['M453','M505','M156','M300','M385','高快32','M309','M568'].includes(r.no))continue
 const busSpec=busFor(r.no)
 let c={redStop:true},t=0,stopped=0,seen=new Set(),count=0,T=0,bs=[]
 if(live)for(let i=0;i<=r.length;i+=1){
  const [x,z,h]=pose(r,i)
  if(!road(x,z,.6)||!clearance(x,z,h,busSpec))bs.push([~~x,~~z])
 }
 board(c,r);let b=c.bus
 if(live)clearArrival(c)
 while(t<1800&&!b.done){
  let dt=live?.20:.045;const steps=live?5:1
  for(let j=0;j<steps;j++){
   operate(c,dt/steps,t,{})
   if(b.dwell&&b.front>.95&&(b.spec.single||b.rear>.95))seen.add(b.index)
   if(b.front>0||b.rear>0)assert(!c.v,'moving with open doors')
   assert(Number.isFinite(c.x+c.z+c.v+c.h))
   if(c.stopped)stopped+=dt/steps
   t+=dt/steps
  }
  if(live)simulateTraffic(dt,t,c)
  if(b.wait>124)break
 }
 for(let j=0;j<60;j++)operate(c,.03,t+j*.03,{})
 if(b.done&&b.front===1&&(b.spec.single||b.rear===1))seen.add(b.index)
 console.log(r.no,r.rev,~~t,seen.size+'/'+r.stops.length,Math.round(stopped)+'s red',bs.length?'collision '+bs.length+' '+bs.slice(0,2).join(';'):'',b.done?'ok':'FAIL '+b.index+' '+(~~c.x)+','+(~~c.z)+' wait '+~~b.wait)
 if(bs.length||!b.done||seen.size!==r.stops.length)process.exitCode=1
 total+=seen.size
}
console.log(routes.length,platforms.length,total)
if(live){
 const c={assist:true,redStop:true};board(c,routes[0],0,false);clearArrival(c)
 const input={f:1,steer:0,hand:false}
 const tick=(t)=>{for(let i=0;i<t;i++)operate(c,.01,i*.01,input)}
 tick(100);assert.equal(c.v,0)
 doorControl(c,'front',null,console.log);tick(120);assert.equal(c.v,0)
 doorControl(c,'rear',null,console.log);tick(370);assert(c.v>1)
 doorControl(c,'front',null,console.log);assert.equal(c.bus.frontCmd,false)
 assert(!c.bus.replay);console.log('manual interlock OK')
}
