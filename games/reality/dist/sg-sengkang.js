// Sengkang, after the 31 October 2026 return from Compassvale.
// OSM © contributors (ODbL). The street entrance uses LTA MRT Station
// Exit object 28420 (Singapore Open Data Licence), not the railway centre.
import {frame,hallStand,gridWalk,curved,finishPlan,turns} from './sg-stand-plan.js'
import {upTo,fromPoint,concourse} from './sg-hub-lanes.js'
const face=frame(8464,-4616,1.90),id='67009'
const D=[(103.89570545661016-103.82)*111290,(1.35-1.3923708436315307)*110575]
const paths=[
 [face.uv(...D),[-59,47],[-40.1,47],[-40.1,31.9],[-40.1,-13.6],[-40.1,-26],[-33.8,-34.1],[29.1,-34.1]],
 [[-40.1,31.9],[-31.9,33],[32,33],[60.8,33]],
 [[-69.9,-13.6],[-47.83,-13.6],[-40.1,-13.6]],
 [[-47.83,-13.6],[-47.83,-9.74]]
].map(p=>gridWalk(face,p))
const stands=[
 ['A1','80 86 87 159',-11.6,-23.38,2,[[-11.6,-34.1]]],
 ['A2','83T 163 371 372 374',14,-23.38,2,[[14,-34.1]]],
 ['B1','371 372',-28.35,-4.45,-.83,[[-40.1,.5]]],
 ['B2','159 159A 163 163A 163B 374',-28.18,11.9,-.55,[[-40.1,20]]],
 ['B3','80 80A 87',-4.64,21.92,.17,[[1.1,33]]],
 ['B4','83 86',26.64,21.58,.14,[[30.9,33]]]
].map(([label,no,u,v,turn,path],i)=>hallStand(id,face,label,no,u,v,turn,path,
 {doorDepth:i===5?3.32:i===2?3.28:i===3?3.07:undefined,zone:i<2?0xa64824:i<4?0x206582:0x157261}))
// Keep the mapped westbound service lane open between the two banks.
// These are estimated standing spaces, outside the passenger queues.
const reserve=[-8.8,1.64,5.61].flatMap(v=>[-1.75,13,27.75].map(u=>{
 const [x,z]=face.at(u,v)
 return {x,z,h:v>0?face.h:face.h+Math.PI}
}))
const openings=[
 // Keep the elevated station deck. The frontage below the former
 // station block connects the mezzanine stairs to the street hall.
 [49,concourse(gridWalk(face,[[-60,-64],[-60,9]]),23,6.92)],
 [79300,[...concourse(gridWalk(face,[[-60,-64],[-60,7.5]]),31.5,11.65),
   ...concourse(gridWalk(face,[[-59,6.9],[-59,59]]),10.4),
   ...concourse(gridWalk(face,[[-60,47],[-43,47]]),9.6)]]
]
function approach(raw,from){
 let head
 if(from==='67441')head=upTo(raw,84889,-44692)?.concat(84949,-44759,85135,-45308)
 else if(from==='67181'||from==='67199')head=upTo(raw,85130,-45318)
 else{
  head=upTo(raw,85445,-45800)
  if(!head)return
  const p=curved(face,[[86.72,-21.1],[56,-21.1]])
  return turns(head.concat(p),[[86802,-46185,14],[p[0],p[1],14]])
 }
 if(!head)return
 const p=curved(face,[[73.35,-21.1],[54,-21.1]])
 return turns(head.concat(p),
  [[p[0],p[1],13.8],[84799,-44335,14],[86036,-43918,14],[81418,-46007,16]])
}
function arrival(s,raw,from){
 const a=approach(raw,from)
 if(!a)return raw
 const {u,v}=s
 if(s.label==='A2')return a.concat(curved(face,[[43,-21.1,14],[29,v,14],[u,v]]))
 // Pass an occupied outer alighting position from the inland lane.
 const lane=[[44,-21.1,13],[31,-15.25,13]]
 if(s.label==='A1')return a.concat(curved(face,[...lane,[8.25,-15.25,11],[-1.44,v,10.8],[u,v]]))
 // 83 calls once at B4. Use the circulating lane around the central
 // parking rows without taking either of the two alighting positions.
 return a.concat(curved(face,[...lane,[-19.5,-15.25,12],[-19.5,13.64,11],
  [2.3,13.64,11],[u-10.72,v-.45,11],[u-6.24,v+.99,12],[u,v]]))
}
function turnNorth(tail){
 const road=frame(8118,-4563,.335)
 const a=upTo(tail,81434,-46002),b=fromPoint(tail,81228,-46054)
 if(!a||!b)return tail
 const loop=Array.from({length:18},(_,i)=>{
  const theta=i*Math.PI/17
  return [2.84-9.6*Math.sin(theta),-.48-9.6*Math.cos(theta)]
 })
 return a.concat(curved(road,[[23.8,-10.58],...loop,[19.8,9.24]]),b)
}
function leave(s,raw,to){
 const {u,v}=s,through=to==='67449',north=through||to==='67409'
 const points=[[u,v]]
 if(s.label==='B1')points.push([u+3.17,v+11.52,11],[-16.7,13.25,10.9])
 if(s.label==='B2')points.push([u+8.8,v+10.3,15.8],[3.2,13.25,14])
 if(s.label==='B3')points.push([u+11,v-3.1,12],[u+18.91,13.25,11])
 if(north){
  const tail=fromPoint(raw,85455,-46283)
  if(!tail)return raw
  if(s.label==='B4')points.push([u+9,v-2.5,13])
  else points.push([30,13.25,12],[43.75,21,12])
  points.push([60.78,21.1],[73,21.1,14],[73,40])
  const merged=curved(face,points).concat(through?turnNorth(tail.slice(2)):tail.slice(2))
  return turns(merged,[[82263,-47680,15],[81434,-46002,16]])
 }
 const tail=fromPoint(raw,85243,-44329)
 if(!tail)return raw
 if(s.label==='B4')points.push([44.79,17.52,11.7])
 else points.push([43.7,13.25,12.8])
 points.push([39.1,-18.06,10.6],[74.92,-17.69],[86.57,-17.69,14.6],[86.76,-153.6,15],[112,-153.65])
 return turns(curved(face,points).concat(tail),[[86066,-44009,15],[86029,-44265,14]])
}
function link(s,raw,links,no,dir,arrive,from,to){
 return arrive?arrival(s,raw,from.id):leave(s,raw,to.id)
}
export const sengkang=finishPlan({
 id,revision:34,stands,reserve,face,link,paths,openings,through:true,radius:222,halls:[121856,121857,121858],
 select(no,dir,index,arrive){
  if(no==='83'&&arrive)return stands[5]
 },
 parkingRing(a){
  for(let j=0;j<a.length;j+=2){
   const [u,v]=face.uv(a[j],a[j+1])
   if(u< -35||u>41.9||v< -20||v>26)return false
  }
  return true
 },
 lights:[
  [8528.6,-4573.4,...face.at(75.7,-13.25),face.h],
  [8528.6,-4573.4,...face.at(69.3,-14.25),face.h-Math.PI/2]
 ],
 boards:[
  ['bus','← Bus Interchange','D   |   B1 – B4   •   盛港巴士转换站'],
  ['hall','Bus Interchange →','Boarding   •   B1 – B4'],
  ['east','B3  80  87    ↑    B4  83  86','B1   B2   →     |     上客区'],
  ['south','B1    B2     ↑','B3   B4   ←     |     上客区'],
  ['street','Exit D   •   Sengkang East Way','NE16   STC    |    Compass One'],
  ['rail','NE16    STC    →','Sengkang MRT / LRT   •   盛港'],
  ['alight','Alighting    A1 – A2','下客区     |    NE16    STC'],
  ['out','Sengkang Square →','Bus exit only   •   只限巴士'],
  ['way','B1   B2    •    B3   B4','↑  Bus Interchange  巴士转换站']
 ],
 entry:{x:D[0],z:D[1],h:face.h+Math.PI/2,eye:1.82,walk:true,name:'盛港地铁站 D 出口'},
 title:'盛港巴士转换站',english:'Sengkang Interchange',towards:'NE16   •   STC   |   Compass One',
 note:'首层候车。B1–B4 上客，A1–A2 只下客。83 在 B4 续行，83T 在此终到。站内位置与下客调度为估算。',
 source:'https://sbstransit.com.sg/news/changes-to-bus-services-and-boarding-berths-at-sengkang-bus-interchange'
})
