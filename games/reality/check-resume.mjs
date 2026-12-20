import {readFileSync} from 'node:fs';import{gunzipSync} from 'node:zlib'
import {indexData,busTrip,marks,inBlock,nearRoad,point,dry,inside,track,worldStop,distTo} from './dist/sg-net.js'
const raw=k=>JSON.parse(gunzipSync(readFileSync('dist/sg/'+k+'.bin')))
const db=indexData(...['roads','blocks','land','transit','places'].map(raw),[],raw('streets'),raw('volumes'));db.links=raw('links')
const line=(no,d=0)=>db.lines.find(l=>l[0]==no&&l[1]===d),trip=(no,d=0)=>busTrip(line(no,d)),p=(...x)=>console.log(...x),rd=a=>Number(a.toFixed(1)),r=a=>a.map(rd)
import {createCanvas} from '@napi-rs/canvas';global.document={getElementById(){},createElement:()=>createCanvas(1,1)};const {busPose,aligned,busTick}=await import('./dist/sg-service.js');
import assert from 'node:assert/strict'
import {progress} from './dist/progress.js'
import {lots,slot,pose,parkingBeacon} from './dist/parking.js'
import {kerb} from './dist/sg-kerbs.js'
const {readSingapore,saveSingapore}=await import('./dist/sg-journey.js')
const original=JSON.parse(readFileSync('qa/v230/baseline.json')).fixtures
const storage=new Map(),legacy={sg:'carrick.sg.2',sz:'carrick.city.journey.v1'}
global.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}
global.window={addEventListener(){}}
let seq=0
const openSg=()=>progress('sg',legacy.sg)
const openSz=()=>import('./dist/journey.js?tab='+(++seq))
const equal=(a,b,keys)=>{for(let k of keys.split(' '))assert.equal(a[k],b[k],k)}
for(let city of ['sz','sg'])storage.set(legacy[city],JSON.stringify(original[city]))
let sg=openSg(),sz=await openSz()
const firstSg=readSingapore(sg),firstSz=sz.readPosition()
for(let [old,cur]of [[original.sg,firstSg],[original.sz,firstSz]]){
 equal(cur.car,old.car,'x z h elev parked travel')
}
assert(saveSingapore(sg,firstSg))
assert(sz.savePosition(firstSz.car,firstSz.walk,firstSz,null))
let passes=0
const bays=city=>lots[city].flatMap(l=>[1,2,3].map(i=>({lot:l,i})))
const a=bays('sg'),b=bays('sz')
for(let i=0;i<Math.max(a.length,b.length);i++)for(const mode of ['parking','foot','shop','moving']){
 const u=a[i%a.length],v=b[i%b.length],away=['foot','shop'].includes(mode)
 const moving=mode==='moving'
 const taxi={...original.sg.car,...pose(u.lot,u.i,false,i%2),parked:moving?null:slot(u.lot,u.i),v:moving?10.2:0}
 const car={...original.sz.car,...pose(v.lot,v.i,false,(i+1)%2),model:i%5,parked:moving?null:slot(v.lot,v.i),v:moving?7:0}
 if(moving){taxi.z+=35;taxi.h+=.21;car.x-=11.2;car.h-=.28}
 const foot=away?{x:taxi.x-17,z:taxi.z+18,y:1.67,h:.45,base:0}:null
 const walk={x:car.x+9,z:car.z-13,elev:0,h:-1.29,a:.73}
 if(mode==='shop')Object.assign(walk,{shop:i%2,x:2.3,z:-1.5})
 const frame={driving:!away,viewpoint:i%3,orbit:-.2,tilt:.1,zoom:.89,minute:551}
 assert(saveSingapore(sg,{...original.sg,car:taxi,foot,viewMode:i%3,pan:.18,tilt:-.21,zoom:.97}))
 assert(sz.savePosition(car,walk,frame,null))
 // An older open version still writes to its own keys after closing.
 storage.set(legacy.sg,'{}');storage.set(legacy.sz,'{}')
 sg=openSg();sz=await openSz()
 const saved=readSingapore(sg),snap=sz.readPosition(),rc={},rw={}
 sz.restorePose(rc,rw,snap)
 equal(rc,car,'x z h model elev parked')
 equal(rw,walk,'x z h a elev');assert.equal(rw.shop,walk.shop??null)
 equal(snap,frame,'driving viewpoint orbit tilt zoom minute')
 equal(saved.car,taxi,'x z h spec elev parked')
 assert.equal(saved.viewMode,i%3);assert.deepEqual(saved.foot,foot)
 assert.equal(saved.car.v,0);assert.equal(rc.v,0)
 if(away)for(let [city,c,q]of [['sg',saved.car,foot],['sz',rc,rw]]){
  const marker=parkingBeacon(city,c,q)
  assert.equal(marker.code,c.parked)
  if(q.shop!=null)assert.equal(marker.metres,null)
  else assert(Math.abs(marker.metres-distTo(c,q))<1e-6)
  assert(!parkingBeacon(city,{...c,released:true},q))
  for(let j=0;j<8;j++){
   const h=j*Math.PI/4,m=parkingBeacon(city,c,{x:c.x-10*Math.sin(h),z:c.z+10*Math.cos(h),h:0})
   assert.equal(m.arrow,'↑↗→↘↓↙←↖'[j])
  }
 }
 passes++
}
const moved=trip('57',1),index=moved.list.findIndex(q=>q.id==='51011'),s=moved.list[index]
let lag={...original.sg,car:{...original.sg.car,...s.originalBay,spec:'bus',parked:null},
 b:{no:'57',dir:1,auto:true,wait:3,at:s.d+16.8,index,rev:24,stopId:'51011'},foot:{...s.originalBay,y:1.67}}
sg.write(JSON.stringify(lag))
const reload=readSingapore(sg)
assert(aligned(reload.car,reload.bus.list[index]));assert.equal(reload.bus.at,s.d)
assert(distTo(reload.foot,kerb('51011').exit)<.01)
assert(Number.isFinite(reload.foot.y))
for(const auto of [true,false]){
 for(const away of [true,false]){
  const foot={...lag.foot,x:lag.foot.x+(away?31:.3)}
  assert(sg.write(JSON.stringify({...lag,b:{...lag.b,auto,served:index,wait:0},foot})))
  const restored=readSingapore(sg)
  assert.equal(restored.bus.auto,auto)
  assert.equal(restored.bus.at,s.d)
  assert(aligned(restored.car,s))
  if(away)assert.deepEqual(restored.foot,foot)
  else assert(distTo(restored.foot,kerb('51011').exit)<.01)
  assert(saveSingapore(sg,restored))
  sg=openSg()
  assert.deepEqual(readSingapore(sg).foot,restored.foot)
 }
}
for(const t of [moved,trip('179'),trip('199'),trip('169A')]){
 const i=Math.floor(t.list.length*.38),at=t.list[i].d-34.23
 Object.assign(t,{index:i,at,auto:true,wait:0,served:null})
 const bus={...original.sg,car:{...original.sg.car,...busPose(t,at),spec:'bus',parked:null},bus:t}
 assert(saveSingapore(sg,bus));sg=openSg()
 const out=readSingapore(sg)
 equal(out.bus,t,'no dir index at auto wait')
 equal(out.car,bus.car,'x z h elev spec')
}
for(const invalid of [{foot:{x:1}},{j:{path:[12]}},{b:{index:-1,no:'57',dir:1,at:90}}]){
 sg.write(JSON.stringify({...original.sg,...invalid}));assert(!readSingapore(sg))
}
p('M119 two-city reload pairs',passes,'total distinct bays',a.length+b.length,'legacy, 5 SZ vehicles, shop & walking, driving, 4 SG bus routes, 51011 rebase OK')
