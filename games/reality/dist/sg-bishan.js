// © OpenStreetMap contributors, ODbL. Berth nodes 410461836 and
// 13739707537–40, the one-way loop and the two Bishan Street 13 gates.
// B1 and B2 share a source point. The split by approach is estimated.
import {frame,hallStand,gridWalk,curved,finishPlan,turns} from './sg-stand-plan.js'
const id='53009',face=frame(3284.8,-20.9,1.789)
const stands=[
 ['B1','50 52 55 57 58 59',16,1,2,[[16,-7.9]],{arrival:true}],
 ['B2','53 54 56 410G 410W',37,1,2,[[37,-7.9]],{arrival:true}],
 ['B3','52 57 410W',0,27.5,-1,[[-11.4,31.5]]],
 ['B4','54 55 55B 410G',0,48,-1,[[-11.2,52]]],
 ['B5','50 53 56',25.4,65.35,0,[[29.4,74.2]]],
 ['B6','58 59',56.7,41,1,[[64.8,37]]]
].map(row=>hallStand(id,face,...row))
const [x,z]=[3332.22,-114.27]
const paths=[
 gridWalk(face,[[37,-7.9],[16,-7.9],[.6,-7.9],[-11.3,2.7],[-11.4,22.3],[-11.4,31.5],[-11.2,52],[-10.9,70.7],[-3,74.5],[29.4,74.2],[46.8,74.1],[64.9,73.6],[64.8,37]]),
 [face.at(29.4,74.2),[x,z]]
]
function link(s,raw,links,no,dir,arrival,from,to){
 const {u,v}=s
 // A right turn through the median is possible at the terminal gate.
 // Avoid the car router's upstream U-turn to reach the other carriageway.
 if(arrival){
  const a=links[from.id+'-'+id],south=from.id==='53229'
  const i=a.indexOf(south?33635:33868)
  if(i<0)return raw
  const gate=curved(face,[[south?86.1:97.6,2.3,13],[67,2.3],[45,1],[u,v]])
  const p=a.slice(0,i+2).concat(gate)
  return turns(p,[[33217,2171,14],[36033,-901,15],[gate[0],gate[1],13]])
 }
 const a=links[id+'-'+to.id],south=to.id==='53221'
 const i=a.indexOf(south?33747:33810)
 if(i<0)return raw
 const points=[[u,v]]
 if(s.label==='B3'||s.label==='B4')points.push([0,65.35,12.9])
 if(s.label!=='B6')points.push([56.7,65.35,11.9])
 points.push([56.7,13.3,13.5],[south?97.5:87.3,11.5])
 const gate=curved(face,points)
 return turns(gate.concat(a.slice(i)),[[gate.at(-2),gate.at(-1),14],[33279,2313,15],[35960,-1012,16]])
}
export const bishan=finishPlan({
 id,stands,face,paths,link,radius:170,halls:[122515],
 // OSM 1699512719 marks the public entrance inside 231917888.
 // Recess only a short vestibule from the south facade to the marker.
 openings:[[25531,[[3330.29,-94.4,3332.52,-117.4,7.45,4.3]]]],
 boards:[['rail','Bishan MRT   •   Exit D','NS17   North South   /   CC15   Circle'],
  ['hall','←   B6      B5      B4   B3   →','Alighting   B1 / B2   via B3   →']],
 entry:{x,z,h:-2.92,eye:1.82,walk:true,name:'碧山地铁站 D 出口'},
 title:'碧山巴士转换站',english:'Bishan Interchange',towards:'NS17  •  CC15   Exit D   /   B1–B6',
 note:'从碧山地铁站 D 出口跟随黄色引导带。B1、B2 下客，B3 至 B6 上客。下客分位和通道宽度为估算。',
 source:'https://landtransportguru.net/bishan-bus-interchange/'
})
