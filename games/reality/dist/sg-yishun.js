// Northpoint City covers the interchange. OSM layer -1 here describes
// covered bus lanes at street level, not the basement pedestrian tunnel.
import {frame,gridWalk,hallStand,curved,turns,finishPlan} from './sg-stand-plan.js'
import {upTo,fromPoint} from './sg-hub-lanes.js'

// The one mapped basin (OSM 1293096773) inside Northpoint City
// belongs to the residents' Level 4 garden above the bus interchange.
export function yishunBasin(a,podium){
 if(a.length===26&&Math.abs(a[0]-1766.1)<.01&&Math.abs(a[1]+8488.4)<.01&&podium?.sg?.name==='Northpoint City'){
  return podium[1]*.1
 }
 return 0
}
const id='59009',f=frame(1795.07,-8553.39,.2674),{at,h}=f
const grid=p=>gridWalk(f,p)
const arc=p=>curved(f,p)
const entry=[75.3,82.5],north=[94.2,19.1],wing=[86.9,50.4]
const paths=[
 [entry,[80.5,78],wing,north,[90.8,8.7],[81.1,-2.4],[-78.4,-2.4]],
 [[82.5,50.4],wing,[108.9,56.2],[105.5,70.6]]
].map(grid)
// The marked boarding positions lie along the covered indoor footway
// 707603718. A bus's centre is on the other side of the boarding edge.
const stands=[
 ['B1','803 812 852',81.6,14.5,1.86,[[83.7,7.3],[81.1,-2.4]]],
 ['B2','39 85 85A 805',65.96,6.94,2.144,[[61.5,0]]],
 ['B3','859 171 812',46.16,6.94,2.105,[[43.3,0]]],
 ['B4','856 853 853M 855',27.74,6.94,2.144,[[23.2,0]]],
 ['B5','857 857A 857B 854 854e 851 851e',4.56,6.94,2.144,[[0,0]]],
 ['B6','103 811 811A 806',-19.24,6.94,2.144,[[-23.8,0]]],
 ['B7','800 860 807 807A 807B',-42.96,6.94,2.144,[[-47.5,0]]],
 ['B8','801 804',-72.95,7.47,2.29,[[-78.4,0]]]
].map(([label,no,u,v,turn,p],i)=>hallStand(id,f,label,no,u,v,turn,i?[...p,[p[0][0],-2.4]]:p,
 {doorDepth:i===2?3.21:i===7?3.42:3.23,zone:[0x186788,0x106e65,0x764995,0xb7551f][i>>1]}))
// The public information identifies a group of four alighting bays.
// Assign them deterministically by approach, not by the next departure.
for(const [i,no] of [
 '39 85 103 805 811 851 852 854 855 857 851e',
 '171 856 860T 853 853M','804 812 859T','800 801 803 806 807'
].entries()){
 const v=23.92+i*17.92,u=90.82-v*.243
 const w=Math.min(78,v+.9)
 stands.push(hallStand(id,f,'A'+(i+1),no,u,v,i===0?.81:.79,[[w>50.4?86.9-(w-50.4)*6.4/27.6:94.2-(w-19.1)*7.3/31.3,w]],
  {doorDepth:i===3?3.27:3.46,curb:2.14,zone:0x9a4b23}))
}
function select(no,dir,index,arrival){
 const stop=index-(arrival?0:1)
 if(no==='812'&&stop<=13)return stands[stop?2:0]
 if(no==='859')return stands[2]
 if(no==='860')return stands[6]
}
// Stop pairs on the street use the same two turns as buses continuing
// directly to the interchange. Retain the original street stops.
const centralIn=[17192,-88827,15.2],avenueIn=[17203,-88995,14]
function southbound(raw){
 // Give the arc a tangent on the left through lane of 20397. The
 // original first point is inside the turn, the next one is 87 m away.
 const i=raw.findIndex((x,j)=>!(j%2)&&x===17211&&raw[j+1]===-88676&&raw[j-2]===17192)
 return i<0?raw:raw.slice(0,i+2).concat([17207,-88589],raw.slice(i+2))
}
export function yishunApproach(raw,from,to){
 // Hold the left through lane where 120980 (three lanes) widens
 // into 28094. Its new leftmost lane is for left turns only.
 if(from==='59099'&&(to==='59072'||to==='59073')){
  const i=raw.findIndex((x,j)=>!(j%2)&&x===17215&&raw[j+1]===-89970)
  if(i>=0&&raw[i+6]===17235&&raw[i+7]===-88979){
   return raw.slice(0,i).concat([17198,-89972,17212,-89119,17212,-89062,17214,-88979],raw.slice(i+8))
  }
 }
 if(from==='59161'&&to==='59072')return turns(southbound(raw),[centralIn])
 if(from==='59149'&&to==='59073')return turns(raw,[avenueIn])
 return raw
}
function arrival(s,raw,from){
 // Southbound buses turn left at the northern entrance. Buses arriving
 // from Blk 767 use the bus-only median opening via the southern gate.
 if(from==='58991'){
  const a=upTo(raw,16759,-83547)
  if(!a)return raw
  return turns(a.concat(arc([[-188,68.4],[-145.62,74.2],[-91.38,86.1,13.2],[-82.7,47.3,12.4],
   [-78.45,25.54,12.4],[56.8,50.3,13],[s.u-10.94,s.v+16.22,11.38],[s.u-1.22,s.v+4.82,10.65],[s.u,s.v]])),[[16739,-82735,14]])
 }
 const a=upTo(raw,17130,-86917)
 if(!a)return raw
 const p=[]
 if(s.label==='A4')p.push([61.1,104.06,13.2],[s.u,s.v])
 else if(s.arrival){
  p.push([62.17,104.25,13.2],[s.u-(s.label==='A3'?11.2:10.86),s.v+16.53,11.56],[s.u-1.22,s.v+4.82,10.65],[s.u,s.v])
 }else if(s.label==='B3'){
  p.push([62.17,104.25,13],[70,41,14.2],[s.u+14.6,17.27,12.6],[s.u+8.23,s.v+1.12,11.44],[s.u,s.v])
 }else{
  p.push([62.17,104.25,13],[76.6,15.57,13.2],[s.u+18.3,15.57,11.6],[s.u+8.8,s.v-.63,11.4],[s.u,s.v])
 }
 const b=arc(p)
 return turns(southbound(a).concat(b),[[18814,-88770,15.5],centralIn,avenueIn,[17171,-87805,14],[b[0],b[1],13.2]])
}
// 853 and 853M run clockwise around Yishun Central. The short
// connector at Blk 932 is not a turning circle for a 12 m coach.
// The through lane on Central gives way to the right-turn lane into
// Central 1. Distances in the mapped corridor include both curves.
const central=[
 16846,-85383,16853,-85609,16864,-86004,16875,-86414,16886,-86701,16908,-87109,16929,-87587,
 16947,-88097,16973,-88683,16993,-88999,17179,-89003,17296,-88989,17849,-88963,18148,-88927,
 18319,-88897,18700,-88865,18951,-88855,18948,-88774,18945,-88676,18947,-88479,18935,-88145,
 18923,-87878,18914,-87620,18907,-87447,18914,-87363,18917,-87326,18942,-87242,18964,-87192,
 18998,-87133,19041,-87075,19095,-87026,19152,-86983,19246,-86919,19319,-86870,19426,-86818,
 19854,-86580,20043,-86486,20248,-86377,20317,-86339,20364,-86301,20410,-86258,20450,-86202,
 20482,-86127,20493,-86080,20504,-86030,20506,-85983,20503,-85916,20479,-85821,20420,-85703,
 20298,-85460,20141,-85145,19998,-84861
]
function departure(s,raw,to){
 const {u,v}=s
 const p=[[u,v]]
 if(s.label==='B1')p.push([72,12.75,11],[61,15.7,11])
 else if(s.label!=='B8')p.push([u-9.7,v+(s.label==='B3'?1.86:2.48),11],[u-18.2,15.7,11])
 if(s.label==='B8')p.push([-84.64,13.26,10.88])
 else p.push([-65.5,15.7],[-84.24,15.7,12])
 p.push([-84.76,41.8,13.2],[-88.29,57.8])
 let tail
 if(to==='59069'){
  p.push([-91.14,72.05,12.4],[-115.2,66.9])
  tail=fromPoint(raw,16994,-84435)
 }else{
  p.push([-96.4,91,13.2],[-69.52,97.26])
  if(to==='59669'){
   const end=fromPoint(raw,19862,-84588)
   if(end)tail=central.concat(end)
  }else tail=fromPoint(raw,16846,-85383)
 }
 if(!tail)return raw
 return turns(arc(p).concat(tail),[
  [16993,-88999,14.2],[18951,-88855,14.2],[16991,-88851,14.4],[16967,-88860,15],[17002,-89004,14.4],[17203,-88995,14],[18499,-82667,15]
 ])
}
const [x,z]=at(...entry)
export const yishun=finishPlan({
 id,revision:34,face:f,stands,paths,select,through:true,halls:[88350],radius:249,
 streetStops:['59072','59073'],
 boards:[
  ['entry','Boarding   ↑','B1–B8   •   前往上客区'],
  ['alight','Alighting only','A4 – A1   |   只限下客'],
  ['mall','Northpoint City   ↑','South Wing   •   纳福城南翼'],
  ['b12','B1  •  B2','812 East   |   39  85  805'],
  ['b34','B3  •  B4','812 West   |   859  171  853'],
  ['b56','B5  •  B6','851  854  857   |   103  811  806'],
  ['b78','B7  •  B8','800  860  807   |   801  804'],
  ['north','North   •   IN','Alighting   |   下客区'],
  ['south','South   •   OUT','Yishun Avenue 2   |   义顺 2 道']
 ],
 lights:[
  [1707.6,-8641.1,1717.12,-8652.3,-3.1],
  [1698.8,-8486,1710.26,-8478.71,-1.52]
 ],
 // A single mapped light beside the outside of each entrance curve.
 // The other carriageway either lies too far away or is crossed later.
 gates:[[1707.6,-8641.1],[1685.1,-8487.1]],stopBack:8.8,
 link:(s,raw,links,no,dir,arrive,from,to)=>arrive?arrival(s,raw,from.id):departure(s,raw,to.id),
 // Retain the mall beyond the public concourse. The old wall polygons
 // also filled the boarding hall and the inside lane in the bus park.
 rooms:([[ring]])=>[[
  [...ring.slice(0,4),...grid([[96,87],[97,74],[110,76],[114,53],[90,47],[99,15],
    [81,-7],[-89,-7],[-98,47]]).flat(),...ring.slice(32)]
 ]],
 direction:(no,index)=>no==='812'?index?'西环 · ':'东环 · ':'',
 entry:{x,z,h:h+1.13,eye:1.82,walk:true,name:'纳福城南翼一层入口'},
 title:'义顺巴士转换站',english:'Yishun Interchange',towards:'NS13   |   Northpoint City   •   South Wing',
 note:'59009 位于纳福城南翼一层，A1–A4 只下客。812 东环 B1、西环 B3，859 在 B3、860 在 B7 续行。59072 与 59073 在商场外的义顺 2 道。车道及下客分组为估算。',
 source:'https://landtransportguru.net/yishun-bus-interchange/'
})
