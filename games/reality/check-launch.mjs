import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
global.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {driveStep,resetChassis}=await import('./dist/dynamics.js')
const {fleet}=await import('./dist/motors.js')
const {busSpec}=await import('./dist/bus-model.js')
const {routes,prepareNetwork,pose}=await import('./dist/network.js')
const {makeCity}=await import('./dist/city.js')
const {setCollector}=await import('./dist/render.js')
const {initPaint,nightWindows}=await import('./dist/paint.js')
setCollector(b=>{b.clear()});initPaint();nightWindows();makeCity();prepareNetwork()
const [x,z,h]=pose(routes[0],52)
// Repeat exactly the same flat stretch of asphalt throughout to isolate power delivery.
function launch(m,dt,dir=1){
 const c={x,z,h,model:m.id,v:0,steer:0,travel:0}
 resetChassis(c)
 const result={}
 for(let i=1;i<=1+Math.round(26/dt);i++){
  Object.assign(c,{x,z,h})
  const t=i*dt
  assert.equal(driveStep(c,m,dt,t,{f:dir,steer:0,hand:false}),0)
  const v=3.6*Math.abs(c.v)
  if(m.rollout&&!result.rollout&&c.travel>=m.rollout)result.rollout=t
  if(Math.abs(t-1)<dt*.4)result.firstSecond=+v.toFixed(2)
  for(const s of [20,50,80,100])if(!result[s]&&v>=s)result[s]=+t.toFixed(2)
  if(result[m.id===5?50:100]||dir<0&&t>=3)break
 }
 return result
}
for(const m of [...fleet,busSpec]){
 if(m.zero&&process.argv.includes('tune')){
  let l=3,u=16
  for(let i=0;i<12;i++){
   m.acc=(l+u)/2
   const a=launch(m,.01)
   if(a[100]-(a.rollout||0)>m.zero+.001)l=m.acc
   else u=m.acc
  }
  m.acc=+(u+.008).toFixed(3)
  console.log(m.acc)
 }
 const a=launch(m,.01)
 console.log(m.short,JSON.stringify(a))
 if(!process.argv.includes('baseline')){
  const b=launch(m,1/60)
  assert(Math.abs(a[50]-b[50])<.15)
  if(m.zero)for(const v of [a,b])assert(Math.abs(v[100]-(v.rollout||0)-m.zero)<.04)
  if(m.id===5)assert(!a[100]&&a[50]>9)
  assert(launch(m,.01,-1).firstSecond<6)
 }
}
