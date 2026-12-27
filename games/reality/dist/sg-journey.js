import {cargoZone,cargoStop,cargoService} from './sg-airline.js'
import {db,busTrip,track,onTrack,distTo,nearRoad,drivingDeck,roadPitch} from './sg-net.js'
import {busPose} from './sg-service.js'
import {supportCoach} from './sg-coach-grade.js'
import {vehicle,pace,firstBoarding,runKey,timetable,selectedRun} from './sg-dispatch.js'
import {depot,lastPublic} from './sg-depots.js'
import {restoreLine} from './sg-detour.js'
import {boardingPoint} from './sg-boon.js'
import {kerb} from './sg-kerbs.js'
import {parkedCar} from './sg-connection.js'
import {weather,validRain} from './sg-weather.js'
import {terminal,streetTerminal} from './sg-terminals.js'
// Restore a complete city in isolation. Never apply half a damaged trip to the player.
export function saveSingapore(journey,{car,foot,bus,fare,hour,virtualTime,mouse,sound,level,sensitivity,viewMode,pan,tilt,zoom}){
 let b=null,j=null
 if(bus){
  const {no,dir,index,at,auto,wait,paused,served,finished,departure,runTime,gearHold,detour}=bus;b={no,dir,index,at,auto,wait,paused,served,finished,departure,runTime,gearHold,detour,parkedCar:bus.parkedCar,live:bus.live,stopId:bus.list[index]?.id,rev:34,approachRev:1,libraryRev:1,woodRev:bus.wood?.length?1:undefined,ntuRev:bus.list.some(s=>s.id==='27111')?1:undefined}
 }
 if(fare){const {seg,...rest}=fare;j=rest}
 try{
  return journey.write(JSON.stringify({roadRev:30,rain:weather.rain,car,foot,b,j,hour,virtualTime,mouse,sound,level,sensitivity,viewMode,pan,tilt,zoom}))
 }catch{return false}
}
export function readSingapore(journey){
 let car,foot,bus=null,fare=null,hour,mouse,sound,viewMode,pan,tilt,zoom,virtualTime
 let s
 try{s=JSON.parse(journey.read())}catch{}
 if(!s?.car||!Number.isFinite(s.car.x+s.car.z+s.car.elev+s.car.h))return false
 if(s.foot&&![s.foot.x,s.foot.y,s.foot.z,s.foot.h].every(Number.isFinite))return false
 if(s.j&&(!Array.isArray(s.j.path)||s.j.path.length<4||s.j.path.length%2||!s.j.path.every(Number.isFinite)))return false
 car={...s.car,v:0,throttle:0,steer:0,gear:undefined,blink:0,flash:false};foot=s.foot
 ;({hour=-1,mouse=false,sound=true,viewMode=0,pan=0,tilt=0,zoom=1}=s)
 virtualTime=Number.isFinite(s.virtualTime)?s.virtualTime:null
 const oldPaving=(s.roadRev||0)<30
 if(s.b){
  const l=db.lines.find(v=>v[0]===s.b.no&&v[1]===s.b.dir)
  if(!l||!Number.isInteger(s.b.index)||!Number.isFinite(s.b.at))return false
  const dated=restoreLine(l,s.b.detour,s.b.departure?.day)
  const trip=dated&&busTrip(dated)
  if(!trip)return false
  // A free drive saved on the old 27221 → 27231 link may still be
  // approaching the new bay. Match within this pair, never across the
  // adjacent return lanes or the two ends of the loop at Boon Lay.
  const added=s.b.ntuRev?-1:dated[3].indexOf('27111')
  const upgraded=added>0&&s.b.index>=added&&s.b.index+1<trip.list.length&&
   (!s.b.stopId||trip.list[s.b.index+1].id===s.b.stopId)
  if(upgraded){
   const b=s.b,was=b.index,held=b.wait>0||b.finished||b.served===was
   b.index++
   if(b.served>=added)b.served++
   const from=trip.list[was===added?added-1:was],to=trip.list[b.index]
   const p=onTrack(trip.seg,car,from.d,to.d)
   b.at=held?to.d:p?.d??from.d
   if(!held&&was===added&&b.at<=trip.list[added].d+1)b.index=added
   b.stopId=trip.list[b.index].id
   if(b.auto)Object.assign(car,busPose(trip,b.at))
  }
  bus=Object.assign(trip,s.b)
  bus.parkedCar=parkedCar(s.b.parkedCar)
  if(!bus.parkedCar)delete bus.live
  if(!bus||!bus.list[bus.index])return false
  if(s.b.rev<22||!s.b.rev||s.b.rev<26&&(bus.no==='179'||bus.list.some(q=>q.east||q.alight&&q.id==='22009'&&s.b.stopId==='22009'))||s.b.rev===22&&bus.wood?.length||s.b.rev<24&&bus.list.some(q=>q.id==='22009')||s.b.stopId!==bus.list[bus.index].id){
   const current=bus.list[bus.index]
   const migrated=s.b.rev<26&&current.east&&s.b.stopId==='22009'&&
    (s.b.wait>0||s.b.finished||s.b.at<.05||s.b.served===bus.index)
   const nearest=migrated?{d:current.d}:onTrack(bus.seg,car,0,bus.total,s.b.at)
   if(nearest){
    bus.at=(s.b.wait>0||s.b.finished||s.b.served===bus.index)&&s.b.stopId===bus.list[s.b.index]?.id?bus.list[s.b.index].d:nearest.d
    const index=bus.list.findIndex(q=>q.d>=bus.at-1.5)
    bus.index=index<0?bus.list.length-1:index
    if(bus.served!=null)bus.served=s.b.served===s.b.index?bus.index:Math.max(-1,bus.index-1)
    if(s.b.wait>0)bus.at=bus.list[bus.index].d
    if(migrated&&foot&&distTo(foot,car)<11)Object.assign(foot,boardingPoint(current.gate))
    if(migrated||bus.auto||s.b.wait>0&&bus.wood?.length||bus.list[bus.index].berth&&bus.at===bus.list[bus.index].d)Object.assign(car,busPose(bus,bus.at))
   }
  }
  const target=bus.list[bus.index]
  // A corrected surface alignment can shorten a link by more than a km.
  // Project an old trip within its own stop pair so a loop cannot skip
  // calls. Keep the position and heading of a manually driven vehicle.
  const changed=bus.list.some(q=>q.id==='22521')?30:
   bus.wood?.length||bus.list.some(q=>['10009','71029','95159','48111','48131','43159'].includes(q.id))?29:
   ['95129','12061'].includes(bus.list[trip.surfaceFrom]?.id)?28:27
  const held=bus.index===0||bus.wait>0||bus.finished||bus.served===bus.index
  // The 179 family shares the new NTU busways. A saved odometer from
  // before Hall 2 or SPMS cannot identify the correct side of the loop.
  const campus=(s.b.rev||0)<31&&['179','179A','179B'].includes(bus.no)
  const oldGali=(s.b.rev||0)<32&&bus.list[0].id==='44989'
  const movedStop=(s.b.rev||0)<32&&held&&bus.auto&&target.platform&&['51011','07551'].includes(target.id)
  const airline=(s.b.rev||0)<33&&cargoService(bus.no)
  // A new destination hall cannot move an earlier stop. Retain the
  // odometer on a segment that still places the player at the saved
  // position, including a driver stopped at an old roadside pole.
  const oldStand=q=>{
   const revision=q.stand?terminal(q.id).revision??33:streetTerminal(q.id)?.revision??0
   return (s.b.rev||0)<revision
  }
  const interchanged=oldStand(target)||
   bus.list.some((q,i)=>i<bus.index&&oldStand(q))&&distTo(car,busPose(bus,bus.at))>.01
  // Check beside the old bus before translating the passenger. The new
  // boarding hall may be more than a hundred metres from the old pole.
  const atOldDoor=foot&&distTo(foot,car)<14
  // Stay inside the same stop pair when a turn or a fork changes its
  // length. A manually steered bus keeps its precise world pose.
  // A driver can still be standing at the former pole. When the
  // saved odometer already reproduces that position, retain it.
  const atPole=oldPaving&&target.platform&&['51011','07551'].includes(target.id)&&distTo(car,busPose(bus,bus.at))<.01
  const approach=!atPole&&!s.b.approachRev&&trip.approachFrom!=null&&bus.index>=trip.approachFrom
  // Some journeys already carry the first approach revision. The
  // new B4 turn and temporary-stop links alter subsequent distances.
  const offsets=oldPaving&&!atPole&&bus.list.some((q,i)=>i>0&&i<=bus.index&&
   (q.id==='22009'&&!q.east&&bus.no!=='179'||q.id==='07551'&&bus.list[i-1].id==='01112'||
    q.id==='51011'&&bus.list[i-1].id==='50169'||bus.list[i-1].id==='51011'))
  // Keep manually steered buses in place. A passenger crossing the
  // library fork follows the new kerb on their original stop pair.
  const library=!s.b.libraryRev&&bus.list.some((q,i)=>i<=bus.index&&i>0&&
   (q.id==='27221'&&bus.list[i-1].id==='27211'||q.id==='27219'&&bus.list[i-1].id==='27051'))
  // A turn can change the odometer before the first passenger stop
  // or on the 911/912/913 cross-town link while its berth stays fixed.
  const wood=!s.b.woodRev&&bus.wood?.length&&bus.wood.some(([from])=>from<=target.d)
  const reroute=upgraded||offsets||wood||library||approach||campus||oldGali||movedStop||airline||interchanged||(s.b.rev||0)<changed&&trip.surfaceFrom!=null&&bus.index>=trip.surfaceFrom
  if(reroute){
   const start=bus.list[bus.index-1]?.d??0
   bus.at=held?target.d:onTrack(bus.seg,car,start,target.d)?.d??start
  }
  // The old B1 ramps had constant pitch. Retain a manual driver's
  // horizontal pose, and refit the height only on the same busway.
  if(wood&&!bus.auto&&bus.wood.some(([start,end])=>bus.at>=start-6&&bus.at<=end+6)){
   const q=drivingDeck(car.x,car.z,car.elev-.073,car.h)
   if(q&&db.roads[q.s[0]].b1){
    car.elev=q.elev+.073;car.pitch=roadPitch(q.s,car.h)
   }
  }
  // Revision 24 used the end of the old link at 51011. Test against that
  // berth before any general change of level can translate the pair.
  if(s.b.rev<=24&&target.id==='51011'&&target.platform&&
    (bus.wait>0||bus.served===bus.index||bus.auto&&bus.at>target.d)){
   bus.at=target.d;Object.assign(car,busPose(bus,bus.at))
   if(foot&&distTo(foot,target.originalBay)<9)Object.assign(foot,kerb(target.id).exit)
  }else if(bus.auto&&(reroute||(s.b.rev||0)<29)){
   // T3 changes level before the loop from T1 changes alignment.
   const p=busPose(bus,bus.at)
   if(held&&foot&&distTo(car,foot)<8){
    const k=kerb(target.id)
    if(k?.area&&target.platform)Object.assign(foot,k.exit)
    else{foot.x+=p.x-car.x;foot.z+=p.z-car.z;foot.y+=p.elev-car.elev}
   }
   Object.assign(car,p)
  }
  bus.plan=pace(bus)
  if(interchanged&&held&&target.stand){
   Object.assign(car,busPose(bus,target.d))
   if(atOldDoor)Object.assign(foot,target.stand.exit,{waiting:target.stand.key})
  }
  // A passenger from an earlier build resumes at the public checkpoint.
  // A short working starting inside the zone has only an outbound gate.
  if(cargoService(bus.no)){
   car.route=bus.no
   if(bus.auto&&(cargoStop(target.id)||cargoZone(car.x,car.z))){
    const index=bus.list.findIndex(s=>s.id==='95131'||s.id==='95139')
    if(index<0)return false
    const stop=bus.list[index]
    Object.assign(bus,{index,at:stop.d,wait:4.6,runTime:(bus.plan?.[index]||0)-4.6,served:null,finished:stop.id==='95131'})
    Object.assign(car,busPose(bus,stop.d),{door:1,open:true})
    foot=null
   }else if(airline&&held&&cargoStop(target.id))Object.assign(car,busPose(bus,target.d))
  }
  // Older passenger saves could start in the non-public depot. Keep the
  // driver's position on the empty run, including after leaving the depot.
  if(depot(bus.list[0].id)&&bus.index<=1&&firstBoarding(bus)===1){
   const first=bus.list[1]
   if(bus.auto&&(bus.index===0||bus.at<first.d-.01)){
    const time=(bus.plan?.[1]||0)-4.6
    if(virtualTime!=null&&Number.isFinite(bus.runTime))virtualTime+=Math.max(0,time-bus.runTime)*1000
    Object.assign(bus,{at:first.d,wait:4.6,runTime:time,served:null})
    Object.assign(car,busPose(bus,first.d),{door:1,open:true})
    if(foot){
     const exit=kerb(first.id)?.exit
     if(exit)Object.assign(foot,exit,{waiting:first.id})
     else foot=null
    }
   }else if(bus.index===0){
    bus.wait=0;bus.served=null;car.open=false;car.door=0
   }
   bus.index=1
  }
  // A legacy rider could have continued through the final gate.
  if(bus.auto&&depot(target.id)&&bus.index>0){
   const last=bus.list[bus.index-1]
   if(lastPublic(last,target)){
    Object.assign(bus,{at:last.d,index:bus.index-1,finished:true,wait:0,served:null})
    Object.assign(car,busPose(bus,last.d),{open:true,door:1})
    foot=null
   }
  }
  const duty=selectedRun(timetable(bus.no,bus.dir),bus.departure,bus.ordinals?.[bus.index]??bus.index)
  bus.departure=duty
  if(duty)car.runKey=runKey(bus.no,bus.dir,duty.ts,duty.origin)
  else delete car.runKey
  const v=vehicle(bus.no,duty?.m,bus.dir,duty?.ts,duty?.origin)
  car.model=v.model;car.operator=v.operator
 }
 if(s.j)fare={...s.j,seg:track(s.j.path)}
 if(foot&&cargoZone(foot.x,foot.z))foot=null
 if(cargoZone(car.x,car.z)&&!cargoService(bus?.no)){
  const q=nearRoad(20050,-4020,1,true)
  if(!q)return false
  Object.assign(car,{x:q.x,z:q.z,h:q.h,elev:q.elev+.073,pitch:roadPitch(q.s,q.h),parked:null,parkingAim:null,hired:false})
  fare=null
 }
 // Keep old manual saves on their original level wherever the surface
 // still exists, including the street directly above a tunnel.
 if(!s.roadRev&&db&&!bus?.auto&&!car.parked&&!drivingDeck(car.x,car.z,car.elev-.073,car.h)){
  const q=nearRoad(car.x,car.z)
  if(q?.w.tunnel&&q.d<q.w[1]*.05&&Math.abs(Math.cos(q.h-car.h))>.82){
   car.elev=q.elev+.073;car.pitch=roadPitch(q.s,car.h)
  }
 }
 // Thomson Rd shares an elevated strip with the PIE ramp. Refit only
 // a previous vehicle on one of the six changed ways. Another deck
 // may pass through the same map coordinates.
 if(oldPaving&&db&&!car.parked){
  const q=drivingDeck(car.x,car.z,car.elev-.073,car.h)
  if(q&&[3961,4925,6628,8836,92548,110714].includes(q.s[0])){
   if(bus?.auto){
    const p=busPose(bus,bus.at,car.model)
    car.elev=p.elev;car.pitch=p.pitch
   }else{
    car.elev=q.elev+.073;car.pitch=roadPitch(q.s,car.h)
    if(bus)supportCoach(car,car.x,car.z,car.h,q)
   }
  }
 }
 // A previous save may refer to the old heights at a flyover seam. Keep
 // the player's horizontal position and heading when fitting the deck.
 if(!Number.isFinite(car.pitch)){
  car.pitch=0
  if(bus?.auto){
   const p=busPose(bus,bus.at)
   car.elev=p.elev;car.pitch=p.pitch
  }else if(db&&car.elev>.1){
   const q=nearRoad(car.x,car.z,1,false,car.elev-.073)
   if(q?.w.deck&&q.d<=q.w[1]*.05+.5){car.elev=q.elev+.073;car.pitch=roadPitch(q.s,car.h)}
  }
 }
 const level=Number.isFinite(s.level)&&s.level>0&&s.level<=100?s.level:78
 const sensitivity=Number.isFinite(s.sensitivity)&&s.sensitivity>=40&&s.sensitivity<=180?s.sensitivity:100
 return {rain:validRain(s.rain),car,foot,bus,fare,hour,virtualTime,mouse,sound,level,sensitivity,viewMode,pan,tilt,zoom}
}
