import {terminal,standAt,docked} from './sg-terminals.js'
import {depot,depotAccess,lastPublic,depotGate} from './sg-depots.js'
import {activateBiology} from './sg-biology.js'
import {datedLine,boardingChoice} from './sg-detour.js'
import {standChooser,guidanceLanding} from './sg-map.js'
import {cargoZone,restrictedCall,visitorsEnd,visitorsLimit} from './sg-airline.js'
import {personalCar,parkingSize} from './sg-cars.js'
import {bindFronts} from './sg-property.js'
import {areaIndex} from './sg-areas.js'
import {setupSettings} from './sg-settings.js'
import {weather,rainOptions} from './sg-weather.js'
import {precipitation,spaceAt,prepareRain,drawRain} from './sg-atmosphere.js'
import {drivingAudio} from './sg-sound.js'
import {setDoors,doorMask,doorCount,openLandingDoor,stepDoors} from './sg-doors.js'
import {applyFare,dropLanding,startTransfer,tickFare} from './sg-hire.js'
import {taxiLanding} from './sg-landing.js'
import {stepWipers,wiperMode,wiperModes,runningLights} from './sg-wipers.js'
import {holdOnReturn} from './sg-connection.js'
import {inJM16} from './sg-jm16.js'
import {readSingapore,saveSingapore} from './sg-journey.js'
import {base as lwn} from './sg-arc.js'
import {kerb,atKerb,atBay} from './sg-kerbs.js'
import {outbound,eastU,eastV,eastRow,gates,gateAt,defaults,world,gateX,closeToBL,boardingPoint,origin,uv,inConcourse} from './sg-boon.js'
import {chase} from './sg-chase.js'
import {frameDuration} from './journey.js'
import {progress as saveSlot} from './progress.js'
import {drawGarages} from './sg-garage-art.js'
import {garageAt,localPoint} from './sg-garages.js'
import {pedestrianExit,nearParked} from './sg-garage-walk.js'
import {observe,locateLot} from './parking.js'
import {drawLots} from './lot-model.js'
import {onGround} from './sg-hills.js'
import {roadArrival} from './sg-arrival.js'
import {routeOptions} from './sg-rights.js'
import {walkStep} from './sg-walk.js'
import {mountParking} from './parking-ui.js'
import {localNow,midnight,minuteAt,hm,vehicle,departureState,timetable,selectedRun,nextRun,dateStr,methodLabel,runKey,prepareDispatch,punctuality} from './sg-dispatch.js'
import {streetTraffic,drawServices,waitingService,embark,disembark} from './sg-traffic.js'
import {installRoadProfiles} from './sg-grade-cache.js'
import {parkedCar} from './sg-connection.js'
import {init,view,sky,resize,upload,startFrame,staticWorld,finish,software} from './render.js'
import {districtLight} from './sg-sun.js'
import {readData,worldStop,indexData,indexGuidance,db,marks,nearRoad,parking,inBlock,dry,distTo,busTrip,roadPitch,tunnelAt,hubZone} from './sg-net.js'
import {createWorld,drawWorld,masks,trafficAt} from './sg-world.js'
import {sgEye,prepareSGFleet,drawSGVehicle,updateSGMirrors} from './sg-fleet.js'
import {gearLabel,shiftGear,shiftKey,pedals,mouseMotion} from './driver.js'
import {busCall} from './announcements.js'
import {drive,serviceRoad,busPose,busTick,indicate} from './sg-service.js'
import {gateChooser,setupMap,kerbServices,radar,openAtlas} from './sg-map.js'
import {C,S,clamp,PI} from './geo.js'
const $=id=>document.getElementById(id)
const panel=$('panel'),params=new URLSearchParams(window.offlineSearch||location.search),journey=saveSlot('sg','carrick.sg.2')
const keys=new Set(),pressed=(...codes)=>codes.some(k=>keys.has(k))
const lengthLabel=v=>v>999?(v/1000).toFixed(1)+' km':Math.ceil(Math.max(0,v))+' m'
const newCar=(q,spec='taxi')=>({x:q.x,z:q.z,h:q.h,elev:q.elev+.073,pitch:q.pitch??roadPitch(q.s,q.h),spec,v:0,steer:0,throttle:0,travel:0,brake:false,open:false,door:0,hired:false})
const player=()=>foot||car,route=()=>bus||fare
let car,foot,bus,fare,ready=false,mode=0,hour=-1,mouse=false,sound=true,level=78,sensitivity=100,viewMode=0
let pointer=null,pan=0,tilt=0,zoom=1,steering=0,stamp=0,lastHUD=-1000,lastSave=0,tipTimer,seconds=0
let audio,background=false,clockText='',lastClock=-Infinity
const touches=new Map(),motion=mouseMotion(view)
let virtualTime=null,manualSet=0
function gameNow(){
 if(virtualTime!=null)return virtualTime
 const t=localNow()
 return hour<0?t:midnight(t)+hour*3600000+(seconds-manualSet)*1000
}
function setTime(h){
 virtualTime=null;hour=h;manualSet=seconds
 if(bus){bus.departure=null;delete car.runKey}
 lastClock=-Infinity;settings()
}
function stop(){
 keys.clear();steering=0;motion.reset()
 if(pointer&&view.hasPointerCapture(pointer.id))view.releasePointerCapture(pointer.id)
 pointer=null
 for(const [id,el] of touches)if(el.hasPointerCapture(id))el.releasePointerCapture(id)
 touches.clear();audio?.hush()
}
function toast(msg,ms=2500){
 clearTimeout(tipTimer);$('toast').textContent=msg;$('toast').hidden=false
 tipTimer=setTimeout(()=>$('toast').hidden=true,ms)
}
function resetCam(n=0){viewMode=n;pan=0;tilt=0;zoom=1;lastHUD=-1000}
function save(){
 if(!ready||!car)return
 return saveSingapore(journey,{car,foot,bus,fare,hour,virtualTime,mouse,sound,level,sensitivity,viewMode,pan,tilt,zoom})
}
function load(){
 const data=readSingapore(journey)
 if(!data)return false
 ;({car,foot,bus,fare,hour,virtualTime,mouse,sound,level,sensitivity,viewMode,pan,tilt,zoom}=data)
 precipitation(data.rain)
 applyFare(car,fare)
 return true
}
function home(){
 save()
 if(window.parent!==window&&window.name==='carrick-offline')parent.postMessage('carrick-home','*')
 else location.href='./'
}
$('home').onclick=$('back').onclick=home
window.addEventListener('reality-stop',()=>{
 stop();audio?.hush();save();ready=false
})
function travel(t){
 if(ready&&fare?.boarding>0){toast('请等乘客上下车并关好车门');return false}
 const restricted=restrictedCall(t)
 if(restricted)t=worldStop('95131')
 if(depot(t.id))t=worldStop(t.publicId||depotAccess[t.id])
 const site=terminal(t.id)
 if(site){
  const point=t.stand?(t.alight||t.stand.arrival?t.stand.exit:t.stand.wait):site.entry
  t={...t,...point,eye:point.y??point.eye,walk:true}
 }
 const roadside=kerb(t.id)
 if(roadside)t={...t,...roadside.wait,eye:roadside.wait.y??1.67,...(t.id==='27211'?{h:lwn[2]-PI/2,eye:1.82}:{})}
 if(t.id==='22009'&&Number.isInteger(t.gate))t={...t,...boardingPoint(t.gate)}
 if(t.id==='22009'&&t.alight&&!t.east){const [x,z]=world(52,uv(t.bay.x,t.bay.z)[1]);t={...t,x,z,eye:1.67,h:origin[2]+PI,concourse:true}}
 if(t.site&&!t.entrance)return false
 const q=t.road!=null?roadArrival(t,routeOptions({now:gameNow()})):parking(t.x,t.z)
 if(t.road!=null&&!q)return false
 const ok=!!roadside||t.eye<0||dry(t.x,t.z)&&!inBlock(t.x,t.z)
 if(!t.slug&&(!q||q.d>500)&&!ok)return false
 stop()
 const here=q&&q.d<1200?q:parking(marks[0].x,marks[0].z)
 car=newCar(here,personalCar(car?.spec)?.id);fare=bus=foot=null
 if(t.eye!=null){
  foot={x:t.x,z:t.z,h:t.h,y:t.eye,base:t.tilt||0,name:t.zh||t.name,scenic:!t.walk&&!t.concourse&&!roadside,waiting:t.stand?.key||roadside?.id,service:t.service,ok}
 }else if(ok&&(!q||q.d>180||t.id)){
  foot={x:t.x,z:t.z,h:q?.h||0,y:1.67,base:0,name:t.name,ok:true}
 }
 resetCam();save()
 if(ready&&restricted)toast('已到 95131 Police Pass Off　·　机场货运区限制通行',4900)
 else if(ready&&t.site)toast((t.zh||t.name)+' · '+t.address+' · '+t.entrance,4800)
 else if(ready&&site)toast(t.stand&&!t.stand.arrival?t.stand.label+'　·　F 选择线路':'沿黄色引导带步行到上车位　·　5 查看线路')
 else if(ready&&roadside)toast(t.name+'　·　F 选择经停线路　·　1 出租车')
 else if(ready&&t.concourse)toast('沿地面指引到站台　·　F 搭乘　·　5 选择班次')
 else if(ready)toast((t.zh||t.name)+(foot?.scenic?'　·　F 上车':!foot&&q?.d>22?'　·　附近道路 '+lengthLabel(q.d):''))
 return true
}
function chooseVehicle(spec){
 if(cargoZone(player().x,player().z)){toast('机场货运区限制通行，请先返回门岗');return}
 if(fare&&spec!=='taxi'){toast('请先结束出租车行程');return}
 const p=player(),useCurrent=!bus&&(!foot||distTo(foot,car)<260)
 const q=useCurrent?car:parking(p.x,p.z)
 if(!q){toast('附近没有可行驶的道路');return}
 if(panel.open)panel.close()
 stop()
 if(spec!==car.spec||!useCurrent){
  // Switching a personal car preserves the current lane, heading and bay.
  const previous=car
  car=newCar(q,spec)
  if(useCurrent)Object.assign(car,{elev:q.elev,v:q.v,garage:q.garage,parked:q.parked,parkingAim:q.parkingAim,released:q.released})
  if(previous.spec==='taxi'&&spec!=='taxi')fare=null
 }
 bus=foot=null;resetCam();save()
 toast((personalCar(spec)?.name||'蓝色出租车')+'　·　靠左行驶')
}
function selectedAt(i){
 return gates[i]?.includes(foot?.service)?foot.service:defaults[i]
}
function stationTrip(i){
  const l=outbound(db.lines,selectedAt(i))
  return l&&busTrip(l)
}
function routes(){
 const stand=standAt(foot)
 if(stand)return standChooser(stand)
 const k=atKerb(foot)
 if(k&&kerbServices(k.id))return
 const i=gateAt(foot)
 if(i>=0&&gates[i].length>1)return gateChooser(i)
 openAtlas('lines',i>=0?stationTrip(i):bus||null)
}
// An end-on Boon Lay bay is over 9 m from the centre of its bus. Reuse
// the actual berth when returning on foot, including after a save.
function otherGate(i){
 if(i<0||!bus)return i>=0
 const call=bus.list[bus.index]
 if(call?.east&&call.gate===i&&distTo(car,call.bay)<1.9)return false
 return distTo(car,foot)>=9
}
function stepOff(landing){
 foot=landing
 openLandingDoor(car,foot)
 if(bus?.parkedCar){
  car=disembark(car,bus)
  bus=null
  // Show the parked car before the first street frame finishes loading.
  parkingUI.update()
 }
 resetCam();save()
}
function atPlatform(call){
 if(call?.stand)return docked(car,call.stand)
 if(call?.id==='22009'&&call.berth)return distTo(car,call.bay)<1.9
 return atBay(car,call)
}
function exitPlatform(){
 if(!bus)return
 const call=bus.list[bus.index]
 if(atPlatform(call))return call
 // Closing the last door advances the route before the wheels move.
 // F can still use the previous platform, but only at its actual bay.
 // Keep served so reboarding cannot serve or announce that stop twice.
 if(bus.auto||bus.index<=0||bus.served!==bus.index-1)return
 const previous=bus.list[bus.served]
 if(!atPlatform(previous))return
 bus.index=bus.served
 return previous
}
function setWalking(person){
 foot=person
 resetCam()
 // A new tab can finish restoring a parked car before frames resume.
 // Keep its action label in sync with the seat saved by this input.
 if(car.parked)parkingUI.update()
 save()
}
function board(){
 stop()
 if(fare?.boarding>0){toast('请等乘客上下车并关好车门');return}
 const stand=standAt(foot)
 if(stand&&!stand.arrival&&!(bus&&docked(car,stand)))return standChooser(stand)
 if(!foot&&depotGate(bus)){toast(depotGate(bus));return}
 if(!foot&&cargoZone(car.x,car.z)){toast('机场货运区内请留在驾驶室，返回门岗后可下车');return}
 const k=atKerb(foot)
 if(k&&!bus&&car.parked&&!nearParked(foot,car)){
  const ride=embark(k,car)
  if(!ride){toast('请等巴士停稳开门再按 F　·　5 查看线路');return}
  ;({car,bus}=ride)
  foot=null;resetCam();save()
  toast(bus.no+' 路　·　'+bus.parkedCar.parked+' 已保留　·　到站按 F 下车')
  return
 }
 if(k&&!bus&&!car.parked&&kerbServices(k.id))return
 const i=gateAt(foot)
 if(otherGate(i)){
  const t=stationTrip(i)
  if(t){startBus(t,t.list.findIndex(s=>s.id==='22009'),true);return}
 }
 if(foot){
  if(car.parked&&!nearParked(foot,car)){
   toast('请跟随车位标记，回到同一层车旁再上车');return
  }
  if(foot.fromArcBus&&bus&&k?.id!=='27211'){toast('沿原路返回 27211 站候车区，再按 F 上车');return}
  setWalking(null);return
 }
 if(Math.abs(car.v)>.17){toast('请先停车');return}
 if(bus?.live&&bus.auto&&(!car.open||car.door<.93)){
  toast('到站开门后按 F 下车');return
 }
 const call=exitPlatform()
 if(bus)bus.auto=false
 car.v=0
 if(call?.stand){
  const s=call.stand
  stepOff({...s.exit,base:0,ok:true,waiting:s.key})
  toast(s.label+'　·　沿黄色引导带步行换乘'+(bus?'　·　F 返回车内':''))
  return
 }
 if(call?.id==='22009'&&call.berth){
  const e=call.east?boardingPoint(call.gate):null
  const [x,z]=e?[e.x,e.z]:call.alight?world(51.6,uv(call.bay.x,call.bay.z)[1]):world(gateX(call.gate),3.1)
  stepOff({x,z,h:origin[2]+(e?-PI/2:PI),y:1.67,base:0,ok:true});return
 }
 if(call){
  const e=kerb(call.id).exit
  stepOff({...e,y:e.y??1.67,base:0,ok:true})
  if(call.id==='27211'){
   Object.assign(foot,{h:lwn[2]-PI/2,y:1.82,fromArcBus:!!bus});save()
   toast('沿有盖步道直行，过支路右转，再向左上坡至 The Arc',5200)
  }else toast('已到 '+call.name+(bus?'　·　5 换乘　·　F 返回车内':'　·　5 换乘　·　跟随车位标记找车'))
  return
 }
 if(car.garage&&!bus){
  const spot=pedestrianExit(car)
  if(spot){
   setWalking(spot)
   if(spot.garage.id==='PGL')toast('沿青色指示步行到 B1 楼梯，可上楼进入商场。',4100)
   return
  }
  if(localPoint(garageAt(car),car).v>0){toast('请在平层车位停稳再下车');return}
 }
 const arrival=!bus&&!fare&&guidanceLanding(car)
 if(arrival){setWalking({...arrival,base:0,ok:true});return}
 const dir=car.spec==='bus'?-1:1
 for(const k of [dir,-dir])for(let n of [1.95,2.8,4]){
  let x=car.x+C(car.h)*n*k,z=car.z+S(car.h)*n*k
  if(cargoZone(x,z))continue
  const below=car.elev<-.17&&!hubZone(x,z)
  if(below?!tunnelAt(x,z,car.elev-.073,-.2):!dry(x,z)&&car.elev<.6||inBlock(x,z,car.elev))continue
  const landing={x,z,h:car.h,y:car.elev+1.65,base:0,ok:true}
  if(bus?.parkedCar)stepOff(landing)
  else setWalking(landing)
  return
 }
 toast('请在路边空地停车后下车')
}
function startBus(t,i,auto,departure=null){
 if(ready&&fare?.boarding>0){toast('请等乘客上下车并关好车门');return}
 if(auto&&lastPublic(t.list[i],t.list[i+1])){travel(t.list[i]);toast('本站仅供下客，下一段为空车回场');return}
 if(auto&&(restrictedCall(t.list[i])||visitorsEnd(t.list[i],t.list[i+1]))){travel(worldStop('95131'));toast(visitorsLimit,5400);return}
 stop()
 const row=timetable(t.no,t.dir)
 const choice=boardingChoice(t,i,gameNow(),departure)
 const chosen=selectedRun(row,departure,choice.i)
 if(choice.closed){toast(choice.gap.until?'27111 从 12 月 27 日起停靠':'乌节路活动改道　·　此班不停本站');return}
 const line=datedLine(choice.line,choice.slot)
 if(!line){toast('活动绕行路线未接通');return}
 if(t.detour!==line.detour)t=busTrip(line)
 i=line.ordinals?line.ordinals.indexOf(choice.i):choice.i
 const fleet=vehicle(t.no,chosen?.m,t.dir,chosen?.ts,chosen?.origin)
 if(chosen){virtualTime=chosen.at-6000;lastClock=-Infinity}
 const parked=bus?.parkedCar||parkedCar(car)
 bus=Object.assign(t,departureState(t,i,auto,chosen))
 if(parked)bus.parkedCar=parked
 if(chosen&&auto&&bus.index>i)virtualTime+=(bus.plan?.[bus.index]||0)*1000
 const empty=!auto&&i<bus.index
 const q=busPose(t,bus.at,fleet.model)
 car={...newCar(q,'bus'),elev:q.elev,model:fleet.model,operator:fleet.operator,route:t.no,dest:t.list.at(-1).name,door:empty?0:1,open:!empty}
 if(chosen)car.runKey=runKey(t.no,t.dir,chosen.ts,chosen.origin)
 foot=fare=null;resetCam()
 // Settings reads the new coach's wiper mode and saves the trip. On
 // direct entry launch() does both after the controls have been bound.
 if(ready)settings()
 if(bus.index>i&&depot(t.list[i].id)){
  const first=bus.list[bus.index],name=first.id+' '+first.name
  toast(empty?'总站不载客　·　空车驶往 '+name:t.no+' 路　·　已在首个载客站 '+name+' 上车',4650);return
 }
 toast(t.no+' 路 · '+fleet.note+'　'+(chosen?methodLabel(chosen)+' '+hm(chosen.m)+' · ':'')+(auto?'点击站名可暂停':t.reverseEnd&&i===0?'T 关门　·　降至 R 挡后按 W 倒车':'T 关门发车'),4650)
}
function manual(){
 if(!bus?.auto)return
 bus.auto=false;bus.paused=false;bus.wait=0;indicate(car,0)
 if(!bus.finished)toast('已接管驾驶'+(car.open?'　·　T 关门':''))
}
function selectDoor(index){
 if(foot||!bus)return
 if(index>=doorCount(car)){toast('这款巴士只有前门和中门');return}
 if(Math.abs(car.v)>.17){toast('请先停稳');return}
 manual()
 if(!setDoors(car,index))return
 lastHUD=-1000;save()
}
function pickup(){
 if(foot||personalCar(car.spec))return
 if(car.parked){toast('先按 K 解除驻车');return}
 if(Math.abs(car.v)>.17){toast('请先停稳');return}
 car.v=0
 if(bus){selectDoor(-1);return}
 if(!fare){
  if(car.garage){toast('请先驶离停车场再接客');return}
  const landing=taxiLanding(car)
  const trip=landing&&serviceRoad(car,Math.random,gameNow())
  if(!startTransfer(car,trip,landing)){toast('请靠公共道路左侧路缘停稳，留出后门空间');return}
  fare=trip;toast('乘客上车　·　'+fare.drop);save();return
 }
 if(fare.boarding>0)return
 if(remaining()>32){openAtlas();return}
 if(!startTransfer(car,fare,dropLanding(car,fare,gameNow()),true)){
  toast('请在目的地同向车道靠左停稳，避开绿带与路口');return
 }
 toast('乘客下车　·　S$ '+fare.cash.toFixed(2));save()
}
function remaining(){
 return fare?Math.hypot(car.x-fare.path.at(-2),car.z-fare.path.at(-1)):0
}
function physics(dt,trafficLimit){
 const direction=(code,arrow)=>pressed(code,arrow)||[...touches.values()].some(el=>el.dataset.k===code)
 const gas=direction('KeyW','ArrowUp'),brake=direction('KeyS','ArrowDown')
 const turn=(code,arrow)=>!mouse||foot?direction(code,arrow):[...touches.values()].some(el=>el.dataset.k===code)
 const s=+turn('KeyD','ArrowRight')-turn('KeyA','ArrowLeft'),braking=pressed('Space')||brake
 let f=+gas-brake
 if(foot?.scenic&&(s||f)){
  if(!foot.ok||foot.y>28)board()
  else {const underground=foot.y<0;foot.scenic=false;foot.name='';foot.base=0;if(!underground)foot.y=1.67;resetCam()}
 }
 if(foot){
  if(!f&&!s)return
  const speed=(pressed('ShiftLeft','ShiftRight')?5.4:1.65)*dt/Math.hypot(f,s)
  const x=foot.x+(f*S(foot.h)+s*C(foot.h))*speed,z=foot.z+(-f*C(foot.h)+s*S(foot.h))*speed
  const moved=walkStep(foot,x,z,(msg,ms,quiet)=>{if(!quiet||$('toast').hidden)toast(msg,ms)})
  if(typeof moved==='string'){toast(moved);save()}
  return
 }
 if(car.parked){car.v=0;car.throttle=0;return}
 const inLot=!bus&&!fare&&locateLot('sg',car.x,car.z)&&(!!car.garage||Math.abs(car.elev)<.35)
 if(bus?.auto&&(s||f||braking))manual()
 if(!bus?.auto)f=pedals(car,gas,brake)
 if(inLot&&Math.abs(car.v)<3.3)f*=.44
 if(bus)stepDoors(car,dt,bus.auto)
 else if(!fare)car.door+=clamp((car.open?1:0)-car.door,-dt*1.62,dt*1.62)
 if(!bus?.auto){
  const hit=drive(car,dt,f,clamp(s+steering,-1,1),braking||car.open||fare?.boarding>0)
  if(hit&&$('toast').hidden){
   if(hit==='height')toast('小客车通道 · 限高或车辆类型不符，请退回')
   if(hit==='gate')toast('请在读卡器前停稳，等候抬杆')
   if(hit==='queue')toast('请排队，等前车过闸')
   if(hit==='lane')toast('靠左行驶　·　左侧入场，另一侧离场')
   if(hit==='direction')toast('绿色 IN 进场，红色 OUT 离场。请倒车换道')
   if(hit==='kerb')toast('接近墙面，请回正或倒车')
  }
  if(hit==='pass'&&$('toast').hidden)toast('机场货运区　·　限制通行，请掉头')
 }
 if(!bus&&!fare){
  if(inLot&&Math.abs(car.v)<3.3)car.v=clamp(car.v,-1.7,2.2)
  if(observe('sg',car,parkingSize(car),dt,!f)){save();lastHUD=-1000}
 }
 if(bus){
  const {index,auto,served,wait}=bus
  busTick(car,bus,dt,toast,trafficLimit,true)
  const call=busCall(bus,index,auto?wait:served)
  if(call)announce(call.action,call.name)
 }
 if(fare&&tickFare(car,fare,dt)){
  toast('乘客已下车　·　S$ '+fare.cash.toFixed(2),4000)
  fare=null;save()
 }
}
function announce(action,name){
 toast((action==='go'?'下一站':'到站')+'　·　'+name,3500)
 audio.station(action,name,level)
}
function replay(){
 if(!bus||foot||bus.paused)return
 const atStop=bus.finished||(bus.auto?bus.wait>0:bus.served===bus.index)
 announce(atStop?'stop':'go',bus.list[bus.index].name)
}
function blink(side){
 if(!bus||foot)return
 manual()
 indicate(car,car.blink===side?0:side);lastHUD=-1000
}
function changeGear(step){
 if(foot)return
 manual()
 const msg=shiftGear(car,step)
 if(msg)toast(msg)
 lastHUD=-1000
}
function clock(now){
 if(now-lastClock<1000)return
 lastClock=now
 const nowTime=gameNow(),hr=Math.floor(minuteAt(nowTime)/60)
 $('clock').title=virtualTime!=null?dateStr(nowTime)+' · 点击恢复时间同步':'切换时间'
 clockText=hm(minuteAt(nowTime))
 mode=hr>=20||hr<6?2:hr>=18||hr<7?1:0
 $('clock').textContent=clockText
}
function soundStatus(){
 const live=sound&&audio?.running()
 const label=live?'静音':sound?'点击启用声音':'开启声音'
 $('sound').setAttribute('aria-pressed',String(!!live))
 $('sound').setAttribute('aria-label',label)
 $('sound').title=label+' (N)'
 $('muted').style.display=live?'none':''
 $('muteButton').textContent=sound?'静音':'开启声音'
 $('volume').value=sound?level:0
 $('volValue').value=$('volume').value+'%'
 $('audioHint').textContent=sound?'关闭设置后播放车辆和路面声音，按 N 可随时静音。':'已静音。开启声音或调高音量可恢复。'
}
function settings(){
 for(const e of document.querySelectorAll('[data-rain]'))e.setAttribute('aria-pressed',rainOptions[e.dataset.rain]===weather.rain)
 for(let e of document.querySelectorAll('[data-hour]'))e.setAttribute('aria-pressed',virtualTime==null&&+e.dataset.hour===hour)
 $('mouse').setAttribute('aria-pressed',String(mouse))
 $('keyboard').setAttribute('aria-pressed',String(!mouse))
 $('sensitivity').disabled=!mouse
 $('sensitivity').value=sensitivity
 $('wiperMode').textContent=wiperModes[wiperMode(car)]
 $('senseValue').value=sensitivity+'%'
 $('drivingHint').textContent=mouse?'横移鼠标转向，移到画面中央回正。中键拖动环顾。':'A / D 转向，移动鼠标自由环顾。双击回正视角。'
 $('inputMode').querySelector('span').textContent=mouse?'鼠标':'键盘'
 $('mouseIcon').style.display=mouse?'':'none'
 $('keysIcon').style.display=mouse?'none':''
 $('localTime').textContent=hm(minuteAt(gameNow()))
 soundStatus()
 lastClock=-Infinity;save()
}
function changeWipers(){
 if(foot&&!panel.open)return
 car.wipers=(wiperMode(car)+1)%wiperModes.length
 const name=wiperModes[car.wipers]
 $('wiperMode').textContent=name
 if(!panel.open)toast('雨刷　·　'+name,1250)
 save()
}
function inputMode(useMouse){
 stop();mouse=useMouse;settings()
 if(!panel.open)toast(mouse?'鼠标驾驶　·　横移转向，W 油门，S 刹车':'键盘驾驶　·　A / D 转向，移动鼠标环顾')
}
function toggleSound(retry=false){
 if(retry&&sound&&!audio.running()){audio.unlock();return}
 sound=!sound
 if(sound)audio.unlock()
 else audio.hush()
 settings()
}
function hud(){
 parkingUI.update()
 $('cancelFare').hidden=!fare||fare.boarding>0
 const p=player(),near=nearRoad(p.x,p.z)
 const gate=gateAt(foot)
 const hall=foot&&closeToBL(p.x,p.z)&&inConcourse(...uv(p.x,p.z))
 const k=atKerb(foot)
 const place=k?k.id+' · '+db.stops[k.id][2]:gate>=0?'B'+(gate+1)+' · Boon Lay':hall?'Boon Lay Interchange':p.name||near?.name||'Singapore'
 const stand=standAt(foot)
 $('street').textContent=stand?stand.label+' · '+terminal(stand.id).title:place
 car.street=place
 $('counter').hidden=!!foot
 $('speed').textContent=Math.round(Math.abs(car.v)*3.6)
 $('gear').textContent=gearLabel(car)
 $('signals').hidden=!bus||!!foot
 $('doorControls').hidden=!!foot||!bus
 if(bus)for(let i=0;i<3;i++){
  const button=$('door'+i)
  button.hidden=i>=doorCount(car)
  button.setAttribute('aria-pressed',String(!!(doorMask(car)&(1<<i))))
 }
 $('shifter').hidden=!!foot||!!bus?.auto
 if(bus)for(const [id,dir] of [['leftTurn',-1],['rightTurn',1]]){
  const button=$(id),active=car.blink===dir
  button.setAttribute('aria-pressed',String(active))
  button.classList.toggle('lit',active&&car.flash)
 }
 const label=(id,word,key)=>{const e=$(id);if(e.dataset.word===word)return;e.dataset.word=word;e.textContent=word;const k=document.createElement('kbd');k.textContent=key;e.append(k)}
 const choose=stand&&!stand.arrival&&!(bus&&docked(car,stand))
 const waiting=k&&!bus&&car.parked&&!nearParked(foot,car)
 const ride=waiting&&waitingService(k)
 const platform=waiting?ride?'搭乘 '+ride.b.no:'等车':k&&!bus&&!car.parked?'经停线路':''
 label('drive',choose?stand.label+' 线路':foot?.fromArcBus&&!k?'返回站台后上车':platform||(otherGate(gate)?'搭乘 '+selectedAt(gate):foot?'上车':'下车'),'F')
 $('pickup').hidden=!!foot||!!personalCar(car.spec)
 $('inputMode').hidden=!!foot
 label('pickup',bus?(car.open?'关门':'开门'):!fare?'接客':fare.boarding>0?'请稍候':remaining()<32?'下客':'行程','T')
 const task=$('task');task.hidden=!(bus||fare)
 if(!task.hidden){
  const no=document.createElement('strong'),sub=document.createElement('small')
  let name=''
  if(bus){
   const s=bus.list[bus.index];no.textContent=bus.no
   name=s.name+(s.berth?' · '+s.berth:'')
   const rem=Math.max(bus.at>s.d?distTo(car,s.bay):s.d-bus.at,distTo(car,s.bay))
   sub.textContent=bus.finished?'已到终点　·　选择线路':(bus.index+1)+' / '+bus.list.length+'　'+(car.open?'车门已开':lengthLabel(rem))+'　'+(bus.auto?(bus.paused?'继续搭乘 ▷':'暂停搭乘 Ⅱ'):'站序 ›')
   if(bus.auto&&bus.finished&&visitorsEnd(s,bus.list[bus.index+1]))sub.textContent='货运区门岗　·　访客在此下车'
   if(bus.reverseEnd&&(bus.at<bus.reverseEnd-1e-5||bus.gearHold>0)&&!car.open){
    const origin=bus.list[0]
    if(bus.auto&&!bus.paused){name=(origin.stand?origin.name:'文礼东厅')+' · '+origin.berth;sub.textContent=bus.gearHold>0?'停稳换挡　·　准备驶出':'倒车出位　·　'+lengthLabel(Math.max(0,bus.reverseEnd-bus.at))}
    if(!bus.auto)sub.textContent='R 挡 W 倒车　·　'+(origin.stand?.backRight?'向右打方向':'向左打方向')+'　·　停稳后升至 1 挡驶出'
   }
  }else{
   no.textContent='S$ '+fare.cash.toFixed(2);name=fare.drop
   sub.textContent=fare.boarding>0?fare.alighting?'乘客下车中':'乘客上车中':remaining()<32?'靠左停车后按 T 下客':'距目的地 '+lengthLabel(remaining())+'　·　查看路线 ›'
  }
  task.replaceChildren(no,document.createTextNode(name),sub)
  if(bus?.departure&&!bus.finished){
   const schedule=document.createElement('small')
   schedule.textContent=punctuality(bus,gameNow());schedule.className='serviceClock';task.append(schedule)
  }
 }
 if(!document.body.classList.contains('hide'))radar(p,route())
}
function camera(aspect,coaches){
 if(foot)return [foot.x,foot.y,foot.z,foot.h,clamp(foot.base+tilt,-1.35,1.4),mode,1.062*zoom,.404]
 const garage=garageAt(car)
 if(garage?.height&&localPoint(garage,car).v> -3.5&&viewMode!==1){
  const a=car.h+pan,d=3.85
  return [car.x-S(a)*d,car.elev+2.23-(car.pitch||0)*d,car.z+C(a)*d,a,clamp(.31+tilt,-.1,1),mode,1.37*zoom,.4]
 }
 if(viewMode===2&&(car.parkingAim||car.parked)&&!inJM16(car.x,car.z,7)){
  const a=car.h+pan,d=5.6
  return [car.x-S(a)*d,12*zoom,car.z+C(a)*d,a,clamp(1.38+tilt,.55,1.53),mode,1.25,.61]
 }
 if(viewMode===1)return [...sgEye(car,pan,tilt,zoom,mode,aspect),.59]
 return chase(car,pan,tilt,zoom,mode,viewMode===2,coaches)
}
function changeView(){
 if(foot){if(foot.scenic){foot=null;resetCam()}else {tilt=0;zoom=1};return}
 resetCam((viewMode+1)%3)
}
function offerBus(coaches){
 if(!foot||!closeToBL(foot.x,foot.z))return
 const [u,v]=uv(foot.x,foot.z)
 if(v>22||!inConcourse(u,v))return
 const east=u>51&&v<14&&v> -54
 if(!east&&v<1.6)return
 const k=east?eastRow(v):Math.round((u-gateX(0))/19.6)
 if(east?(k<6||k>=gates.length):(k<0||k>=6))return
 const [x,z]=east?world(eastU,eastV(k)):world(gateX(k)+4.95,0)
 if(bus&&Math.hypot(x-car.x,z-car.z)<13)return
 if(coaches.some(c=>Math.hypot(x-c.x,z-c.z)<(east?5.5:12.5)))return
 const route=selectedAt(k),t=outbound(db.lines,route)
 if(!t)return
 const {model,operator}=vehicle(route,null,t[1])
 drawSGVehicle({x,z,h:origin[2]-PI/2,spec:'bus',model,operator,route,dest:t[3].at(-1)==='22009'?t[2].split('⟲').at(-1).trim():db.stops[t[3].at(-1)][2],open:true,door:1,elev:.073,v:0,steer:0,travel:0,clock:clockText,night:mode===2},false)
}
function exposure(c,space){
 c.rain=weather.rain&&(space||spaceAt(c))==='street'?weather.rain:0
}
function paint(t,{coaches,cars},space=spaceAt(player())){
 const w=Math.max(innerWidth,1),h=Math.max(innerHeight,1)
 const moving=Math.abs(car.v)>.05||pointer||keys.size>0||touches.size>0
 const max=software?(moving?475000:1160000):Math.min(3500000,w*h*devicePixelRatio**2)
 const k=Math.min(devicePixelRatio||1,Math.sqrt(max/(w*h)))
 const W=Math.max(1,Math.floor(w*k)),H=Math.max(1,Math.floor(h*k))
 if(view.width!==W||view.height!==H){resize(W,H);sky.width=W;sky.height=H}
 exposure(car,foot?null:space)
 car.clock=clockText;car.night=mode===2;car.dusk=mode===1
 for(const c of coaches){exposure(c);c.dusk=mode===1;c.night=mode===2}
 const p=player()
 const pose=camera(W/H,coaches),first=!foot&&(viewMode===1||pose.cabin)
 const cam=pose.cabin?[...sgEye(car,0,tilt,zoom,mode,W/H),.59]:pose
 const traffic=a=>{
  const parked=bus?.parkedCar
  drawGarages(a,parked||car,drawSGVehicle)
  if(parked&&distTo(p,parked)<450){
   exposure(parked)
   parked.night=car.night;parked.dusk=car.dusk
   drawSGVehicle(parked,false)
  }
  drawServices(p,coaches)
  if(cars)trafficAt(p,seconds,runningLights(car),coaches,cars)
 }
 if(first)updateSGMirrors(car,mode,t/1000,(a,r)=>{drawWorld(a,r,true,car);drawLots('sg',a,car,onGround);traffic(a)},pan)
 startFrame(cam);staticWorld(cam,()=>drawWorld(cam,W/H,false,player()))
 drawLots('sg',cam,car,onGround)
 traffic(cam)
 offerBus(coaches)
 drawRain(cam,seconds,space)
 if(!foot||distTo(foot,car)<1200)drawSGVehicle(car,first)
 finish()
}
function frame(t){
 if(window.realityRecovery.failed)return
 let elapsed=frameDuration(stamp,t);stamp=t
 if(!panel.open&&!document.hidden&&!background&&!parkingUI.visible){
  let traffic
  do{
   const delta=Math.min(.028,elapsed)
   seconds+=delta
   if(virtualTime!=null&&!bus?.paused)virtualTime+=delta*1000
   traffic=streetTraffic(player(),bus,seconds,gameNow())
   if(delta>0){
    physics(delta,traffic.limit)
    if(!foot&&!bus?.paused){exposure(car);stepWipers(car,delta)}
    for(const c of traffic.coaches){exposure(c);stepWipers(c,delta)}
   }
   elapsed-=delta
  }while(elapsed>1e-9)
  clock(t)
  const space=spaceAt(player())
  audio.tick(car,!foot&&viewMode===1,bus?.paused?0:level,{space,walking:!!foot,parked:!!car.parked,wet:space==='street'?weather.rain:0})
  paint(t,traffic,space)
  if(t-lastHUD>130){hud();lastHUD=t}
  if(t-lastSave>2250){save();lastSave=t}
 }
 requestAnimationFrame(frame)
}
let parkingUI
function inputs(){
 $('mapSwitch').onclick=home
 parkingUI=mountParking('sg',{
  player,car:()=>car,size:()=>parkingSize(car),driving:()=>!foot,save,toast,board,stop,
  blocked:()=>bus?'公交车无法使用小客车位，请先在车库切换小客车。':fare?'请先完成行程或在设置中取消行程。':'',
  resume:()=>{stamp=performance.now();lastHUD=-1000},
  move:(q,manual)=>{
   if(panel.open)panel.close()
   foot=null
   Object.assign(car,q,{garage:q.garage,gear:1,elev:q.elev??.073,pitch:0,v:0,steer:0,brake:false,throttle:0})
   resetCam(manual?2:q.garage?.aim||q.parkingAim?1:0);stop();save()
  }
 })
 audio=drivingAudio(()=>sound&&!document.hidden&&!background,soundStatus,toast)
 const openSettings=setupSettings({active:()=>car,hire:()=>fare,choose:chooseVehicle,onFoot:()=>!!foot})
 const preferences=()=>{settings();openSettings()}
 const controls={
  KeyK:parkingUI.action,KeyF:board,KeyV:changeView,KeyJ:()=>audio.horn(!!bus),KeyT:pickup,
  Digit1:()=>chooseVehicle('taxi'),Digit2:()=>chooseVehicle('e200'),
  Digit3:()=>chooseVehicle('carrera'),Digit4:()=>chooseVehicle('jazz'),Digit5:routes,
  Digit6:()=>selectDoor(0),Digit7:()=>selectDoor(1),Digit8:()=>selectDoor(2),
  KeyQ:()=>blink(-1),KeyE:()=>blink(1),KeyR:replay,KeyU:changeWipers,
  KeyB:()=>inputMode(!mouse),KeyN:()=>toggleSound(),KeyM:()=>openAtlas(),
  KeyG:preferences,Escape:preferences,KeyH:()=>document.body.classList.toggle('hide')
 }
 for(let i=0;i<3;i++)$('door'+i).onclick=controls['Digit'+(i+6)]
 $('leftTurn').onclick=controls.KeyQ;$('rightTurn').onclick=controls.KeyE
 $('shiftDown').onclick=()=>changeGear(-1);$('shiftUp').onclick=()=>changeGear(1)
 $('drive').onclick=board;$('pickup').onclick=pickup;$('camera').onclick=changeView
 $('mapBtn').onclick=$('mini').onclick=controls.KeyM;$('settings').onclick=preferences
 $('buschoose').onclick=$('buses').onclick=controls.Digit5
 $('task').onclick=()=>{
  if(bus?.auto&&!bus.finished){bus.paused=!bus.paused;lastHUD=-1000}
  else if(bus)openAtlas('lines',bus)
  else openAtlas()
 }
 $('cancelFare').onclick=()=>{if(fare?.boarding>0)return;fare=null;applyFare(car,null);panel.close();save();toast('行程已取消')}
 $('inputMode').onclick=controls.KeyB
 $('wiperMode').onclick=changeWipers
 $('unstuck').onclick=()=>{
  if(fare?.boarding>0){panel.close();toast('请等乘客上下车并关好车门');return}
  const p=player(),q=parking(p.x,p.z);panel.close()
  if(!q){toast('附近没有道路');return}
  foot=null
  Object.assign(car,{gear:1,x:q.x,z:q.z,h:q.h,garage:null,elev:q.elev+.073,pitch:roadPitch(q.s,q.h),v:0,steer:0,parked:null,parkingAim:null,released:false})
  manual();resetCam();save()
 }
 $('clock').onclick=()=>{setTime(virtualTime!=null?-1:({[-1]:6,6:12,12:18,18:22,22:-1})[hour]??-1);toast(hour<0?'同步新加坡时间':'已切换时间',1200)}
 $('mouse').onclick=()=>inputMode(true)
 $('keyboard').onclick=()=>inputMode(false)
 $('sensitivity').oninput=e=>{sensitivity=+e.target.value;settings()}
 $('sound').onclick=()=>toggleSound(true)
 $('muteButton').onclick=()=>toggleSound()
 $('volume').oninput=e=>{
  sound=+e.target.value>0
  if(sound){level=+e.target.value;audio.unlock()}
  else audio.hush()
  settings()
 }
 $('close').onclick=()=>panel.close()
 for(const e of document.querySelectorAll('[data-rain]'))e.onclick=()=>{precipitation(rainOptions[e.dataset.rain]);settings();save()}
 for(let e of document.querySelectorAll('[data-hour]'))e.onclick=()=>setTime(+e.dataset.hour)
 panel.onclose=()=>{stop();stamp=performance.now();save();lastHUD=-1000}
 window.addEventListener('keydown',e=>{
  if(!ready||parkingUI.visible)return
  if(panel.open){
   if(!e.repeat&&e.target.tagName!=='INPUT'&&['KeyM','Digit5','KeyG'].includes(e.code)){panel.close();e.preventDefault()}
   return
  }
  const shift=shiftKey(e)
  if(shift&&!foot){e.preventDefault();changeGear(shift);return}
  if(e.altKey||e.metaKey||e.ctrlKey)return
  if(controls[e.code]||e.code.startsWith('Arrow')||e.code==='Space')e.preventDefault()
  if(e.repeat)return
  if(mouse&&!foot&&/^(Key[AD]|Arrow(Left|Right))$/.test(e.code)){
   toast('鼠标驾驶中　·　按 B 切换键盘',1500);return
  }
  keys.add(e.code)
  if(controls[e.code])controls[e.code]()
 })
 window.addEventListener('keyup',e=>keys.delete(e.code))
 const focus=active=>{
  background=!active
  if(background){stop();save()}
  stamp=performance.now()
 }
 window.addEventListener('blur',()=>focus(false))
 window.addEventListener('focus',()=>focus(true))
 window.addEventListener('pagehide',()=>focus(false))
 window.addEventListener('pageshow',()=>focus(true))
 document.addEventListener('visibilitychange',()=>focus(!document.hidden&&document.hasFocus()))
 for(let el of document.querySelectorAll('[data-k]')){
  el.onpointerdown=e=>{
   if(panel.open||parkingUI.visible)return
   el.setPointerCapture(e.pointerId);touches.set(e.pointerId,el)
  }
  el.onlostpointercapture=el.onpointerup=el.onpointercancel=e=>touches.delete(e.pointerId)
 }
 view.oncontextmenu=e=>e.preventDefault()
 const blocked=()=>!ready||panel.open||parkingUI.visible||background||document.hidden
 view.onpointerdown=e=>{
  if(pointer||blocked()||![0,1,2].includes(e.button))return
  e.preventDefault()
  const drive=mouse&&!foot&&!bus?.auto&&e.pointerType==='mouse'&&e.button!==1
  pointer={id:e.pointerId,x:e.clientX,y:e.clientY,drive}
  if(drive)steering=motion.axis(e,sensitivity)
  view.setPointerCapture(e.pointerId)
 }
 view.onpointermove=e=>{
  if(blocked())return
  let dx,dy
  if(pointer){
   if(e.pointerId!==pointer.id)return
   if(pointer.drive){steering=motion.axis(e,sensitivity);return}
   dx=e.clientX-pointer.x;dy=e.clientY-pointer.y
   pointer.x=e.clientX;pointer.y=e.clientY
  }else{
   if(e.pointerType!=='mouse'||e.buttons)return
   if(mouse&&!foot&&!bus?.auto){steering=motion.axis(e,sensitivity);return}
   ;[dx,dy]=motion.delta(e)
  }
  if(foot)foot.h+=dx*.004
  else pan+=dx*.005
  tilt=clamp(tilt+dy*.004,-1.28,1.25)
 }
 view.addEventListener('pointerleave',()=>{if(!pointer)steering=0})
 view.onlostpointercapture=view.onpointercancel=view.onpointerup=e=>{
  if(e.pointerId===pointer?.id){steering=0;pointer=null;motion.reset()}
 }
 view.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(e.deltaY*.001),.62,1.46)}
 view.ondblclick=()=>{zoom=1;pan=tilt=0}
}
async function progress(n,s){
 if(window.realityRecovery.failed)throw Error('Loading stopped')
 $('message').textContent=s;$('progress').value=n
 await new Promise(r=>setTimeout(r,28))
}
async function launch(){
 await progress(7,'正在读取道路、海岸与公交站点')
 await init()
 let done=0
 const layers=['roads','blocks','land','transit','places','links','streets','areas','volumes','walk','markings','fronts','profiles']
 const data=await Promise.all(layers.map(async key=>{
  const value=await readData(key);$('progress').value=10+40*(++done)/layers.length;return value
 }))
 await progress(50,'正在连接全岛街区与公交线路')
 const profiles=data.pop(),fronts=data.pop(),markings=data.pop(),walk=data.pop(),volumes=data.pop(),areas=areaIndex(data.pop()),streets=data.pop(),links=data.pop()
 data[4]=bindFronts(data[1],data[4],fronts)
 activateBiology(data[3],links,localNow())
 indexData(...data,masks,streets,volumes);db.links=links;db.areas=areas
 installRoadProfiles(db.roads,profiles)
 indexGuidance(walk,markings)
 prepareDispatch(db)
 await progress(68,'正在准备地标与车辆')
 prepareSGFleet();prepareRain();createWorld();upload(districtLight())
 await progress(83,'正在绘制全岛地图')
 setupMap({player,travel,startBus,route,stop,gameNow,vehicle:()=>car})
 await progress(96,'正在抵达新加坡')
 const target=params.get('place')
 const spot=kerb(target)||terminal(target)||depot(target)?worldStop(target):marks.find(t=>t.slug===target)
 const l=db.lines.find(x=>x[0]===params.get('bus')&&x[1]===+(params.get('dir')||0))
 const trip=l&&busTrip(l)
 const restored=load()
 if(trip){
  const tm=params.get('depart'),valid=/^([01]\d|2[0-3]):[0-5]\d$/.test(tm)
  const departure=valid?nextRun(timetable(trip.no,trip.dir),localNow(),60*(+tm.slice(0,2))+(+tm.slice(3))):null
  startBus(trip,clamp(+(params.get('stop')||0)||0,0,trip.list.length-2)|0,params.get('ride')!=='0',departure)
 }
 else if(spot||!restored)travel(spot||marks[0])
 if(personalCar(params.get('car'))&&!trip)chooseVehicle(params.get('car'))
 if(params.has('rain'))precipitation(rainOptions[params.get('rain')])
 if(params.has('time'))setTime(({day:12,dusk:18,night:22,sync:-1})[params.get('time')]??hour)
 if(params.get('view')==='cab'){foot=null;resetCam(1)}
 if(location.search&&window.name!=='carrick-offline')try{history.replaceState(null,'',location.pathname)}catch{}
 const heldRide=restored&&!trip&&!spot&&!foot&&holdOnReturn(car,bus)
 if(heldRide)bus.paused=true
 inputs();settings()
 stamp=performance.now();clock(stamp);paint(stamp,streetTraffic(player(),bus,seconds,gameNow()));hud()
 if(window.realityRecovery.failed)return
 ready=true;save();$('loader').hidden=true;window.realityRecovery.finish()
 if(params.has('map'))openAtlas(params.get('map')==='bus'?'lines':'places')
 else if(heldRide)toast('已恢复停站　·　按 F 下车，或点击站名继续搭乘',5200)
 else if(spot?.slug==='arc')toast('沿坡道前行至 The Arc 入口，反向可至 27211 站',4800)
 else if(spot?.id==='27211'||atKerb(foot)?.id==='27211'&&!bus)toast('沿有盖步道前往 The Arc　·　F 选择经停线路',4800)
 else if(atKerb(foot)&&foot.waiting&&!bus)toast('F 选择经停线路　·　1 出租车',4500)
 else if(spot?.concourse)toast('沿地面指引到站台　·　F 搭乘　·　5 选择班次',5000)
 else if(!bus&&foot?.scenic)toast('移动鼠标环顾　·　F 上车　·　M 选择目的地',4000)
 stamp=performance.now();requestAnimationFrame(frame)
}
launch().catch(err=>{
 console.error(err);window.realityRecovery.fail(err)
})
