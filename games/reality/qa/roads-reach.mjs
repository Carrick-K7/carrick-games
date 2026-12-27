// Recreate the predecessor/successor ledger from real mode and clock
// rules. Enumerate the physical junction, including arms the router did
// NOT take. This catches missing turns as well as illegal extra ones.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync,gzipSync} from 'node:zlib'
import {db} from './vehicles-scene.mjs'
import {components} from './roads-components.mjs'
import {indexGuidance,junctionKey} from '../dist/sg-net.js'
import {activeWindows,advanceTurn,controlOpen,laneChoices,oneDirection,openLanes,
 permitted,routeOptions,turnOpen,wayOpen} from '../dist/sg-rights.js'

const {min,max,abs,atan2}=Math
const zero=Date.UTC(2026,11,21,12)
const modes=['car','taxi','bus','foot']
const reasons=['ok','end','oneWay','access','noLane','reversal','height','arrow','turn','gate']
const read=p=>JSON.parse(gunzipSync(readFileSync(p)))
const encode=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength).toString('base64')
function elevations(g){
 const y=new Float64Array(g.count)
 // Height at the START of each arc. Its arrival is the opposite's start.
 for(let i=2;i<g.count;i+=2){
  const {w,from,to,l}=g.arc(i)
  if(w.walk){
   const level=k=>(Array.isArray(w.level)?w.level[k/2]:w.level)*.01
   y[i]=level(from);y[i+1]=level(to)
  }else if(w.deck||w.b1Level){
   const level=k=>{
    const d=(w.offsets[from/2]??0)+(k===to?l:0)
    if(!w.deck)return w.b1Level(d)
    const s=w.deck.find(q=>q[8]+q[5]>=d)||w.deck.at(-1)
    return s[6]+(s[7]-s[6])*max(0,min(1,(d-s[8])/s[5]))
   }
   y[i]=level(from);y[i+1]=level(to)
  }
 }
 assert(y.every(Number.isFinite))
 return y
}
function trace(mode){
 const foot=mode==='foot'
 if(foot)indexGuidance(read('dist/sg/walk.bin'))
 const o=routeOptions({mode,now:zero,local:true}),transit={...o,local:false}
 if(foot)o.walking={...o,scheduled:activeWindows(db.walk.windows,zero)}
 const result=components({...o,record:true})
 const {graph:g,detail:d,open,main,enter,leave}=result
 const {first,to,last,from,base,context}=d,n=g.count
 const y=elevations(g),status=new Uint8Array(n),prev=new Uint8Array(n),next=new Uint8Array(n)
 const denied=new Uint8Array(n),front=new Uint8Array(n),back=new Uint8Array(n)
 const turns=[],groups={},links=new Uint32Array(n),reverse=last.slice()
 let peak=0,moves=0,examined=0,partial=0,count=0,outlets=0,approaches=0,ramps=0
 const root=i=>{
  while(links[i]!==i){links[i]=links[links[i]];i=links[i]}
  return i
 }
 function connect(i,j){
  const a=root(i),b=root(j)
  if(a!==b)links[max(a,b)]=min(a,b)
 }
 for(let i=2;i<n;i++){
  const {w,m,id}=g.arc(i)
  if(!wayOpen(w,m,o))denied[i]=!foot&&m<0&&oneDirection(w)?2:3
  else if(!openLanes(w,m,o))denied[i]=4
  assert.equal(Boolean(open[i]),!denied[i])
  assert.equal(context(i),foot?0:advanceTurn(0,id))
  if(denied[i])continue
  links[i]=i
  // Opposing arcs are paired here only to group physical exceptions.
  // They never become a route edge or a predecessor/successor.
  if(i&1&&open[i-1])connect(i,i-1)
  status[i]=1|enter[i]<<3|leave[i]<<4|main[i]<<5|(d.destination[i]||0)<<6|(d.gate[i]||0)<<7
  assert(!main[i]||enter[i]&&leave[i]&&!d.destination[i])
  count++
 }
 for(let s=2;s<d.open.length;s++){
  const i=base(s),a=g.arc(i)
  if(!d.open[s]){
   assert.equal(first[s],first[s+1])
   for(let j=g.first[i];j;j=g.next[j]){
    if(j===(i^1))continue
    if(!foot)turns.push(0)
    if(open[j])front[j]=max(front[j],denied[i])
   }
   continue
  }
  const key=junctionKey(a.w,a.to)
  const pass=foot?permitted(db.walk.gates.get(key),o.walking):controlOpen(key,o)
  const local=!foot&&(!wayOpen(a.w,a.m,transit)||!controlOpen(key,transit))
  const taken=new Map()
  for(let k=first[s];k<first[s+1];k++){
   const t=to[k],j=base(t)
   assert(d.open[t]&&j!==(i^1)&&!taken.has(j))
   assert.equal(from[reverse[t]++],s)
   taken.set(j,k)
  }
  let arms=0
  for(let j=g.first[i];j;j=g.next[j]){
   if(j===(i^1))continue
   ++examined
   const b=g.arc(j)
   assert.equal(junctionKey(b.w,b.from),key)
   assert.equal(a.w[5][a.to],b.x);assert.equal(a.w[5][a.to+1],b.z)
   const h=abs(y[i^1]-y[j]),angle=atan2(a.u*b.v-a.v*b.u,a.u*b.u+a.v*b.v)
   const use=foot||local||!wayOpen(b.w,b.m,transit)?o:transit
   let reason=!pass?9:denied[j]||(!turnOpen(a.w,a.to,a.m,b.w,b.m,context(s),use)?8:
    h>(foot?.34:1.8)?6:!foot&&abs(angle)>2.85&&a.id!==b.id?5:0)
   const lanes=reason?0:laneChoices(a.w,a.to,a.m,b.w,angle,use,b.m,context(s))
   if(!reason&&!lanes)reason=7
   if(!foot)turns.push(reason?0x8000|reason:lanes)
   if(reason){
    front[j]=max(front[j],reason)
    back[i]=max(back[i],reason)
    if(taken.has(j))throw Error('Unexpected turn '+[mode,i,j,reason])
    continue
   }
   if(!taken.has(j))throw Error('Lost turn '+[mode,i,j,context(s),lanes])
   const k=taken.get(j),t=to[k]
   taken.delete(j)
   assert.equal(d.lane[k],lanes)
   assert.equal(d.angle[k],Math.round(angle*10000)||0)
   assert.equal(context(t),foot||a.id===b.id?context(s):advanceTurn(context(s),b.id))
   const full=openLanes(a.w,a.m,use)
   assert(lanes>0&&lanes<0x8000&&!(lanes&~full))
   if(lanes!==full)++partial
   if(h>(foot?.340001:.0011))throw Error('Level gap '+[mode,i,j,h])
   if(abs(y[j])>.01)ramps++
   peak=max(peak,h)
   ++arms;++moves
   prev[j]=next[i]=1
   connect(i,j)
  }
  assert.equal(taken.size,0)
  if(arms>1)outlets++
  if(first[s+1]>first[s]&&last[s+1]>last[s])approaches++
 }
 assert.equal(moves,to.length)
 const blocked=new Uint8Array(n),why=[{},{}],isolated=new Map(),live=new Set(),short=[]
 for(let i=2;i<n;i++)if(open[i]){
  const a=g.arc(i),w=a.w
  if(a.l<.02)short.push([i,a.id,a.from,a.to])
  if(enter[i]||leave[i])live.add(root(i))
  status[i]|=prev[i]<<1|next[i]<<2
  if(!prev[i])blocked[i]=front[i]||1
  if(!next[i])blocked[i]|=(back[i]||1)<<4
  for(const side of [0,1]){
   const reason=blocked[i]>>(side*4)&15
   if(!reason)continue
   const name=reasons[reason]
   why[side][name]=(why[side][name]||0)+1
  }
  const key=foot?'walk':w.area?'parking':w[0]===6?'service':w[0]<=1?'fast':'street'
  const group=groups[key]??={arcs:0,core:0,both:0,in:0,out:0,neither:0,source:0,sink:0,solo:0,oneWay:0,cycle:0}
  ++group.arcs
  group[main[i]?'core':enter[i]?leave[i]?'both':'in':leave[i]?'out':'neither']++
  if(!prev[i])group.source++
  if(!next[i])group.sink++
  if(!prev[i]&&!next[i])group.solo++
  if(!open[i^1])group.oneWay++
  if(!main[i]&&d.sizes[d.component[i]]>1)group.cycle++
 }
 for(let i=2;i<n;i++)if(open[i]&&!live.has(root(i))){
  const k=root(i)
  isolated.set(k,(isolated.get(k)||0)+1)
 }
 for(let i=2;i<d.open.length;i++)assert.equal(reverse[i],last[i+1])
 const summary={n,entries:turns.length,count,states:result.states,examined,moves,partial,outlets,approaches,
  peakMM:Math.round(peak*1e6)/1000,ramps,weak:isolated.size,groups,why,short}
 console.log(mode,JSON.stringify(summary))
 return {summary,status,blocked,turns:Uint16Array.from(turns),islands:[...isolated]}
}
// XOR road-mode streams with the car ledger to avoid repeating the same
// permission and junction table three times. This is lossless.
function pack(q,reference){
 const row={summary:q.summary,islands:q.islands}
 for(const key of ['status','blocked','turns']){
  const a=q[key],b=reference?.[key]
  if(b)for(let i=0;i<a.length;i++)a[i]^=b[i]||0
  row[key]=encode(a)
 }
 return row
}
export function survey(expected){
 const data={now:zero,reasons}
 let car
 for(const mode of modes){
  const q=trace(mode)
  const row=pack(q,mode==='foot'?null:car)
  if(mode==='car')car=q
  if(expected){
   for(const key of ['blocked','status','turns'])assert(row[key]===expected[mode][key],mode+' '+key)
   assert.deepEqual(row.summary,expected[mode].summary)
   assert.deepEqual(row.islands,expected[mode].islands)
  }else data[mode]=row
 }
 if(expected){
  assert.deepEqual(expected.reasons,reasons)
  assert.equal(expected.now,zero)
 }
 return data
}
if(import.meta.main){
 const dir=process.argv[2]
 assert(dir)
 const data=survey()
 writeFileSync(join(dir,'roads-reach.json.gz'),gzipSync(JSON.stringify(data),{level:9}))
}
