// Verify the stored navigation tracks independently of the shortest-path
// search. Reapply every turn context and recompute the lane-centre length.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {db} from './qa/vehicles-scene.mjs'
import {roadGraph,nextArcs,roadRoute} from './dist/sg-directions.js'
import {junctionKey} from './dist/sg-net.js'
import {advanceTurn,openLanes,offset,roadControl,routeOptions} from './dist/sg-rights.js'
const {min,max,abs,atan2,hypot,round}=Math
const read=p=>JSON.parse(gunzipSync(readFileSync(p)))
const {now,runs,routes}=read('qa/roads-detours.json.gz')
const {nodes}=read('qa/roads-motorway-nodes.json.gz')
const locations=new Map(nodes.map(([node,x,z])=>[node,[x,z]]))
const opts=['car','taxi','bus'].map(mode=>routeOptions({mode,now}))
const g=roadGraph()
assert.equal(now,Date.UTC(2026,11,21,12))
function point(a,at,lane){
 const r=offset(a.w,lane)
 return {x:a.x+at*a.u+r*a.v,z:a.z+at*a.v-r*a.u,road:a.id,h:atan2(a.u,-a.v),lane}
}
function moves(a,h,lane,o){
 const out=new Map()
 nextArcs(g,a,h,o,(b,next,mask)=>{
  if(mask&1<<lane)out.set(b.i,next)
 })
 return out
}
// Explore the entire continuation when no direct recovery is possible.
// A driver departing in the other direction is a separate request.
function terminal(approach,start,lane,target,o){
 const h=advanceTurn(0,approach.id)
 const branches=moves(approach,h,lane,o)
 assert.equal(branches.size,1)
 const todo=[...branches],seen=new Set(),roads=new Set(),gates=new Set()
 while(todo.length){
  const [i,k]=todo.pop(),key=k*0x400000+i
  if(seen.has(key))continue
  seen.add(key)
  assert.notEqual(i,target.i)
  const a=g.arc(i)
  roads.add(a.id)
  const gate=roadControl(junctionKey(a.w,a.to))
  if(gate)gates.add(gate.type)
  nextArcs(g,a,k,o,(b,next)=>todo.push([b.i,next]))
 }
 assert(!roadRoute(start,point(target,min(2.5,target.l*.425),0),{mode:o.mode,now,radius:.1}))
 if(approach.id===29973){
  assert(roads.has(3775)&&roads.has(7928))
  if(o.mode!=='bus')assert(gates.has('border_control'))
 }else{
  assert.equal(approach.id,63263)
  assert.notEqual(o.mode,'bus')
  assert.deepEqual([...roads].sort((a,b)=>a-b),[8272,8276,8282,81962,108241])
  // Onraet has no legal immediate reversal. A separate journey from
  // the return direction on its two-way section is possible.
  const departure=g.arc(g.base[108241]+1)
  const journey=roadRoute(point(departure,departure.l*.2,0),point(target,min(2.5,target.l*.425),0),
   {mode:o.mode,now,radius:.1})
  assert(journey&&journey.legs.some(l=>l.id===8295)&&journey.legs.every(l=>l.id!==152402))
 }
}
const seen=new Set(),used=new Set(),lengths=[],blocked=new Map()
let visits=0
for(const [node,bit,i,lane,j,index,mm]of runs){
 const o=opts.find(t=>t.bit===bit),first=g.arc(i),last=g.arc(j)
 const key=[i,lane,j,bit].join('/')
 assert(!seen.has(key));seen.add(key)
 if(node)assert.deepEqual(locations.get(node),[round(last.x*10),round(last.z*10)])
 assert.equal(junctionKey(first.w,first.to),junctionKey(last.w,last.from))
 const h=advanceTurn(0,first.id),direct=moves(first,h,lane,o)
 assert(!direct.has(j)&&direct.size===1)
 assert(openLanes(first.w,first.m,o)&1<<lane)
 const start=point(first,first.l-min(2.5,first.l*.425),lane)
 if(index<0){
  assert.equal(mm,0)
  terminal(first,start,lane,last,o)
  blocked.set(node,(blocked.get(node)||0)+1)
  continue
 }
 used.add(index)
 const route=routes[index]
 let a=first,at=h,run=lane,prior=start,length=0
 function append(p){
  const d=hypot(prior.x-p.x,prior.z-p.z)
  if(d<.05)return
  length+=d;prior=p
 }
 for(const step of route){
  const b=g.arc(step>>4),next=step&15
  const turn=moves(a,at,run,o)
  assert(turn.has(b.i),'illegal '+[o.mode,a.id,run,b.id])
  at=turn.get(b.i)
  assert(openLanes(b.w,b.m,o)&1<<next)
  assert.equal(junctionKey(a.w,a.to),junctionKey(b.w,b.from))
  const l=offset(a.w,run),r=offset(b.w,next)
  const x=a.v*l+b.v*r,z=-a.u*l-b.u*r
  const scale=min(1/(1+max(-.3,a.u*b.u+a.v*b.v)),
   1.46*max(abs(l),abs(r))/max(.00001,hypot(x,z)))
  append({x:b.x+scale*x,z:b.z+scale*z})
  a=b;run=next
  visits++
 }
 assert.equal(a.i,j)
 assert.equal(run,0)
 append(point(last,min(2.5,last.l*.425),run))
 assert(abs(round(length*1000)-mm)<=1,[key,length,mm].join(' '))
 lengths.push(mm)
}
assert.equal(seen.size,3000)
assert.equal(used.size,routes.length)
assert.equal(lengths.length,2992)
assert.deepEqual([...blocked],[[158016522,6],[1541260508,2]])
console.log('Singapore missed forks',{attempts:seen.size,returned:lengths.length,visits,
 shortest:min(...lengths)/1000,longest:max(...lengths)/1000,blocked:[...blocked]})
