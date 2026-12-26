// A state is an incoming directed edge AND the active OSM turn history.
// The first graph.count indices start a fresh history on that edge. Other
// approaches yielding a distinct live restriction get another state.
// The result arrays project these states back onto the original edge IDs.
import {db,junctionKey} from '../dist/sg-net.js'
import {roadGraph,nextArcs} from '../dist/sg-directions.js'
import {routeOptions,wayOpen,openLanes,advanceTurn,activeWindows,controlOpen} from '../dist/sg-rights.js'

export function components(options={}){
 const o=options.bit?{...options}:routeOptions(options)
 const onFoot=o.bit===8
 if(onFoot&&!db.walk)throw Error('Call indexGuidance(walk) before the pedestrian survey')
 if(onFoot)o.walking={...o,scheduled:activeWindows(db.walk.windows,o.now)}
 const graph=roadGraph(onFoot)
 const transit=o.local&&!onFoot?{...o,local:false}:o
 const {count,ways,ids}=graph
 const initial=new Uint32Array(ways.length)
 if(!onFoot)for(const w of ways)initial[w[8]]=advanceTurn(0,w[8])
 const extra=[],why=[],seen=new Map()
 const append=(i,context)=>{
  if(context===initial[ids[i]])return i
  const key=i+context*0x400000
  const past=seen.get(key)
  if(past!=null)return past
  const state=count+extra.length
  seen.set(key,state);extra.push(i);why.push(context)
  return state
 }
 const forward=[],starts=[],allowed=[],local=[],stop=[],lane=[],angles=[]
 let total=0
 const base=state=>state<count?state:extra[state-count]
 const context=state=>state<count?initial[ids[state]]:why[state-count]
 const record=options.record
 for(let state=2;state<count+extra.length;state++){
  starts[state]=forward.length
  const i=base(state),w=ways[ids[i]],m=i&1?-1:1
  if(!wayOpen(w,m,o)||!openLanes(w,m,o))continue
  allowed[state]=1
  ++total
  const a=graph.arc(i)
  if(transit!==o){
   if(!wayOpen(w,m,transit))local[state]=1
   if(!controlOpen(junctionKey(w,a.to),transit))stop[state]=1
  }
  const add=(b,after,mask,angle)=>{
   forward.push(append(b.i,after))
   if(record){
    lane.push(mask)
    angles.push(Math.round(angle*10000))
   }
  }
  if(transit===o||local[state]||stop[state])nextArcs(graph,a,context(state),o,add)
  else{
   // Keep the public approach's lane decision independent of a private
   // driveway that only becomes available when that driveway is the goal.
   nextArcs(graph,a,context(state),transit,add)
   nextArcs(graph,a,context(state),o,(b,after,mask,angle)=>{
    if(!wayOpen(b.w,b.m,transit))add(b,after,mask,angle)
   })
  }
 }
 const n=count+extra.length
 starts[n]=forward.length
 allowed.length=n
 const first=Uint32Array.from(starts),to=Uint32Array.from(forward)
 const open=Uint8Array.from(allowed),destination=Uint8Array.from(local),gate=Uint8Array.from(stop)
 const last=new Uint32Array(n+1),from=new Uint32Array(to.length)
 for(const state of to)++last[state+1]
 for(let i=1;i<=n;i++)last[i]+=last[i-1]
 const pos=last.slice()
 for(let state=2;state<n;state++){
  for(let k=first[state];k<first[state+1];k++){
   if(!open[to[k]])throw Error('Transition into closed way '+base(to[k]))
   from[pos[to[k]]++]=state
  }
 }
 // Kosaraju on the through network only. An aisle or a destination-only
 // gate must not unite two otherwise disconnected public streets.
 const mark=new Uint8Array(n),stack=new Uint32Array(n),order=new Uint32Array(n)
 pos.set(last)
 let length=0
 for(let start=2;start<n;start++){
  if(!open[start]||destination[start]||mark[start])continue
  stack[0]=start;mark[start]=1
  let top=1
  while(top){
   const i=stack[top-1]
   let next=0
   while(pos[i]<last[i+1]){
    const j=from[pos[i]++]
    if(!gate[j]&&!mark[j]&&!destination[j]){next=j;break}
   }
   if(next){mark[next]=1;stack[top++]=next}
   else{order[length++]=i;--top}
  }
 }
 const component=new Uint32Array(n),sizes=[0]
 let largest=0
 while(length){
  const root=order[--length]
  if(component[root])continue
  const id=sizes.length
  stack[0]=root;component[root]=id
  let top=1,size=0
  while(top){
   const i=stack[--top]
   ++size
   if(gate[i])continue
   for(let k=first[i];k<first[i+1];k++){
    const j=to[k]
    if(component[j]||destination[j])continue
    component[j]=id
    stack[top++]=j
   }
  }
  sizes.push(size)
  if(size>sizes[largest])largest=id
 }
 const main=new Uint8Array(count),enter=new Uint8Array(count),leave=new Uint8Array(count)
 const reach=(head,edge,target,reverse)=>{
  mark.fill(0)
  let top=0
  for(let i=2;i<n;i++){
   if(!largest||component[i]!==largest)continue
   main[base(i)]=1
   stack[top++]=i;mark[i]=1
  }
  // First visit every public connection; only then follow optional
  // terminal access. A local-only link can never reopen the next public
  // carriageway to a driver who would have to cross a car park.
  let tail=0
  while(top){
   const i=stack[--top]
   target[base(i)]=1
   for(let k=head[i];k<head[i+1];k++){
    const j=edge[k]
    if(mark[j]===1)continue
    if(destination[j]||gate[reverse?j:i]){
     if(!mark[j]){mark[j]=2;order[tail++]=j}
    }else{mark[j]=1;stack[top++]=j}
   }
  }
  for(let k=0;k<tail;k++){
   const i=order[k]
   if(mark[i]===2)stack[top++]=i
  }
  while(top){
   const i=stack[--top]
   target[base(i)]=1
   for(let k=head[i];k<head[i+1];k++){
    const j=edge[k]
    if(mark[j]||!destination[j])continue
    if(ways[ids[base(i)]].area!==ways[ids[base(j)]].area)continue
    mark[j]=2;stack[top++]=j
   }
  }
 }
 reach(first,to,enter,false)
 reach(last,from,leave,true)
 const result={graph,open:open.subarray(0,count),main,enter,leave,largest,size:sizes[largest],
  states:total,movements:to.length,components:sizes.length-1}
 if(record)result.detail={base,context,first,to,last,from,open,gate,destination,component,sizes,
  lane:Uint32Array.from(lane),angle:Int16Array.from(angles)}
 return result
}
