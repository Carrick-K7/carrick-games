// Evaluate candidate ends in their actual approach/exit directions.
// Generate with the prior OSM cross-check from roads-ends.py.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync,gzipSync} from 'node:zlib'
import {db} from './vehicles-scene.mjs'
import {indexGuidance,footWays,junctionKey} from '../dist/sg-net.js'
import {roadGraph,nextArcs} from '../dist/sg-directions.js'
import {advanceTurn,wayOpen,activeWindows,openLanes,routeOptions,controlOpen,permitted} from '../dist/sg-rights.js'
import {windows} from '../dist/sg-rule-data.js'
import {decodeRefs} from './crossings.mjs'
import {dayMS} from '../dist/sg-dispatch.js'
const folder=process.argv[2]
assert(folder)
const read=p=>JSON.parse(gunzipSync(readFileSync(p)))
const source=read(join(folder,'roads-ends.json.gz'))
const {ends}=source
const graph=roadGraph()
const refs=decodeRefs(read('dist/validation/junctions.json.gz'),read('qa/roads-open.json.gz'))
assert.equal(refs.length,db.roads.length)
const base=Date.UTC(2026,11,21,12)
const daily=[450,570,1020,1200,1380]
const times=new Set([0,...daily])
const days=new Set()
for(const span of windows.slice(1))for(const [,a,b,day]of span){
 times.add(a%1440);times.add(b%1440)
 if(day)for(const delta of [-1,0,1])days.add((day+delta)*dayMS)
}
for(let i=0;i<365;i++)days.add(Date.UTC(2026,0,i+1))
const calendar=new Map()
function remember(now){
 const o=routeOptions({now})
 const sig=Number(o.peak)+'/'+Number(o.full)+'/'+o.scheduled.join('')
 if(!calendar.has(sig))calendar.set(sig,now)
}
remember(base)
for(const day of days)for(const minute of times)remember(day+minute*60000)
const variants=[...calendar.values()]
console.log('Calendar',variants.length)
const options=variants.flatMap((now,j)=>['car','taxi','bus'].flatMap(mode=>{
 const o=routeOptions({mode,now})
 return [{...o,slot:j?2:0},{...o,local:true,slot:j?3:1}]
}))
indexGuidance(read('dist/sg/walk.bin'))
const foot=routeOptions({mode:'foot',now:base})
foot.scheduled=activeWindows(db.walk.windows,base)
const byFoot=new Map()
for(const w of footWays()){
 if(!byFoot.has(w.osm))byFoot.set(w.osm,[])
 byFoot.get(w.osm).push(w)
}
function walkAt(r){
 const walk=new Set()
 for(const [oid]of r.incident)for(const w of byFoot.get(oid)||[]){
  const p=w[5]
  for(let j=0;j<p.length;j+=2){
   if(Math.round(p[j]*10)!==r.xy[0]||Math.round(p[j+1]*10)!==r.xy[1])continue
   if(w.aliases?.[j]&&w.aliases[j]!==1e12+r.node)continue
   if(!permitted(db.walk.gates.get(junctionKey(w,j)),foot))continue
   if(wayOpen(w,1,foot)||wayOpen(w,-1,foot))walk.add(oid)
  }
 }
 return [...walk].sort((a,b)=>a-b)
}
const signed=a=>(a.id+1)*a.m
function probe(r){
 const w=db.roads[r.road],j=r.vertex*2
 assert(j===0||j===w[5].length-2,'not a way end '+r.road)
 const incoming=graph.base[r.road]+(j?j-2:1)
 const key=junctionKey(w,j),approach=[],turns=new Map()
 for(let i=graph.first[incoming];i;i=graph.next[i]){
  const a=graph.arc(i^1)
  assert.equal(junctionKey(a.w,a.to),key)
  assert(r.incident.some(p=>p[1]===a.id))
  approach.push(a)
 }
 r.walk=walkAt(r)
 r.gate=[0,0,0,0];r.access=[0,0,0,0]
 if(approach.length>1)r.adjacent=approach.map(signed).sort((a,b)=>a-b)
 for(const o of options){
  if(controlOpen(key,o))r.gate[o.slot]|=o.bit
  if(wayOpen(w,1,o)&&openLanes(w,1,o)||wayOpen(w,-1,o)&&openLanes(w,-1,o))r.access[o.slot]|=o.bit
  if(approach.length<2)continue
  for(const a of approach){
   if(!wayOpen(a.w,a.m,o)||!openLanes(a.w,a.m,o))continue
   nextArcs(graph,a,advanceTurn(0,a.id),o,(b,_,lanes)=>{
    if(a.id!==r.road&&b.id!==r.road)return
    assert(lanes)
    const id=signed(a)+'/'+signed(b)
    if(!turns.has(id))turns.set(id,[signed(a),signed(b),0,0,0,0])
    turns.get(id)[2+o.slot]|=o.bit
   })
  }
 }
 r.turns=[...turns.values()].sort(([a,b],[x,y])=>a-x||b-y)
}
// Record a competing projection without suggesting a turn. Even a
// shared neighbouring vertex can be a parking gate or one-way exit.
function nearby(r){
 const [id,segment,,x,z]=r.near,w=db.roads[id]
 const joins=new Set(r.incident.flatMap(p=>p[3]))
 const shared=refs[id].find(n=>joins.has(n))
 if(shared)return ['via',shared]
 // A spur can be short enough that its far end is the nearest
 // carriageway. Keep the actual shared vertex and never join the tip.
 const side=refs[id].find(n=>refs[r.road].includes(n))
 if(side)return ['side',side]
 const here=db.roads[r.road],p=w[5]
 const elev=(w,d)=>{
  if(w.b1Level)return w.b1Level(d)
  if(!w.deck)return 0
  const a=w.deck.find(s=>s[8]+s[5]>=d)||w.deck.at(-1)
  return a[6]+(a[7]-a[6])*Math.max(0,Math.min(1,(d-a[8])/a[5]))
 }
 const j=2*segment
 const station=(w.offsets?.[segment]||0)+Math.hypot(x/10-p[j],z/10-p[j+1])
 const gap=elev(here,r.vertex?here[7]:0)-elev(w,station)
 if(Math.abs(gap)>.34)return ['height',Math.round(100*gap)]
 if(!options.some(o=>wayOpen(w,1,o)||wayOpen(w,-1,o)))return ['restricted']
 if(!r.gate.some(Boolean))return ['gate']
 return ['separate']
}
function classify(r){
 const other=r.incident.filter(row=>row[1]!==r.road),roles=new Set(other.map(row=>row[2]))
 const usable=idx=>r.turns.reduce((a,row)=>a|row[idx],0)
 if(r.turns.some(row=>Math.max(Math.abs(row[0]),Math.abs(row[1]))>db.accessStart))return 'restored'
 if(usable(2)&1)return 'public'
 if(usable(3)&1)return 'visit'
 if((usable(4)|usable(5))&1)return 'timed'
 if(r.turns.length)return 'service'
 if(other.some(([,id,role,,t])=>role==='outside'&&['motorway','trunk'].includes(t.highway)))return 'border'
 if(roles.has('otherLevel'))return 'level'
 if(roles.has('building'))return 'geometry'
 if(roles.has('construction')||roles.has('proposed'))return 'works'
 if(r.tags.amenity==='parking_entrance')return 'parking'
 if(r.tags.barrier||other.some(row=>row[4].barrier))return 'barrier'
 if(r.node===4602852928)return 'noTurn' // 16798466, Jurong Port
 if(!r.access.some(Boolean)||other.some(p=>p[4].motor_vehicle==='private'))return 'restricted'
 if(roles.has('permission')||roles.has('restricted')||roles.has('emergency'))return 'restricted'
 if(r.adjacent&&other.some(row=>row[1]>=0&&row[2]!=='walk'))return 'check'
 if(r.tags.noexit==='yes'||['turning_circle','turning_loop','mini_roundabout'].includes(r.tags.highway))return 'turning'
 if(r.signs?.some(([,code,,dot])=>code==='3002'&&dot>=90))return 'sign'
 if(r.kerb&&r.kerb[1]==='At-grade'&&Math.abs(r.kerb[2])<=75)return 'kerb'
 if(roles.has('foot')||roles.has('walk'))return 'foot'
 return 'source'
}
const totals=[{},{}]
for(const r of ends){
 probe(r)
 r.kind=classify(r)
 assert.notEqual(r.kind,'check','unreviewed endpoint '+r.node)
 if(r.near)r.nearReview=nearby(r)
 const tally=totals[1-r.group]
 tally[r.kind]=1+(tally[r.kind]||0)
}
console.log(totals)
const data={...source,variants,totals}
writeFileSync(join(folder,'roads-final-ends.json.gz'),gzipSync(JSON.stringify(data),{level:9}))
