// Reproducible windscreen samples. Stay in a legal approach lane with
// normal heading and no zoom, no floating route labels and no map.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {createCanvas} from '@napi-rs/canvas'
import './vehicles-scene.mjs'
import {drivingDeck,indexGuidance,roadPitch} from '../dist/sg-net.js'
import {roadGraph,nextArcs} from '../dist/sg-directions.js'
import {routeOptions,advanceTurn,wayOpen,offset,openLanes} from '../dist/sg-rights.js'
import {createWorld,drawWorld,trafficAt} from '../dist/sg-world.js'
import {view,resize,init,upload,startFrame,finish,sky,staticWorld} from '../dist/render.js'
import {districtLight} from '../dist/sg-sun.js'
import {prepareSGFleet,drawSGVehicle,sgEye} from '../dist/sg-fleet.js'
const {min,max,round,atan2}=Math
const read=p=>JSON.parse(gunzipSync(readFileSync(p)))
const [dir,...ids]=process.argv.slice(2)
assert(dir)
mkdirSync(dir,{recursive:true})
const list=read('qa/roads-exits.json.gz').filter(q=>q.exit&&(ids.length?ids.includes(String(q.oid)):
 q.old===1||q.recent===1||q.side===1))
assert(list.length)
indexGuidance(null,read('dist/sg/markings.bin'))
const g=roadGraph()
function approach(q,metres,o){
 let a=g.arc(q.advance[1]),t=q.advance[2]*.001-metres
 while(t<0){
  const candidates=[]
  for(let k=g.first[a.i^1];k;k=g.next[k]){
   const b=g.arc(k^1)
   if(!wayOpen(b.w,b.m,o)||b.l<.01)continue
   nextArcs(g,b,advanceTurn(0,b.id),o,next=>{
    if(next.i===a.i)candidates.push([b,b.u*a.u+b.v*a.v+(a.id===b.id?3:a.w[4]===b.w[4]?1:0)])
   })
  }
  assert(candidates.length,'no approach to '+q.oid)
  a=candidates.sort(([p,x],[r,y])=>y-x)[0][0]
  t+=a.l
 }
 const lanes=openLanes(a.w,a.m,o)
 const lane=q.side<0?31-Math.clz32(lanes&-lanes):31-Math.clz32(lanes)
 const r=offset(a.w,lane),x=a.x+a.u*t+a.v*r,z=a.z+a.v*t-a.u*r,h=atan2(a.u,-a.v)
 const d=a.w.offsets?.[min(a.from,a.to)/2]+(a.m>0?t:a.l-t)
 const s=a.w.deck?.find(s=>s[8]+s[5]>=d)
 const y=s?s[6]+(s[7]-s[6])*min(1,max(0,(d-s[8])/s[5])):0
 const deck=drivingDeck(x,z,y,h)
 assert(deck&&Math.abs(deck.elev-y)<.16,'lost surface at '+q.oid)
 return {x,z,h,elev:deck.elev+.073,pitch:roadPitch(deck.s,h),road:a.id,lane}
}
const W=Number(process.env.WIDTH)||1280,H=round(W*9/16)
const canvas=createCanvas(W,H),ctx=canvas.getContext('2d')
await init();resize(W,H);sky.width=W;sky.height=H
prepareSGFleet();createWorld();upload(districtLight())
const shots=[]
for(const q of list)for(const spec of (process.env.SPECS||'taxi,bus').split(',')){
 const o=routeOptions({mode:spec,now:Date.UTC(2026,11,21,12)})
 for(const distance of (process.env.DISTANCES||'32').split(',').map(Number)){
  const here=approach(q,distance,o)
  for(const mode of (process.env.MODES||'0,1,2').split(',').map(Number)){
   const pose={...here,spec,model:spec==='bus'?'B9TL':undefined,steer:0,v:16,travel:0,
    clock:['12:45','18:39','20:15'][mode],night:mode===2,hired:false,door:0,brake:false}
   const cam=[...sgEye(pose,0,0,1,mode,W/H),.59]
   const name=[q.code+q.ref,q.oid,spec,distance,mode].join('-')
   startFrame(cam);staticWorld(cam,()=>drawWorld(cam,W/H,false,pose))
   trafficAt(pose,7,mode===2);drawSGVehicle(pose,true);finish()
   ctx.drawImage(sky,0,0);ctx.drawImage(view,0,0)
   writeFileSync(join(dir,name+'.jpg'),canvas.toBuffer('image/jpeg',94))
   console.log(name,here.road,here.lane)
   shots.push({name,here,cam})
  }
 }
}
writeFileSync(join(dir,'views.json'),JSON.stringify(shots))
