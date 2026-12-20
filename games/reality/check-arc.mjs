import {readFileSync} from 'node:fs';import{gunzipSync} from 'node:zlib'
import {indexData,busTrip,marks,inBlock,nearRoad,point,dry,inside,track,worldStop,distTo} from './dist/sg-net.js'
const raw=k=>JSON.parse(gunzipSync(readFileSync('dist/sg/'+k+'.bin')))
const db=indexData(...['roads','blocks','land','transit','places'].map(raw),[],raw('streets'),raw('volumes'));db.links=raw('links')
const line=(no,d=0)=>db.lines.find(l=>l[0]==no&&l[1]===d),trip=(no,d=0)=>busTrip(line(no,d)),p=(...x)=>console.log(...x),rd=a=>Number(a.toFixed(1)),r=a=>a.map(rd)

import {origin,uv,world,gates,gateX,footBlock,inConcourse,westHall} from './dist/sg-boon.js'
const local=(x,z)=>r(uv(x,z)),loc=(p)=>local(p.x,p.z),fmt=a=>a.map((_,i)=>i%2?undefined:local(a[i],a[i+1])).filter(Boolean)

import assert from 'node:assert/strict'
import {arcWalk,arcPath,arcGrade,arcClose,arcXZ,arcUV,arcMark,arcBarrier} from './dist/sg-arc.js'
import {atKerb,atBay,kerb,stopObstacle} from './dist/sg-kerbs.js'
import {createCanvas} from '@napi-rs/canvas';global.document={getElementById(){},createElement:()=>createCanvas(1,1)};const {busPose,aligned,busTick,drive}=await import('./dist/sg-service.js');
const {saveSingapore,readSingapore}=await import('./dist/sg-journey.js')
const k=kerb('27211')
assert(k&&atKerb({...k.wait,y:1.82})===k)
assert(!atKerb({...arcMark,y:arcMark.eye}))
let total=0,samples=0,saves=0
for(const l of db.lines.filter(l=>l[3].includes('27211'))){
 const b=busTrip(l),index=l[3].indexOf('27211'),s=b.list[index]
 Object.assign(b,{auto:false,index,at:s.d,wait:0})
 const c={...busPose(b,s.d),door:1,open:true,travel:s.d,v:0,spec:'bus',steer:0}
 assert(aligned(c,s)&&atBay(c,s))
 assert(!atBay({...c,h:c.h+Math.PI},s))
 assert(!atBay({...c,x:c.x+3},s))
 let served=[]
 busTick(c,b,.02,msg=>served.push(msg));assert.equal(b.served,index)
 // The exit is on the passenger's left, on the kerb, beside the middle doors.
 const left=(c.x-k.exit.x)*Math.cos(c.h)+(c.z-k.exit.z)*Math.sin(c.h)
 assert(left>2.8&&left<3.5)
 for(const hour of [12,22]){
  const foot={...k.exit,y:1.82,ok:true,fromArcBus:true}
  const route=[arcUV(foot.x,foot.z),...arcPath.slice(1)]
  let walk=0,crossings=0,entered=false
  for(let dir of [1,-1]){
   const path=dir===1?route:route.toReversed()
   let onCross=false
   for(let j=1;j<path.length;j++){
    const [u,v]=path[j-1],[U,V]=path[j],n=Math.ceil(Math.hypot(U-u,V-v)*20)
    const [X,Z]=arcXZ(U,V)
    foot.h=Math.atan2(X-foot.x,foot.z-Z)
    const len=Math.hypot(U-u,V-v)/n
    for(let i=0;i<n;i++){
     const x=foot.x+Math.sin(foot.h)*len,z=foot.z-Math.cos(foot.h)*len
     const a=arcWalk(x,z),y=arcGrade(a)
     assert(a&&a.d<.001&&Number.isFinite(y)&&Math.abs(y+1.67-foot.y)<.022,'slope '+j+' '+JSON.stringify(a))
     assert(dry(x,z)&&!inBlock(x,z,y)&&!stopObstacle(x,z)&&!footBlock(x,z)&&!arcBarrier(a),'blocked '+j+' '+JSON.stringify(a))
     if(a.i===6&&!onCross){crossings++;onCross=true;const w=nearRoad(...arcXZ(-65,.48),1,false,0);assert(w&&w.d<1&&w.w[1]===44)}
     Object.assign(foot,{x,z,y:y+1.67})
     walk+=len;samples++
     if(arcClose(a))entered=true
    }
    if(j%5===0||j===path.length-1){
     let raw
     const storage={write:s=>(raw=s,true),read:()=>raw}
     assert(saveSingapore(storage,{bus:b,car:c,foot,hour}))
     const restored=readSingapore(storage)
     assert(restored.hour===hour&&restored.foot.fromArcBus&&restored.bus.index===index&&restored.bus.at===b.at&&Math.abs(b.at-s.d)<.5)
     assert(distTo(foot,restored.foot)<1e-6&&distTo(c,restored.car)<1e-6)
     Object.assign(foot,restored.foot);saves++
    }
   }
   if(dir===1)assert(entered&&arcClose(arcWalk(foot.x,foot.z))&&!atKerb(foot))
   else assert(atKerb(foot)===k&&distTo(foot,k.exit)<1e-6)
  }
  assert.equal(crossings,2);total+=walk
 }
 c.open=false
 for(let j=0;j<45;j++){c.door=Math.max(0,c.door-1.62/60);busTick(c,b,1/60,()=>assert.fail('duplicate'))}
 assert.equal(served.length,1)
 assert.equal(b.index,index+1)
 p(b.no,'at',index,'returns to',b.list[b.index].name)
}
assert.equal(saves,48)
for(const [u,v] of [[-83,-61.7],[-30,1.52],[-85.99,-48.5]])assert(arcBarrier(arcWalk(...arcXZ(u,v))))
p('LHN',rd(total/12),'m each way, steps',samples,'resume',saves)
