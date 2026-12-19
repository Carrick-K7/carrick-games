import {progress} from './progress.js'
// Only persist plain state. GPU handles, meshes, route graphs and animation callbacks are rebuilt.
const journey=progress('sz','carrick.city.journey.v1')
const copy=(o,fields)=>Object.fromEntries(fields.split(' ').map(k=>[k,o[k]]).filter(([,v])=>v!=null))
const pose='x z h elev'
const inRange=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b
const position=o=>o&&inRange(o.x,-10000,10000)&&inRange(o.z,-10000,10000)&&Number.isFinite(o.h)&&inRange(o.elev??0,-300,600)
export function savePosition(car,walk,frame,taxi){
 const state={...frame,version:1,car:copy(car,pose+' model travel seatLift deck parked parkingAim released'),walk:copy(walk,pose+' a shop'),taxi}
 if(car.bus){
  const b=car.bus
  state.bus={...copy(b,'at index dwell distance timer hold front rear frontCmd rearCmd done off served missed'),no:b.route.no,rev:b.route.rev,code:b.spec.code}
 }
 try{return journey.write(JSON.stringify(state))}catch{return false}
}
export function readPosition(){
 try{
  const s=JSON.parse(journey.read())
  if(!s||s.version!==1||!position(s.car)||!position(s.walk)||typeof s.driving!=='boolean')return null
  if(![0,1,2,3,4].includes(s.car.model)||![0,1,2].includes(s.viewpoint)||![undefined,0,1].includes(s.walk.shop))return null
  if(!inRange(s.orbit,-1e6,1e6)||!inRange(s.tilt,-1.5,1.5)||!inRange(s.zoom,.7,2.2))return null
  if(s.bus&&(!Number.isInteger(s.bus.index)||!Number.isFinite(s.bus.at)))return null
  return s
 }catch{return null}
}
export function asClock(minute){
 return [Math.floor(minute/60),minute%60].map(v=>('0'+v).slice(-2)).join(':')
}
export function shenzhen(now=Date.now()){
 return Math.floor(now/60000+480)%1440
}
export function daylight(m){
 return m<345||m>=1140?2:m<426||m>=1050?1:0
}
export function phaseName(m){
 return m<345?'深夜':m<426?'清晨':m<660?'上午':m<780?'正午':m<1050?'午后':m<1140?'黄昏':'夜晚'
}
export function steering(dx,width,sensitivity){
 const t=Math.min(1,Math.max(0,Math.abs(dx)-3)/(Math.min(width*.27,345))*sensitivity/100)
 return Math.sign(dx)*(.25*t+.75*t*t)
}
export function frameDuration(previous,stamp){
 // Behind-schedule visible frames are fully subdivided. Hidden tabs reset the time origin.
 return Math.max(0,(stamp-previous)*.001)
}

export function restorePose(car,walk,save){
 const q=save.car
 Object.assign(car,{parked:q.parked||null,parkingAim:q.parkingAim||null,released:!!q.released,x:q.x,z:q.z,h:q.h,model:q.model,elev:q.elev||0,deck:q.deck,seatLift:q.seatLift||0,travel:q.travel||0,v:0,steer:0,blink:0,brake:false,edge:Infinity})
 Object.assign(walk,{x:save.walk.x,z:save.walk.z,elev:save.walk.elev||0,h:save.walk.h,a:save.walk.a??save.walk.h,shop:save.walk.shop??null})
}
