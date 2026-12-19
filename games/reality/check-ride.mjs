import {createCanvas} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
global.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {driveStep,resetChassis}=await import('./dist/dynamics.js')
const {fleet}=await import('./dist/motors.js')
const {prepareNetwork,routes,pose}=await import('./dist/network.js')
const {prepareSignals}=await import('./dist/signals.js')
const {busSpec}=await import('./dist/bus-model.js')
const {setCollector}=await import('./dist/render.js')
const {initPaint,nightWindows}=await import('./dist/paint.js')
const {makeCity}=await import('./dist/city.js')
setCollector(b=>{b.clear()})
initPaint();nightWindows();makeCity();prepareNetwork();prepareSignals()
const [x,z,h]=pose(routes[0],52)
const deg=180/Math.PI
for(const m of [...fleet,busSpec]){
 let dive=0,sway=0
 for(let test of [0,1,-1]){
  let c={x,z,h,model:m.id,steer:0,v:11.1111,travel:0}
  resetChassis(c)
  for(let i=0;i<(test?67:410);i++){
   const impact=driveStep(c,m,.01,i*.01,{f:!test&&c.v>0?-1:0,steer:i<43?test*.57:0,hand:false})
   assert(!impact,'Impact during handling test')
   if(!test)dive=Math.max(dive,Math.abs(c.pitch-c.grade)*deg)
   else sway=Math.max(sway,Math.abs(c.roll-c.bank)*deg)
  }
 }
 console.log(m.short,'pitch',dive.toFixed(3),'roll',sway.toFixed(3))
 if(!process.argv.includes('before'))assert(dive>0&&sway>0&&dive<1.3&&sway<1.7)
}
