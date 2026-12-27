// Directed Singapore routes. A state contains the incoming arc *and* the
// live history of via-way restrictions. The polyline follows actual lane
// offsets. Nothing here authorises a connection at a planar intersection.
import {db,nearby,junctionKey,track,footWays} from './sg-net.js'
import {routeOptions,wayOpen,openLanes,turnOpen,advanceTurn,controlOpen,laneChoices,deferredArrow,arrows,offset,activeWindows,permitted} from './sg-rights.js'
const {min,max,abs,cos,sin,atan2,hypot}=Math
const clamp=(x,a,b)=>max(a,min(b,x))
const firstLane=mask=>31-Math.clz32(mask&-mask)
const lastLane=mask=>31-Math.clz32(mask)
const banks=new WeakMap()
const graphStride=0x400000
// Even indices follow the source shape. The immediately adjacent odd
// index is the reverse arc. The graph is built on first routing request,
// avoiding a second array of JS objects for every individual vertex.
export function roadGraph(walk=false){
 let bank=banks.get(db)
 if(!bank){bank={};banks.set(db,bank)}
 const extra=walk&&db.walk
 const key=extra?'onFoot':'mobile'
 if(bank[key])return bank[key]
 const rows=extra?footWays():db.roads
 const ways=extra?db.roads.concat(rows):rows
 const base=new Uint32Array(ways.length+1)
 let count=2
 for(const w of rows){
  base[w[8]]=count
  count+=w[5].length-2
 }
 base[ways.length]=count
 if(count>graphStride)throw Error('Singapore route index overflow')
 const ids=new Uint32Array(count),first=new Uint32Array(count),next=new Uint32Array(count)
 const heads=new Map()
 for(const w of rows){
  const a=w[5],id=w[8]
  for(let j=0;j<a.length-2;j+=2){
   const i=base[id]+j
   ids[i]=ids[i+1]=id
   for(let dir=0;dir<2;dir++){
    const k=junctionKey(w,j+dir*2)
    next[i+dir]=heads.get(k)||0
    heads.set(k,i+dir)
   }
  }
 }
 for(const w of rows)for(let j=0;j<w[5].length-2;j+=2){
  const e=base[w[8]]+j
  first[e]=heads.get(junctionKey(w,j+2))
  first[e+1]=heads.get(junctionKey(w,j))
 }
 heads.clear()
 // Disconnected pedestrian compounds can be close in a straight line.
 // Prune them before a long search. Gates and level changes are still
 // checked at traversal, never opened by this undirected prefilter.
 let component
 if(extra){
  component=new Uint32Array(count)
  const work=new Uint32Array(count)
  for(let e=2;e<count;e+=2){
   if(component[e])continue
   let top=1
   work[0]=e
   component[e]=component[e+1]=e
   while(top){
    const i=work[--top]
    for(let j=i;j<=i+1;j++)for(let b=first[j];b;b=next[b]){
     if(component[b])continue
     component[b]=component[b^1]=e
     work[top++]=b&~1
    }
   }
  }
 }
 function arc(i){
  const id=ids[i],w=ways[id],m=i&1?-1:1
  const from=i-base[id]+(i&1),to=from+2*m,a=w[5]
  const x=a[from],z=a[from+1],dx=a[to]-x,dz=a[to+1]-z,l=hypot(dx,dz)
  return {i,id,w,from,to,m,x,z,u:l?dx/l:0,v:l?dz/l:0,l}
 }
 return bank[key]={ways,base,count,ids,first,next,component,arc}
}
export function nextArcs(graph,a,context,o,accept){
 const key=junctionKey(a.w,a.to)
 if(a.w.walk){
  if(!permitted(db.walk.gates.get(key),o.walking||o))return
 }else if(!o.areas&&!controlOpen(key,o))return
 for(let i=graph.first[a.i];i;i=graph.next[i]){
  if(i===(a.i^1))continue
  const w=graph.ways[graph.ids[i]],m=i&1?-1:1
  if(o.areas&&!controlOpen(key,o,a.w,w))continue
  if(a.w.area&&o.areas&&a.w.area!==o.startArea&&w.area!==a.w.area)continue
  if(!wayOpen(w,m,o)||!turnOpen(a.w,a.to,a.m,w,m,context,o))continue
  const b=graph.arc(i)
  if(abs(elevation(a,a.l)-elevation(b,0))>(o.bit===8?.34:1.8))continue
  const angle=atan2(a.u*b.v-a.v*b.u,a.u*b.u+a.v*b.v)
  // A virtual U-turn made from two disconnected carriageways happens
  // only if an explicit reversing slip or traffic island connects them.
  if(o.bit!==8&&abs(angle)>2.85&&a.id!==b.id)continue
  const lanes=laneChoices(a.w,a.to,a.m,w,angle,o,m,context)
  if(!lanes||!openLanes(w,m,o))continue
  const state=w===a.w||o.bit===8?context:advanceTurn(context,w[8])
  accept(b,state,lanes,angle)
 }
}
function elevation(a,t){
 const w=a.w
 if(w.walk){
  if(!Array.isArray(w.level))return w.level*.01
  const u=w.level[a.from/2],v=w.level[a.to/2]
  return (u+(v-u)*t/max(.01,a.l))*.01
 }
 if(!w.deck&&!w.b1Level)return 0
 const d=(w.offsets[min(a.from,a.to)/2]||0)+(a.m>0?t:a.l-t)
 if(!w.deck)return w.b1Level(d)
 let lo=0,hi=w.deck.length-1
 while(lo<hi){
  const j=(lo+hi)>>1,q=w.deck[j]
  if(q[5]+q[8]<d)lo=j+1
  else hi=j
 }
 const s=w.deck[lo]
 return s[6]+(s[7]-s[6])*clamp((d-s[8])/s[5],0,1)
}
function anchor(a,t,lane,o){
 const off=o.bit===8?0:offset(a.w,lane)
 return {x:a.x+a.u*t+a.v*off,z:a.z+a.v*t-a.u*off,h:atan2(a.u,-a.v),
  elev:elevation(a,t),road:a.id,m:a.m,lane}
}
// Route endpoints are projections onto one physical road. Do not silently
// change the chosen carriageway after a failed path search. If the caller
// supplies a road/heading/floor, respect it even when that means no route.
function settings(options){
 const o=options.bit?options:routeOptions(options)
 if(o.bit!==8||!db.walk||o.walking)return o
 return {...o,walking:{...o,scheduled:activeWindows(db.walk.windows,o.now)}}
}
// An aisle is a local destination, never a shortcut through a compound.
// Only an explicitly requested road ID can open its group of parking ways.
export function localAreas(o,from,to,ends){
 if(o.bit===8||o.local)return o
 const area=p=>db.roads[p?.road]?.area
 const startArea=area(from),goal=area(to)
 if(!startArea&&!goal&&!ends?.some(q=>area(q.point)))return o
 const areas=new Set([startArea,goal,...(ends||[]).map(q=>area(q.point))].filter(Boolean))
 return {...o,areas,startArea}
}
export function roadAnchor(p,options={}){
 const o=localAreas(settings(options),p)
 return nearest(roadGraph(o.bit===8),p,o,options.radius??35,options.limit).map(q=>q.point)
}
function nearest(graph,p,o,radius,limit=0){
 const ids=new Set()
 if(Number.isInteger(p.road))ids.add(p.road)
 else nearby(p.x,p.z,t=>{
  if(o.bit===8&&db.walk){for(const id of t.walkIds||[])ids.add(id)}
  else for(const s of t.r)ids.add(s[0])
 },1+Math.ceil(max(0,radius-40)/240))
 let best=Infinity
 const found=[]
 for(const id of ids){
  const w=graph.ways[id]
  if(!w||!graph.base[id])continue
  for(const m of [1,-1]){
   if(!wayOpen(w,m,o))continue
   const lanes=openLanes(w,m,o)
   if(!lanes)continue
   for(let i=graph.base[id]+(m<0?1:0);i<graph.base[id+1];i+=2){
    const a=graph.arc(i)
    if(a.l<.02)continue
    const dot=o.bit===8||p.h==null?1:sin(p.h)*a.u-cos(p.h)*a.v
    if(dot<.23)continue
    const dx=p.x-a.x,dz=p.z-a.z,t=clamp(dx*a.u+dz*a.v,0,a.l)
    const gap=hypot(dx-a.u*t,dz-a.v*t)
    if(gap>radius+w[1]*.05)continue
    const level=p.elev==null?0:abs(elevation(a,t)-p.elev)
    if(level>(o.bit===8?.34:1.6))continue
    const side=dx*a.v-dz*a.u
    let lane=-1,err=Infinity
    for(let mask=lanes;mask;mask&=mask-1){
     const j=firstLane(mask)
     if(p.lane!=null&&p.lane!==j)continue
     const diff=o.bit===8?0:abs(offset(w,j)-side)
     if(diff<err){lane=j;err=diff}
    }
    if(lane<0)continue
    const point=anchor(a,t,lane,o)
    const d=hypot(point.x-p.x,point.z-p.z)
    if(d>radius)continue
    const score=d+level*5+(1-dot)*5+(o.bit===8&&!w.walk&&w[0]!==7?3:0)
    if(!limit&&score>best+.01)continue
    if(!limit&&score<best-.01)found.length=0
    best=min(best,score)
    found.push({a,t,point,d,score})
   }
  }
 }
 if(limit){
  const distinct=new Set()
  return found.sort((a,b)=>a.score-b.score).filter(q=>{
   const key=q.a.id*2+Number(o.bit!==8&&q.a.m===-1)
   if(distinct.has(key))return false
   distinct.add(key)
   return true
  }).slice(0,limit)
 }
 return found.filter(r=>r.point.road===found[0]?.point.road)
}
function push(heap,item){
 let i=heap.length
 while(i){
  const p=(i-1)>>1
  if(heap[p].rank<=item.rank)break
  heap[i]=heap[p];i=p
 }
 heap[i]=item
}
function pop(heap){
 const top=heap[0],tail=heap.pop()
 if(heap.length){
  let i=0
  for(;;){
   let k=2*i+1
   if(k>=heap.length)break
   if(k+1<heap.length&&heap[k+1].rank<heap[k].rank)k++
   if(tail.rank<=heap[k].rank)break
   heap[i]=heap[k];i=k
  }
  heap[i]=tail
 }
 return top
}
function factor(w,o){
 if(o.bit===8)return w.walk||w[0]===7?1:1.18
 return w[0]===6?1.8:w[0]===5?1.23:w[0]===4?1.08:1
}
// Carry the choice across the near carriageway of a divided road.
// An unmarked bit of median cannot give every approach lane a free
// choice at the second stop line. 16 denotes two right turns making a U.
function pocket(a,b,angle,o,context){
 if(o.bit===8||a.w===b.w||b.w[7]>30)return null
 if(angle>.72&&angle<2.28&&b.w[2]>1&&!arrows(b.w,b.m)){
  const marks=arrows(a.w,a.m)
  if(marks?.some(v=>v&8)&&marks.some(v=>v&4))return {marks,kind:16}
 }
 const marks=deferredArrow(a.w,a.to,a.m,b.w,b.m,angle,o,context)
 return marks&&{marks,kind:0}
}
const direction=(pending,angle)=>pending&16?(angle>.72?8:4):abs(angle)<.48?2:angle<0?1:4
const finish=a=>a.to===(a.m===1?a.w[5].length-2:0)
export function roadRoute(from,to,options={}){
 const o=localAreas(settings(options),from,to,options.ends)
 const graph=roadGraph(o.bit===8)
 // A caller can supply a list of pre-checked kerbs or pedestrian
 // connections. Only those explicit, lane-specific candidates compete.
 function anchors(choices,target){
  if(!choices)return nearest(graph,target,o,options.radius??35)
  return choices.flatMap(({point,penalty=0},index)=>nearest(graph,point,o,.26)
   .map(q=>({...q,index,penalty})))
 }
 const src=anchors(options.starts,from),dst=anchors(options.ends,to)
 if(!src.length||!dst.length)return null
 const goals=new Map(),components=new Set()
 let margin=0
 for(const d of dst){
  if(!goals.has(d.a.i))goals.set(d.a.i,[])
  goals.get(d.a.i).push(d)
  if(graph.component)components.add(graph.component[d.a.i])
  margin=max(margin,hypot(d.point.x-to.x,d.point.z-to.z))
 }
 const maxMetres=options.maxMetres??Infinity
 const heap=[],seen=new Map()
 let answer=null,limit=Infinity,visited=0
 function offer(a,context,prev,angle,lanes,pending=0,start=0,srcPoint=null,initial=0,srcIndex){
  const g=(prev?.cost||initial)+(o.bit===8?0:abs(angle)*3)
  const meters=prev?.metres||0
  const f=factor(a.w,o)
  if(goals.has(a.i))for(const d of goals.get(a.i)){
   const estimate=g+(d.t-start)*f+(d.penalty||0)
   if(d.t<start||estimate>=limit||meters+d.t-start>maxMetres)continue
   limit=estimate
   answer={a,prev,angle,lanes,start,end:d.t,srcPoint,dstPoint:d.point,srcIndex,dstIndex:d.index}
  }
  const metres=meters+a.l-start
  // Only the initial approach is committed to the driver's current lane.
  // After a legal detour the same arc and turn history may be reached
  // from another lane. Do not prune this return as the starting state.
  const cost=g+(a.l-start)*f,arc=a.i+graphStride*context
  const initialLane=from.lane!=null&&(!prev||prev.initialLane&&a.w===prev.a.w&&a.from===prev.a.to)
  const key=(arc*32+pending)*(initialLane?-1:1)
  if(cost>=limit||metres>maxMetres||cost>=(seen.get(key)??Infinity))return
  const dx=a.w[5][a.to]-to.x,dz=a.w[5][a.to+1]-to.z
  // The snapped terminal may differ from the caller's coordinate.
  const rank=cost+max(0,hypot(dx,dz)-margin-12)
  if(rank>=limit)return
  seen.set(key,cost)
  push(heap,{a,context,prev,cost,key,pending,initialLane,metres,rank,angle,lanes,start,end:a.l,srcPoint,srcIndex})
 }
 for(const {a,t,point,penalty,index}of src){
  if(graph.component&&!components.has(graph.component[a.i]))continue
  offer(a,o.bit===8?0:advanceTurn(0,a.id),null,0,0,0,t,point,penalty,index)
 }
 while(heap.length){
  const q=pop(heap)
  if(q.rank>=limit)break
  if(q.cost!==seen.get(q.key))continue
  visited++
  nextArcs(graph,q.a,q.context,o,(b,at,lanes,angle)=>{
   if(q.pending&&finish(q.a)&&!(q.pending&direction(q.pending,angle)))return
   let available=lanes
   if(q.initialLane){
    // A shape point is not a new opportunity to change lanes. Use the
    // same minimum approach length as the ambient driving policy.
    const n=q.prev?min(12,max(0,Math.floor((q.metres-15)/12))):0
    const low=max(0,from.lane-n),high=min(15,from.lane+n)
    available&=((1<<(high+1))-1)^((1<<low)-1)
    if(!available)return
   }
   const choice=pocket(q.a,b,angle,o,q.context)
   let pending=q.a.w===b.w?q.pending:0
   if(choice){
    pending=choice.kind
    for(let j=0;j<choice.marks.length;j++)if(available&1<<j)pending|=choice.marks[j]||15
   }
   offer(b,at,q,angle,lanes,pending)
  })
 }
 if(!answer)return null
 const path=lanePath(answer,o)
 return path&&{...path,visited}
}
function lanePath(tail,o){
 const chain=[]
 for(let q=tail;q;q=q.prev)chain.push(q)
 chain.reverse()
 const legs=[],path=[]
 const choices=chain.map((q,i)=>chain[i+1]?.lanes??openLanes(q.a.w,q.a.m,o))
 for(let i=0;i<chain.length-2;i++){
  const next=chain[i+1]
  if(!next.pending||chain[i].a.w===next.a.w)continue
  let last=i+1
  while(last+1<chain.length&&chain[last+1].a.w===next.a.w)last++
  if(last+1===chain.length||!finish(chain[last].a))continue
  const prior=chain[i]
  const intent=pocket(prior.a,next.a,next.angle,o,prior.context)
  if(!intent)continue
  const needed=direction(next.pending,chain[last+1].angle)
  const mask=intent.marks.reduce((bits,k,j)=>!k||k&needed?bits|1<<j:bits,0)
  choices[i]&=mask
  if(!choices[i])return null
  // The marked turn pockets feed the corresponding outer lanes of
  // the short connector. Keep parallel turning vehicles in lane order.
  if(needed!==2){
   const slots=lastLane(choices[i])-firstLane(choices[i])+1
   for(let j=i+1;j<=last;j++){
    const first=needed===1?firstLane(choices[j]):max(0,lastLane(choices[j])-slots+1)
    choices[j]&=((1<<slots)-1)<<first
   }
  }
 }
 let lane=tail.dstPoint.lane
 for(let i=chain.length-1;i>=0;i--){
  const {a,start,end}=chain[i],next=chain[i+1],angle=next?.angle??0
  const mask=choices[i]
  if(!(mask&(1<<lane)))lane=angle>.38?lastLane(mask):firstLane(mask)
  if(i===0&&chain[i].srcPoint.lane!=null&&mask&(1<<chain[i].srcPoint.lane))lane=chain[i].srcPoint.lane
  legs.push({id:a.id,from:a.from,to:a.to,m:a.m,metres:end-start,lane,choices:mask,
   turn:angle,start,end,arc:a.i})
 }
 legs.reverse()
 // Do not guide a driver out of a valid pocket at an unmarked shape
 // point, then back in again. Keep the chosen parallel track through
 // the junction, including the short section between two right turns.
 for(let i=0;i<legs.length;){
  const b=legs[i]
  let common=b.choices,j=i+1
  while(j<legs.length&&legs[j].id===b.id)common&=legs[j++].choices
  if(common&&i&&chain[i].pending&&j<legs.length){
   const a=legs[i-1],shift=lastLane(a.choices)-a.lane
   const preferred=max(firstLane(common),lastLane(common)-shift)
   if(common&1<<preferred)b.lane=preferred
  }
  if(j===legs.length)common&=1<<tail.dstPoint.lane
  if(common&1<<b.lane)for(let k=i+1;k<j;k++)legs[k].lane=b.lane
  i=j
 }
 function add(x,z){
  if(path.length&&hypot(x-path.at(-2),z-path.at(-1))<.05)return
  path.push(x,z)
 }
 const start=chain[0].srcPoint,end=tail.dstPoint
 add(start.x,start.z)
 for(let i=0;i<chain.length-1;i++){
  const a=chain[i].a,b=chain[i+1].a
  const x=a.w[5][a.to],z=a.w[5][a.to+1]
  if(o.bit===8){add(x,z);continue}
  const u=offset(a.w,legs[i].lane),v=offset(b.w,legs[i+1].lane)
  const dot=a.u*b.u+a.v*b.v
  // The intersection of two offset lines keeps both approaches a full
  // lane apart. Bound mitres at very acute turns and short splitter islands.
  const denom=1+max(-.3,dot)
  const dx=(a.v*u+b.v*v)/denom,dz=-(a.u*u+b.u*v)/denom
  const scale=min(1,max(abs(u),abs(v))*1.46/max(.01,hypot(dx,dz)))
  add(x+dx*scale,z+dz*scale)
 }
 add(end.x,end.z)
 const seg=track(path)
 return seg.length?{path,seg,total:seg.total,legs,start,end,startIndex:chain[0].srcIndex,endIndex:tail.dstIndex}:null
}
