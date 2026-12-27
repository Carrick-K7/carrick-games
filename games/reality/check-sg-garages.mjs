import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {exerciseGarage} from './qa/garage-drive.mjs'
import {obstacles} from './qa/garage-mesh.mjs'
import {assess,observe,pose,slot,parkingBeacon} from './dist/parking.js'
import {parkingSize} from './dist/sg-cars.js'
import {garages,localPoint,sitePoint,queuePose,decks,entryPose,garageStep} from './dist/sg-garages.js'
import {garageWalk,pedestrianExit,nearParked} from './dist/sg-garage-walk.js'
import {saveSingapore,readSingapore} from './dist/sg-journey.js'
import {drive} from './dist/sg-service.js'
const mesh=obstacles(),runs=[]
let samples=0,stairs=0,minGap=Infinity
for(const lot of decks)for(const spec of ['e200','jazz','carrera','taxi']){
 const g=garages[lot.source],name=lot.id+' '+spec
 const trial=exerciseGarage(spec,lot.id,(c,j,section)=>{
  const s=c.garage
  if(s){
   const other=queuePose(g,s.queue)
   const gap=Math.hypot(c.x-other.x,c.z-other.z)
   minGap=Math.min(minGap,gap)
   const {v,u}=localPoint(g,c)
   if(Math.abs(v-g.gate)<1.82){
    assert.equal(s.leaving,u>0)
    assert(s.arm>.94&&s.delay>.72,'reader must grant entry')
   }
  }
  if(j%5===0)mesh.sample(c,name,section)
 })
 runs.push(trial)
 assert(trial.frames>2500&&trial.restores>=3)
 assert(trial.length>55)
 if(lot.floor)assert(trial.peak>.1&&trial.peak<.18)
 for(const i of [1,2,3])for(const nose of [false,true]){
  const car={...pose(lot,i,false,nose),spec,v:0,travel:0,steer:0}
  assert(observe('sg',car,parkingSize(car),1,true))
  assert.equal(car.parked,slot(lot,i))
  assert(!assess('sg',{...car,elev:car.elev+3.4},parkingSize(car)))
  assert(!assess('sg',{...car,spec:'bus'},parkingSize(car)))
  const foot=pedestrianExit(car)
  assert(nearParked(foot,car))
  assert.equal(parkingBeacon('sg',car,foot).level,lot.level)
  assert.equal(parkingBeacon('sg',car,foot).code,slot(lot,i))
  mesh.sample(car,name,'stationary bay '+i)
  samples++
 }
}
for(const lot of decks){
 const g=garages[lot.source]
 for(const spec of ['bus','taxi']){
  const p=sitePoint(g,-2,-1)
  const car={...sitePoint(g,-2,-1.1),elev:.073,spec,height:spec==='bus'?4.4:g.clearance+.01}
  assert.equal(garageStep(car,p.x,p.z,p.h)?.hit,'height')
 }
 // Start close behind a second car with no space to pass.
 const c={...entryPose(lot,slot(lot,1)),spec:'e200',travel:0,v:0,steer:0,door:0}
 const log=new Set()
 for(let j=0;j<890&&localPoint(g,c).v<9;j++)log.add(drive(c,.02,1,0,false))
 assert(log.has('queue')&&log.has('gate')&&localPoint(g,c).v>=9)
 const wrong={...entryPose(lot,slot(lot,1)),...sitePoint(g,2,2),spec:'jazz'}
 assert.equal(garageStep(wrong,...Object.values(sitePoint(g,2,3)))?.hit,'lane')
}
function walkMall(){
 const lot=decks[0],g=garages.PGL
 let car={...pose(lot,2),spec:'e200',parked:slot(lot,2),v:0}
 let foot=pedestrianExit(car),steps=0
 const move=(u,v)=>{
  const from=localPoint(g,foot),n=Math.ceil(Math.hypot(from.u-u,from.v-v)/.094)
  for(let j=1;j<=n;j++){
   const q=sitePoint(g,from.u+(u-from.u)*j/n,from.v+(v-from.v)*j/n)
   const was=foot.y
   const ok=garageWalk(foot,q.x,q.z)
   assert(ok,JSON.stringify([from,[u,v],j/n,localPoint(g,q)]))
   if(Math.abs(foot.y-was)>.15)stairs++
   assert(Math.abs(foot.y-was)<.19)
   mesh.sample({...foot,elev:foot.y-1.67},'mall','walk',true);steps++
  }
 }
 const here=localPoint(g,foot)
 move(here.u,43);move(10.5,43);move(10.5,61);move(-4,62)
 assert(foot.mall&&!nearParked(foot,car))
 let stored
 const file={write:s=>{stored=s;return true},read:()=>stored}
 assert(saveSingapore(file,{car,foot}))
 const restored=readSingapore(file)
 foot=restored.foot;car=restored.car
 assert(foot.mall&&parkingBeacon('sg',car,foot).via)
 move(10.5,61);move(10.5,43);move(here.u,43);move(here.u,here.v)
 assert(nearParked(foot,car)&&!foot.mall)
 assert.equal(stairs,40)
 return steps
}
const feet=walkMall()
const clearance=mesh.measure()
const result={runs,samples,feet,stairs,minGap,clearance}
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(result,null,1)+'\n')
console.log(runs.length,'garage drives',samples,'bays',feet,'steps',stairs,'stair rises',minGap.toFixed(2),'nearest queue centre')
console.log(clearance.samples,clearance.triangles,clearance.checks,clearance.hits.length,'hits')
assert(clearance.checks>100000)
assert.deepEqual(clearance.hits.slice(0,2),[])
