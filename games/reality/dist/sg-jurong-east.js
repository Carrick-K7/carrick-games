// Jurong East, 17A Jurong Gateway Rd (2020 site, March 2026 berths).
// © OpenStreetMap contributors, ODbL. OSM 13737209475–81, 8926967768.
// The alighting island and main hall connect via the overhead bridge only.
import {frame,hallStand,gridWalk,curved,finishPlan,turns} from './sg-stand-plan.js'
const id='28009',face=frame(-8793.53,1910.98,2.509)
const paths=[
 [[-23,-17],[-16.3,-39.8],[-14.4,-46.6],[16.1,-52.1],[44,-53.3],[46.1,-53.3],[63,-82.2],[69.4,-91.5],[88.5,-80.3],[75.2,-57.3],[70.5,-50.4],[65,-50.8],[46.1,-53.3]],
 [[70.5,-50.4]],
 [[25,-20.4],[41,-19.4],[57,-18.4],[73,-17.4]],
 [[41,-19.4],[42.9,-13.3]]
].map(points=>gridWalk(face,points))
paths[1].push([-8787.65,2007.4],[-8786.2,2006.4])
paths[3].push([-8777.14,1949.94],[-8776,1951.3])
const stands=[
 ['A1','41 49 51 52',19,-29.7,-.041,[[25,-20.4]]],
 ['A2','66 98 98M 105',37.4,-28.6,-.041,[[41,-19.4]]],
 ['A3','143 143M 183 197 333',55.8,-27.5,-.041,[[57,-18.4]]],
 ['A4','334 335 506 993',74.2,-26.4,-.041,[[73,-17.4]]],
 ['B1','51 51A 993',31.9,-70.8,-.086,[[34.6,-60.3],[46.1,-53.3]]],
 ['B2','52 105 105B 197',58,-82,.71,[[63,-82.2]]],
 ['B3','334 506',81.6,-96,-.222,[[88.5,-80.3]]],
 ['B4','98 98M 333',96,-69,-1.17,[[75.2,-57.3]]],
 ['B5','41 183 183B',69.4,-39,1.96,[[65,-50.8]]],
 ['B6','49 66',46.8,-42.2,2.04,[[44,-53.3]]],
 ['B7','143 143M 335',-10,-30,-1,[[-18.6,-26],[-16.3,-39.8]]]
].map(row=>hallStand(id,face,...row))
const bridge=[[-8776,1951.3,0],[-8761.3,1968.6,6.32],[-8760.1,1970,6.32],[-8752.4,1979.3,6.32],
 [-8758.4,1984.6,6.32],[-8775.2,1998.8,6.32],[-8777.5,2000.4,6.32],[-8786.2,2006.4,0]]
function link(s,raw,links,no,dir,arrival,from,to){
 const {u,v,label}=s
 if(arrival){
  // Services arriving from the north turn across the median through
  // the signal instead of looping around the next junction.
  const nw=raw.indexOf(-87836),south=nw<0
  const i=south?raw.indexOf(-87802):nw
  if(i<0)return raw
  const lane=label==='A1'?[[2.2,-30.8,11.2]]:[[2.2,-35,12.6],[u-12.8,v-5.12,11.5],[u-5.1,v-.3,11.5]]
  const a=curved(face,[[2.2,south?-3.4:18.6],...lane,[u,v]])
  return turns(raw.slice(0,i+2).concat(a),[[a[0],a[1],14],[-90041,15651,15],[-87477,19771,18],[-88073,20984,14],[-90359,16088,18]])
 }
 const east=['28061','28059','28239'].includes(to.id)
 const i=raw.indexOf(east?-87604:-88059)
 if(i<0)return raw
 // The passenger hall lies on the left of this counterclockwise loop.
 const p=[[u,v]]
 const n=+label.slice(1)
 if(n===1)p.push([46.1,-68.8,12.1],[63.2,-107.2,13])
 if(n===2)p.push([61.1,-88.8,13],[64,-106.9,13])
 if(n<=2)p.push([108.7,-91.4,14])
 if(n===3)p.push([89,-93.4,12.5],[109,-91.5,13])
 if(n<=4)p.push([86.6,-34.2,13.7])
 if(n===5)p.push([62,-39.4,14])
 if(n<6)p.push([52.5,-36.8,14])
 if(n<=6)p.push([5,-39.8,14],[-6.6,-32.1,12.2])
 else p.push([-10,-18,11.7])
 p.push([-2.3,-10,12.3],[-2.3,east?18.55:-3.3])
 const gate=curved(face,p)
 return turns(gate.concat(raw.slice(i)),[[gate.at(-2),gate.at(-1),14],[-87081,19797,15],[-84266,18121,14],
  [-90382,16247,17],[-84148,17969,19],[-87636,20617,23]])
}
const [x,z]=face.at(-23,-17)
export const jurongEast=finishPlan({
 id,stands,face,paths,bridge,link,radius:232,halls:[97211],shelter:97211,roof:98,soffit:94,
 boards:[['stairs','Boarding   B1 – B7','via overhead bridge   •   MRT'],
  ['hall','Jurong East','B1   B2   B3   |   B4   B5   B6   B7'],
  ['exit','Alighting   A1 – A4','Jurong Gateway Road   •   MRT']],
 entry:{x,z,h:-2.46,eye:1.82,walk:true,name:'裕廊东中心通道'},
 title:'裕廊东巴士转换站',english:'Jurong East Interchange',towards:'17A Jurong Gateway Rd   •   B1–B7',
 note:'2020 年迁址，按 2026 年 3 月车位表上客。下客区 A1 至 A4 走有盖天桥到上客厅 B1 至 B7。下客分位、转弯线与棚高为估算。',
 source:'https://landtransportguru.net/jurong-east-interim-bus-interchange/'
})
