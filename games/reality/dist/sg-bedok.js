// Bedok Integrated Transport Hub, 12 Bedok North Drive.
// © OpenStreetMap contributors (ODbL). 464288995 is the east entry,
// 464288994 the west exit. Neither is the mall's south access road.
import {frame,hallStand,gridWalk,curved,turns,finishPlan} from './sg-stand-plan.js'
import {upTo,fromPoint} from './sg-hub-lanes.js'
const id='84009',face=frame(12150,2770,1.3295)
const entry=[12204.91,2856.41],exitB=face.uv(...entry)
const paths=[
 [[88,25],[88,-55],[82,-75],[32,-77],[-63,-75],[-83,-68],[-83,24]],
 [exitB,[32,-77]]
].map(p=>gridWalk(face,p))
// Alighting is pooled. The game assigns an available lane by approach,
// with A4 kept clear during the present works. No fixed dispatch schedule
// or measured position for an individual alighting door is implied.
const stands=[
 ['A1','17 87 225W 60T',77,16,1,[[88,16]]],
 ['A2','14 155 168 222 228 225G 26 229',77,-3.5,1,[[88,-3.5]]],
 ['A3','7 30 32 33 40 401 854 30e 854e',77,-23,1,[[88,-23]]],
 ['A5','9 35 35M 16 16M 38 196 197',77,-53.5,1,[[88,-53.5]]],
 ['B1','60 69 225G',51,-63.2,2.19,[[45,-76.48]]],
 ['B2','225W 401 35 35A 35M',31.4,-63.2,2.19,[[25.6,-76.87]]],
 ['B3','196 196A 168',11.8,-63.2,2.19,[[6,-76.45]]],
 ['B4','30e 30 222 222A',-7.8,-63.2,2.19,[[-13.6,-76.04]]],
 ['B5','197 228',-27.4,-63.2,2.19,[[-33.2,-75.63]]],
 ['B6','14 14A 38 87',-47,-63.2,2.19,[[-52.8,-75.21]]],
 ['B7','32 155 17A 17',-72.4,-45,-.81,[[-83,-39.2]]],
 ['B8','7 7A 16 16M 229 26',-72.4,-25.5,-.81,[[-83,-19.7]]],
 ['B10','9 9A 40 854 33 33B',-72.4,13.5,-.81,[[-83,19.3]]]
].map(([label,services,u,v,turn,path])=>hallStand(id,face,label,services,u,v,turn,path,
 {zone:label.startsWith('A')?0xa4482c:0x126963}))
// Rounded right-angle entries and left-hand traffic at the two divided
// crossings of Bedok North Avenue 1. The west approach goes past the
// vehicle exit before turning across the median into the entrance.
const drive=[119476,27242,119684,27232,120258,27276,120652,27306,120748,27302,
 121147,27222,121269,27210,121389,27177,121541,27121,121649,27072,121747,27026,121941,26939]
function inbound(raw,from){
 if(from==='84651'){
  const head=upTo(raw,122133,25839)
  if(!head)return
  return turns(head.concat(122047,25818,122094,25884,122268,26274,122365,26484,
   122384,26542,122387,26616,122361,26720,122289,26828,122146,26909,121961,26999,122031,27113),
   [[122047,25818,14],[121961,26999,13]])
 }
 const north=['84309','84541','72019'].includes(from)
 const a=north?upTo(raw,119188,26730):from==='84131'?upTo(raw,119331,29421):
  from==='84039'?upTo(raw,119525,29449):upTo(raw,118684,29233)
 if(!a)return
 if(from==='72019'){
  // 854e leaves PIE on the two-lane slip road. Keep clear of the
  // left shoulder sign at the diverge before climbing onto the ramp.
  const before=upTo(a,109611,19805),after=fromPoint(a,110556,19349)
  if(before&&after)a.splice(0,a.length,...before,110448,19457,110495,19443,110530,19405,...after)
 }
 if(from==='84039')a.push(119331,29421)
 if(from==='84021')a.push(118918,29212,119000,29204,119076,29156,119145,29102,119196,29055,119248,28984)
 if(from==='84131'||from==='84039')a.push(119320,29142)
 if(!north)a.push(119296,28906,119190,28109,119151,27426)
 a.push(north?119223:119135,27239,...drive,121961,26999,122031,27113)
 return turns(a,[[118588,22448,18],[119057,25791,14],[119331,29421,19],[119320,29142,20],[119223,27239,16],[119135,27239,18],[121941,26939,15]])
}
function leave(raw,to){
 if(to==='84659'){
  const tail=fromPoint(raw,122090,25748)
  if(!tail)return
  return turns([120764,27377,120748,27302,120941,27266,121147,27224,121269,27195,121389,27162,
   121541,27106,121747,27011,121917,26929,122119,26832,122218,26749,122265,26684,122290,26588,
   122268,26476,122195,26307,122006,25884,121976,25816,...tail],[[121976,25816,13]])
 }
 const north=to==='84301'||to==='84549'
 const a=[120764,27377,120612,27385,120470,27369,119823,27313,119688,27307]
 let tail
 if(north){
  a.push(119534,27312,119304,27329,119091,27345)
  tail=fromPoint(raw,118969,26753)
 }else{
  // The left-turn lane peels away from the two northbound lanes.
  a.push(119534,27342,119341,27371,119294,27437,119292,27582,119360,28094)
  if(to==='84031'){
   a.push(119458,28704,119500,29121)
   tail=fromPoint(raw,120307,28993)||fromPoint(raw,120993,28867)
  }else if(to==='84139'){
   a.push(119420,28704,119470,29054,119499,29392,119529,29499)
   tail=fromPoint(raw,119581,29725)
  }else{
   a.push(119366,28704,119412,29054,119468,29447)
   tail=fromPoint(raw,119278,29459)
  }
 }
 if(!tail)return
 return turns(a.concat(tail),[[120764,27377,14],[119091,27345,17],[119341,27371,14],
  [119294,27437,15],[119500,29121,14],[119468,29447,19]])
}
function link(s,raw,links,no,dir,arrive,from,to){
 const {u,v}=s
 if(arrive){
  const head=inbound(raw,from.id)
  if(!head)return raw
  if(s.label==='B1')return head.concat(curved(face,[[69,22],[69,-68.75,13],[u,v]]))
  const lane=s.label==='A1'?[[69,32,11],[u,21,11]]:[[69,v+20,11],[u,v+5,11]]
  return head.concat(curved(face,[...lane,[u,v]]))
 }
 const tail=leave(raw,to.id)
 if(!tail)return raw
 const p=[[u,v]]
 if(v< -60){
  if(u>-40)p.push([u-11,v+3.4,13],[u-19,-54.5,12],[-62.8,-54.5,13])
  else p.push([-62.8,-58.34,13])
  p.push([-63.6,20])
 }else{
  p.push([u+3.4,v+11,13],[-63.7,v+20,12])
 }
 p.push([-63.2,34.5])
 return turns(curved(face,p).concat(tail),[[120764,27377,14],[120748,27302,16]])
}
export const bedok=finishPlan({
 id,revision:34,stands,through:true,face,paths,link,radius:250,halls:[86884],
 // Bedok North Drive. The median head faces the exiting bus and uses
 // the signal node at the first stop line, not the next carriageway.
 lights:[[12076.4,2737.7,12065.9,2733.25,face.h-Math.PI/2]],
 select(no,dir,i,inbound){
  if(inbound&&(no==='60'||no==='69'))return stands.find(s=>s.label==='B1')
 },
 // The general passage generator treats gaps between the parking
 // aisles as solid buildings. These four strips occupy the bus park.
 parkingRing(a){
  for(let j=0;j<a.length;j+=2){
   const [u,v]=face.uv(a[j],a[j+1])
   if(u< -59||u>65||v< -51||v>44)return false
  }
  return true
 },
 boards:[
  ['hall','←  B2–B10        B1  →','Alighting  A1–A5   →'],
  ['exit','EW5    Bedok    ↑','Exit B   •   New Upper Changi Rd'],
  ['closed','B9    Upgrading works','7 / 16 / 26 / 229    →    B8'],
  ['works','A4   •   No alighting','Upgrading works'],
  ['way','←   B7–B10     |     B1–B6   →','EW5   •   Bedok Mall']
 ],
 entry:{x:entry[0],z:entry[1],h:face.h-Math.PI/2-.0335,eye:1.82,walk:true,name:'勿洛地铁站 B 出口'},
 title:'勿洛巴士转换站',english:'Bedok Interchange',towards:'EW5   •   Bedok Mall   |   B1–B10',
 note:'勿洛北通道东入西出。A4、B9 施工，A 区仅下客。854e 终到，854 在 B10 上客。站内分位及下客位调度为估算。',
 source:'https://landtransportguru.net/bedok-bus-interchange/'
})
