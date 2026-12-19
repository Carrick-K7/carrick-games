import './load-groceries.mjs'
// CPU regression captures with fixed world-space cameras. Pass an output directory
// and optionally view names. The script also works against the 1.9.0 checkout.
import {createCanvas,ImageData,GlobalFonts} from '@napi-rs/canvas'
import fs from 'node:fs'
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','Noto Sans CJK SC')
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc','Microsoft YaHei')
let dom=new Map()
globalThis.ImageData=ImageData
globalThis.document={getElementById(id){if(!dom.has(id))dom.set(id,createCanvas(1,1));dom.get(id).setAttribute=()=>{};dom.get(id).append=()=>{};dom.get(id).dataset={};return dom.get(id)},createElement(t){return t==='div'||t==='span'?{append(){}}:createCanvas(1,1)},body:{classList:{add(){}}}};
globalThis.location={search:'cpu'}
globalThis.fetch=async()=>({arrayBuffer:async()=>fs.readFileSync('dist/render.wasm')})
const {view,resize,init,upload,startFrame,finish,sky,staticWorld}=await import('./dist/render.js')
const {fleet,paintCar,makeFleet}=await import('./dist/motors.js')
const {makeCity,pois,street}=await import('./dist/city.js')
const {drawCab,eye,createCabins,updates}=await import('./dist/cabin.js')
const {showCity,finalize,shadowData}=await import('./dist/geo.js')
const {initPaint,nightWindows}=await import('./dist/paint.js')
const {makeActors,population,streetLife,you}=await import('./dist/actors.js')
const {hud}=await import('./dist/hud.js')
const {createTaxi,tickMeter}=await import('./dist/taxi.js')
document.body.classList.toggle=()=>{}

const {prepareTracks,drawTracks}=await import('./dist/tracks.js')
const {driveStep,resetChassis}=await import('./dist/dynamics.js')
const {makeRiders,rideCamera,drawRider,actorPose}=await import('./dist/passenger.js')
const {simulateTraffic,clearArrival}=await import('./dist/actors.js')
const {routes,platforms,markets,marketDoor,pose}=await import('./dist/network.js')
const {prepareShops,shopLayout,drawShop}=await import('./dist/shop-model.js')
const {prepareBusModel,busEye,drawBusModel,updateBusSigns}=await import('./dist/bus-model.js')
const {board,operate,busText,doorControl}=await import('./route-fixture.mjs')
const {S,C,PI}=await import('./dist/geo.js')
await init();initPaint();nightWindows();makeCity();finalize();makeActors();makeRiders();prepareTracks();population();createCabins();prepareBusModel();prepareShops();upload(shadowData())
const root=(process.argv[2]||'/tmp')+'/',w=1088,h=612
fs.mkdirSync(root,{recursive:true})
resize(w,h);sky.width=w;sky.height=h
const radar=document.getElementById('radar');radar.width=504;radar.height=332
const c={model:0,x:0,z:0,h:0,redStop:true},time=0
const q=createCanvas(w,h),g=q.getContext('2d')
function localView(x,y,z,yaw,pitch=.08,fov=.76,mode=0){
 return [c.x+x*C(c.h)-z*S(c.h),y,c.z+x*S(c.h)+z*C(c.h),c.h+yaw,pitch,mode,fov]
}
function draw(cam,name,view='outside',shop=-1){
 const isBus=view==='outside'||view==='cab'||view==='inside'
 if(isBus){
  const t=busText(c)
  if(view==='cab')hud(c,c,true,time,true)
  updateBusSigns(c,t.route,t.end,t.next,'手动',time,radar,view==='cab'?(cam,r)=>{showCity(cam,r,true,185);streetLife(cam,time,true)}:null,cam[5],cam[3]-c.h)
 }
 startFrame(cam)
 if(shop>=0)staticWorld(cam,()=>drawShop(shop))
 else{
  staticWorld(cam,()=>showCity(cam,w/h,true))
  if(isBus)drawBusModel(c,view!=='outside')
  streetLife(cam,time,true)
 }
 finish()
 g.drawImage(sky,0,0);g.drawImage(viewCanvas,0,0)
 fs.writeFileSync(root+name+'.jpg',q.toBuffer('image/jpeg',94))
}
const viewCanvas=view
board(c,routes[0]);clearArrival(c)

const views=[
 ['westRamp',-750,0,-1364.71,1.492,.028],['eastRamp',-579,-4.29,-1378.1,1.492,.027],['above',-819,56,-1317,1.226,.352],['arrival',-491,1.6,-1475,-1.593,-.197],['cx',-485,61,-1367,-1.029,.47],

 ['district',-447.38,2.18,-1469,-1.45,-.19],['diagonal',-452,2.35,-1496,-1.93,-.108],['centre',-437,2.1,-1431,-1.06,-.108],
 ['district2',-447.38,2.18,-1469,-1.45,-.083],['avenue2',-445,2.05,-2065,-.031,-.033],
 ['corner',-445,2.23,-1529,-.21,-.04],['river',-291,2,-970,2.43,-.12],
 ['palm',-435,2.27,-1410,-.406,-.029],['shops',-280,1.83,-3617,.608,-.119],
 ['jhz',-33,2.22,-209,-.438,-.045],['gold',-414,1.81,-1299,-.356,-.016],
 ['northgate',-258,2.1,-3443,-1.64,-.097],['clouds',-318,1.84,-3563,.658,-.092],
 ['tech',-439,1.95,-2217,.104,-.024],['calm',-291,2.22,-3576,.426,-.133],['zebra',-369,2.16,-3441,-1.24,-.043],
 ['boulevard',-406,2.22,-2411,.29,-.051],['square',-485,1.74,-1503,-1.95,-.136],
 ['ground',-491,1.7,-1482,-1.71,-.213],['junction',-418,31,-1526,-.77,.58],
 ['high',-451,32,-1459,-.95,.306],['under',-710,-2.96,-1368,1.49,.04],
 ['shops2',-282,1.8,-3615,.83,-.21],['cloudpark',-330,1.8,-3529,.48,-.164],

 ['tx',-285,2,-3404,-1.58,-.014],['bel',-433,2,-1390,-.103,.002],['west2',-440,2,-1415,-.46,.002],['park2',-433,2,-1409,-.6,-.09],['artb',-458,1.84,-1507,-1.994,-.1],
 ['block',-471,2,-1455,-1.18,-.115],['hul',-445,2.2,-1836,-.007,-.026],['board',-414,2,-2354,.233,-.04],
 ['roadturn',-440,2,-1528,-.27,-.013],['ped',-453,2.3,-1529,2.97,.017],['sh',-426,1.78,-1499,.28,.045],['white',-418,1.92,-1455,-1.98,-.17],
 ['yunt',-184,1.65,-3443,-1.567,-.022],['ave',36,2.07,153,-.17,.02],['mall',-92,1.73,-3055,.62,-.038],
 ['busA',-448,2.5,-1498,2.51,.022],

 ['hall',-484,3,-1501,-1.73,-.153],['south',-440,2,-1445,-.615,-.031],['bay',-433,2,-1390,-.28,-.042],
 ['bxroad',-475,1.74,-1394,-1.65,.02],['west',-20,2,-205,-.54,-.035],
 ['ban',-300,2.5,-991,2.3,-.157],['jiang',9,2,-3174,-1.017,-.213],['wan',-453,2.05,-1895,.616,-.049],
 ['yun',-332,1.86,-3527,.692,-.146],['yun2',-281,2.1,-3605,.61,-.121],['yun3',-230,2.04,-3566,0,-.157],['3d1',-273,2.02,-3604,1.68,-.22],['jiang2',-58,2.2,-3035,-.2,-.032],
 ['footshop',-288,1.65,-909,1.07,-.042],['north',-415,2.02,-2395,.12,-.03],

 ['C1',-461,2,-1500,3.01],['east',-488,1.7,-1457,-1.38,-.17],['arts',-450,2,-1410,-1.05,-.15],['crossing',-447,3,-1508,-.45,-.04],['avenue',-428,2,-2310,.245],['gate',-417,2,-2398,-.39],['D',-454,2,-1485,-2.24,-.04],
 ['BX',-815,1.9,-1360,1.49,.03],['bend',-691,-4.32,-1370,1.49,.01],['entry',-790,63,-1377,1.49,.37],['sky',-499,111,-1310,-.55,.48],
 ['3D',-295,2.06,-3592,.68,-.18],['mansion',-299,2,-937,.87,-.12],['start',79,2.1,373,-.55,-.02],['hua',-428,2.2,-2410,.28,-.02],

 ['xujing',83,2.07,384,-.18],['shop',72,1.76,346,-1.11],['vanke',32,2.42,121,-.21],['bulong',16,2.09,48,-.48],['yangma',-46,1.76,-277,-.34],['jihua',-276,2.25,-887,-.48],['park',-399,1.78,-1265,-.31],
 ['beier',-437,2.03,-1498,-.12],['art',-441,1.7,-1540,-1.45],['city',-447,1.95,-1965,.02],['huawei',-414,2.02,-2320,.11],['campus',-359,2.2,-2571,.5],['gangtou',111,2.07,-3256,.68],['huancheng',121,2.2,-3383,-1.02],['curie',-258,2.2,-3425,-1.55],['yungu',-317,1.86,-3555,.44],['tianan',-230,2.2,-3712,.5],['night',-447,2.12,-1965,.02,.013,2]]
const want=process.argv.slice(3)
for(let [name,x,y,z,hd,a=.015,m=0]of views)if(!want.length||want.includes(name))draw([x,y,z,hd,a,m,.81],name,'foot')
for(let k of [0,6,8,9,10]){
  board(c,routes[0],k);clearArrival(c)
  if(!want.length||want.includes('bus'+k))draw(localView(-8.3,2.34,-10.95,2.425,.085,.735),'bus'+k)
  if(!want.length||want.includes('cab'+k))draw(busEye(c,0,0,1,0,w/h),'cab'+k,'cab')
}
console.log(process.memoryUsage())
