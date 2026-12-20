import {observe,locateLot} from './parking.js'
import {drawLots} from './lot-model.js'
import {mountParking} from './parking-ui.js'
import {approachPoint} from './access.js'
import {cloudPlaces} from './cloud-district.js'
import {restorePose,savePosition,readPosition,shenzhen,daylight,asClock,frameDuration} from './journey.js'
import {shiftGear,shiftKey,pedals,mouseMotion,gearLabel} from './driver.js'
import {retail,streetParking,platformSpot} from './retail.js'
import {cloudStart,parkView,inPark} from './cloud-park.js'
import {updateControls} from './controls.js'
import {pedalView} from './footwell.js'
import {prepareArt} from './scene-art.js'
import {drawShopDoors,shopDoors} from './streetscape.js'
import {markets,marketDoor,shopNearby,entersDoor,pointsAtDoor,routes,routeByNo} from './network.js'
import {prepareBusModel,busEye,drawBusModel,updateBusSigns} from './bus-model.js'
import {board,operate,doorControl,busText} from './bus.js'
import {prepareShops,shopLayout,drawShop,shopParts} from './shop-model.js'
import {loadProducts,showProduct} from './catalog.js'
import {pickProduct} from './groceries.js'
import {services,pickLine,serviceHud,canWalk,contact} from './service-ui.js'
import {prepareTracks,drawTracks} from './tracks.js'
import {roads} from './geodata.js'
import {driveStep,resetChassis,clearance} from './dynamics.js'
import {makeRiders,actorPose,drawRider,rideCamera} from './passenger.js'
import {createTaxi,tickMeter,drawMarker,prepareMarker} from './taxi.js'
let meter
import {setupSound,prepareAudio} from './sound.js'
import {fleet} from './motors.js'
import {setupGarage,refreshGarage,instruments,projection,showSettings,updateTimeFace} from './garage.js'
import {drawCab,eye,updates,createCabins} from './cabin.js'
import {deckAt,hills} from './levels.js'

import {init,resize,staticWorld,software,upload,uploadMaterials,materials,startFrame,finish,sky,view} from './render.js'
import {C,S,PI,T,clamp,shadowData,finalize,showCity} from './geo.js'
import {road,objectHit,hits,project,buildDistrict,pois,footLevel} from './city.js'
import {initPaint,nightWindows} from './paint.js'
import {makeActors,population,traffic,trafficBlocked,simulateTraffic,streetLife,you,clearArrival} from './actors.js'
import {$,hud,state,bigMap,toast,setPlaces,demoPlaces} from './hud.js'
let car={model:0,travel:0,blink:0,x:pois[1][3],z:pois[1][4],h:pois[1][5],v:0,steer:0,brake:false},walk={x:0,z:0,elev:0,h:0,a:0,sw:0,step:0};
let cameraNear=false,time=0,driving=true,mode=0,viewpoint=1,orbit=0,tilt=0,zoom=1,hold=0,touchId=-1;
let previous=0,updateAt=0,popup='',keys={},sound,ready=false,nextImpact=0;
let aspect=1,dynamicScale=.54,standing=0,frameSum=0,frameN=0;
const user=()=>driving?car:walk;
const decay=(x,y,k,dt)=>x+(y-x)*(1-Math.exp(-k*dt));
let special='',choice=null
const inStore=()=>walk.shop!=null&&!driving
function leaveRoom(){
 if(!inStore())return
 const [x,z,h]=marketDoor(walk.shop,3.55)
 Object.assign(walk,{x,z,h:h+PI,a:h+PI,elev:footLevel(x,z,0)??0,shop:null,sw:0});viewpoint=1;orbit=tilt=0;zoom=1
 sound.bus('store');sync()
}
// Keep the bus/road start independent of all market texture and mesh work.
const marketDialog=$('marketDialog')
const prefetchProducts=()=>loadProducts().catch(()=>{})
let opening=0,approach=-1
function dismissProduct(){
 opening++
 marketDialog.close()
 previous=performance.now()
 focusUI()
}
function marketOverlay(title,brand,item){
 clearKeys()
 $('marketTitle').textContent=title
 $('productBrand').textContent=brand
 $('productArt').hidden=$('productTicket').hidden=!item
 $('marketWait').hidden=!!item
 $('shopRetry').hidden=true
 if(item){
  $('productPrice').textContent='¥'+item.price
  $('productUnit').textContent=item.unit
  const ctx=$('productPhoto').getContext('2d')
  ctx.clearRect(0,0,400,400)
  ctx.imageSmoothingQuality='high'
  showProduct(ctx,item,16,16,368,368,true)
 }else $('marketWait').textContent='正在载入商品'
 if(!marketDialog.open)marketDialog.showModal()
}
async function openShop(i,enterNow){
 const request=++opening
 marketOverlay(markets[i].name,'沃尔玛')
 try{
  await loadProducts()
  if(request!==opening)return
  $('marketWait').textContent='正在布置货架'
  await yieldFrame()
  if(request!==opening)return
  const first=materials.length
  prepareShops(i)
  uploadMaterials(first)
  dismissProduct()
  enterNow()
 }catch(error){
  if(request!==opening)return
  console.error(error)
  $('marketWait').textContent='门店资源未能加载，请重试'
  $('shopRetry').hidden=false
  $('shopRetry').onclick=()=>openShop(i,enterNow)
 }
}
function productAt(x,y){
 return pickProduct(shopLayout(walk.shop),camera(),2*x/innerWidth-1,1-2*y/innerHeight,aspect)
}
function glassDoor(x,y){
 const i=shopNearby(walk.x,walk.z,walk.elev)
 return i>=0&&pointsAtDoor(i,camera(),2*x/innerWidth-1,1-2*y/innerHeight,aspect)?i:-1
}
function inspect(x,y){
 if(!inStore()){
  const i=glassDoor(x,y)
  if(i>=0)room(i)
  return
 }
 const item=productAt(x,y)
 if(item)marketOverlay(item.name,item.brand||markets[walk.shop].name,item)
}
function room(i){
 if(car.taxi?.transfer)return
 if(!shopParts(i))return openShop(i,()=>room(i))
 const [x,z,h]=shopLayout(i).spawn
 driving=false;Object.assign(walk,{shop:i,x,z,h,a:h,sw:0,step:0,elev:0});viewpoint=1;special='';orbit=0;tilt=0;zoom=1
 sound.bus('store');sync()
}
function visit(i,inside=true){
 if(car.taxi?.transfer)return
 if(inside&&!shopParts(i))return openShop(i,()=>visit(i,true))
 const m=markets[i],[x,z,h]=m.drive
 walk.shop=null
 if(car.bus){car.bus=null;car.model=0}
 go(['沃尔玛 · '+m.name,m.x,m.z,x,z,h,m.place,0])
 refreshGarage(car);car.v=0;driving=false
 prefetchProducts()
 const [a,b,k]=marketDoor(i,10)
 Object.assign(walk,{x:a,z:b,h:k,a:k,elev:footLevel(a,b,0)??0,sw:0,step:0})
 tilt=-.151
 if(inside){room(i);$('toast').hidden=true}else sync()
}
function interact(){
 if(driving||popup)return
 const o=contact(walk);if(!o)return
 if(o.exit)leaveRoom()
 else if(o.platform)openLines(o.platform)
 else room(o.store)
}
function openLines(platform){
 choice=platform;panel('bus')
}
function serviceStart(r,i=0,showcase=false,code){
 if(car.taxi?.transfer)return
 clearKeys();walk.shop=null;driving=true;viewpoint=showcase?0:1;zoom=1;orbit=glance=tilt=0;hold=0;special=showcase?'intro':''
 car.parked=car.parkingAim=null;car.released=false
 board(car,r,i,code);clearArrival(car);meter.start();refreshGarage(car)
 if(popup)close()
 sound.silence();sync();if(!showcase)sound.bus('stop')
}
function driverCam(){
 special='';viewpoint=1;zoom=1;orbit=glance=tilt=0;hold=0;standing=0
}
function doors(k){
 if(!car.bus||!driving)return
 doorControl(car,k,sound,toast)
 if(special==='intro'&&!car.bus.frontCmd&&!car.bus.rearCmd)driverCam()
 focusUI();standing=0
}
function busView(){
 if(!driving||!car.bus)return
 const n=special==='inside'?'doors':special==='doors'?'':'inside'
 driverCam();special=n;if(n==='doors')viewpoint=0;focusUI()
}
function busLens(){
 const c=car,h=c.h,m=Math.max(.7,1.78/aspect),v=c.bus.spec
 const at=(u,y,w,b,p,f)=>[c.x+u*C(h)-w*S(h),y+(c.elev||0),c.z+u*S(h)+w*C(h),h+b+orbit,p+tilt,mode,f]
 if(special==='intro'){
  const k=clamp(m,.98,2.16)*zoom*(.52+.48*v.L/5.25)
  return at(-8.3*k,2.39,-10.95*k,2.425,.021,.73)
 }
 if(special==='inside')return at(0,v.coach?2.55:2.03,v.coach?2.02:v.mini?.76:.48,0,.153,clamp(1.17*zoom,.7,1.45))
 if(special==='doors'){
  const z=(v.doors[0].z+v.doors.at(-1).z)/2
  return at(3.07,1.71,z,-PI/2,.1,clamp((v.single?1.28:v.mini?1.41:1.825)*zoom*minAspect(),1.04,2.5))
 }
 function minAspect(){return clamp(1.77/aspect,.7,1.35)}
}


function focusUI(){document.activeElement?.blur()}
function sync(){$('shiftPad').hidden=!driving;view.classList.remove('overProduct');meter?.paint(driving,time,true);view.classList.toggle('mouseDrive',options.mouse&&driving);releaseMouse();$('horn').hidden=!driving;state(driving);hud(user(),car,driving,time,true);serviceHud(car,user(),driving,time,special,true);focusUI();standing=0}
const heldControls=new Map()
function clearKeys(){
 releaseMouse();sound?.horn(false);keys={}
 if(touchId!==-1&&view.hasPointerCapture(touchId))view.releasePointerCapture(touchId)
 touchId=-1
 for(const [id,el] of heldControls)if(el.hasPointerCapture(id))el.releasePointerCapture(id)
 heldControls.clear()
 document.querySelectorAll('.pressed').forEach(n=>n.classList.remove('pressed'))
}
function selectVehicle(id){
 if(car.taxi?.transfer)return
 const changed=!!car.bus||id!==car.model;
 walk.shop=null;if(car.bus){sound.silence();car.bus=null;car.v=0;car.brake=false;car.stopped=false;driverCam()}
 if(changed){
  car.model=id;car.v=0;car.brake=false;car.travel=0;resetChassis(car);car.steer=0;car.blink=0;meter.start();refreshGarage(car)
 }
 if(!driving)enter();
 if(popup)close();
 if(changed){sound.change();driverCam();clearArrival(car)}
 sync();toast(fleet[id].title+' · '+fleet[id].edition)
}
function enter(){
 if(car.taxi?.transfer)return
 walk.shop=null
 if(!driving)special=''
 if(driving&&car.bus){
  if(Math.abs(car.v)>.08){toast('请先停稳公交车');return}
  const b=car.bus;b.hold=true
  if(!b.frontCmd)doorControl(car,'front',sound,toast)
  const offsets=[[2.65,-b.spec.doors[0].z],[2.63,2.2],[2.57,.1],[2.71,-2],[2.02,b.spec.L+.71],[3.2,b.spec.L+.71],[-2.5,4]]
  const spots=offsets.map(([u,v])=>[car.x+u*C(car.h)+v*S(car.h),car.z+u*S(car.h)-v*C(car.h)])
  const spot=spots.find(([x,z])=>!hits(x,z,.36)&&!trafficBlocked(car.x,car.z,x,z,0,true,undefined,car.elev))
  if(!spot){toast('车门旁空间不足，请移车');return}
  const [x,z]=spot
  Object.assign(walk,{x,z,h:car.h-1.92,a:car.h-1.92,sw:0,elev:footLevel(x,z,car.elev||0)??0})
  driving=false;driverCam();clearKeys();sync();return
 }
 if(driving&&car.taxi?.state===1){toast('载客中，请先完成行程');focusUI();return}
 if(driving){
  car.v=0;car.steer=0;car.brake=false;car.blink=0;car.stopped=false;
  walk.x=car.x+1.88*C(car.h);walk.z=car.z+1.88*S(car.h);
  for(let s of [1,-1,1.6,-1.6,2,-2]){
   let x=car.x+1.89*s*C(car.h),z=car.z+1.89*s*S(car.h);
   if(footLevel(x,z,car.elev||0)!==null&&!hits(x,z,.35,(car.elev||0)+.63)&&!trafficBlocked(car.x,car.z,x,z,0,true,undefined,car.elev)){walk.x=x;walk.z=z;break}
  }
  walk.a=walk.h=car.h+orbit;walk.sw=0;walk.elev=footLevel(walk.x,walk.z,car.elev||0)??(car.elev||0);
 }else if(Math.hypot(car.x-walk.x,car.z-walk.z)>7)toast('已返回车辆')
 driving=!driving;sound.door(driving);viewpoint=1;tilt=orbit=0;zoom=1;sync()
}
const visitingPark=()=>!driving&&!inStore()&&inPark(walk.x,walk.z)
const parkAerial=()=>viewpoint===2&&visitingPark()
function togglePark(){
 if(!visitingPark())return go(pois.findIndex(p=>p[0]==='天安云谷'))
 viewpoint=parkAerial()?1:2;orbit=tilt=0;zoom=1;standing=0;focusUI()
}
function switchCam(){
 if(car.taxi?.transfer||inStore())return
 if(special){driverCam();focusUI();return}
 viewpoint=[2,0,1][viewpoint];orbit=tilt=0;zoom=1;
 toast((driving?['跟车视角',(car.bus?'深圳公交':fleet[car.model].title)+' · 驾驶位','俯瞰视角']:['跟随视角','第一人称','俯瞰视角'])[viewpoint]);focusUI()
}
function arriveOnFoot(q){
 if(car.taxi?.transfer)return
 const spot=q.spot||platformSpot(q,{road,hits,footLevel})
 if(!spot){if(q.lines)openLines(q);else toast('门前暂无可用落点');return}
 const park=streetParking(spot,fleet[car.model],{project,road,clearance})
 if(!park){toast('附近暂无可用停车点');return}
 go([q.name+(q.floor?' · '+q.address:q.branch?' · '+q.branch:'站台'),q.x,q.z,...park])
 driving=false
 Object.assign(walk,spot,{a:spot.h,sw:0,step:0,shop:null})
 tilt=q.tilt!==undefined?q.tilt-.058:q.lines?-.042:-.16
 sync()
}
function go(i){
 if(car.taxi?.transfer)return
 walk.shop=null;special='';sound.silence()
 if(car.bus){car.bus=null;refreshGarage(car)}
 resetChassis(car);car.safe=null;car.edge=Infinity;
 let [name,u,v,x,z,h,roadName,prefer,field]=Array.isArray(i)?i:pois[i];Object.assign(car,{parked:null,parkingAim:null,released:false,x,z,h,elev:field?hills(x,z):deckAt(x,z,0,h,prefer),pitch:0,steer:0,v:0,brake:false,stopped:false,blink:0,pass:null});driving=true;tilt=orbit=0;viewpoint=1;zoom=1;
 if(field)car.deck=0
 if(name==='天安云谷'){
  driving=false;Object.assign(walk,cloudStart,{a:cloudStart.h,sw:0,step:0})
  tilt=(cloudStart.tilt??-.202)-.058
 }
 if(name==='龙岗国际艺术中心'&&!hits(-491,-1475,.5)){
  driving=false;Object.assign(walk,{x:-491,z:-1475,elev:footLevel(-491,-1475,0)??0,h:-1.593,a:-1.593,sw:0,step:0})
  tilt=-.255
 }
 glance=hold=0;clearArrival(car);meter.start();close();sync();toast(name)
}
function recover(){
 if(!driving||car.taxi?.transfer)return
 if(car.bus){let b=car.bus;serviceStart(b.route,Math.max(0,b.index-(b.dwell?0:1)),false,b.spec.code);toast('已返回站台');return}
 let a=car.safe
 if(!a){
  const m=fleet[car.model]
  let d=Infinity
  for(let w of roads){
   if(w.deck||w.restricted||w.w<m.W+.2)continue
   for(let q of w.seg){
    let t=project(q,car.x,car.z)
    const x=q.x+q.u*t,z=q.z+q.v*t,v=Math.hypot(x-car.x,z-car.z)
    if(v<d&&road(x,z,m.W+.03)&&clearance(x,z,q.a,m)){a={x,z,h:q.a,elev:0};d=v}
   }
  }
  if(!a)return
 }
 resetChassis(car)
 Object.assign(car,a,{parked:null,parkingAim:null,released:false,v:0,steer:0,stopped:false,brake:false,pass:null,edge:Infinity})
 clearArrival(car);clearKeys();orbit=tilt=0;zoom=1
 if(popup)close()
 sync();toast('已返回道路')
}
function close(){
 popup='';sound.pause(false);$('overlay').hidden=true;clearKeys();focusUI();previous=performance.now()
}
const options={
 mouse:true,sensitivity:100,pedals:false,minute:null,base:Date.now(),
 change(name,value){
  options[name]=value
  if(name==='minute'){options.base=Date.now();tickClock(true)}
  if(name==='pedals')setPedals(value)
  if(name==='mouse'){releaseMouse();view.classList.toggle('mouseDrive',value&&driving)}
  persist()
 }
}
const mouse={id:null,axis:0},motion=mouseMotion(view)
let lastSave=0,clockStamp=-1,wantsFull=true
function releaseMouse(){
 const id=mouse.id
 mouse.id=null;mouse.axis=0;motion.reset()
 if(id!==null&&view.hasPointerCapture(id))view.releasePointerCapture(id)
 $('mouseAxis').hidden=true
}
function mouseControl(e){
 mouse.axis=motion.axis(e,options.sensitivity)
 $('mouseAxis').hidden=false
 $('mouseAxis').firstElementChild.style.transform='translateX('+mouse.axis*53+'px)'
}
function fullCanvas(){
 if(!wantsFull||document.fullscreenElement||!document.fullscreenEnabled||!document.documentElement.requestFullscreen)return
 if(navigator.userActivation&&!navigator.userActivation.isActive)return
 wantsFull=false
 try{document.documentElement.requestFullscreen({navigationUI:'hide'}).catch(()=>{})}catch{}
}
function minutesNow(){
 return options.minute==null?shenzhen():(options.minute+Math.floor(Math.max(0,Date.now()-options.base)/60000))%1440
}
function tickClock(force=false){
 const minute=minutesNow()
 if(!force&&minute===clockStamp)return
 clockStamp=minute;mode=daylight(minute)
 car.night=mode===2;car.clock=asClock(minute);car.minutes=minute
 updateTimeFace(minute,options.minute==null)
 standing=0
}
function persist(){
 if(!ready||!meter)return
 const ok=savePosition(car,walk,{driving,viewpoint,orbit,tilt,zoom,special,
  mouse:options.mouse,sensitivity:options.sensitivity,pedals:pedalsOn,
  minute:options.minute==null?null:minutesNow()},meter.snapshot())
 const line=ok?'已自动保存到此浏览器':'当前浏览器无法保存位置'
 if($('saveNotice').textContent!==line)$('saveNotice').textContent=line
 lastSave=performance.now()
}
function resume(save){
 if(save.bus){
  const b=save.bus,r=routes.find(r=>r.no===b.no&&r.rev===b.rev)
  if(!r||!r.stops[b.index])return false
  board(car,r,b.index,b.code)
  for(let k of ['at','index','dwell','distance','timer','hold','front','rear','frontCmd','rearCmd','done','off','served','missed'])if(k in b)car.bus[k]=b[k]
 }
 resetChassis(car)
 restorePose(car,walk,save)
 driving=save.driving;viewpoint=save.viewpoint;orbit=save.orbit;tilt=save.tilt;zoom=save.zoom
 special=car.bus&&['inside','doors'].includes(save.special)?save.special:''
 clearArrival(car);meter.restore(save.taxi);refreshGarage(car)
 return true
}
function panel(which,busChoice=null){
 if(car.taxi?.transfer)return
 const isSettings=['help','garage','time','keys'].includes(which)
 if(popup===which||popup==='help'&&which==='garage'&&!$('showroom').hidden){choice=null;close();return}
 popup=which;clearKeys();persist()
 const m=which==='map',transit=which==='bus',about=which==='about'
 $('panel').scrollTop=0
 $('mapActions').hidden=!m;$('aboutArea').hidden=!about;$('desk').hidden=!isSettings;$('busArea').hidden=!transit;$('mapArea').hidden=!m
 $('panel').className=m?'':isSettings?'preferences':about?'help':'bus'
 $('panelTitle').textContent=m?'坂田地图':about?'关于':transit?'深圳公交 · 区间线路':'设置'
 $('overlay').hidden=false
 $('overlay').classList.toggle('settingsOpen',isSettings||about||transit)
 if(transit){pickLine(car,choice,busChoice);choice=null}
 if(m)bigMap(inStore()?car:user(),car,driving||inStore())
 if(isSettings){
  $('roadReturn').disabled=!driving
  showSettings(which==='help'?'drive':which)
 }
 $('close').focus();sound.pause(true)
}
function updateSound(){
 const p=user()
 sound.update({car,p,driveMode:driving,view:car.taxi?.transfer?0:viewpoint,yaw:p.h+orbit+glance,mode,traffic,
  throttle:car.throttle||0,
  handbrake:!!keys.Space,running:keys.ShiftLeft||keys.ShiftRight||matchMedia('(pointer:coarse)').matches,
  onRoad:!driving&&road(p.x,p.z,0)})
}
let pedalsOn=false
function setPedals(on,show=true){
 pedalsOn=on;options.pedals=on;$('pedalSwitch').setAttribute('aria-checked',String(on))
 $('pedals').setAttribute('aria-pressed',String(on))
 if(show&&on&&driving&&(special||viewpoint!==1))driverCam()
 focusUI()
}
let parkingUI
function input(){
 parkingUI=mountParking('sz',{
  player:user,car:()=>car,size:()=>fleet[car.model],driving:()=>driving,save:persist,toast,board:enter,
  blocked:()=>car.bus?'公交车无法使用小客车位，请先切换车辆。':car.taxi?.state===1||car.taxi?.transfer?'载客中，请先完成行程。':inStore()?'请离开店铺后再使用停车场。':'',
  stop:()=>{clearKeys();sound.pause(true)},
  resume:()=>{previous=performance.now();sound.pause(!ready||!!popup);standing=0},
  move:(q,manual)=>{
   if(popup)close()
   resetChassis(car);driverCam();driving=true;walk.shop=null
   Object.assign(car,q,{elev:0,deck:0,v:0,steer:0,brake:false,stopped:false,edge:Infinity,pass:null,safe:null,blink:0})
   viewpoint=manual?2:0
   clearArrival(car);clearKeys();sync();persist()
  }
 })

 $('pedals').onclick=()=>setPedals(!pedalsOn)
 $('marketDismiss').onclick=dismissProduct
 marketDialog.addEventListener('cancel',e=>{e.preventDefault();dismissProduct()})
 marketDialog.onclick=e=>{if(e.target===marketDialog)dismissProduct()}
 $('roadReturn').onclick=recover;$('camera').onclick=switchCam;$('switch').onclick=enter;$('help').onclick=()=>panel('help');$('openAtlas').onclick=$('mini').onclick=()=>panel('map');setupGarage(car,selectVehicle,options,panel);
 $('overlay').onclick=e=>{if(e.target===$('overlay'))close()};$('close').onclick=close;
 $('mapSwitch').onclick=$('switchCity').onclick=()=>{persist();if(window.parent!==window&&window.name==='carrick-offline')parent.postMessage('carrick-home','*');else location.href='./'}
 $('about').onclick=()=>panel('about');$('backHelp').onclick=()=>panel('help');
 const horn=$('horn');
 horn.onpointerdown=e=>{e.preventDefault();if(driving&&!popup){horn.setPointerCapture(e.pointerId);heldControls.set(e.pointerId,horn);horn.classList.add('pressed');sound.horn(true)}}
 horn.onpointerup=horn.onpointercancel=horn.onlostpointercapture=e=>{heldControls.delete(e.pointerId);horn.classList.remove('pressed');sound.horn(false)}
 horn.onclick=e=>{if(!e.detail&&driving&&!popup){sound.horn(true);setTimeout(()=>sound.horn(false),240)}horn.blur()};
 $('sun').onclick=()=>panel('time')
 tickClock(true);setPlaces(go,visit,openLines,arriveOnFoot)
 services({bus:serviceStart,open:panel,interact,doors,cam:busView})
 window.addEventListener('pointerdown',e=>{if(ready&&!popup&&e.isTrusted)fullCanvas()},{capture:true})
 window.addEventListener('keydown',e=>{if(ready&&!popup&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&['KeyW','KeyA','KeyD','KeyS','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyF'].includes(e.code))fullCanvas()},{capture:true})
 for(let b of document.querySelectorAll('[data-key]')){
  let end=e=>{heldControls.delete(e.pointerId);keys[b.dataset.key]=false;b.classList.remove('pressed')};
  b.onpointerdown=e=>{e.preventDefault();b.classList.add('pressed');keys[b.dataset.key]=true;b.setPointerCapture(e.pointerId);heldControls.set(e.pointerId,b)};
  b.onpointerup=b.onpointercancel=b.onlostpointercapture=end
 }
 function changeGear(step){
  if(!driving||popup||parkingUI.visible||marketDialog.open||car.taxi?.transfer)return
  const msg=shiftGear(car,step)
  toast(msg||'挡位　'+gearLabel(car),1100)
  standing=0
 }
 $('shiftDown').onclick=()=>changeGear(-1)
 $('shiftUp').onclick=()=>changeGear(1)
 view.addEventListener('pointerleave',()=>{if(mouse.id===null)releaseMouse()})
 let lastX=0,lastY=0,tap=null,hoverAt=0;
 view.onpointerdown=e=>{if(popup||car.taxi?.transfer||touchId!==-1||mouse.id!==null)return;
  if(special==='intro'){special='';viewpoint=0;orbit=2.425;tilt=.037;zoom=1.03}
 if(driving&&options.mouse&&e.pointerType==='mouse'&&(e.button===0||e.button===2)){
  focusUI();e.preventDefault()
  mouse.id=e.pointerId
  view.setPointerCapture(e.pointerId);mouseControl(e);return
 }
 tap=!driving&&e.button===0?[e.clientX,e.clientY]:null
 focusUI();view.setPointerCapture(e.pointerId);lastX=e.clientX;lastY=e.clientY;touchId=e.pointerId;hold=1.1};
 view.onpointermove=e=>{
  if(popup||parkingUI.visible||marketDialog.open||car.taxi?.transfer||document.hidden||!document.hasFocus())return
  if(e.pointerId===mouse.id){mouseControl(e);return}
  const free=touchId===-1&&e.pointerType==='mouse'&&!e.buttons&&driving
  if(free&&options.mouse){mouseControl(e);return}
  if(touchId===-1&&e.pointerType==='mouse'&&!driving&&!popup&&e.timeStamp>hoverAt){
   hoverAt=e.timeStamp+55
   view.classList.toggle('overProduct',inStore()?!!productAt(e.clientX,e.clientY):glassDoor(e.clientX,e.clientY)>=0)
  }
  if(!free&&e.pointerId!==touchId)return;
  if(tap){
   if(Math.hypot(e.clientX-tap[0],e.clientY-tap[1])<7)return
   tap=null
  }
  const [x,y]=free?motion.delta(e):[e.clientX-lastX,e.clientY-lastY]
  const dx=x*.0057,dy=y*.0043
  lastX=e.clientX;lastY=e.clientY;hold=1.1;
  if(driving){
   let cap=viewpoint===1?2.887:PI;orbit=clamp(orbit+dx,-cap,cap)
  }else if(parkAerial())orbit+=dx
  else walk.h+=dx;
  tilt=driving&&viewpoint===1?clamp(tilt+dy,-1.33,1.266):clamp(tilt+dy,-.61,.76);standing=0
 };
 view.onpointerup=e=>{
  motion.reset()
  if(e.pointerId===mouse.id){releaseMouse();return}
  if(e.pointerId!==touchId)return
  touchId=-1
  if(tap&&!driving&&!popup&&Math.hypot(e.clientX-tap[0],e.clientY-tap[1])<7)inspect(e.clientX,e.clientY)
  tap=null
 }
 view.onpointercancel=view.onlostpointercapture=e=>{if(e.pointerId===mouse.id)releaseMouse();touchId=-1;tap=null};
 view.ondblclick=()=>{if(driving&&options.mouse)return;orbit=tilt=0;zoom=1;standing=0};
 view.oncontextmenu=e=>e.preventDefault();
 view.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(e.deltaY*.0011),.76,2.15);standing=0};
 window.addEventListener('keydown',e=>{
  if(!ready||marketDialog.open||parkingUI.visible||e.metaKey||e.altKey)return
  const shift=shiftKey(e)
  if(shift&&!popup&&driving&&!car.taxi?.transfer){e.preventDefault();changeGear(shift);return}
  if(e.ctrlKey)return
  const c=e.code;
  if(car.taxi?.transfer&&!['Escape','KeyN','KeyU','KeyH'].includes(c))return;
  if(e.target.tagName==='INPUT'&&c!=='Escape')return;
  if(!popup&&c==='KeyX'){orbit=tilt=0;zoom=1;standing=0;return}
  if(!popup&&driving&&viewpoint===1&&['PageUp','PageDown','Home'].includes(c)){
   e.preventDefault();car.seatLift=c==='Home'?0:clamp((car.seatLift||0)+(c==='PageUp'?.012:-.012),-.068,.078);standing=0;return
  }
  if(c==='Space'&&e.target.tagName==='BUTTON')return;
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','KeyW','KeyA','KeyS','KeyD'].includes(c))e.preventDefault();
  if(!popup&&['Minus','Equal','NumpadSubtract','NumpadAdd'].includes(c)){e.preventDefault();sound.adjust(c==='Minus'||c==='NumpadSubtract'?-5:5);return}
  if(e.repeat)return;
  if(c==='KeyN'){sound.toggle();return}
  if(c==='Escape'){if(popup==='about')panel('help');else if(popup)close();else panel('help');return}
  if(c==='KeyU'&&!popup){document.body.classList.toggle('clean');return}
  if(c==='KeyG'){panel('garage');return}
  if(c==='Digit6'||c==='Numpad6'){selectVehicle(4);return}
  if(c==='Digit5'||c==='Numpad5'){panel('bus');return}
  if(/^(Digit|Numpad)[1234]$/.test(c)){selectVehicle(+c.at(-1)-1);return}
  if(c==='KeyK'&&!popup){e.preventDefault();parkingUI.action();return}
  if(c==='KeyM'){panel('map');return}if(c==='KeyH'){panel('help');return}
  if(popup)return;
  if(!driving&&c==='KeyE'){interact();return}
  if(driving&&car.bus){
   if(c==='KeyT'||c==='BracketLeft'||c==='BracketRight'){doors(c==='KeyT'?'both':c==='BracketLeft'?'front':'rear');return}
   if(c==='KeyI'){busView();return}
   if(c==='KeyR'){
    const b=car.bus
    sound.bus(b.dwell?'stop':'go',b.route.stops[b.index].name);return
   }
  }
  if(driving&&c==='KeyO'){setPedals(!pedalsOn);return}
  if(driving&&c==='KeyP'){recover();return}
  if(driving&&car.model===3&&c==='KeyY'){meter.shift();return}
  if(driving&&car.model===3&&c==='KeyT'){meter.act();return}
  if(driving&&c==='KeyJ'){sound.horn(true);return}
  if(driving&&(c==='KeyQ'||c==='KeyE')){let b=c==='KeyQ'?-1:1;car.blink=car.blink===b?0:b;car.turnStart=car.h;car.blinkAt=time;return}
  if(c==='KeyF')enter();else if(c==='KeyV'||c==='KeyC')switchCam();else keys[c]=true
 })
 window.addEventListener('keyup',e=>{keys[e.code]=false;if(e.code==='KeyJ')sound.horn(false)});
 window.addEventListener('blur',()=>{persist();clearKeys();car.v=0;previous=performance.now()})
 window.addEventListener('pagehide',persist)
 window.addEventListener('pageshow',()=>{previous=performance.now()})
 document.addEventListener('visibilitychange',()=>{if(document.hidden){persist();clearKeys()}else{previous=performance.now();tickClock(true)}})
}
function step(dt){
 if(car.taxi?.transfer){
  if(touchId!==-1||Object.keys(keys).length)clearKeys();
  standing=0;car.v=0;car.brake=true;car.load=0;car.throttle=0
  car.flash=(time-(car.blinkAt||0))%1.02<.51
  updateControls(car,dt)
  meter.step(dt)
  return
 }
 const forward=!!(keys.KeyW||keys.ArrowUp),back=!!(keys.KeyS||keys.ArrowDown),
 keyboard=Number(!!(keys.KeyD||keys.ArrowRight))-Number(!!(keys.KeyA||keys.ArrowLeft)),
 steer=keyboard||(driving&&options.mouse?mouse.axis:0),
 f=driving?pedals(car,forward,back):Number(forward)-Number(back);
 const p=driving?car:walk;
 if(driving){
  let c=car,m=fleet[c.model],px0=c.x,pz0=c.z;c.stopped=c.stopped&&c.v===0;c.flash=(time-(c.blinkAt||0))%1.02<.51;
  if(c.blink&&Math.abs(c.h-c.turnStart)>.79&&Math.abs(c.steer)<.25)c.blink=0;
  const inLot=!c.bus&&Math.abs(c.elev||0)<.35&&locateLot('sz',c.x,c.z)
  const controls={f:inLot&&Math.abs(c.v)<3.3?f*.4:f,steer,hand:!!keys.Space,brake:back}
  if(c.parked){controls.f=0;controls.steer=0;controls.hand=true;c.v=0;c.throttle=0}
  if(c.bus&&(f||steer||controls.hand||back)){
   if(special==='intro')driverCam()
  }
  const impact=c.bus?operate(c,dt,time,controls,sound):driveStep(c,m,dt,time,controls,trafficBlocked)
  if(!c.bus){
   if(inLot&&Math.abs(c.v)<3.3)c.v=clamp(c.v,-1.7,2.2)
   if(observe('sz',c,m,dt,!f&&c.taxi?.state!==1))persist()
  }
  updateControls(c,dt,controls)
  if($('shiftGear').textContent!==gearLabel(c))$('shiftGear').textContent=gearLabel(c)
  if(impact>1.6&&time>nextImpact){sound.impact(impact);nextImpact=time+.67}
  if(c.taxi)c.taxi.fold=decay(c.taxi.fold||0,c.taxi.state===1?1:0,15,dt)
  if(c.taxi?.state===1)tickMeter(c.taxi,Math.hypot(c.x-px0,c.z-pz0),dt,c.night);
  if(touchId===-1){hold=Math.max(0,hold-dt);if(!hold&&!special&&Math.abs(c.v)>.4&&viewpoint!==1){orbit=decay(orbit,0,4.8,dt);tilt=decay(tilt,0,4.2,dt)}}
 }else{
  if(parkAerial()&&(steer||f)){viewpoint=1;orbit=tilt=0;zoom=1}
  const touch=matchMedia('(pointer:coarse)').matches;
  let side=steer;
  if(touch||keys.ArrowLeft||keys.ArrowRight){walk.h+=side*dt*2.15;side=0}
  const v=inStore()?(keys.ShiftLeft?3.1:1.89):keys.ShiftLeft||keys.ShiftRight||touch?6.1:3.12,yaw=walk.h;
  const m=dt*v/Math.max(1,Math.hypot(side,f)),dx=(S(yaw)*f+C(yaw)*side)*m,dz=(-C(yaw)*f+S(yaw)*side)*m;
  const ok=(x,z)=>{if(inStore())return canWalk(shopLayout(p.shop),x,z)
   let a=x-car.x,b=z-car.z;
   const level=footLevel(x,z,p.elev);
   if(level===null||hits(x,z,.32,level+.47))return false;
   if(Math.abs(level-(car.elev||0))>2.3)return true;
   return !trafficBlocked(p.x,p.z,x,z,0,true,undefined,level)&&!(Math.abs(a*C(car.h)+b*S(car.h))<(car.bus?car.bus.spec.W+.31:1.28)&&Math.abs(-a*S(car.h)+b*C(car.h))<(car.bus?car.bus.spec.L+.25:fleet[car.model].L+.18))};
  let oldX=p.x,oldZ=p.z;
  if(ok(p.x+dx,p.z))p.x+=dx;if(ok(p.x,p.z+dz))p.z+=dz;
  const dist=Math.hypot(p.x-oldX,p.z-oldZ);
  p.elev=inStore()?0:footLevel(p.x,p.z,p.elev)??p.elev;
  if(dist>.0001){
   if(inStore()){
    const [ex,ez]=shopLayout(p.shop).exit
    if(Math.abs(p.x-ex)<1.5&&p.z>=ez-.52&&p.z>oldZ){
     clearKeys();leaveRoom();return
    }
   }else{
    const i=shopNearby(p.x,p.z,p.elev)
    if(i>=0&&i!==approach)prefetchProducts()
    approach=i
    if(i>=0&&entersDoor(i,p.x,p.z,oldX,oldZ)){
     clearKeys();room(i);return
    }
   }
   let a=Math.atan2(dx,-dz)-p.a;p.a+=Math.atan2(S(a),C(a))*(1-Math.exp(-dt*17));
   p.step+=dist*3.63;p.sw=S(p.step)
  }else p.sw=decay(p.sw,0,12,dt)
 }
 const aim=driving&&viewpoint===1?(keys.KeyZ?-1.34:keys.KeyB?1.38:0):0
 glance=decay(glance,aim,15,dt);if(Math.abs(aim-glance)<.0003)glance=aim
 if(aim!==glance||f||back||steer||keys.Space||Math.abs(car.v)>.05||touchId!==-1)standing=0;else standing+=dt
}
function camera(){
 if(car.taxi?.transfer){cameraNear=false;return rideCamera(car,aspect,mode,time)}
 cameraNear=false
 if(special&&car.bus&&driving)return busLens()
 if(inStore())return [walk.x,1.61+Math.abs(walk.sw)*.017,walk.z,walk.h,.045+tilt,0,clamp((aspect<1?1.32:1.026)*zoom,.71,1.49)]
 let p=user(),a=p.h+orbit,fov=aspect<1?1.22:1.072;
 let x=p.x,z=p.z,y=driving?(car.bus?1.86:1.09)+(p.elev||0):1.36+walk.elev;
 let d=(driving?car.bus?car.bus.spec.L+8.05:7.1:4.62)*zoom;
 if(aspect<1)d*=Math.min(1.49,1/Math.sqrt(aspect));
 let b=driving?.212:.216,angle=driving?.117:.125;
 if(parkAerial())return parkView(orbit,tilt,zoom,mode,aspect)
 if(driving&&viewpoint===2&&(car.parkingAim||car.parked))return [x-S(a)*5.6,12*zoom,z+C(a)*5.6,a,clamp(1.38+tilt,.55,1.53),mode,1.25]
 if(viewpoint===2){d=(driving?65:41)*zoom;b=.98;angle=.91}
 if(viewpoint===1){
  if(driving){
   return (car.bus?busEye:eye)(car,orbit+glance,tilt,zoom,mode,aspect)
  }
  return [x,1.635+walk.elev+Math.abs(walk.sw)*.026,z,a,clamp(.058+tilt,-.71,.94),mode,fov+.115]
 }
 b=clamp(b+tilt,.047,1.418);let ds=d;
 if((p.elev||0)<-1.16&&viewpoint===0){ds=Math.min(ds,6.93);b=Math.min(b,.31)}
 for(let l=.35;l<ds;l+=.37){
  let yy=y+l*S(b);if(((p.elev||0)>-1||yy<-.32)&&(objectHit(x-l*C(b)*S(a),z+l*C(b)*C(a),.13,yy)||(p.elev||0)>-.7&&hills(x-l*C(b)*S(a),z+l*C(b)*C(a))>yy-.14)){ds=Math.max(.18,l-.37);break}
 }
 cameraNear=ds<(driving?car.bus?car.bus.spec.L+.45:2.64:.77);
 if(cameraNear&&car.bus&&driving)return busEye(car,0,0,zoom,mode,aspect)
 x-=ds*C(b)*S(a);z+=ds*C(b)*C(a);y+=ds*S(b);
 return [x,y,z,a,clamp(b+angle-(driving?.212:.216)-(viewpoint===2?(driving?.768:.764):0),-.6,1.48),mode,fov]
}
function size(){
 const w=innerWidth,h=innerHeight;aspect=w/h;
 const scale=software?Math.min(devicePixelRatio,Math.sqrt((standing>.36?1790000:920000*dynamicScale)/(w*h))):Math.min(devicePixelRatio,Math.sqrt(3350000/(w*h)));
 const m=Math.max(1,Math.round(w*scale)),n=Math.max(1,Math.round(h*scale));
 if(view.width!=m||view.height!=n){resize(m,n);sky.width=m;sky.height=n}
}

let glance=0;
function firstFrame(){
 if(window.realityRecovery.failed)return
 ready=true;window.bantianBoot.finish();persist()
 const url=new URL(location.href)
 const links=['map','approach','store','place','view','car','bus','stop','model','dir','manual','time','pedals','test','outside','shop','taxi']
 const isMap=url.searchParams.get('map')==='1'
 for(const k of links)url.searchParams.delete(k)
 try{if(url.href!==location.href)history.replaceState(null,'',url)}catch{}
 if(isMap)panel('map')
}
function loop(stamp){
 if(window.realityRecovery.failed)return

 if(software){
  const delay=document.hidden||popup||marketDialog.open?115:standing>.6?50:18;
  setTimeout(()=>loop(performance.now()),delay)
 }else requestAnimationFrame(loop);
 if(document.hidden)return
 tickClock()
 if(popup||marketDialog.open||parkingUI.visible)return;
 const raw=frameDuration(previous,stamp);previous=stamp;
 const dt=Math.max(0,raw)
 if(!dt)return
 if(software&&standing<.25&&raw>0&&raw<1){
  frameSum+=Math.min(raw,.135);frameN++;
  if(frameN===5){
   let avg=frameSum/frameN;
   if(avg>.053)dynamicScale=Math.max(.34,dynamicScale*.72);else if(avg<.037)dynamicScale=Math.min(1.1,dynamicScale*1.21);
   frameN=0;frameSum=0
  }
 }
 let remain=dt;
 while(remain>1e-9){
  const delta=Math.min(.01,remain);time+=delta;step(delta);remain-=delta
 }
 if(stamp-lastSave>1600)persist()
 if(marketDialog.open)return
 shopDoors(!driving&&!inStore()?walk:null,dt)
 simulateTraffic(dt,time,car,inStore()?null:driving?actorPose(car,time):walk);updateSound();
 if(standing>.7&&stamp-updateAt<(software?45:32))return;
 updateAt=stamp;size();
 let cam=camera(),dash=driving&&viewpoint===1&&!special&&!car.taxi?.transfer;
 projection(car,cam,dash,orbit+glance,tilt)
 $('pedalInset').hidden=!(dash&&pedalsOn)
 if(dash&&pedalsOn){
  pedalView(car,$('pedalLens'))
  const p=car.controls
  $('gasBar').style.transform='scaleX('+(p?.gas||0)+')'
  $('brakeBar').style.transform='scaleX('+(p?.brake||0)+')'
 }
 parkingUI.update();meter.paint(driving,time);hud(user(),car,driving,time);instruments(car,time,driving,viewpoint)
 serviceHud(car,user(),driving,time,special)
 if(special)$('viewName').textContent='驾驶位'
 if(inStore()){
  startFrame(cam);staticWorld(cam,()=>drawShop(walk.shop));finish()
  if(!ready)firstFrame()
  return
 }
 if(car.bus){
  const info=busText(car)
  updateBusSigns(car,info.route,info.end,info.next,'手动',time,$('radar'),dash?(q,r)=>{showCity(q,r,true,190);streetLife(q,time,true)}:null,mode,orbit+glance)
 }
 if(dash&&!car.bus)updates(car,orbit+glance,time,mode,$('radar'),$('street').textContent,(q,r)=>{showCity(q,r,true,205);drawLots('sz',q,car);streetLife(q,time,true)},false,traffic)
 startFrame(cam);staticWorld(cam,()=>showCity(cam,aspect,software))
 drawLots('sz',cam,car)
 drawShopDoors(cam)
 if(!car.bus)drawTracks(car,time);you(car,walk,driving,(!car.taxi?.transfer&&viewpoint===1)||cameraNear,mode);streetLife(cam,time,software)
 drawRider(car,time)
 if(driving&&car.taxi&&!document.body.classList.contains('clean'))drawMarker(car)
 if(car.bus)drawBusModel(car,driving&&(dash||special==='inside'||cameraNear))
 else if(dash)drawCab(car)
 finish()
 if(!ready)firstFrame()
}
const yieldFrame=()=>new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
async function stage(percent,message){
 window.bantianBoot.show(percent,message)
 await yieldFrame()
}
async function start(){
 const params=new URLSearchParams(window.offlineSearch||location.search)
 const saved=readPosition(),jump=['approach','shop','store','car','place','taxi','bus','test'].some(k=>params.has(k)),checkpoint=jump?null:saved
 if(saved){
  options.mouse=saved.mouse!==false;options.pedals=!!saved.pedals
  if(Number.isFinite(saved.sensitivity))options.sensitivity=clamp(saved.sensitivity,25,175)
  if(Number.isInteger(saved.minute)&&saved.minute>=0&&saved.minute<1440)options.minute=saved.minute
 }
 const requested=params.get('time')
 if(requested)options.minute=({night:1320,dusk:1080,day:720,morning:375})[requested]??null
 const artReady=prepareArt()
 const startInside=checkpoint?.walk.shop!=null||params.get('store')&&params.get('outside')!=='1'
 if(startInside)prefetchProducts()
 await stage(5,'正在启动渲染器')
 sound=setupSound({button:$('audio'),range:$('volume'),amount:$('volumeValue'),car,inside:()=>driving&&viewpoint===1,notice:toast})
 await init()
 await stage(8,'正在准备建筑材质')
 initPaint();nightWindows();await artReady
 await stage(14,'正在读取坂田路网')
 for(const [percent,label] of buildDistrict())await stage(percent,label)
 finalize()
 await stage(79,'正在准备街区车流')
 makeActors();population()
 await stage(83,'正在装配车辆座舱')
 createCabins();makeRiders();prepareTracks();prepareMarker();meter=createTaxi(car,toast,sound,clearArrival)
 await stage(87,'正在装配深圳公交')
 prepareBusModel()
 if(startInside){
  await stage(90,'正在陈列门店商品')
  await loadProducts()
  prepareShops(checkpoint?.walk.shop??Math.max(0,markets.findIndex(q=>q.url===params.get('store'))))
 }
 await stage(93,'正在准备光影与声音')
 prepareAudio();upload(shadowData())
 await stage(98,startInside?'正在进入社区店':'正在进入坂田')
 input()
 const urbanJump={banxing:'坂兴路',arts:'龙岗国际艺术中心',yungu:'天安云谷'}
 const storefront=retail.find(q=>q.slug===params.get('shop'))||cloudPlaces.find(q=>q.slug===params.get('place'))
 const spot=pois.findIndex(p=>p[0]===urbanJump[params.get('place')])
 const approach=approachPoint(params.get('approach')||'',roads,fleet[car.model],clearance)
 if(checkpoint&&resume(checkpoint)){}
 else if(approach)go(approach)
 else if(spot>=0){
  go(spot)
  if(visitingPark()&&params.get('view')==='aerial')togglePark()
 }
 else if(storefront){arriveOnFoot(storefront)}
 else if(['grass','edge'].includes(params.get('test')))go(demoPlaces[Number(params.get('test')==='edge')])
 else if(params.get('taxi')==='1')selectVehicle(3)
 else if(params.get('store')){
  const k=markets.findIndex(q=>q.url===params.get('store'));visit(Math.max(0,k),params.get('outside')!=='1')
 }else if(params.get('bus')){
  const r=routeByNo(params.get('bus'),Number(params.get('dir')==='1'))
  serviceStart(r,clamp((parseInt(params.get('stop'))||1)-1,0,r.stops.length-1),false,params.get('model'))
 }else if(params.get('car'))selectVehicle(clamp((Number(params.get('car'))||1)-1,0,4)|0)
 else{car.model=4;meter.start();refreshGarage(car);clearArrival(car)}
 const pedals=params.has('pedals')?params.get('pedals')==='1':options.pedals
 setPedals(pedals,false)
 sync();previous=performance.now();requestAnimationFrame(loop)
}
window.addEventListener('reality-stop',()=>{
 clearKeys();sound?.pause(true);persist();ready=false
 popup='';$('overlay').hidden=true
})
start().catch(e=>{window.realityRecovery.fail(e);console.error(e)})
