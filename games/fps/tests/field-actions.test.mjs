import assert from 'node:assert/strict'
import {kits,galleryItems} from '../dist/world.js?v=2.22.20'
import {marksmen} from '../dist/loadout.js?v=2.22.20'
import {Round} from '../dist/sim.js?v=2.22.20'
import {Tape} from '../dist/tape.js?v=2.22.20'
import {customize} from '../dist/attachments.js?v=2.22.20'
import {loadPlan,loadPose,seatAt} from '../dist/handling.js?v=2.22.20'
import {inspectDuration} from '../dist/inspection.js?v=2.22.20'
import {pieces,Score} from '../dist/score.js?v=2.22.20'
const tick=(r,n,k={})=>{for(let i=0;i<n;i++)r.update(1/60,{...k})}
const make=(id=0,blade=10)=>{
 const log=[],side=marksmen.includes(id)
 const r=new Round({kit:side?0:id,secondary:side?id:3,blade,seed:414},(type,e)=>log.push({type,...e}))
 r.units=[r.p];r.time=8;r.log=log
 if(side){r.select(1);tick(r,20)}
 assert.equal(r.activeKit,id)
 return r
}
for(const id of galleryItems){
 const g=kits[id],plan=loadPlan(id,g)
 assert.equal(g.mag,[30,35,10,10,null,5,8,50,32,7,null,null,null,30,30,30,30,50,20,10,100][id])
 assert.equal(plan.style,['mag','mag','mag','strip',null,'round','clip','belt','mag','mag',null,null,null,'mag','mag','mag','mag','mag','mag','mag','belt'][id])
 assert.equal(plan.count,g.mag)
 if(id!==5)assert.equal(plan.seats.at(-1),seatAt)
 else assert(Math.abs(plan.span-6.02/1.5)<1e-6)
 assert(plan.beats.every(([time],i,v)=>time>0&&time<1&&(!i||time>v[i-1][0])))
}
for(const [id,n]of [[0,45],[1,71],[2,10],[3,10],[5,5],[6,8],[7,100],[8,45],[9,10],[13,42],[14,45],[15,42],[16,40],[17,50],[18,25],[19,15],[20,150]])
 assert.equal(customize(id,16).mag,n)
for(const mask of [0,128,1,65,16,144,129,145])for(let missing=1;missing<=5;missing++){
 const g=customize(5,mask),s=loadPlan(5,g,5-missing)
 assert.equal(s.style,(mask===128||mask===144)&&missing===5?'strip':'round')
 assert.equal(s.seats.length,s.style==='round'?missing:1)
 if(s.style==='strip')assert.equal(s.span,g.reload)
 else {
  const reach=mask&16?.82:1,interval=(.26+.67*reach)/1.5
  assert(Math.abs(s.span-(.66+.81*reach+.83)/1.5-(missing-1)*interval)<1e-6)
  assert.deepEqual(s.beats.filter(([,name])=>name==='seat').map(([at])=>at),s.seats)
  for(let j=0;j<missing;j++){
   assert(Math.abs(loadPose(s,s.seats[j])-s.poses[j])<1e-6)
   if(j)assert(Math.abs((s.seats[j]-s.seats[j-1])*s.span-interval)<1e-6)
  }
 }
}
{
 const r=make(5)
 r.supply[1]=0
 const old=r.reserve[1]
 r.refill()
 tick(r,Math.ceil(r.loadPlan.seats[0]*r.loadPlan.span*60))
 assert.equal(r.supply[1],1);assert.equal(r.reserve[1],old-1)
 r.select(0);tick(r,45);r.select(1);tick(r,45)
 assert.equal(r.supply[1],1)
 r.refill();tick(r,Math.ceil(r.loadPlan.span*60)+1)
 assert.equal(r.supply[1],5);assert.equal(r.reserve[1],old-5)
 assert.deepEqual(r.log.filter(e=>e.type==='loaded').map(e=>e.n),[1,1,1,1,1])
}
{
 const r=make(6)
 for(let j=0;j<8;j++){r.fire();tick(r,4)}
 assert.deepEqual(r.log.filter(e=>e.type==='shot').map(e=>e.clip),[false,false,false,false,false,false,false,true])
 assert(r.time-r.lastClip<.08)
}
for(const id of [2,5]){
 const r=make(id)
 r.fire();tick(r,23);assert(!r.shells.length)
 tick(r,5);assert.equal(r.shells.filter(Boolean).length,1)
 tick(r,65);r.supply[1]=1;r.fire()
 assert.equal(r.pendingCase,id)
 r.refill();tick(r,Math.ceil(.29*r.gun.reload*60))
 assert.equal(r.shells.filter(Boolean).length,2);assert.equal(r.pendingCase,null)
 r.select(0);tick(r,25);r.select(1);tick(r,id===5?400:180)
 assert.equal(r.shells.filter(Boolean).length,2)
 assert.equal(r.supply[1],r.gun.mag)
}
{
 const r=make(1)
 tick(r,45,{fire:true})
 assert.equal(r.shells.filter(Boolean).length,4)
 assert(r.shots>7&&r.shells.every(s=>s.id===1&&r.time-s.at<.31))
}
{
 const r=make(),top=r.eye
 tick(r,1,{proneTap:true});tick(r,90,{run:true,forward:1})
 assert(r.p.flat&&r.p.prone>.99&&r.eye<top-.9&&r.p.moving>.4&&r.p.moving<1.5)
 r.inspect();tick(r,40,{KeyW:true,KeyF:true})
 assert(r.inspectLeft&&r.p.flat)
 tick(r,1,{tap:true});assert(!r.inspectLeft&&r.shots===1)
 tick(r,35,{KeyW:true,ShiftLeft:true});assert(!r.p.flat&&r.eye>top-.1)
}
for(const id of [7,10,11]){
 const r=make(id===7?7:0,id===11?11:10)
 if(id>7){r.select(2);assert.equal(r.activeKit,id);r.inspect();tick(r,22);assert(r.inspectLeft);r.refill()}
 const duration=Math.ceil(inspectDuration(id)*60)
 r.inspect();tick(r,duration+2);assert(!r.inspectLeft)
 r.inspect();tick(r,30);r.inspect()
 tick(r,duration-30+3);assert(r.inspectLeft)
 r.refill();assert(!r.inspectLeft&&!r.reload)
 r.inspect();tick(r,duration*3,{KeyF:true,KeyA:true})
 assert(r.inspectLeft)
 tick(r,1,{tap:true});assert(!r.inspectLeft&&(id===7?r.shots:r.swing))
 tick(r,45);r.inspect();r.throw();assert(!r.inspectLeft&&r.throwTime)
}
{
 const a=make(),b=make(),t=new Tape(a.config)
 for(let i=0;i<312;i++){
  if(i===1)t.action(a,'inspect')
  if(i===269)t.action(a,'load')
  const k={KeyF:i<264,proneTap:i===41}
  t.capture(a,k);a.update(1/60,k);b.update(1/60,t.read(b,i))
  assert.deepEqual([a.inspectTime,a.inspectVariant,a.p.prone],[b.inspectTime,b.inspectVariant,b.p.prone])
 }
 assert.equal(a.log.filter(e=>e.type==='inspectTurn').length,1)
 assert(!a.inspectLeft)
}
{
 const original=globalThis.fetch
 const src=[],gain=()=>({connect(){},disconnect(){},gain:{cancelScheduledValues(){},setValueAtTime(){},linearRampToValueAtTime(){},setTargetAtTime(){}}})
 const ctx={startRendering(){},currentTime:0,createGain:gain,decodeAudioData:async()=>({duration:130}),createBufferSource(){
  return {connect(){},disconnect(){},stop(t){this.end=t},start(t,at){src.push({t,at,node:this})}}
 }}
 globalThis.fetch=async url=>({ok:pieces.some(p=>url.startsWith('art/'+p.file+'.mp3')),arrayBuffer:async()=>null})
 const settle=()=>new Promise(resolve=>setImmediate(resolve))
 try{
  const s=new Score(ctx,{}, {music:50,volume:80})
  await settle();assert.equal(s.title,'雾港')
  ctx.currentTime=28;s.next();await settle();assert.equal(s.title,'潮痕')
  assert(src[0].node.end>src[1].t)
  s.update('charge');await settle();assert.equal(s.title,'破浪')
  s.update('deploy');s.update('charge');await settle();assert.equal(src.length,3)
  s.update('field');await settle();assert.equal(s.source,null);assert.equal(src.length,3)
  s.update('lobby');await settle();assert.equal(s.title,'潮痕')
  s.next();await settle();assert.equal(s.title,'破浪')
  s.next();await settle();assert.equal(s.title,'雾港');assert(src.at(-1).at>0)
  assert.deepEqual(src.map(x=>x.node.loopEnd),[100,120,115.2,120,115.2,100])
 }finally{globalThis.fetch=original}
}
console.log('Ten feed profiles, individual round retention, clip timing, prone movement, inspection interruption and replay, three score transitions passed.')
