import {db,busTrip,track,onTrack,distTo,nearRoad,roadPitch} from './sg-net.js'
import {busPose} from './sg-service.js'
import {vehicle,pace} from './sg-dispatch.js'
import {boardingPoint} from './sg-boon.js'
import {kerb} from './sg-kerbs.js'
// Restore a complete city in isolation. Never apply half a damaged trip to the player.
export function saveSingapore(journey,{car,foot,bus,fare,hour,virtualTime,mouse,sound,level,sensitivity,viewMode,pan,tilt,zoom}){
 let b=null,j=null
 if(bus){
  const {no,dir,index,at,auto,wait,paused,served,finished,departure,runTime,gearHold}=bus;b={no,dir,index,at,auto,wait,paused,served,finished,departure,runTime,gearHold,stopId:bus.list[index]?.id,rev:27}
 }
 if(fare){const {seg,...rest}=fare;j=rest}
 try{
  return journey.write(JSON.stringify({car,foot,b,j,hour,virtualTime,mouse,sound,level,sensitivity,viewMode,pan,tilt,zoom}))
 }catch{return false}
}
export function readSingapore(journey){
 let car,foot,bus=null,fare=null,hour,mouse,sound,viewMode,pan,tilt,zoom,virtualTime
 let s
 try{s=JSON.parse(journey.read())}catch{}
 if(!s?.car||!Number.isFinite(s.car.x+s.car.z+s.car.elev+s.car.h))return false
 if(s.foot&&![s.foot.x,s.foot.y,s.foot.z,s.foot.h].every(Number.isFinite))return false
 if(s.j&&(!Array.isArray(s.j.path)||s.j.path.length<4||s.j.path.length%2||!s.j.path.every(Number.isFinite)))return false
 car={...s.car,v:0,throttle:0,steer:0};foot=s.foot
 ;({hour=-1,mouse=false,sound=true,viewMode=0,pan=0,tilt=0,zoom=1}=s)
 virtualTime=Number.isFinite(s.virtualTime)?s.virtualTime:null
 if(s.b){
  const l=db.lines.find(v=>v[0]===s.b.no&&v[1]===s.b.dir)
  if(!l||!Number.isInteger(s.b.index)||!Number.isFinite(s.b.at))return false
  const trip=busTrip(l)
  if(!trip)return false
  bus=Object.assign(trip,s.b)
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
  if((s.b.rev||0)<27&&trip.surfaceFrom!=null&&bus.index>=trip.surfaceFrom){
   const start=bus.list[bus.index-1]?.d??0
   const held=bus.index===0||bus.wait>0||bus.finished||bus.served===bus.index
   bus.at=held?target.d:onTrack(bus.seg,car,start,target.d)?.d??start
   if(bus.auto)Object.assign(car,busPose(bus,bus.at))
  }
  if(s.b.rev<=24&&target.id==='51011'&&target.platform&&
    (bus.wait>0||bus.served===bus.index||bus.auto&&bus.at>target.d)){
   bus.at=target.d;Object.assign(car,busPose(bus,bus.at))
   if(foot&&distTo(foot,target.originalBay)<9)Object.assign(foot,kerb(target.id).exit)
  }
  bus.plan=pace(bus)
  const v=vehicle(bus.no,bus.departure?.m,bus.dir,bus.departure?.ts)
  car.model=v.model;car.operator=v.operator
 }
 if(s.j)fare={...s.j,seg:track(s.j.path)}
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
 return {car,foot,bus,fare,hour,virtualTime,mouse,sound,level,sensitivity,viewMode,pan,tilt,zoom}
}
