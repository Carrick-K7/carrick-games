// Public station sequences and longitudinal reference points are distinct
// from the simulated directional kerbs fitted to the local street geometry.
import {createCanvas} from '@napi-rs/canvas'
import {getSeg} from './dist/geometry.js'
import {laneCenter} from './dist/streets.js'
import {writeFileSync} from 'node:fs'
global.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {roads}=await import('./dist/geodata.js'),{segments,along,project}=await import('./dist/city.js')
const {cos:C,sin:S,hypot:H,PI:P,abs:A,atan2:ang}=Math
const b='坂雪岗大道',e='环城东路',a='环城路',u='布龙路',k='冲之大道',l='龙颈坳路',g='雪岗北路',j='吉华路',t='稼先路',y='永香路',f='五和大道',n='居里夫人大道'
// Approximate longitudinal references only. Match each direction independently
// on the named road. R2 is a different platform on Bell Road, not R.
const anchors=new Set('X F D B R W G P T N S3 F7 J5'.split(' '))
const chart={
 X:['珠江旭景佳园',b,80,384],F:['富豪花园',b,44,153],Y:['扬马市场',b,-68,-255],J:['金洲嘉丽园',b,-140,-545],D:['坂田东村',b,-281,-883],H:['黄金山公园',b,-387,-1223],B:['贝尔路地铁站',b,-441,-1715],R:['中海日辉台',b,-451,-1424],W:['万科城',b,-462,-1967],L:['龙外云和学校',b,-405,-2309],A:['华为地铁站',b,-385,-2451],Q:['象角塘西',b,-130,-2968],G:['岗头地铁站',b,91,-3251],P:['坂田交警中队',g,94,-3400,-60],T:['天安云谷',n,-229,-3711,32],V:['岗头发展大厦',g,-618,-3481,-61],
 Z:['坂田旭景佳园总站',y,-83,829,90],O:['五园小学',y,81,816,90],U:['大族云峰东',b,126,699],I:['万科第五园三期','雅园路',-59,1214,90],K:['大光勘村',y,-417,828,115],
 B1:['坂田地铁站',u,282,-3,90],M:['美家福百货',u,642,31,96],N:['华为荔枝苑东区',e,917,-750],S:['雪岗南吉华路口',e,1125,-1334,19],S1:['上雪市场',a,1241,-1815],S2:['新雪社区',a,1066,-2244,-30],S3:['雪象新村',a,490,-2841,-55],S4:['城市山海云汇',a,365,-3053,-32],
 J1:['金色半山',l,1661,-242,-15],J2:['深圳实验坂田校区',l,1457,-525,-43],J3:['深圳科学高中西',e,1002,-1011,14],J4:['宏扬学校',u,1436,179,92],J5:['杨美地铁站',u,1077,119,93],
 R2:['中海日辉台','贝尔路',-575,-1566,-90],C1:['华为单身公寓北',t,-548,-2571,-76],C2:['华为基地',k,-945,-2733],C3:['冲之社康中心',k,-955,-2830],C4:['岗头市场南',k,-987,-3157],C5:['岗头市场',k,-983,-3547],C6:['新天下集团',k,-869,-1728],C7:['华为生产中心',k,-912,-2172],
 F1:['吉华坂雪岗路口',j,-442,-956,-90],F2:['坂田北地铁站',j,-788,-788,-64],F3:['五和大道吉华路口',f,-1054,-803],F4:['坂兴路口',f,-1092,-1247],F5:['华为软件中心',f,-1156,-1726],F6:['华电',f,-1244,-2222],F7:['五和地铁站',f,-1028,-74],F8:['五和路口',f,-1034,-294],F9:['坂田医院',u,-505,58,-90],F0:['五和地铁站北',u,-884,-4,-90],
 A1:['华为地铁站①',b,-385,-2451],A2:['华为地铁站①',t,-473,-2550,106],
 F10:['四季花城①',f,-1023,314,180],O2:['五园小学',b,155,934],O3:['五园小学北',b,164,1105],
 // Via points are used only to choose a street, never shown as boarding stops.
 _:['',b,0,-77],_r:['',b,144,973],_m:['',y,-238,846,90],_c:['',k,-927,-3063],_z:['',g,-724,-3540,131],_i:['',b,24,85,0],_a:['',u,1184,118,94],
}
const lines=[
 ['M198','直达','X F Y J D H R W Q P T','T P G Q W R H D J Y F X'],
 ['M288','园区周边','Z O U X F Y J D H B L Q G','G Q L B H D J Y F X U _r I K Z'],
 ['高峰221','园区周边','X F J D R W L Q P V','V P G Q L W R D J F X'],
 ['M584','园区周边','X F B1 M N S1 S2 S3 P V','V P S3 S2 S1 S N M B1 F X'],
 ['M572','园区周边','X F B1 M J1 J2 J3 S S1 S2 S3 P V','V P S4 S3 S2 S1 S J3 J2 J1 J4 J5 F X'],
 ['M309','园区周边','X Y D B W A1 Q S4 S3 S2 S1','S1 S2 S3 G Q A W B D Y X'],
 ['M568','园区周边','X F Y J D F1 F2 F3 F4 F5 F6 A2 Q','G Q C1 F6 F5 F4 F3 F2 F1 D J Y F X'],
 ['M547','换乘线路','Y J D H C6 C7 C2 C3 C4 C5 T','T V C4 C3 C2 C7 C6 R2 D J Y'],
 ['E27','换乘线路','B1 J B C1 C2 C4 T','T V C4 C2 C1 W J B1'],
 ['982','换乘线路','B1 F9 F7 F8 F3 F4 C6 C7 C2 C3 C4 C5 T','T V C5 C4 C3 C2 C7 C6 F4 F3 F8 F7 F0 F9 B1'],
 ['M453','旭景佳园接驳','Z O U X F Y J F2','F2 F1 J F X U _r I K Z'],
 ['M505','旭景佳园接驳','Z O U X F Y J F1 F2','F2 F1 J Y F X U _r I K Z'],
 ['M300','旭景佳园接驳','O3 O2 X F B1 J4','J4 F X I'],
 ['M156','旭景佳园接驳','O3 O2 U X F9 F10','F10 F0 F9 F X U O3'],
 ['高快32','旭景佳园接驳','O2 X F J5','J5 F X O2'],
 ['M385','旭景佳园接驳','F9 B1 J5 J4','J4 J5 F X']
]
const nodes=new Map(),all=[],cuts=new Map()
const make=([x,z])=>{
 let id=x.toFixed(3)+','+z.toFixed(3);if(!nodes.has(id))nodes.set(id,{x,z,out:[],id})
 return nodes.get(id)
}
for(const w of roads)if(w.id!==733419319&&!w.deck&&!w.restricted&&w.k!=='motorway'&&w.k!=='trunk'&&w.k!=='service')for(let q of w.seg)all.push(q)
// Move a berth along its own carriageway only where the full raised pad
// intersects a side road, a slip, a building or a neighbouring shelter.
// Signed metres in way order, not a latitude/longitude correction.
const clearanceShift={
 'Q/46828106':-8, 'M/776892285':-32, 'S2/727096104':33,
 'F6/765930323':12, 'F4/1244588075':-5, 'F1/727096128':-27,
 'F7/776892281':9, 'F7/1193504507':19, 'F8/177399864':-36
}
function stop(tag,rev,no){
 let dir=rev
 let [name,street,x,z,bearing=0]=chart[tag]
 if(['K','Z','_z'].includes(tag))dir=0
 if(tag==='B1'&&no==='E27'||tag==='B1'&&no==='982')dir=1-dir
 if(tag==='C1'&&no==='M568'||['S1','S2','S3','S4'].includes(tag)&&no==='M309')dir=1-dir
 if(tag==='V'&&['M547','E27','982'].includes(no))dir=1-dir
 if(tag==='Z'&&rev)x-=24
 if(tag==='F9'&&no==='M385')dir=1-dir
 const a=bearing*P/180+(dir?P:0)
 let score=1e7,at,q0,sign
 for(let q of all){
  if(tag==='S1' ? q.way.id!==(dir?1068798216:1068798212)
    :tag==='S'?q.way.id!==(dir?488164647:733419328)
    :q.way.n!==street)continue
  let s=C(q.a-a)<0?-1:1;if(s<0&&q.way.o||A(C(q.a-a))<.49)continue
  const d=project(q,x,z),dist=H(q.x+q.u*d-x,q.z+q.v*d-z)+15*(1-A(C(q.a-a)))
  if(dist<score){score=dist;at=d;q0=q;sign=s}
 }
 if(!q0||score>87)throw Error('No plausible road at '+tag+' '+score)
 const delta=clearanceShift[tag+'/'+q0.way.id]||0
 if(delta){
  const d=q0.at+at+delta,ss=q0.way.seg
  if(d<0||d>ss.lengthM)throw Error('Off-way berth '+tag)
  q0=getSeg(ss,d)
  at=d-q0.at
 }
 const q=q0,m=make([q.x+q.u*at,q.z+q.v*at])
 if(!cuts.has(q))cuts.set(q,[])
 cuts.get(q).push([at,m])
 return {tag,name,m,h:q.a+(sign<0?P:0),w:q.way.w,way:q.way.id,reference:+anchors.has(tag)}
}
const plans=lines.flatMap(([no,kind,...dirs])=>dirs.map((seq,rev)=>{
 return {no,kind,rev,points:seq.split(' ').map(tag=>stop(tag,rev,no))}
}))
for(const q of all){
 const li=[[0,make([q.x,q.z])],...(cuts.get(q)||[]),[q.l,make([q.x1,q.z1])]].sort((a,b)=>a[0]-b[0])
 for(let i=1;i<li.length;i++){
  const a=li[i-1][1],b=li[i][1],w=q.way;if(a===b)continue
  const cost=(li[i][0]-li[i-1][0])*(w.n?1:w.k.includes('link')?1.1:1.36)
  a.out.push({a,b,w,h:q.a,cost});if(!w.o)b.out.push({a:b,b:a,w,h:q.a+P,cost})
 }
}
function route(p,r){
 const start=p.m,end=r.m
 const queue=[{b:start,cost:0,h:p.h}],best=new Map()
 while(queue.length){
  queue.sort((a,b)=>b.sort-a.sort)
  const step=queue.pop(),a=step.b
  if(a===end){let path=[];for(let e=step;e.prev;e=e.prev)path.push(e);return path.reverse()}
  if(best.get(a)<step.cost)continue
  for(const ed of a.out){
   if((!step.prev&&C(step.h-ed.h)<.01)||(ed.b===end&&C(ed.h-r.h)<.01))continue
   const cost=step.cost+ed.cost+(1-C(ed.h-step.h))**2*12
   if(cost>=(best.get(ed.b)??1e9))continue
   best.set(ed.b,cost);queue.push({...ed,prev:step,cost,sort:cost+H(ed.b.x-end.x,ed.b.z-end.z)})
  }
 }
 throw Error(p.tag+' -> '+r.tag+' no connection')
}
let result=[]
for(const plan of plans){
 const {no,kind,rev,points}=plan
 let ar=[],stops=[],track=[],bad=false
 for(let i=0;i<points.length;i++){
  const p=points[i],r=points[i+1];if(p.name)stops.push([p.name,ar.length,p.h,p.w,p.tag,p.way,p.reference])
  if(!r){ar.push([p.m.x,p.m.z,p.w,p.way]);break}
  let path=[]
  try{path=route(p,r)}catch(err){console.log(no,rev,err.message,p.m.id,r.m.id);bad=true;continue}
  let length=0,names=[]
  for(const {a,b,w} of path){
   ar.push([a.x,a.z,w.w,w.id,laneCenter(w,w.l-1)]);length+=H(b.x-a.x,b.z-a.z)
   if(w.n&&names.at(-1)!==w.n)names.push(w.n)
  }
  if(length>H(r.m.x-p.m.x,r.m.z-p.m.z)*1.62+100)console.log(no,rev,p.tag,r.tag,'detour',~~length,names.join('/'))
  for(let name of names)if(track.at(-1)!==name)track.push(name)
 }
 if(bad)continue
 let ss=segments(ar),len=ss.lengthM
 console.log(no,rev,Math.round(len),track.join('/'))
 for(let i=1;i<ss.length;i++)if(C(ss[i-1].a-ss[i].a)<-.36)console.log('sharp',ss[i].x|0,ss[i].z|0)
 // Retain directed polylines with roadway widths. Runtime computes berth offsets and curves.
 const round=x=>Math.round(x*1000)/1000
 result.push({no,kind,rev,stops:stops.map(([name,i,h,...meta])=>[name,i,round(h),...meta]),ar:ar.map(o=>o.map(round))})
}
if(result.length!==plans.length)throw Error('Incomplete service network')
writeFileSync('dist/transit-data.js','// Generated by compile-bus.mjs — local simulated platforms on OSM streets.\nexport const courses='+JSON.stringify(result)+'\n')


