// Tampines has two yards linked by a single passenger building (75009).
// The covered path across Central 1 leads to another interchange (75019).
import {frame,gridWalk,hallStand,curved,turns,finishPlan,reverseLink} from './sg-stand-plan.js'
import {concourse,upTo,fromPoint} from './sg-hub-lanes.js'

const f=frame(13736,-454,.789),{at,uv,h}=f,id='75009',other='75019'
const grid=points=>gridWalk(f,points)
const arc=points=>curved(f,points)
const angle=Math.PI/2
// LTA MRT Station Exit, Singapore Open Data Licence. D, F and G are
// street-level entrances to DT32, some distance from EW2.
const D=uv(13764.14,-538.56),F=uv(13650.13,-463.74),G=uv(13657.9,-508.24)
const midpoint=[58.6,251],corner=[72.42,377.16]
const mainPaths=[
 [D,[79.6,19.8],[79.42,5.44],[74,3.25],[-57.14,3.25],[-65.8,5.74],[-65.8,40.4],[-15.7,90.5],G],
 [[-57.14,3.25],[-49.5,-3.39],[58.6,-3.39],[74,3.25]],
 [[-45.8,60.4],F],
 [G,[-14.9,100.24],[-9.9,115.8],[-4.4,116.9],[6.3,118.1],[17.7,119.1],
  [31.7,119.1],[34.5,119.3],[34.5,121.4],[34.5,127],[34.5,135.9],[34.5,142.83],[41.3,142.83],
  [53.59,142.745],[55.5,143.1],[64.6,149.3],[61.7,153.6],[61,155.5],[60.1,176],
  [62.1,182.8],[60.1,207.2],[58.9,221.6],midpoint]
].map(grid)
const otherPaths=[
 [corner,[82,377.16],[88,389.3],[145.7,389.3]],
 [corner,[57.92,377.16],[57.6,310.5],midpoint]
].map(grid)
// Exit D meets the public transfer area at the corner of the bus hall.
// Continue the same covered aisle through both footprints so neither
// the ground-floor wall nor a shop window projects into the walkway.
const exitD=concourse(grid([[79.53,8],[79.53,52]]),5.5,3.64)
const openings=[
 [80615,exitD],
 [103948,exitD],
 [85800,concourse(grid([[-45.8,60.4],F,[-57.2,70.5]]),5.4,3.64)],
 [103950,concourse(grid([[-15.7,90.5],G,[-14.9,100.24],[-9.9,115.8]]),5.4,3.64)]
]
const stands=[
 ['B1','3 10 23 65',-38.5,-16.4,.12],
 ['B2','20 31 67 292',-13.56,-16.4,.12],
 ['B3','65 292 293',11.96,-16.4,.155],
 ['B4','10 293 969 969A',31.66,-16.4,.155],
 ['B5','3 3A 20 31 31A 67',51.48,-16.4,.155],
 ['B6','4 8 19 28 29 37 38 68A 69 72 81 127 291 293 296 460 969',50.68,16.6,2],
 ['B7','68 68B 72 127 127A',30.52,16.6,2.12],
 ['B8','37 69 291',6.32,16.6,2.12],
 ['B9','19 29 29A 291',-12.22,16.6,2.19],
 ['B10','4 28 38 296 460',-30.79,16.6,2.175]
].map(([label,no,u,v,turn],i)=>{
 const arrival=i<2||i===5
 return hallStand(id,f,label,no,u,v,turn,[[arrival?u:u+(i<5?5.5:-5.5),i<5?-3.39:3.25]],
  {arrival,doorDepth:i===9?3.34:i===6?3.32:3.37,...(i===9?{curb:2.18}:{}),zone:arrival?0xab4926:i<5?0x186497:0x0e715f})
})
// Three end-on stands face the western wing between exits F and G.
// Reverse across the apron, stop, then continue towards the west gate.
for(const [j,no]of ['23','81','8'].entries()){
 const u=-33.75+j*10,v=52.5+j*10
 const s=hallStand(id,f,'A'+(j+1),no,u,v,-1.5,[[u-12.1,v+7.95]],
  {arrival:false,endOn:true,depth:2.86,doorDepth:2.86,outerEdge:3.86,zone:0x235462})
 s.back=arc([[u,v],[u+11.95,v-11.95,10.9],[u+3.36,v-20.54]])
 s.back.splice(-2,2,s.back.at(-4),s.back.at(-3)+10)
 stands.push(s)
}
const loop=(no,i)=>no==='291'?i?7:8:no==='293'?i?2:3:6
function select(no,dir,index,arrive){
 if(no==='68')return stands[6]
 if(no!=='291'&&no!=='293')return
 const i=index-(arrive?0:1)
 if(i>(no==='291'?13:18))return stands[5]
 return stands[loop(no,i)]
}
function eastIn(s,raw){
 const {u,v}=s
 const a=upTo(raw,136482,-4201)
 if(!a)return raw
 const p=[[-88.2,26],[-89.3,-17.32,13.5],[-66,-17.47]]
 if(s.label==='B1')p.push([-48.5,v+1.92,12],[u,v])
 else p.push([-54.8,-17.66,12],[-42.6,-24.69,12],[u-18.66,-24.69,10.6],[u-8.7,v+.91,10.3],[u,v])
 return turns(a.concat(arc(p)),[[135080,-4573,14],[135259,-4574,14],[136383,-4579,14]])
}
function westIn(s,raw,from){
 const {u,v}=s
 let a
 if(from==='76199')a=upTo(raw,137949,-5769)?.concat(137508,-5581,137445,-5521)
 else if(from==='75121'){
  a=upTo(raw,135370,-4582)?.concat(arc([[-93,98],[-73.2,77.2,14.6],[-38.51,112.2],
   [-22.5,126.7],[-6,133.9],[16,137.2],[50.72,137.25,14],[50.14,105],[52.62,92.5],[58.4,76.9]]))
 }else a=upTo(raw,136637,-6023)?.concat(arc([[51.2,126.3],[49.5,118.9],[51.38,97.3],[54.7,87.2],[58.4,76.9]]))
 if(!a)return raw
 const p=[[65.67,56]]
 if(s.label==='B6')p.push([62.1,42.36,14],[66.42,v,10.3],[u,v])
 else p.push([59.15,25.8,11],[u+17.74,25.8,10],[u+7.43,v-.33,10.6],[u,v])
 const b=arc(p)
 return turns(a.concat(b),[[138153,-7347,15.6],[132860,-11562,14.4],[135259,-4574,14],[137445,-5521,14],[b[0],b[1],12.2]])
}
function eastOut(s,raw,to){
 const {u,v}=s
 const p=[[u,v]]
 if(s.label!=='B5')p.push([u+9.7,v-2.41,11.3],[u+17.84,-24.48,11.3],[51,-24.48,11])
 p.push([67.2,v-3.88,14],[67.36,-66.2,14],[7.83,-66.42,14],
  [-39.98,-21.66,13.2],[-61.14,-21.49],[-97.14,-20.46,14.9],[-97.3,11],
  [-95.9,36],[-91.8,50],[-85.69,63.6])
 let tail
 if(to==='76059'){
  p.push([-79,72,13.4],[-112,102])
  tail=fromPoint(raw,135368,-4460)
 }else{
  p.push([-73,78],[-54,97],[-33,118],[-19.8,128],[-5,133.8],[16.15,137.92])
  if(to==='76529'){
   p.push([40.14,137.82,14],[39.73,157])
   tail=fromPoint(raw,136218,-6234)
  }else tail=fromPoint(raw,136747,-5872)
 }
 if(!tail)return raw
 return turns(arc(p).concat(tail),[[135260,-4469,14],[138029,-6156,13.6],[138063,-7509,15]])
}
function westOut(s,raw,to,from){
 const {u,v}=s
 let tail,p
 if(s.endOn)p=[uv(s.back.at(-2)/10,s.back.at(-1)/10)]
 else if(s.label==='B10'){
  const a=Math.PI-.175*angle,r=12.36
  const C=u+3.1*Math.cos(a)+r*Math.sin(a),D=v+3.1*Math.sin(a)-r*Math.cos(a)
  p=[[u,v],...Array.from({length:15},(_,j)=>{
   const b=a+(Math.PI/4-a)*j/14
   return [C-r*Math.sin(b),D+r*Math.cos(b)]
  })]
 }
 else{
  p=[[u,v],s.label==='B9'?[u-10.5,v+3.3,11]:[u-9.2,v+1.95,11.6]]
  if(s.label!=='B9')p.push([u-17.6,26.45,11.2],[-23,26.4,11.3])
  p.push([-37.4,28.46,11.1],[-22,43,11.3])
 }
 p.push([-5,64,14],[10,74,14],[24,76.88])
 if(to==='75129'||to==='76059'){
  p.push([41.42,76.93,12.4],[42.1,126.7,12.6],[24,125.36])
  tail=fromPoint(raw,136567,-5510)
 }else if(to==='76191'){
  p.push([41.42,76.93,12.4],[40.96,137.36,14.6],[62.87,136.3])
  tail=fromPoint(raw,136943,-6029)
 }else{
  p.push([41.42,76.93,12.4],[39.4,156.7])
  tail=fromPoint(raw,136218,-6234)
 }
 if(!tail)return raw
 const b=turns(arc(p).concat(tail),[[136384,-4488,14],[135260,-4469,14],[135079,-4475,14],
  [131359,-11385,15],[127197,-17722,15],[138029,-6156,13.4],[138051,-7374,14.5],[138063,-7509,14.5]])
 return s.endOn?reverseLink(from,s.back,b):b
}
function link(s,raw,links,no,dir,arrive,from,to){
 const east=stands.indexOf(s)<5
 if(arrive)return east?eastIn(s,raw):westIn(s,raw,from.id)
 return east?eastOut(s,raw,to.id):westOut(s,raw,to.id,from)
}
export const tampines=finishPlan({
 id,revision:34,stands,face:f,link,select,paths:mainPaths,through:true,openings,radius:224,halls:[20118],
 entry:{x:13764.14,z:-538.56,h:h+angle,eye:1.82,walk:true,name:'淡滨尼地铁站 D 出口'},
 boards:[
  ['bus','Bus Interchange   ↑','75009   •   B1 – B10   /   A1 – A3'],
  ['exit','Exit D   ↑','DT32   •   EW2   |   Tampines'],
  ['main','←   East       West   →','B1 – B5         B6 – B10   •   A1 – A3'],
  ['west','West   •   291','B9  West Loop    |    B8  East Loop'],
  ['east','East   •   293','B4  West Loop    |    B3  East Loop'],
  ['a','A1 – A3   ↑','23    •    81    •    8     |    DT32 F'],
  ['g','75019   •   39   ↑','Tampines Concourse   |   DT32 G'],
  ['back','75009   ↑','Tampines Int    •    DT32'],
  ['cross','75019   •   39   ↑','Cross at lights    |    请按灯过街'],
  ['link','39    →    Yishun','B1    |    Tampines Concourse']
 ],
 transfer:other,
 direction:(no,index)=>no==='291'||no==='293'?index?'东环 · ':'西环 · ':'',
 title:'淡滨尼巴士转换站',english:'Tampines Interchange',towards:'EW2   •   DT32   |   Tampines Central 1',
 note:'75009 淡滨尼总站。东厅 B3–B5，西厅 B7–B10、A1–A3。291、293 在此换环。39 请沿连廊前往 75019。泊位及转弯为估算。',
 // The mapped signal nodes are carriageway intersections. The nearest
 // crossing stripes lie 6–8 m before those nodes on all four approaches.
 stopBack:8.8,
 lights:[
  [13669.9,-579.5,...at(57.62,140.16),h],
  [13675.6,-572.9,...at(46.45,149.5),h-angle],
  [13676.2,-585.6,...at(57,122.45),h+angle],
  [13682,-579.2,...at(31.4,115.6),h+2*angle]
 ],
 source:'https://landtransportguru.net/tampines-bus-interchange/'
})
// The public path across the two signalised carriageways is flush
// with the street. Do not extrude a platform across the vehicle lane.
const raised=tampines.walk
const crossing=tampines.lines.at(-1)
const ramp=v=>.073+.077*Math.min(1,Math.max(0,(121.4-v)/2.1,(v-149.3)/4.3))
for(const leg of crossing){
 const [,v]=uv(leg.x,leg.z),[,V]=uv(...leg.at(leg.length,0))
 if(v>=121.39&&v<149.29)leg.street=true
 else if(ramp(v)<.149||ramp(V)<.149)leg.ramp=[ramp(v),ramp(V)]
}
tampines.walk=(x,z)=>{
 const y=raised(x,z)
 if(y==null)return
 return Math.min(y,ramp(uv(x,z)[1]))
}
const farStands=[
 ['A1',136.2,401.25],['B1',118.77,400.42]
].map(([key,u,v])=>hallStand(other,f,key,'39',u,v,1.97,[[u-(key==='B1'?4.9:0),389.3]],
 {zone:key==='B1'?0x25608b:0xaa4827}))
function otherLink(s,raw,links,no,dir,arrive){
 if(arrive){
  const a=upTo(raw,134682,-7725)
  if(!a)return raw
  return turns(a.concat(arc([[34.5,418],[34.8,431.64,13.6],[83.5,433.61],[102,439.57],[181,441.65,13.6],
   [181.2,428,13.6],[170,402.85,13.6],[s.u,s.v]])),[[135080,-4573,14.2],[136292,-4577,14.3]])
 }
 const tail=fromPoint(raw,134716,-7895)
 if(!tail)return raw
 return arc([[s.u,s.v],[84.76,398.86,11.6],[84.73,424.48,11.6],[67.6,424.31]]).concat(tail)
}
const [x,z]=at(...corner)
export const tampinesConcourse=finishPlan({
 id:other,revision:34,stands:farStands,face:f,paths:otherPaths,radius:177,halls:[],
 openings:[[44683,[...concourse(grid([[72.42,377.16],[82,377.16],[88,389.3],[154,389.3]]),9.6),
  ...concourse(grid([[89,394],[154,394]]),8)]]],
 link:otherLink,entry:{x,z,h,eye:1.82,walk:true,name:'淡滨尼广场转换站西入口'},
 boards:[
  ['north','B1   •   39   ↑','Yishun    |    59009  义顺'],
  ['turn','75019    •    39    →','Tampines Concourse'],
  ['other','←    75009    •    MRT','Tampines Int    |    DT32'],
  ['spare','B2','No scheduled boarding']
 ],
 transfer:id,
 title:'淡滨尼广场巴士转换站',english:'Tampines Concourse Int',towards:'39    |    DT32    •    Tampines Int',
 note:'75019 淡滨尼广场总站。39 在 B1 发车，A1 只下客。沿有盖步道过街可到 75009，淡滨尼北站另设于 74009。',
 source:'https://landtransportguru.net/tampines-concourse-bus-interchange/'
})

// The open-data pedestrian graph stops at the edge of the building.
// Join each marked queue to the transfer via its own side of the hall.
// From the east side use the western end of the building, never a chord
// across the vehicle concourse or the ticket islands.
const hall=otherPaths[0].slice(1,3)
const [alight,depart]=farStands
const join=mainPaths[0].slice(4)
const wing=mainPaths[0].slice(-2)
const starts=[
 mainPaths[0],
 [...mainPaths[2]].reverse().concat(wing),
 ...stands.map((s,i)=>s.access.concat(i<5?[mainPaths[1][1],...join]:s.endOn?wing:join))
]
const transfer=mainPaths[3].slice(1).concat(otherPaths[1].slice(0,-1).reverse(),hall)
const ends=[depart,alight].map(s=>s.access.slice().reverse())
export const tampinesWalks=[
 ...starts.flatMap(from=>ends.map(to=>from.concat(transfer,to))),
 depart.access.concat(ends[1])
].map(path=>({
 x:path[0][0],z:path[0][1],path,label:'75009 ↔ 75019 · 淡滨尼',street:true,
 metres:path.slice(1).reduce((m,[x,z],i)=>m+Math.hypot(x-path[i][0],z-path[i][1]),0)
}))
