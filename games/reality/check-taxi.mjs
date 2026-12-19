import {createCanvas} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
const el=new Map()
globalThis.document={getElementById(id){if(!el.has(id))el.set(id,{dataset:{},append(){},blur(){},setAttribute(){}});return el.get(id)},createElement(tag){return tag==='div'||tag==='span'?{append(){}}:createCanvas(1,1)},body:{classList:{toggle(){}}}}
const {newMeter,tickMeter,createTaxi}=await import('./dist/taxi.js')
const {pois,makeCity}=await import('./dist/city.js')
const {initPaint}=await import('./dist/paint.js')
const {setCollector}=await import('./dist/render.js')
setCollector(x=>x);initPaint();makeCity()
const {approaching}=await import('./dist/signals.js')
const {driveStep,resetChassis}=await import('./dist/dynamics.js')
const {fleet}=await import('./dist/motors.js')
for(const redStop of [true,false]){
 const p=pois[1],c={x:p[3],z:p[4],h:p[5],v:20,model:3,steer:0,redStop}
 const light=approaching(c,0,2.3475),sig=light.sig,phase=sig.hub.steps[sig.axis]
 const t=2*sig.hub.cycle-sig.hub.offset+phase.start+phase.length+5
 c.x+=(light.d-1)*sig.s;c.z-=(light.d-1)*sig.c
 assert.equal(approaching(c,t,2.3475).status,2)
 resetChassis(c)
 driveStep(c,fleet[3],.01,t,{f:1,steer:0,hand:false})
 assert.equal(c.stopped,false)
 assert(c.v>19.9)
 assert.equal(approaching(c,t,2.3475).status,2)
}
console.log('Red indication never brakes the car, including with legacy settings')
let count=0
for(const [night,distance,sec,expected]of [
 [false,2000,120,10],[false,3000,180,12.7],[false,0,60,10.8],[true,0,60,13.8],
 [true,3000,280,16.51],[false,35000,2600,111.25],[false,36000,3000,115.57],
 [false,1000,360,10],[false,500,360,14.8]]){
 const r=newMeter(night);tickMeter(r,distance,sec,night);assert.equal(r.amount,expected);count++
}
let r=newMeter(false);tickMeter(r,3000,240,false);tickMeter(r,1000,63,true);assert.equal(r.amount,16.21);
console.log(count+1,'fare checks')
let fails=0
for(let i=0;i<pois.length;i++){
 const p=pois[i],c={model:3,x:p[3],z:p[4],h:p[5],night:false,v:0},calls=[],notices=[]
 const service=createTaxi(c,v=>notices.push(v),{taxi(i){calls.push(i)}})
 service.start()
 if(i===1){service.shift();assert.equal(c.taxi.state,4);service.shift();assert.equal(c.taxi.state,0)}
 const animate=()=>{
  const r=c.taxi,amount=r.amount
  assert(r.transfer)
  let maxDoor=0
  for(let n=0;n<2300&&r.transfer;n++){
   service.step(.01)
   maxDoor=Math.max(maxDoor,r.door)
   if(r.transfer)assert.equal(r.amount,amount)
  }
  assert(maxDoor>1.15&&!r.transfer&&r.door===0)
 }
 let dest=[]
 const next=()=>{
  if(c.taxi.state===3){console.log("Depot transfer",pois[i][0],dest.length);service.act()}
  const r=c.taxi,p=r.target
  if(!p||r.state===3)return false
  if(!r.ready){
   if(!r.path?.len)return false
   if(r.state===1)tickMeter(r,r.path.len,r.path.len/10,c.night)
   c.x=p.x;c.z=p.z;c.h=p.h;c.v=0;service.paint(true,500,true)
  }
  return r.ready
 }
 for(let k=0;k<4;k++){
  if(!next())break
  service.act();animate()
  const r=c.taxi
  if(r.state!==1||!r.path||r.path.len<38||!next())break
  dest.push([r.target.name,Math.round(r.path.len)])
  c.v=2;service.act();assert.equal(c.taxi.state,1)
  c.v=0;service.act();animate();assert.equal(c.taxi.state,2);service.act();c.night=!c.night
 }
 if(dest.length<4)fails++
 console.log(i,p[0],dest.length===4?'OK':'FAILED',dest.map(a=>a.join('/')).join(' '))
}
console.log('Incomplete',fails)
assert.equal(fails,0)
