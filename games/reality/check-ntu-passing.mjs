// Independent approach, overlap and save migration checks from Lee Wee
// Nam Library to the fork at CEE. Check both relative arrival orders.
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {createCanvas} from '@napi-rs/canvas'
import {busTrip,distTo,onTrack} from './dist/sg-net.js'
import {campusDay} from './qa/campus-day.mjs'
import {biologyDay} from './dist/sg-biology.js'
globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {masks}=await import('./dist/sg-world.js')
const {busPose}=await import('./dist/sg-service.js')
const {busApproach,busPreview}=await import('./dist/sg-approach.js')
const {readSingapore,saveSingapore}=await import('./dist/sg-journey.js')
const {coachClearance}=await import('./qa/coach-clearance.mjs')
const db=campusDay(masks,biologyDay)
const {sin,cos,abs,min,max}=Math
const clearance=coachClearance()
let restored=0
const routes=['179','199'].map(no=>{
 const source=db.lines.find(l=>l[0]===no&&l[1]===0)
 const b=busTrip(source),archived=busTrip(source,db.links,{library:p=>p})
 const i=b.list.findIndex(s=>s.id===(no==='179'?'27221':'27219'))
 const branch=t=>onTrack(t.seg,{x:-15619.3,z:274.9},t.list[i-1].d,t.list[i].d).d
 const d=branch(b),old=branch(archived),poses=[]
 const span=no==='179'?[-40,182]:[-182,40]
 for(let j=span[0];j<=span[1];j+=.2){
  const p={...busPose(b,d+j),spec:'bus',v:0,d:d+j}
  clearance.sample({...p,travel:j-span[0]},no+' Nanyang Dr')
  poses.push(p)
 }
 for(const auto of [false,true]){
  for(const j of [span[0],-12,-5,0,4,10,span[1],null]){
   const at=j==null?archived.list[i].d:old+j
   const car={...busPose(archived,at),spec:'bus',route:no,v:0}
   const state={car,b:{no,dir:0,rev:34,approachRev:1,index:i,at,auto,stopId:b.list[i].id,wait:j==null?5:0},roadRev:29}
   const raw=JSON.stringify(state)
   const result=readSingapore({read:()=>raw})
   assert.equal(result.bus.index,i)
   const next=result.bus
   assert(next.at>=next.list[i-1].d&&next.at<=next.list[i].d)
   if(j==null)assert.equal(next.at,b.list[i].d)
   if(auto)assert(distTo(result.car,busPose(next,next.at))<.01)
   else assert.equal(distTo(result.car,car),0)
   let saved
   assert(saveSingapore({write:s=>{saved=s;return true}},result))
   assert.equal(JSON.parse(saved).b.libraryRev,1)
   const again=readSingapore({read:()=>saved})
   assert(distTo(again.car,result.car)<.01)
   assert(abs(again.bus.at-next.at)<.01)
   restored++
  }
 }
 b.auto=true
 return {b,poses}
})
const geometry=clearance.measure()
assert(geometry.samples>2200&&geometry.triangles>20000)
assert.deepEqual(geometry.contacts.slice(0,3),[])

let pairs=0,margin=Infinity,brakes=0
for(const [i,{b,poses}] of routes.entries())for(const p of poses){
 b.at=p.d
 const preview=busPreview(p,b),free=busApproach(p,b,[],0,preview)
 for(const q of routes[1-i].poses){
  if(distTo(p,q)>18)continue
  const dx=q.x-p.x,dz=q.z-p.z
  const radius=h=>6.25*abs(cos(h))+1.29*abs(sin(h))
  let gap=-Infinity
  for(const axis of [p.h,q.h,p.h+Math.PI/2,q.h+Math.PI/2]){
   const along=abs(dx*sin(axis)-dz*cos(axis))
   gap=max(gap,along-radius(p.h-axis)-radius(q.h-axis))
  }
  margin=min(margin,gap)
  assert(gap>0,[i,p.d,q.d,gap].join(' '))
  if(busApproach(p,b,[q],0,preview)<free)brakes++
  pairs++
 }
}
const result={pairs,margin,brakes,restored,geometry}
console.log('Nanyang Drive pair and save checks',pairs,margin,brakes,restored,geometry.samples,geometry.triangles)
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(result,null,1)+'\n')
assert(pairs>220000)
assert.equal(brakes,0)
assert.equal(restored,32)
