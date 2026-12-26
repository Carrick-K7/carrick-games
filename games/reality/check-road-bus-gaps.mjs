// Compare each scheduled turn to its LTA break, a time without the
// reservation and the actual directed junction. Never open lane zero
// for through travel just to make a driveway reachable.
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {db} from './qa/vehicles-scene.mjs'
import {busOpenings} from './dist/sg-bus-openings.js'
import {strokes} from './dist/sg-marking-schema.js'
import {advanceTurn,busLane,openLanes,routeOptions,wayOpen,offset} from './dist/sg-rights.js'
import {roadGraph,nextArcs,roadRoute} from './dist/sg-directions.js'
const read=p=>JSON.parse(gunzipSync(readFileSync(p)))
const proof=read('qa/roads-markings.json.gz')
const guides=read('dist/sg/markings.bin')[3],g=roadGraph()
assert.deepEqual(proof.turns.map(p=>p.slice(0,3)),busOpenings)
assert.equal(new Set(busOpenings.map(a=>a.join('/'))).size,98)
const plans=(mode,day,hour)=>routeOptions({mode,now:Date.UTC(2026,11,day,hour),local:true})
const peak=['car','taxi'].map(mode=>plans(mode,21,8))
const ordinary=[plans('car',20,12),plans('car',21,7)]
function possible(a,o){
 const out=new Map()
 if(wayOpen(a.w,a.m,o))nextArcs(g,a,advanceTurn(0,a.id),o,(b,_,mask,angle)=>{
  out.set((b.id+1)*b.m,{b,mask,angle})
 })
 return out
}
let comparisons=0
for(const [key,j,exit,oid,part]of proof.turns){
 const n=guides.findIndex(q=>q[0]===key),marks=guides[n],record=proof.bus[n]
 const id=Math.abs(key)-1,m=Math.sign(key),w=db.roads[id]
 const a=g.arc(g.base[id]+j+(m===1?-2:1))
 assert.equal(a.to,j)
 const p=w[5]
 let length=0
 for(let i=m>0?0:p.length-2;i!==j;i+=2*m)length+=Math.hypot(p[i+2*m]-p[i],p[i+2*m+1]-p[i+1])
 const t=Math.round(length*10)
 let found=false
 for(let i=1;i<record.length;i+=2){
  if(record[i]!==oid||record[i+1]!==part)continue
  const k=1+3*(i-1)/2,code=strokes[marks[k+2]]
  if(!['A1','A6'].includes(code))continue
  const begin=m>0?marks[k]:Math.round(w[7]*10)-marks[k+1]
  const end=m>0?marks[k+1]:Math.round(w[7]*10)-marks[k]
  if(begin<=t-60&&end>=t-135&&end-begin>=60)found=true
 }
 assert(found,'missing break '+[key,j,oid,part])
 assert(ordinary.some(o=>possible(a,o).get(exit)?.mask===1))
 for(const o of peak){
  assert(busLane(w,m,0,o))
  const mask=openLanes(w,m,o)
  assert(!(mask&1))
  const moves=possible(a,o)
  for(const [target,q]of moves){
   assert(!(q.mask&1))
   if(target===exit){
    assert.equal(q.mask,2)
    assert(q.angle<-.23)
    ++comparisons
   }
  }
 }
}
assert.equal(comparisons,196)
const entry=g.arc(g.base[60260]-2),target=2169
const day=plans('car',21,12),sun=plans('car',20,12),coach=plans('bus',21,12)
assert.equal(possible(entry,day).get(target)?.mask,2)
assert(!possible(entry,sun).has(target))
assert.equal(possible(entry,day).get(60259).mask,14)
assert.equal(openLanes(entry.w,1,coach),15)
const b=possible(entry,day).get(target).b
function point(a,t,lane){
 const r=offset(a.w,lane)
 return {x:a.x+a.u*t+a.v*r,z:a.z+a.v*t-a.u*r,road:a.id,lane,h:Math.atan2(a.u,-a.v)}
}
const opt={mode:'car',now:day.now,radius:.1,maxMetres:29}
const to=point(b,2,0)
assert.equal(roadRoute(point(entry,entry.l-21,1),to,opt)?.legs[0].lane,1)
for(const lane of [0,2,3])assert(!roadRoute(point(entry,entry.l-21,lane),to,opt))
assert(!possible(g.arc(g.base[53837]-2),day).has(-25799),'solid Q is not a turning break')
console.log('Dotted lane turns',{openings:busOpenings.length,comparisons})
