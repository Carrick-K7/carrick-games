// Woodlands Temporary Interchange. © OpenStreetMap contributors, ODbL.
// The temporary interchange is on the surface. Its sawtooth offsets are
// estimates fitted to the four platform nodes, independent of B1 below.
import {frame,stand,dm,finishPlan,turns} from './sg-stand-plan.js'
const h=Math.atan2(-131.2,-48.3),face=frame(-3757.7,-9694.3,h)
const at=face.at
const stands=[
 ['A1',-15,'925 925M 950 967'],
 ['A2',12,'961 961M 965'],
 ['B1',52,'925 925A 925M 961 961M'],
 ['B2',80,'950'],
 ['B3',108,'965 965A 967']
].map(([label,u,services])=>{
 const a=stand('47009',label,services,...at(u,5),h-.115,{u})
 const q=a.arrival?a.exit:a.wait
 a.access=[[q.x,q.z],at(u+(a.arrival?0:4),14.5)]
 return a
})
const [x,z]=[-3739.6,-9588.02]
const paths=[
 [at(-22,14.5),at(122,14.5)],
 [at(42.5,14.5),[-3795.17,-9665.68],[-3790.65,-9654.85],[-3787.93,-9647.59],
  [-3778.14,-9621.79],[-3766.01,-9591.91],[-3746.1,-9599.24],[x,z]]
]
function link(s,raw,links){
 // The domestic return of 950 is split at the checkpoint. Its shared
 // 46541–47009 link ended on Ave 3. Take the turn into the yard instead.
 if(s.arrival){
  const a=raw.includes(-37124)?raw:links['925/1/37']||raw
  const turn=a.lastIndexOf(-37124)
  if(turn<0)return raw
  const path=a.slice(0,turn+2).concat(dm([[-29,0],[-20,.62],[-12,2.42],[-5,4.42],[0,5]]
   .map(([du,v])=>at(s.u+du,v))))
  return turns(path,[[-40806,-94404,19],[-38941,-95182,19],[-38343,-97450,13]])
 }
 const until=raw.indexOf(-38846)
 if(until<0)return raw
 const out=[[0,5],[5,5.58],[9,4.87],[15,1.95],[20,.33],[24,0]]
 const path=dm(out.map(([du,v])=>at(s.u+du,v))).concat(raw.slice(until))
 // Extend the approach into Woodlands Square before rounding the corner.
 // Cutting it early puts the bus beyond both surface lanes above the hub.
 const corner=path.findIndex((x,i)=>!(i%2)&&x===-38867&&path[i+1]===-94975)
 if(corner>=0){path[corner]+=16;path[corner+1]-=30}
 return turns(path,[[-38491,-97394,13],[-38851,-95005,11],[-40862,-94196,21]])
}
export const woodTemp=finishPlan({
 id:'47009',radius:215,stands,paths,link,face,
 entry:{x,z,h:-.525,eye:1.82,name:'兀兰地铁站 · 2 号口',walk:true},
 title:'兀兰临时总站',english:'Woodlands Temporary Int',towards:'Woodlands MRT  •  2',
 note:'地面站 47009。沿有盖通道前往兀兰地铁站 2 号口。地下的 46008、46009 为综合交通枢纽。上下客位置及锯齿形车道为估算。',
 source:'https://landtransportguru.net/woodlands-temporary-bus-interchange/',
 halls:[37843,81967]
})
