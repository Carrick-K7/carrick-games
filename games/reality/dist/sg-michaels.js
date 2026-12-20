// Saint Michael's Terminal. © OpenStreetMap contributors, ODbL.
// Building 173713443 is a shelter over the passenger walkway, not
// a closed block. The six end-on stands share a single Whampoa Rd gate.
import {frame,stand,curved,finishPlan,reverseLink,turns} from './sg-stand-plan.js'
const id='52499',h=Math.atan2(.792,-.611),face=frame(3946.01,2643.2,h)
// The through movement is around Jalan Tenteram, not a U-turn at
// either pole. OSM route relations 1147879, 6623012, 7326826, 7445363,
// 18981378 all run via 69173, 99465, 12729 and 99464 in that order.
export const tenteram=[
 44282,25202,44399,25163,44562,25106,44710,25022,44882,24854,44933,24778,44969,24707,
 44997,24629,45018,24557,45026,24467,45029,24345,44985,24155,44934,23993,44902,23918,
 44839,23824,44775,23761,44696,23712,44601,23676,44518,23667,44356,23675,44188,23727,
 44044,23777,43804,23861,43351,24036,43196,24093,42648,24295,42518,24340,42369,24394]
const main=[[3930.71,2662.94],[3938.56,2652.8],[3946.01,2643.2],[3948.98,2639.36],
 [3952.95,2634.25],[3959.39,2625.94],[3969.37,2613.06],[3972.7,2608.73]]
const rear=[[3948.98,2639.36],[3976.11,2659.58],[3956.75,2684.36],[3951.48,2692.17],[3952.93,2693.25]]
const stands=['21 456','124','125','131 131A','186','129'].map((services,i)=>{
 const node=[main[5],main[4],main[2],main[1],main[0],rear[2]][i]
 const [u,v]=face.uv(...node),a=u-9.1,b=v-2.82
 const s=stand(id,String(i+1),services,...face.at(a,b),h,{u:a,v:b,endOn:true,backRight:i!==5,shared:true,depth:2.86})
 s.back=curved(face,i===5?[[a,b],[7.3,b,11.6],[7.3,b+12.5]]:[[a,b],[-30.2,b,12.1],[-30.2,b-13]])
 s.access=[[s.wait.x,s.wait.z],node]
 return s
})
function link(s,raw,links,no,dir,arrival,from){
 const {u,v}=s,six=s.label==='6'
 if(arrival){
  const pos=raw.lastIndexOf(39375)
  if(pos<0)return raw
  const approach=six?[[-26,-42,12],[-2,-42],[4,-42,12],[14,v,12],[u,v]]:
   [[-26,v,12],[u,v]]
  const gate=curved(face,[[-26,50],...approach])
  const a=raw.slice(0,pos+2).concat(gate)
  return turns(a,[[41860,24574,15],[39153,25450,16],[gate[0],gate[1],13]])
 }
 // All eight outbound relations use the bus-only drive (1467111010)
 // to turn right onto 139866, then 139863 by block 114. Car routing
 // would go around Kim Keat and reach the wrong side of the divider.
 const start=six?[[7.3,v+12.5],[7.3,-42,12],[-30.2,-42,12]]:[[-30.2,v-13]]
 const out=curved(face,[...start,[-30.2,55,13],[77,55],[168,55.4],face.uv(4151.9,2730.9)])
 return reverseLink(from,s.back,out)
}
export const michaels=finishPlan({
 id,stands,face,paths:[main,rear],link,radius:150,halls:[19859],shelter:19859,
 entry:{x:3972.7,z:2608.73,h:-2.482,eye:1.82,walk:true,name:'黄埔路步行入口'},
 title:'圣迈克尔总站',english:"St. Michael's Terminal",towards:'Whampoa Rd   •   1–6',
 note:'各车位均为端头式，按 T 关门，倒车沿虚线驶出，再换前进挡。129 路从后排 6 号位出发。车位和转弯线为估算。',
 source:'https://landtransportguru.net/saint-michaels-bus-terminal/'
})
