// Every entry is matched to the historical candidate and a source node.
// Approach directions come from OSM incidences, independently of the
// planner's forward adjacency table. A nearby line must never be a turn.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {db} from './qa/vehicles-scene.mjs'
import {indexGuidance,footWays,junctionKey} from './dist/sg-net.js'
import {roadGraph,nextArcs} from './dist/sg-directions.js'
import {advanceTurn,wayOpen,activeWindows,openLanes,routeOptions,controlOpen,permitted} from './dist/sg-rights.js'
import {decodeRefs} from './qa/crossings.mjs'
const read=p=>JSON.parse(gunzipSync(readFileSync(p)))
const {ends,variants,totals}=read('qa/roads-ends.json.gz')
const history=read('dist/validation/roads.json.gz')
const refs=decodeRefs(read('dist/validation/junctions.json.gz'),read('qa/roads-open.json.gz'))
assert.equal(ends.length,2522)
assert.equal(new Set(ends.map(r=>r.node)).size,ends.length)
assert.equal(new Set(ends.map(r=>r.index)).size,history.ends.length)
assert.equal(variants[0],Date.UTC(2026,11,21,12))
const options=[],cycles=new Set()
for(const [index,now]of variants.entries()){
 const q=routeOptions({now})
 cycles.add([q.peak,q.full,...q.scheduled].join('/'))
 for(const mode of ['car','taxi','bus'])for(const local of [false,true]){
  options.push({...routeOptions({now,mode,local}),column:(index?2:0)+Number(local)})
 }
}
assert.equal(cycles.size,244)
assert.equal(cycles.size,variants.length)
const g=roadGraph()
indexGuidance(read('dist/sg/walk.bin'))
const foot=routeOptions({mode:'foot',now:variants[0]})
foot.scheduled=activeWindows(db.walk.windows,foot.now)
const targets=new Map(ends.map(r=>[r.node,r]))
const byPlace=new Map(ends.map(r=>[r.xy.join('/'),r]))
const walking=new Map(ends.map(r=>[r.node,new Set()]))
for(const w of footWays()){
 if(!wayOpen(w,1,foot)&&!wayOpen(w,-1,foot))continue
 for(let j=0;j<w[5].length;j+=2){
  const r=byPlace.get(Math.round(w[5][j]*10)+'/'+Math.round(w[5][j+1]*10))
  if(!r||!r.incident.some(row=>row[0]===w.osm))continue
  const key=junctionKey(w,j)
  if(w.aliases?.[j]&&key!==1e12+r.node)continue
  if(permitted(db.walk.gates.get(key),foot))walking.get(r.node).add(w.osm)
 }
}
const groups=[{},{}],close={}
const signed=a=>a.m*(a.id+1)
let connected=0,added=0,only=0,turns=0,links=0,signs=0,kerbs=0,near=0,attempts=0
for(const [n,r]of ends.entries()){
 const [id,x,z,,old]=history.ends[r.index]
 assert.equal(r.road,id)
 assert.equal(r.group,Number(n<544))
 assert.equal(!!r.group,r.incident.some(([,i])=>i>=0&&i<143584&&history.roadIds[i]!=='motor'))
 assert.deepEqual(r.old,old)
 assert.deepEqual(r.xy,[Math.round(x*10),Math.round(z*10)])
 assert.equal(refs[id][r.vertex],r.node)
 const w=db.roads[id],key=junctionKey(w,2*r.vertex)
 assert(Math.hypot(x-w[5][2*r.vertex],z-w[5][2*r.vertex+1])<.001)
 const incoming=new Set()
 for(const [,i]of r.incident){
  if(i<0)continue
  const ids=refs[i]
  for(let j=0;j<ids.length;j++)if(ids[j]===r.node){
   assert.equal(junctionKey(db.roads[i],j*2),key)
   if(j)incoming.add(g.base[i]+2*j-2)
   if(j<ids.length-1)incoming.add(g.base[i]+2*j+1)
  }
 }
 const arcs=[...incoming].map(g.arc)
 if(arcs.length>1)assert.deepEqual(arcs.map(signed).sort((a,b)=>a-b),r.adjacent)
 else assert(!r.adjacent)
 const allowed=new Map(),gate=[0,0,0,0],access=[0,0,0,0]
 for(const o of options){
  if(controlOpen(key,o))gate[o.column]|=o.bit
  if(wayOpen(w,1,o)&&openLanes(w,1,o)||wayOpen(w,-1,o)&&openLanes(w,-1,o))access[o.column]|=o.bit
  if(arcs.length===1)continue
  for(const a of arcs){
   if(!wayOpen(a.w,a.m,o)||!openLanes(a.w,a.m,o))continue
   attempts++
   nextArcs(g,a,advanceTurn(0,a.id),o,(b,_,lanes)=>{
    assert(incoming.has(b.i^1))
    assert.notEqual(a.i,b.i^1)
    assert(lanes)
    if(a.id!==id&&b.id!==id)return
    const pair=[signed(a),signed(b)],k=pair.join('/')
    if(!allowed.has(k))allowed.set(k,[...pair,0,0,0,0])
    allowed.get(k)[2+o.column]|=o.bit
   })
  }
 }
 assert.deepEqual(gate,r.gate)
 assert.deepEqual(access,r.access)
 assert.deepEqual([...allowed.values()].sort(([a,b],[c,d])=>a-c||b-d),r.turns)
 assert.deepEqual([...walking.get(r.node)].sort((a,b)=>a-b),r.walk)
 const isLink=['public','restored','visit','service','timed'].includes(r.kind)
 assert.equal(isLink,!!r.turns.length)
 if(isLink)connected++
 if(r.kind==='restored'){
  added++
  const later=([a,b])=>Math.max(Math.abs(a),Math.abs(b))>db.accessStart
  assert(r.turns.some(later))
  if(r.turns.every(later))only++
 }
 if(r.kind==='sign')assert(r.signs.some(([,type,,dot])=>type==='3002'&&dot>=90))
 if(r.kind==='kerb')assert(r.kerb[1]==='At-grade'&&Math.abs(r.kerb[2])<=75)
 if(r.kind==='turning')assert(r.tags.noexit==='yes'||['turning_loop','turning_circle','mini_roundabout'].includes(r.tags.highway))
 if(r.kind==='level')assert(r.incident.some(p=>p[2]==='otherLevel'))
 if(r.kind==='geometry')assert(r.incident.some(p=>p[2]==='building'))
 if(r.kind==='border')assert(r.incident.some(p=>p[2]==='outside'&&['trunk','motorway'].includes(p[4].highway)))
 if(r.near){
  ++near
  const [road,,gap]=r.near,[reason,evidence]=r.nearReview
  assert(!refs[road].includes(r.node))
  assert(gap<=800)
  if(gap<=220)close[reason]=(close[reason]||0)+1
  if(reason==='via')assert(refs[road].includes(evidence)&&r.incident.some(p=>p[3].includes(evidence)))
  if(reason==='side')assert(refs[road].includes(evidence)&&refs[r.road].includes(evidence))
  if(reason==='height')assert(Math.abs(evidence)>=34)
  if(reason==='restricted')assert(!options.some(o=>wayOpen(db.roads[road],1,o)||wayOpen(db.roads[road],-1,o)))
 }
 counts(groups[1-r.group],r.kind)
 turns+=allowed.size
 links+=Number(!!r.walk.length)
 signs+=Number(!!r.signs)
 kerbs+=Number(!!r.kerb)
}
function counts(row,key){row[key]=1+(row[key]||0)}
assert.deepEqual(groups,totals)
assert.deepEqual(close,{via:16,height:2,restricted:1})
assert.equal(targets.get(4602852928).kind,'noTurn')
assert.equal(targets.get(388121949).kind,'restricted')
assert.equal(targets.get(14428949471).kind,'restricted')
assert.equal(targets.get(5636770728).nearReview[0],'height')
assert.deepEqual(targets.get(5636770728).turns,[[143673,11393,4,4,4,4]])
assert.deepEqual([connected,added,only,turns,links,signs,kerbs,near],[353,74,49,729,1036,481,1913,224])
console.log('Historic endpoints',{connected,added,only,turns,links,signs,kerbs,near,close,attempts})
