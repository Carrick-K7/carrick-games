// Bukit Batok Central, Blk 631. © OpenStreetMap contributors (ODbL).
// The north driveway (173767992 → 540269521) is one-way. The southern
// stands use the separate, two-way passage (543209310) under the garage.
import {frame,hallStand,gridWalk,curved,turns,reverseLink,finishPlan} from './sg-stand-plan.js'
import {upTo,fromPoint} from './sg-hub-lanes.js'

const id='43009',face=frame(-7698,17,2.214)
const gate=face.at(-58.1,-66.13)
const paths=[
 [[-58.1,-66.13],[-58.17,-13.57],[-58.22,-3.25]],
 [[-77,-3.25],[-58.22,-3.25],[-38,-3.25],[39,-3.25]],
 [[-40,-3.25],[-40,-7.04],[37,-7.04],[37,-3.25]]
].map(p=>gridWalk(face,p))
// The two linear positions are pooled. The incoming direction selects
// the alighting position, independent of the next departure.
const stands=[
 ['B1','61 106 177 189 945',20.66,6.18],
 ['B2','453 941 992',-.3,6.18],
 ['B3','106 106A 177',-15.21,7.55],
 ['B4','61 941 945',-34.66,7.55],
 ['B5','189 189A 453 992',-54.8,7.55]
].map(([label,no,u,v],i)=>hallStand(id,face,label,no,u,v,i<2?2:2.18,
 [[i<2?u:u-5,-3.25]],{arrival:i<2,zone:i<2?0xa64428:0x176fa2}))
// A1/A2 are accessible boarding positions. A17 is unassigned. Inside
// each numbered group the game uses a repeatable dispatch assignment,
// never a claim about a specific bus's real-time operating berth.
const south=[
 ['',''],['',''],['173A'],['173','173'],['','947'],[''],['947'],
 ['','77'],[''],['77'],['991A'],['991','991'],['','990'],['990'],
 ['852'],['','852'],['']
]
const reserve=[]
for(const [i,[out,into]]of south.entries()){
 const u=35.2-4.56*i,v=-16.65
 const s=hallStand(id,face,'A'+(i+1),out||into||'',u,v,-1,[[u-2.36,-7.04]],
  {arrival:!out,shared:!!(out&&into),zone:0x166555,endOn:true,curb:1.64,
   depth:2.36,doorDepth:2.36,outerEdge:3.04})
 if(!out&&!into){reserve.push(s);continue}
 if(out){
  // The turn starts after the rear door has cleared the finger platform.
  // A one-metre tangent in the local 4:3 grid survives decimetre
  // quantisation. Otherwise the last 30 cm can turn the stationary
  // body several degrees when selecting forward gear.
  const r=i===14?9.24:10.9
  s.back=curved(face,[[u,v],[u,-35.67,r],[u-r-1,-35.67]])
  s.back.splice(-2,2,s.back.at(-4)-8,s.back.at(-3)-6)
 }
 stands.push(s)
}
function approach(raw,from,endOn){
 const west=from==='43411'||from==='43751'
 const head=upTo(raw,...(west?[-77568,-1695]:[-75793,-11]))
 if(!head)return
 const u=endOn?53.16:36.65
 const points=west?[[-102,104.5],[-54,97],[-30,94.4],[u,94.1,14.5],[u,53]]:
  [[84.1,85.7],[u,84.6,13.5],[u,53]]
 const a=head.concat(curved(face,points))
 return turns(a,[[-74917,552,14.5],[-74805,624,13],[-91242,-8909,18]])
}
function inbound(s,raw,from){
 const a=approach(raw,from,s.endOn)
 if(!a)return raw
 const {u,v}=s
 if(s.endOn)return a.concat(curved(face,[[53.16,25],[52.86,-27.64,11.3],[u+15.84,-36.51,11],[u,-36.51,10.3],[u,v]]))
 if(s.label==='B1')return a.concat(curved(face,[[36.65,30],[36.45,v,11.1],[u,v]]))
 return a.concat(curved(face,[[36.65,32],[36.45,14.48,12.2],[16.14,14.48,11],[u+8.28,v,10.3],[u,v]]))
}
function departures(raw,to,endOn){
 const west=to==='43419'||to==='40381'
 const tail=fromPoint(raw,...(west?[-77361,-1285]:[-75499,10]))
 if(!tail)return
 const u=endOn?48.9:west?-77.2:-73.94
 const p=[[u,69]]
 if(west){
  if(endOn)p.push([u,84.3,13],[4,85.4],[-48,86.54],[-75,88.4])
  else p.push([u,88.4,13])
  p.push([-97,90.7])
 }else{
  p.push([u,endOn?94.3:98.5,14])
  if(!endOn)p.push([-28,99.7],[18.4,100.7])
  p.push([75,99.9])
 }
 return turns(curved(face,p).concat(tail),[[-74743,516,16],[-74849,442,14],[-94224,-5670,18]])
}
function link(s,raw,links,no,dir,arrive,from,to){
 if(arrive)return inbound(s,raw,from.id)
 const tail=departures(raw,to.id,s.endOn)
 if(!tail)return raw
 const {u,v}=s
 if(s.endOn){
  const start=face.uv(s.back.at(-2)*.1,s.back.at(-1)*.1)
  const p=[start,[start[0]+14,-35.67,14]]
  if(start[0]<5)p.push([start[0]+31,-28.28,14])
  p.push([49.4,-28.28,13],[48.9,43])
  return reverseLink(from,s.back,curved(face,p).concat(tail))
 }
 const p=[[u,v]]
 if(s.label==='B5')p.push([-70.32,12.01,13])
 else p.push([u-11.2,10.73,13],[u-18.65,14.32,12],[-61.8,14.32,12])
 p.push([-75.46,17.34,12],[-75.46,43.4])
 return curved(face,p).concat(tail)
}
export const batok=finishPlan({
 id,revision:34,stands,reserve,face,link,paths,radius:211,halls:[8663],
 // The northern bus park occupies the ground floor of the car park.
 // Retain the enclosed eastern strip beside the separate A entrance.
 parkingRing(ring){
  for(let j=0;j<ring.length;j+=2){
   const [u,v]=face.uv(ring[j],ring[j+1])
   if(u>33||v<18)return false
  }
  return true
 },
 entry:{x:gate[0],z:gate[1],h:face.h-Math.PI/2,eye:1.82,walk:true,name:'武吉巴督地铁站方向西侧有盖步道'},
 boards:[
  ['directions','↑  B5   |   B1–B4  →','A1–A17   →   •   Blk 630  ←'],
  ['exit','NS2  Bukit Batok   ↑','MRT   •   West Mall'],
  ['north','←  B3–B5     |     B1–B2  →','Alighting  B1–B2'],
  ['south','←  A1–A10    |    A11–A17  →','Wheelchair boarding   A1–A2'],
  ['transfer','← B1–B5    |    A1–A17 →','B1–B2   •   Alighting'],
  ['ramp','A1–A17   •   SOUTH','Bus access only'],
  ['east','A3–4    173 / 173A','A5–7   947     |     A8–10   77'],
  ['west','A11–12     991 / 991A','A13–14  990    |    A15–16  852'],
  ['accessible','A1–A2','Wheelchair boarding / alighting'],
  ['standby','Standby','No boarding'],
  ['northDrive','B1–B5   •   NORTH','B1–B2   Alighting']
 ],
 title:'武吉巴督巴士转换站',english:'Bukit Batok Interchange',towards:'NS2   •   Blk 630   |   A1–A17   •   B1–B5',
 note:'北厅 B1、B2 只下客，B3–B5 上客。南厅端头位倒车出站。A1、A2 为无障碍专用，组内调度为估算。',
 source:'https://www.towertransit.sg/announcements/new-boarding-berth-arrangement-for-bukit-batok-interchange'
})
