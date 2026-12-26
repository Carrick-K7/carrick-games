// Run two live trip controllers on the same approach. A dispatch hold
// at the head of the queue forces the second driver to brake and wait.
// Release the leader only after the follower actually stops behind it.
import assert from 'node:assert/strict'
import {route,runLoop,busTick,round,saveReport,aligned} from './qa/service-check.mjs'
import {departureState} from './dist/sg-dispatch.js'
import {busApproach} from './dist/sg-approach.js'
import {distTo,onTrack} from './dist/sg-net.js'
import {batok} from './dist/sg-bukit-batok.js'
import {body,stepDoor,collision} from './qa/coach.mjs'
import {mirrorGap} from './qa/hubs-envelope.mjs'
import {separation} from './qa/stand-clearance.mjs'

const incoming=no=>route(no,['77','173','991','992','61'].includes(no)?1:0)
const dt=1/60
function pair(a,b,auto){
 const first=incoming(a),second=incoming(b)
 const front=first.list.at(-1),back=second.list.at(-1)
 assert.equal(front.id,'43009')
 assert.equal(back.id,'43009')
 assert.notEqual(front.stand,back.stand)
 assert.equal(!!front.stand.endOn,!!back.stand.endOn)
 const i=first.list.length-2,j=second.list.length-2
 Object.assign(first,departureState(first,i,true,null))
 const lead=body(first,first.at)
 const [x,z]=batok.face.at(front.stand.endOn?53.15:36.65,36)
 const line=onTrack(first.seg,{x,z},first.at,first.total)
 assert(line.dist<.45)
 let held=0,time=0,gap=Infinity,mirrors=Infinity,ticks=0,release=false,nearby=0,cleared=false
 function advance(){
  if(!first.finished){
   const next=Math.max(0,line.d-first.at)
   const limit=release?Infinity:Math.min(next<.09?0:next,Math.sqrt(next*3.6))
   const safe=busApproach(lead,first,[],time)
   stepDoor(lead,dt)
   busTick(lead,first,dt,()=>{},Math.min(limit,safe))
   if(!(ticks%6))assert(!collision(lead))
  }
  ticks++;time+=dt
 }
 // Use the actual road and signals to approach the gate. The follower
 // starts at its own previous stop, including the 61/941 opposing pair.
 while(line.d-first.at>36&&time<300)advance()
 assert(time<300&&first.at<line.d)
 const row=runLoop(second,{auto,night:auto,dt,from:j,through:j+1,
  traffic(c,bus){
   const d=distTo(c,lead)
   const cap=busApproach(c,bus,[lead],time)
   if(d<25){
    nearby++
    gap=Math.min(gap,separation(c,lead))
    mirrors=Math.min(mirrors,mirrorGap(c,lead))
    if(!release&&lead.v<.01&&c.v<.01&&cap===0&&line.d-first.at<.13){
     held+=dt
     if(held>1.5)release=true
    }
   }
   if(release&&lead.v>1&&c.v>1)cleared=true
   advance()
   return cap
  }})
 const key=a+'/'+b+'/'+Number(auto)
 assert.deepEqual(row.fail,[],key)
 assert.deepEqual(row.blocked,[],key)
 assert.equal(row.calls.length,2,key+' missed stop')
 assert(first.finished&&aligned(lead,front),key+' leader')
 assert(release&&cleared&&held>1.5&&nearby>120,key+' hold '+held+' '+nearby)
 assert(gap>.2&&mirrors>.2,key+' gap '+gap+' mirrors '+mirrors)
 return {a,b,auto,first:front.berth,second:back.berth,held:round(held),nearby,gap:round(gap),mirrors:round(mirrors),seconds:round(time)}
}
const trials=[]
for(const [a,b]of [['77','852'],['852','77'],['990','852'],['852','990'],
 ['173','947'],['947','173'],['991','947'],['947','991'],['61','941'],['941','61']]){
 for(const auto of [true,false])trials.push(pair(a,b,auto))
}
const gap=Math.min(...trials.map(t=>t.gap))
const mirrors=Math.min(...trials.map(t=>t.mirrors))
console.log('Bukit Batok',trials.length,'following trials, min clearance',gap,'m, mirrors',mirrors,'m')
saveReport({trials,gap,mirrors})
