// Toa Payoh. © OpenStreetMap contributors, ODbL. The western finger
// platforms are fitted to the curve of the mall (one OSM group node).
// The eastern sawtooth stands and the linear drop-off have separate pins.
import {frame,stand,curved,dm,finishPlan,reverseLink,turns} from './sg-stand-plan.js'
import {concourse,upTo,fromPoint} from './sg-hub-lanes.js'
const {PI,sin,cos}=Math,id='52009',face=frame(3049,1954,PI/2)
const circle=(a,r)=>[3049-r*sin(a),1954+r*cos(a)]
const western=['143','139 139A','145','','8','90 90A','155','','','88','141','26','28','31']
const stands=[],unused=[],rim=[]
for(const [i,services] of western.entries()){
 const h=-.112+i*.13
 // Colour groups follow Find Your Way at Toa Payoh. Individual services
 // reflect the later temporary works, not the June 2025 orientation map.
 const zone=i<4?0x724593:i<10?0xae5019:0xba416e
 const s=stand(id,'A'+(i+1),services,...circle(h,60.5),h,
  {zone,endOn:true,arrival:false,shared:true,backRight:true,depth:2.86})
 const node=circle(h+.054,51.2)
 rim.push(node)
 s.access=[[s.wait.x,s.wait.z],node]
 if(!services){unused.push(s);continue}
 s.back=curved(s,[[0,0],[-17.5,0,11.8],[-17.5,-13]])
 stands.push(s)
}
const entry=[3062.06,1953.59],east=[[3063.7,1998.5],[3059.3,1976.7],entry,[3085,1960],[3100.6,1958.8],[3126,1968],[3139.3,1995]]
for(const [label,no,x,z,h,node]of [
 ['B1','231 238 142 142A',3078.5,1971.54,1.81,3],
 ['B2','230M 232 235',3094.8,1968.2,1.951,4],
 ['B3','73 163',3116,1979,2.12,5],
 ['B4','157 159',3129.3,1994.2,3.52,6],
 ['L','73T 142 157 159 163 230M 231 232 235 238',3073.1,1998.7,-.17,0]
]){
 const zone=label==='L'?0xb24725:node<5?0x1266a0:0x147756
 const s=stand(id,label,no,x,z,h,{zone,covered:true,arrival:label==='L'})
 const q=s.arrival?s.exit:s.wait
 s.access=[[q.x,q.z],east[node]]
 stands.push(s)
}
const paths=[rim,east,[rim[0],[3054.1,1981.7],[3054,1970],entry]]
// Only the station level is open. The mall core, north and east blocks,
// the facade above the interchange and the upper floors remain solid.
const ring=Array.from({length:17},(_,i)=>circle(-.16+i*.13,64))
const openings=[[14408,[...concourse(ring,31.5),...concourse(east,12),...concourse(paths[2],9),
 [3063,1965,3125,1965,15,6.16],[3030,1992,3065,1995,13,6.16]]],[14415,[[3119,1955,3138,2008,23,6.16]]]]
const approachEast=[29936,20411,30399,20478]
const bend=(p,x,z,r=15)=>turns(p,[[x,z,r]])
function approach(raw,from){
 if(from.id==='52501')return upTo(raw,30949,20727)
 if(from.id==='52139')return upTo(raw,28262,20096)?.concat(
  28344,20135,28424,20162,28749,20216,29067,20255,29148,20271,29291,20293,29389,20314,...approachEast)
 if(from.id==='52189')return upTo(raw,30399,20478)
 const head=upTo(raw,29076,20419)
 if(head)return bend(head.concat(29114,20265,29291,20293,29389,20314,...approachEast),29114,20265,19)
}
function arrival(s,raw,from){
 const a=approach(raw,from),west=from.id==='52501'
 if(!a)return raw
 if(s.arrival||s.label==='B3'){
  const gate=west?[30823,20702]:[30815,20539]
  if(s.arrival)return bend(a.concat(gate,[30760,20206,30731,19987]),...gate,15)
  // 73 calls once, continues via B3 and never occupies B1 or B2.
  return turns(a.concat(gate,30850,20272,30797,19792,30994,19757,31076,19742,...dm([[s.x,s.z]])),[[...gate,15],[30797,19792,13],[31076,19742,12]])
 }
 const h=s.h
 if(h<.2){
  const x=h<0?3059:h<.1?3049:3034.6
  return bend(a.concat(x*10,20504,...dm([s.at(-10,0),[s.x,s.z]])),x*10,20504,16)
 }
 const gate=[30707,20689],arc=[]
 if(west)arc.push([3061,2032])
 else{
  // The eastbound lane turns back into the one-way apron. Joining
  // two rounded right angles would overlap the two tangent cuts.
  for(let i=0;i<=18;i++){
   const angle=.145-PI*i/18
   arc.push([3053.8-10.6*sin(angle),2040.9+10.6*cos(angle)])
  }
 }
 const p=west?a.concat(gate):a
 for(let theta=.04;theta<h-.04;theta+=.115)arc.push(circle(theta,78))
 arc.push(circle(h,78),[s.x,s.z])
 const c=dm([circle(h,78)])
 return turns(p.concat(dm(arc)),[[...gate,15],[30610,20320,13],[...c,12.5]])
}
function link(s,raw,links,no,dir,inbound,from,to){
 if(inbound)return arrival(s,raw,from)
 const dest=to.id
 if(s.endOn){
  const arc=[s.at(-17.5,-13),circle(s.h,78)]
  for(let a=s.h+.132;a<1.714;a+=.1)arc.push(circle(a,78))
  // Round the continuous left at the driveway into Lorong 2.
  for(let i=-2;i<=19;i++){
   const theta=i*PI/19
   arc.push([2966.9+11.45*cos(theta),1931.7-11.45*sin(theta)])
  }
  const out=dm(arc).concat(29544,19524)
  if(dest==='52509')return reverseLink(from,s.back,out.concat(29483,19755,links['52009-52509']))
  out.push(29506,19762,29353,20245)
  if(dest==='52131'){
   const tail=fromPoint(links['52009-52131'],29246,20490)
   if(!tail)return raw
   return reverseLink(from,s.back,bend(out.concat(29286,20482,tail),29286,20482,15))
  }
  // Stay on the through lane before the left-hand slip road diverges.
  const middle=fromPoint(links['52009-52079'],28923,21683)
  const bridge=middle&&upTo(middle,29654,22642)
  const tail=fromPoint(links['52009-52079'],28780,22654)
  if(!bridge||!tail)return raw
  return reverseLink(from,s.back,out.concat(29287,20309,29251,20449,29226,20549,29120,20862,
   29098,20931,29025,21151,28968,21421,28934,21546,bridge,29489,22637,29303,22635,29000,22627,tail))
 }
 const p=[[s.x,s.z]]
 if(s.label==='B1')p.push([3085,1973.1],[3098.6,1978.8],[3110.2,1984.5],[3115.1,1999])
 if(s.label==='B2')p.push([3106.2,1972.8],[3108.2,1998.8])
 if(s.label==='B3')p.push([3126.6,1985.5],[3121.8,2000.7])
 if(s.label==='B4')p.push([3124.8,2005.6])
 p.push([3106,2015],[3080.4,2027.6])
 const west=dest==='52131',gate=west?[30875,20712]:[30854,20539]
 const base=links[id+'-'+dest],tail=west?fromPoint(base,30706,20689):fromPoint(base,30974,20549)
 if(!tail)return raw
 return turns(dm(p).concat(gate,tail),[[31062,19728,10.9],[31102,19845,13],[31266,19855,11.7],
  [31218,20007,13],[31151,19990,13],[31082,19988,13],[31248,20056,13],[31060,20150,15],[30804,20276,16],[...gate,14]])
}
export const toa=finishPlan({
 id,revision:34,stands,unused,through:true,face,paths,link,radius:180,halls:[],openings,
 select(no,dir,i,inbound){
  if(inbound&&no==='73')return stands.find(s=>s.label==='B3')
 },
 entry:{x:entry[0],z:entry[1],h:2.68,eye:1.82,walk:true,name:'大巴窑地铁站 A 出口'},
 boards:[
  ['direction','←  B1–B4      A1–A14  →','↑   Alighting   •   HDB Hub'],
  ['exit','↑  NS19   Toa Payoh','MRT   •   Exit A'],
  ['work','Upgrading works','88  →  A10    •    155  →  A7'],
  ['park','A4   •   No boarding','Use allocated berth']
 ],
 title:'大巴窑巴士转换站',english:'Toa Payoh Interchange',towards:'NS19   •   A1–A14   |   B1–B4',
 note:'西侧 A 区须倒车出位，东侧 B 区前进出站，L 为直列下客位。A4 不上客，A8 与 A9 施工。西侧分位及倒车弧度为估算。',
 source:'https://landtransportguru.net/toa-payoh-bus-interchange/'
})
