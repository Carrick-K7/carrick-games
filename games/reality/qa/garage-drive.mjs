// Closed-loop pedal and steering inputs. The run starts on the approach,
// then uses the same controls on the slope, apron and both sides of the gate.
import {db} from './service-check.mjs'
import {drive} from '../dist/sg-service.js'
import {garages,entryPose,localPoint,garageFloor,decks} from '../dist/sg-garages.js'
import {parkingSize,personalCar} from '../dist/sg-cars.js'
import {assess,observe,slot} from '../dist/parking.js'
import {readSingapore,saveSingapore} from '../dist/sg-journey.js'
import assert from 'node:assert/strict'
const {sin,cos,atan2,atan,tan,abs,min,max,hypot,PI}=Math
const clamp=(x,l,h)=>max(l,min(x,h))
const turn=a=>atan2(sin(a),cos(a))
export function exerciseGarage(spec='taxi',id='PGB',onFrame=()=>{}){
 const lot=decks.find(d=>d.id===id),g=garages[lot.source]
 const bay=g.height&&id!=='W5G'?1:2
 const c={...entryPose(lot,slot(lot,bay)),spec,travel:0,v:0,pitch:0,door:0,steer:0,parkingAim:slot(lot,bay)}
 const geom=personalCar(spec),size=parkingSize(c),dt=.02,base=geom?.wheel??2.7
 let frames=0,length=0,peak=0,section='',restores=0
 const holds={},stats=[],spot=()=>({...localPoint(g,c),h:turn(c.h-g.h)})
 function report(name){
  const {u,v,h}=spot()
  stats.push([name,...[u,v,h,c.elev,c.v,length,frames*dt].map(n=>+n.toFixed(3))])
  section=name
 }
 function checkSave(){
  let s
  const file={read:()=>s,write:r=>{s=r;return true}}
  assert(saveSingapore(file,{car:c}))
  const next=readSingapore(file)
  for(const k of ['x','z','h','pitch','elev','parked','garage'])assert.deepEqual(next.car[k],c[k]===0?0:c[k])
  restores++
 }
 function tick(direction,curvature=0,target=1.62){
  const brake=!direction||abs(c.v)>target+.16
  const f=brake?0:direction*clamp((target-abs(c.v))*2.3+(c.pitch||0)*direction*9.8/(geom?.acceleration??3.41),.02,.88)
  const steer=atan(base*curvature)*(1+(c.v/(spec==='carrera'?14.8:13.4))**2)/(geom?.turn??.54)
  const a={x:c.x,z:c.z},hit=drive(c,dt,f,clamp(steer,-1,1),brake)
  const p=spot()
  if(hit){
   holds[hit]=(holds[hit]||0)+1
   if(!['queue','gate'].includes(hit))throw Error([spec,id,section,hit,JSON.stringify(p),JSON.stringify(stats)].join(' '))
  }
  length+=hypot(c.x-a.x,c.z-a.z)
  peak=max(peak,abs(c.pitch))
  // Check the tyre contact heights at their actual projected coordinates.
  const axles=geom?.axles||[{z:-1.36},{z:1.34}]
  for(const {z} of axles){
   const d=-z*cos(c.pitch)
   const deck=garageFloor(g,p.u+d*sin(p.h),p.v+d*cos(p.h))
   assert(abs(deck+.073-(c.elev-z*sin(c.pitch)))<.012)
  }
  assert(++frames<7000,JSON.stringify([section,p,holds,stats]))
  onFrame(c,frames,section)
  return hit
 }
 function stop(k=0,n=.92){
  for(let j=0;j<n/dt||c.v!==0;j++)tick(0,k)
 }
 function follow(end,u,deg=0,speed=1.72){
  const sign=Math.sign(end-spot().v)
  const dir=sign*(cos(deg)>0?1:-1)
  for(;;){
   const p=spot(),gap=(end-p.v)*sign
   if(gap<.014+c.v*c.v/18.6)break
   const side=typeof u==='function'?u(p.v):u
   const e=turn(p.h-deg),k=.27*(side-p.u)*Math.sign(cos(deg))-.99*e*dir
   tick(dir,k,min(speed,max(.13,gap*1.88)))
  }
  stop()
 }
 function arc(direction,delta,r){
  const curvature=Math.sign(delta)*direction/r
  stop(curvature)
  const target=c.h+delta
  while((target-c.h)*Math.sign(delta)>.002+c.v*c.v/(18.6*r)){
   const gap=abs(target-c.h)*r
   tick(direction,curvature,min(1.34,max(.11,gap*2.5)))
  }
  stop()
 }
 report('road')
 follow(2.23,-2.02)
 report('reader');checkSave()
 follow(7.85,-2.02)
 report('gate')
 if(id==='BFP'){
  follow(24.62,-2.02);report('surface')
  arc(1,-PI/2,6.38)
 }else if(id==='W5G'){
  const angle=Math.acos(1-8.78/11.2)
  arc(1,-angle,5.6)
  arc(1,angle,5.6)
  report('level one')
  follow(33,-10.8)
 }else{
 follow(26,-2.02)
 report('ramp');checkSave()
 follow(42.76,-2.02)
 report('level')
 arc(1,PI/2,5.5)
 report('apron')
 arc(-1,PI/2,6.73)
 }
 report('bay')
 for(let j=0;j<50;j++){
  tick(0);observe('sg',c,size,dt,true)
 }
 assert.equal(c.parked,slot(lot,bay),JSON.stringify([spec,id,stats,assess('sg',c,size)]))
 checkSave()
 c.released=true;c.parked=null
 report('leave')
 let heading=PI
 if(id==='BFP'){
  arc(-1,-PI/2,10.42)
 }else if(id==='W5G'){
  const angle=Math.acos(1-12.82/13.1)
  follow(21.1,-10.8)
  arc(-1,-angle,6.55)
  arc(-1,angle,6.55)
  heading=0
 }else{
 follow(50,-3.25,PI)
 follow(14,v=>{
  const t=clamp((50-v)/12,0,1)
  return -3.25+5.27*t*t*(3-2*t)
 },PI,1.4)
 }
 report('down')
 if(spot().v>8.25)follow(8.25,2.02,heading)
 report('checkout');checkSave()
 follow(-10,2.02,heading)
 report('street')
 assert(!c.garage)
 return {id,spec,stats,frames,length,peak,holds,restores}
}
