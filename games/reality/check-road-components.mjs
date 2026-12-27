// Cross-check the main SCC against independent direct and reverse visits
// from a known Singapore approach. The graph includes via-way history.
import assert from 'node:assert/strict'
import {db} from './qa/vehicles-scene.mjs'
import {components} from './qa/roads-components.mjs'
import {routeOptions,wayOpen,openLanes,advanceTurn} from './dist/sg-rights.js'
import {junctionKey} from './dist/sg-net.js'
const now=Date.UTC(2026,11,21,12)
const options=routeOptions({mode:'car',now,local:true})
const {graph:g,main,enter,leave,detail:d,size,open,largest}=components({...options,record:true})
const count=a=>a.reduce((n,v)=>n+v,0)
assert.deepEqual(main,components({...options,local:false}).main,'a through route must not rely on private parking')
assert(size>300000)
const root=g.base[61530] // Pioneer Road North
assert.equal(d.component[root],largest)
function visit(reverse){
 const first=reverse?d.last:d.first,to=reverse?d.from:d.to
 const seen=new Uint8Array(d.open.length),stack=new Uint32Array(seen.length)
 stack[0]=root
 seen[root]=1
 let top=1
 while(top){
  const i=stack[--top]
  for(let k=first[i];k<first[i+1];k++){
   const j=to[k]
   if(seen[j]||d.destination[j]||d.gate[reverse?j:i])continue
   seen[j]=1
   stack[top++]=j
  }
 }
 return seen
}
const forwards=visit(false),backwards=visit(true)
const same=new Uint8Array(g.count)
for(let i=2;i<d.open.length;i++){
 const id=d.base(i)
 assert.equal(!!forwards[i]&&!!backwards[i],d.component[i]===largest)
 if(d.component[i]===largest)same[id]=1
 if(d.destination[i])assert(!d.component[i])
 if(i<g.count){
  const w=db.roads[g.ids[i]],dir=i&1?-1:1
  assert.equal(!!open[i],wayOpen(w,dir,options)&&!!openLanes(w,dir,options))
  assert.equal(d.context(i),advanceTurn(0,w[8]))
  if(main[i])assert(enter[i]&&leave[i])
  if(enter[i]||leave[i])assert(open[i])
 }
 if(!d.open[i])continue
 const a=g.arc(id)
 for(let k=d.first[i];k<d.first[i+1];k++){
  const j=d.to[k],b=g.arc(d.base(j))
  assert.equal(junctionKey(a.w,a.to),junctionKey(b.w,b.from))
  assert(d.open[j]&&d.lane[k]>0)
  assert.equal(d.context(j),a.w===b.w?d.context(i):advanceTurn(d.context(i),b.id))
 }
}
assert.deepEqual(main,same)
for(const w of db.roads)if(w.area){
 for(let i=g.base[w[8]];i<g.base[w[8]+1];i++)assert(!main[i])
}
console.log('Car in Singapore', {open:count(open),publicCore:count(main),fromCore:count(enter),
 toCore:count(leave),states:count(d.open),turns:d.to.length})
