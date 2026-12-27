// Ambient traffic follows connected OSM ways. A path is extended at nodes,
// never recycled at the end of a short way. Only simulated traffic queues.
import {indexSignals,signalPhase} from './sg-signals.js'
import {mergeQueues} from './sg-merge.js'
import {recordArc} from './sg-running.js'
import {db,nearby,roadPitch,junctionKey,drivingDeck,inBlock} from './sg-net.js'
import {oneDirection,routeOptions,advanceTurn,turnOpen,controlOpen,wayOpen,openLanes,laneChoices,offset,arrows,deferredArrow} from './sg-rights.js'
import {localNow} from './sg-dispatch.js'
import {nanyangFlare,atPioneerBox,pioneerBox} from './sg-ntu-turns.js'
const {min,max,sin,cos,abs,hypot,round,atan2}=Math
const node=(x,z)=>round(x*10)+round(z*10)*1000000
let pool=[],lastTime=-1,next=0,previous=null,serial=0,random=4036
let lights=new Map(),rules,minute
function selectLane(mask,lane){
 if(mask&(1<<lane))return lane
 for(let i=1;i<=24;i++){
  if(lane>=i&&mask&(1<<(lane-i)))return lane-i
  if(lane+i<25&&mask&(1<<(lane+i)))return lane+i
 }
 return -1
}
function updateAccess(now){
 const stamp=Math.floor(now/60000)
 if(stamp===minute)return
 minute=stamp
 rules=routeOptions({mode:'car',now})
 // A time change must also apply to the future legs already buffered by
 // an approaching vehicle. It may clear its current lane, but must stop
 // before a newly closed gate, lane or turning movement.
 for(const a of pool){
  a.restrictedAt=Infinity
  for(let i=0;i<a.legs.length;i++){
   const p=a.legs[i],b=a.legs[i+1]
   if(p.end<=a.d)continue
   if(p.start>a.d&&(!wayOpen(p.w,p.m,rules)||!(openLanes(p.w,p.m,rules)&(1<<p.lane)))){
    a.restrictedAt=p.start-4;break
   }
   if(b&&(!controlOpen(junctionKey(p.w,p.j),rules)||!turnOpen(p.w,p.j,p.m,b.w,b.m,p.context,rules))){
    a.restrictedAt=p.end-4;break
   }
  }
 }
}
const rand=()=>((random=Math.imul(random,1664525)+1013904223>>>0)/4294967296)
const routable=w=>!w.spur&&w[0]<=5&&!(w[3]&16)&&(!(w[3]&4)||w.tunnel)&&w[1]>=38&&(oneDirection(w)||w[2]>1)
export {signalPhase}
export function prepareFlow(){
 indexSignals(db.signals)
 lights.clear();minute=undefined
 for(const s of db.signals)lights.set(node(s[0],s[1]),s)
 pool=[];previous=null;lastTime=-1;next=0;serial=0;random=4036
}
function continuation(leg,probe){
 const {w,m,u,v}=leg,a=w[5]
 let j=leg.j
 // Consecutive source nodes less than 10 cm apart can share a rendered
 // position. Traverse the zero-length edge on this way only.
 while(j+2*m>=0&&j+2*m<a.length&&a[j]===a[j+2*m]&&a[j+1]===a[j+2*m+1])j+=2*m
 const x=a[j],z=a[j+1]
 const join=junctionKey(w,j),list=db.joints.get(join)
 if(!controlOpen(join,rules))return null
 const ring=w.sg[8]==='roundabout'
 let best=-Infinity,choice=null
 function consider(b,start,d,excluded=0){
  if(probe&&choice)return
  const p=b[5],k=start+d*2
  if(k<0||k>=p.length||d<0&&b[3]&1)return
  const dx=p[k]-x,dz=p[k+1]-z,L=hypot(dx,dz)
  if(L<.02)return
  const dot=(dx*u+dz*v)/L
  const exit=ring&&b.sg[8]!=='roundabout'
  if(dot<(exit?-.83:-.39)||!wayOpen(b,d,rules)||!turnOpen(w,j,m,b,d,leg.context,rules))return
  const angle=atan2(u*dz-v*dx,dx*u+dz*v)
  const final=j===(m===1?w[5].length-2:0)
  if(leg.pending&&final&&!(leg.pending&(abs(angle)<.48?2:angle<0?1:4)))return
  const allowed=laneChoices(w,j,m,b,angle,rules,d,leg.context),out=openLanes(b,d,rules)
  if(!(allowed&~excluded)||!out)return
  const lane=selectLane(allowed&~excluded,leg.lane),change=abs(lane-leg.lane)
  // A short approach cannot accommodate a last-second lane change. A
  // driver already in the wrong lane must take another legal exit.
  if(change&&leg.l<15+12*change)return
  // At a widening section retain the closest physical lane. Keeping
  // index zero when both turn pockets open would force a left turn.
  const near=round((.5-offset(w,lane)*10/b[1])*b[2]-.5)
  const low=31-Math.clz32(allowed&-allowed),high=31-Math.clz32(allowed)
  const last=31-Math.clz32(out)
  const aligned=high-low===last?lane-low:angle<-.68?0:angle>.68?last:near
  const merge=selectLane(out,max(0,min(last,aligned)))
  const pending=leg.pending&&!final?leg.pending:deferredArrow(w,j,m,b,d,angle,rules,leg.context)?.[lane]
  const candidate={w:b,m:d,j:k,x,z,l:L,u:dx/L,v:dz/L,lane:merge,pending,
   context:b===w?leg.context:advanceTurn(leg.context,b[8]),entry:lane}
  // A slip can become bus-only beyond the first surveyed section.
  // Check for a continuous legal path before committing to the split.
  // This never bypasses the controls at any intermediate vertex.
  if(probe){
   if(probe.metres<=L||probe.depth>=55||continuation(candidate,{metres:probe.metres-L,depth:probe.depth+1}))choice=candidate
   return
  }
  if(list?.length>2&&L<165&&!continuation(candidate,{metres:165-L,depth:1})){
   // At a closure, the nearest lane can end at a blocked through arrow
   // beyond the splitter. Try another legal entry on this approach.
   // Keep the full 15 + 12 m per lane and never skip a restricted arc.
   return consider(b,start,d,excluded|1<<lane)
  }
  // Continuously taking the straightest segment locks every car on the
  // circulating lane. Choose an exit and count actual branches, not nodes.
  const leave=exit&&(leg.wanted!=null?(leg.exits||0)>=leg.wanted:leg.exits>=1||rand()<.51)
  const rank=dot*2.3+(b[4]&&w[4]===b[4]?.65:0)-abs(w[0]-b[0])*.26+(list?rand()*.85:0)+(leave?6:0)
  const value=rank-change*.7
  if(value>best){
   best=value
   choice=candidate
  }
  if(exit)passed=true
 }
 let passed=false
 consider(w,j,m)
 if(list)for(let k of new Set(list)){
  const b=db.roads[k]
  if(b===w||!routable(b))continue
  const p=b[5]
  for(let i=0;i<p.length;i+=2)if(p[i]===x&&p[i+1]===z&&junctionKey(b,i)===join){
   consider(b,i,1);consider(b,i,-1)
  }
 }
 if(!probe&&choice&&choice.w.sg[8]==='roundabout'){
  if(ring){
   choice.exits=(leg.exits||0)+Number(passed)
   choice.wanted=leg.wanted
  }else{
   const aim=arrows(w,m)?.[choice.entry]
   choice.wanted=aim===1?0:aim===2?1:aim===4?2:null
  }
 }
 return choice
}
function pathFrom(s,t,m){
 const [id,x,z,u,v,,, ,start]=s,w=db.roads[id],a=w[5]
 const at=start+t
 let l=0,leg
 for(let j=2;j<a.length;j+=2){
  const length=hypot(a[j]-a[j-2],a[j+1]-a[j-1])
  if(length>=.02&&l+length>=at-.001){
   const k=j-(m===1?0:2)
   leg={w,x:x+u*t,z:z+v*t,u:m*u,v:m*v,m,j:k,l:m===1?length+l-at:at-l}
   break
  }
  l+=length
 }
 return leg
}
function bend(q,k){
 // A quadratic curve is tangent to both lane centre lines. Use the
 // same continuous motion for collision forecasts and the rendered car.
 const t=.5+.5*k/q.r
 return [q.x+q.r*(t*t*q.u-(1-t)*(1-t)*q.a),q.z+q.r*(t*t*q.v-(1-t)*(1-t)*q.b)]
}
function corner(prev,p){
 if(!prev||prev.change||p.change)return
 const dot=prev.u*p.u+prev.v*p.v
 if(dot>.987||dot<-.83)return
 let r=min(10.5,prev.l*.44,p.l*.44,6.2*Math.sqrt(2*(1-dot))/(1+dot))
 const deck=p.w.deck?.find(s=>p.from<=s[8]+s[5])
 const y=deck?deck[6]+(deck[7]-deck[6])*max(0,min(1,(p.from-deck[8])/deck[5])):0
 for(;r>.38;r*=.71){
  const q={x:p.x,z:p.z,a:prev.u,b:prev.v,u:p.u,v:p.v,r}
  let clear=true
  for(let j=0,n=Math.ceil(2*r/.8);j<=n&&clear;j++){
   const [x,z]=bend(q,r*(2*j/n-1))
   if(inBlock(x,z,y)||!drivingDeck(x,z,y,atan2(p.u,-p.v)))clear=false
  }
  if(clear){prev.outCurve=p.inCurve=q;return}
 }
}
// Only a continuous one-way street whose lane count actually drops.
// A fork and a turn pocket have their own lane arrows and entry rules.
function narrows(w,j){
 if(!(w[3]&1)||w[2]<2||!w[4]||j!==w[5].length-2)return false
 const ids=db.joints.get(junctionKey(w,j))
 if(ids?.length!==2)return false
 const b=db.roads[ids[0]===w[8]?ids[1]:ids[0]]
 return b!==w&&b[4]===w[4]&&b[3]&1&&b[2]<w[2]&&b[1]<w[1]&&junctionKey(b,0)===junctionKey(w,j)
}
function extend(a){
 let k=0
 while(!a.end&&a.total<a.d+145&&k++<80){
  const p=a.next
  if(!p){a.end=true;return}
  const b=continuation(p)
  const x=p.w[5][p.j],z=p.w[5][p.j+1]
  const lane=b?.entry??p.lane
  const r=offset(p.w,lane)+nanyangFlare(x,z,p.u,p.v,p.w[8])
  const diff=b?offset(b.w,b.lane)+nanyangFlare(x,z,b.u,b.v,b.w[8]):r
  const target=b?min(r+.9,max(r-.9,diff)):r
  // The lane at a roundabout mouth is offset by the full approach
  // width. Averaging with the ring's zero offset makes opposite cars
  // turn into the same centre point and then block each other.
  // Finish a lane reduction at the new width, rather than leaving
  // the outside lane halfway across the narrower downstream link.
  const taper=b&&p.l>22&&narrows(p.w,p.j)&&p.u*b.u+p.v*b.v>.98
  const leave=taper||b&&(p.w.sg[8]==='roundabout'&&b.w.sg[8]!=='roundabout'||(p.w[3]&1)&&!(b.w[3]&1))
  const enter=b&&(p.w.sg[8]!=='roundabout'&&b.w.sg[8]==='roundabout'||!(p.w[3]&1)&&(b.w[3]&1))
  // On a right-angle bend the bisector of the lane offsets is too short:
  // intersect the two offsets so that the two directions retain their width.
  const dot=b?p.u*b.u+p.v*b.v:1,scale=1/(1+max(-.33,dot))
  const xx=x+(leave?b.v*diff:enter?p.v*r:(p.v*r+(b?.v??p.v)*target)*scale)
  const zz=z-(leave?b.u*diff:enter?p.u*r:(p.u*r+(b?.u??p.u)*target)*scale)
  const l=hypot(xx-a.x1,zz-a.z1)
  if(l>.02){
   const light=lights.get(node(x,z))
   const key=junctionKey(p.w,p.j),junction=db.joints.get(key)
   const crossing=junction?.length>2?key:null
   const leg={x:a.x1,z:a.z1,u:(xx-a.x1)/l,v:(zz-a.z1)/l,l,start:a.total,end:a.total+l,light,w:p.w,crossing,
    m:p.m,j:p.j,lane,fromLane:p.lane,context:p.context}
   if(taper||p.lane!==lane)leg.change=(taper?diff:offset(p.w,lane))-offset(p.w,p.lane)
   // Two entry lanes can feed a single circulating lane. A pair of cars
   // heading in parallel at the give-way line will then meet nose to nose.
   if(enter&&b.w.sg[8]==='roundabout'&&b.w[2]===1&&p.w[2]>1)leg.funnel=true
   if(atPioneerBox(x,z)&&!(p.w[3]&6)){
    if(!a.island||leg.end-a.island.last>40){
     a.island={...pioneerBox,start:leg.end,h:atan2(leg.u,-leg.v),through:true}
    }
    // Record the entire movement, including the exit from the last
    // signal node. A turn onto a PIE slip road still needs the whole box.
    a.island.through&&=p.w[0]===2&&b?.w[0]===2&&b.w[4]===p.w[4]
    leg.box=a.island;a.island.last=leg.end
    leg.crossing=pioneerBox
   }else if(light){
    // Multiple signal nodes can mark one divided intersection. A vehicle
    // committed to entering on green cannot queue inside the yellow box
    // for the far carriageway. Set the hold point on the approach arm.
    if(!a.box||leg.end-a.box.last>23||leg.end-a.box.start>44){
     a.box={start:leg.end,stop:crossing?16:6.7,light,h:atan2(leg.u,-leg.v)}
    }
    leg.box=a.box;a.box.last=leg.end
   }
   if(crossing&&leg.crossing!==pioneerBox){
    // A divided crossing often has two successive centreline nodes only
    // 10–20 m apart. Check both before entering. A second stop at the
    // far node would leave the vehicle across the first stream of traffic.
    if(!a.junction||leg.end-a.junction.start>29||leg.end-a.junction.last>23){
     a.junction={start:leg.box?.start??leg.end,stop:leg.box?.stop??10.4}
    }
    leg.junction=a.junction
    a.junction.last=leg.end
   }
   if(p.w.deck){
    leg.to=p.w.offsets[p.j/2]??p.w[7]
    leg.from=leg.to-p.l*p.m
   }
   corner(a.legs.at(-1),leg)
   a.legs.push(leg)
   a.total+=l;a.x1=xx;a.z1=zz
  }
  a.next=b
 }
}
// Reserve a junction before the front axle enters it. Cars already in the
// intersection leave before a conflicting turn is admitted. Keep opposing
// straight-through movements and parallel queues independent.
// The stopping point and the commitment test must use the same line.
// A car 8.02 m from the far node of a split junction had already passed
// the 8.8 m yield line, but was still told to stop for a car at the near
// node which was itself waiting for it. Keep the full braking distance.
const yieldLine=8.8
const committed=d=>d<yieldLine-1e-6
// Same stopped-leader corridor as stepTraffic. A crossing car can be
// within that gap even after its neighbour crossed the 8.8 m line.
function stoppedBehind(a,b){
 const x=b.x-a.x,z=b.z-a.z,u=sin(a.h),v=cos(a.h)
 const ahead=x*u-z*v
 return ahead>.1&&ahead<=6.55+2.2&&abs(x*v+z*u)<=1.97&&abs(a.elev-b.elev)<=2.4
}
export function junctionQueues(pool,time,others=[]){
 const crossings=new Map()
 for(const a of pool){
  a.giveWay=Infinity
  let island=null,occupied=null
  for(const p of a.legs){
   const grouped=p.crossing===pioneerBox
   const d=(grouped?p.box.start:p.end)-a.d
   if(d>42)break
   if(!p.crossing||(grouped?p.box.last-a.d:d)< -3.9)continue
   if(grouped){
    if(island===p.box)continue
    island=p.box
   }
   // A queue at a red light must wait outside the conflict zone. If the
   // front axle already entered, keep its right to clear the junction.
   const approach=p.junction||p.box
   const hold=approach?approach.start-a.d-approach.stop:d-10.4
   const inside=hold<(p.box?-2.4:-.35)
   // Both lanes stop at the same painted line before the PIE ramps.
   // Measure waiting time on red too. An older vehicle ID can belong to
   // a car that arrived later and must not keep winning successive greens.
   if(approach&&hold<=.6)approach.queuedAt??=time
   const stopped=p.box&&!inside&&!signalPhase(...p.box.light,p.box.h,time)
   if(stopped)break
   if(!crossings.has(p.crossing))crossings.set(p.crossing,[])
   // A car straddling the near node needs to clear it before a driver
   // still on its yield line can claim the exit of the same junction.
   if(approach&&committed(d))occupied=p
   const clearing=occupied&&(occupied.junction||occupied.box)===approach&&occupied.crossing
   crossings.get(p.crossing).push({a,p,d,hold,inside,approach,clearing})
  }
 }
 const obstructed=new Map()
 function waitingForLeader(a){
  if(!obstructed.has(a))obstructed.set(a,pool.some(b=>{
   if(a===b||b.v>=.35||abs(a.elev-b.elev)>2.4||cos(b.h-a.h)<.93)return false
   const dx=b.x-a.x,dz=b.z-a.z,d=dx*sin(a.h)-dz*cos(a.h)
   return d>.1&&d<10.75&&abs(dx*cos(a.h)+dz*sin(a.h))<1.97
  }))
  return obstructed.get(a)
 }
 for(const list of crossings.values()){
  if(list.length<2)continue
  // Every node of one crossing uses the same priority. Sorting by the
  // distance to each node separately creates circular waits on split roads.
  list.sort((x,y)=>Number(committed(y.d))-Number(committed(x.d))||Number(y.inside)-Number(x.inside)||
   (x.approach?.queuedAt??time)-(y.approach?.queuedAt??time)||
   x.a.w[0]-y.a.w[0]||x.hold-y.hold||x.a.id-y.a.id)
  for(let i=1;i<list.length;i++){
   const {a,p,inside,d,clearing}=list[i]
   // Keep the first stop line when entering. Even with priority through
   // a divided road, a blocked car must not roll into an occupied far
   // crossing as its own leader starts to move.
   if(inside&&committed(d))continue
   const hold=inside?d-yieldLine:list[i].hold
   for(let j=0;j<i;j++){
    const q=list[j]
    if(q.a===a||inside&&!q.inside||!q.inside&&q.hold>2&&q.a.v<1)continue
    // Break a reciprocal stop only at the exit yield line. A moving
    // driver may still need its full braking distance. The other car
    // could itself be clearing a different node on the way here.
    if(inside&&clearing&&q.inside&&hold<=1e-6&&!committed(q.d)&&
     a.v===0&&q.a.v===0&&q.a.legs.some(e=>e.crossing===clearing&&
      e.end<q.p.end&&(abs(e.end-q.a.d-yieldLine)<=1e-6||stoppedBehind(q.a,a))))continue
    // A stopped follower cannot reserve a second node beyond the
    // leading vehicle. Otherwise right of way can cycle between the
    // follower, crossing traffic and the leader at the far stop line.
    if(!committed(q.d)&&q.a.v<.35&&waitingForLeader(q.a))continue
    // A car stopped behind a coach at the previous entrance cannot
    // reserve this one against a closer driver already at the line.
    // Only use actual stationary bodies here, never a bus forecast.
    if(q.inside&&q.d>d&&hold<=1e-6&&!committed(q.d)&&q.a.v===0&&
     others.some(b=>b.spec==='bus'&&b.v===0&&coachGap(q.a,b)===0))continue
    // A follower may be committed to an earlier node on a split road.
    // It never owns the exit ahead of the front car in its own lane.
    const dx=q.a.x-a.x,dz=q.a.z-a.z
    if(cos(a.h-q.a.h)>.88&&dx*sin(a.h)-dz*cos(a.h)<-.1&&abs(dx*cos(a.h)+dz*sin(a.h))<2.15)continue
    // A car circulating in the ring cannot yield to the next entrance.
    // The shared-lane reservation below still protects the car in front.
    if(p.w?.sg?.[8]==='roundabout')continue
    if(p.crossing===pioneerBox){
     // Straight traffic keeps its own carriageway in both directions.
     // The ordinary following gap controls cars in the same lane. Making
     // each car wait for all four through lanes to clear served only one
     // or two cars per green and backed the queues into the previous fork.
     if(p.box.through&&q.p.box.through)continue
     a.giveWay=min(a.giveWay,max(0,hold))
     break
    }
    if(p.u*q.p.u+p.v*q.p.v>.94&&!(p.funnel&&q.p.funnel&&a.band!==q.a.band))continue
    // Divided intersections have two sets of opposing through lanes. Both
    // queues can occupy the central island at once. Waiting for the other
    // queue to vacate it would lock both approaches through every green.
    if(p.u*q.p.u+p.v*q.p.v<-.94&&separateLanes(a,p,q.a,q.p))continue
    a.giveWay=min(a.giveWay,max(0,hold))
    break
   }
  }
 }
}
function at(a,d){
 const p=a.legs.find(e=>e.end>=d)??a.legs.at(-1)
 const t=min(p.l,max(0,d-p.start))
 if(p.inCurve&&t<p.inCurve.r)return bend(p.inCurve,t)
 if(p.outCurve&&p.l-t<p.outCurve.r)return bend(p.outCurve,t-p.l)
 if(p.change){
  const f=t/p.l,k=max(0,min(1,(f-.07)*1.65)),w=p.change*(k*k*(3-2*k)-f)
  return [p.x+p.u*t+p.v*w,p.z+p.v*t-p.u*w]
 }
 return [p.x+p.u*t,p.z+p.v*t]
}
function separateLanes(a,p,b,q){
 // Test both sides of the crossing, retaining priority where a turn cuts
 // across oncoming traffic even if the current headings are parallel.
 for(let ds=-6;ds<=6;ds+=2){
  const [x,z]=at(a,p.end+ds),[u,v]=at(b,q.end-ds)
  if((x-u)*p.v-(z-v)*p.u<2.48)return false
 }
 return true
}
// The current heading of a turning car can point straight at the front
// car of the opposing queue. A stopped car yielding at a junction is not
// a leader if our entire swept rectangle clears its side. Use the actual
// curved path and the same two-axle pose as the moving vehicle.
export function clearsStoppedQueue(a,b,dist){
 const c=cos(b.h),s=sin(b.h),limit=min(a.total-a.d,dist+7)
 for(let d=0;d<=limit;d+=.25){
  const t=a.d+d,[x,z]=at(a,t),[x0,z0]=at(a,t-1.75),[x1,z1]=at(a,t+2.45)
  const u=x*.7+.15*(x0+x1)-b.x,v=z*.7+.15*(z0+z1)-b.z
  const angle=atan2(x1-x0,z0-z1)-b.h
  if(abs(u*c+v*s)<1.07+1.07*abs(cos(angle))+2.58*abs(sin(angle)))return false
 }
 return true
}
// The front bumper changes lanes first. Follow the actual curve through a
// merge and project the body onto both vehicles' axes, not a centre ray.
export function coachGap(a,b,preview,horizon=34){
 const dx=b.x-a.x,dz=b.z-a.z
 if(abs(dx)>65||abs(dz)>65||abs(a.elev-b.elev)>2.4)return Infinity
 const side=cos(b.h),nose=sin(b.h),along=dx*sin(a.h)-dz*cos(a.h)
 if(along< -9.6)return Infinity
 // Only release an opposing car once the whole coach projects outside
 // its lane. At an oblique crossing the tail can still be in front of
 // the car even when the centre of the coach is already 6 m away.
 const facing=cos(a.h-b.h)
 if(along<3.5&&facing<-.5){
  const lateral=abs(dx*cos(a.h)+dz*sin(a.h))
  if(lateral>1.04+1.51*abs(facing)+6.67*abs(sin(a.h-b.h)))return Infinity
 }
 const reserve=preview?.conflict(a)
 if(reserve){
  const horizon=min(24,a.total-a.d)
  for(let k=0;k<horizon;k+=1.3){
   const [x,z]=at(a,a.d+k),[x0,z0]=at(a,a.d+k-1.75),[x1,z1]=at(a,a.d+k+2.45)
   if(reserve({x:x*.7+(x0+x1)*.15,z:z*.7+(z0+z1)*.15,h:atan2(x1-x0,z0-z1),elev:a.elev}))return max(0,k-2.3)
  }
 }
 // A slow car already passing the centre of a coach may have a safe
 // exit even though the extra margin for a new merge is gone. Sample the
 // entire path more closely in that case, keeping at least the full 12.5 m
 // by 2.55 m bus and 4.90 m by 1.94 m car envelopes plus clearance.
 // On a bend a car can already be beyond the coach's centre while
 // the two tangents diverge by 12–18 degrees. Permit this exit only
 // past the rear axle, with a stationary coach and a full sweep.
 const exiting=along< -2.45&&facing>.94&&facing<=.98&&a.v<5.5&&abs(b.v)<.16
 const beside=exiting||along<0&&facing>.98&&a.v<5.5&&abs(b.v)<4.2
 // A stopped bus at a signal can also be passed crosswise. Once the
 // car is inside that crossing, use the same physical safety margins
 // and trace the full bend. Keep checking any active bus reservation.
 // An oblique oncoming lane can clear that same stopped nose. Only
 // use the close sweep if the entire coach is outside the car's lane.
 const oblique=facing<=-.5&&abs(dx*cos(a.h)+dz*sin(a.h))>
  1+1.34*abs(facing)+6.42*abs(sin(a.h-b.h))
 const crossing=(abs(facing)<.5&&abs(along)<9&&a.v<4.2||
  oblique&&abs(along)<14&&a.v<5.5)&&abs(b.v)<.16
 const close=beside||crossing
 const upper=min(a.total-a.d,horizon,along+14)
 // A car beginning a tight turn beside a stopped bus can sweep its
 // rear corner across the margin for less than 20 cm of travel. Check
 // the bend before the heading changes, while the driver can still wait.
 const turning=exiting||beside&&abs(b.v)<.2&&a.legs.some(e=>e.outCurve&&e.end>=a.d-2.5&&e.end<a.d+upper+3)
 const W=close?1.34:1.51,L=turning?6.46:close?6.42:6.67,w=close?1:1.04,l=close?2.49:2.55
 const step=turning?.05:crossing?.125:beside?.25:1
 for(let k=max(0,along-12);k<upper;k+=step){
  const [x,z]=at(a,a.d+k)
  if(abs(x-b.x)>11||abs(z-b.z)>11)continue
  const [x0,z0]=at(a,a.d+k-1.75),[x1,z1]=at(a,a.d+k+2.45)
  const u=x*.7+(x0+x1)*.15-b.x,v=z*.7+(z0+z1)*.15-b.z,h=atan2(x1-x0,z0-z1)
  const s=abs(sin(h-b.h)),c=abs(cos(h-b.h))
  if(abs(u*side+v*nose)>W+l*s+w*c||abs(u*nose-v*side)>L+l*c+w*s)continue
  if(abs(u*cos(h)+v*sin(h))>w+L*s+W*c||abs(u*sin(h)-v*cos(h))>l+L*c+W*s)continue
  return max(0,k-1.63)
 }
 return Infinity
}
function pose(a){
 const [x,z]=at(a,a.d),[x0,z0]=at(a,a.d-1.75),[x1,z1]=at(a,a.d+2.45)
 a.x=x*.7+x0*.15+x1*.15;a.z=z*.7+z0*.15+z1*.15
 a.h=atan2(x1-x0,z0-z1)
 const leg=a.legs.find(e=>e.end>=a.d)??a.legs.at(-1)
 a.w=leg.w;a.lane=leg.lane;a.band=leg.lane>0
 // Remain on the chosen flyover even when an at-grade road is closer.
 // At crossings a nearest-road query could put a car below its own deck.
 a.elev=.073;a.pitch=0
 if(leg.w.deck){
  const at=leg.from+(leg.to-leg.from)*min(1,max(0,(a.d-leg.start)/leg.l))
  const deck=leg.w.deck
  const seg=deck.find(s=>at<=s[8]+s[5])||deck.at(-1)
  a.elev+=seg[6]+(seg[7]-seg[6])*max(0,min(1,(at-seg[8])/seg[5]))
  a.pitch=roadPitch(seg,a.h)
 }
}
function seed(c,initial,time,obstacles){
 const offers=[]
 nearby(c.x,c.z,o=>{
  for(let s of o.r){
   const [id,x,z,u,v,l]=s,w=db.roads[id]
   if(!routable(w)||w[0]===5&&(!w[4]||w[2]<2)||l<5)continue
   const n=Math.ceil(l/65)
   for(let i=0;i<n;i++){
    const t=(i+.13+rand()*.74)*l/n,dx=x+u*t-c.x,dz=z+v*t-c.z
    const d=hypot(dx,dz),forward=dx*sin(c.h)-dz*cos(c.h)
    if(d>350||d<(initial?14:forward>0?258:141))continue
    for(const m of (w[3]&1?[1]:[-1,1])){
     const score=d+rand()*126-forward*.3+w[0]*9
     if(wayOpen(w,m,rules)&&openLanes(w,m,rules))offers.push({s,t,m,score})
    }
   }
  }
 },2)
 offers.sort((a,b)=>a.score-b.score)
 let added=0
 for(const v of offers){
  if(pool.length>=38||added>=(initial?38:5))break
  const p=pathFrom(v.s,v.t,v.m)
  if(!p)continue
  const pick=rand(),band=pick>.48||!!p.w.sg[3]
  const outer=pick>.74&&p.w[2]>2&&narrows(p.w,p.w[5].length-2)
  p.lane=selectLane(openLanes(p.w,p.m,rules),outer?p.w[2]-1:band&&(p.w[3]&1||p.w[2]>=4)?1:0)
  p.context=advanceTurn(0,p.w[8])
  const r=offset(p.w,p.lane)+nanyangFlare(p.x,p.z,p.u,p.v,p.w[8])
  const x=p.x+p.v*r,z=p.z-p.u*r
  if(atPioneerBox(x,z)&&!(p.w[3]&6))continue
  if(pool.some(a=>hypot(a.x-x,a.z-z)<(a.w===p.w?17:9)))continue
  const a={id:++serial,band,x1:x,z1:z,d:0,next:p,total:0,legs:[],end:false,v:4+rand()*4,pace:.7+.26*rand(),elev:.073,brake:false}
  extend(a)
  if(a.total<51||a.end)continue
  pose(a)
  if(obstacles.some(b=>abs(b.elev-a.elev)<2.4&&hypot(b.x-a.x,b.z-a.z)<12))continue
  pool.push(a);added++
 }
}
export function stepTraffic(c,time,obstacles=[],preview,now,forecasts){
 const spawn=!previous||hypot(c.x-previous.x,c.z-previous.z)>120||time<lastTime
 let dt=spawn?0:min(.36,time-lastTime)
 previous={x:c.x,z:c.z};lastTime=time
 if(spawn)pool=[]
 updateAccess(now??localNow())
 // At a dead end the car stays stopped until it leaves the visible area.
 pool=pool.filter(a=>hypot(c.x-a.x,c.z-a.z)<390)
 if(spawn||time>next){seed(c,spawn,time,obstacles);next=time+.94}
 const others=[...pool,...obstacles,c]
 // A flow reset can put a car close to a yield line. Apply the same
 // safe speed at the initial pose, without advancing the simulation.
 let initial=spawn
 while(initial||dt>0){
  const h=min(dt,.1);dt-=h
  junctionQueues(pool,time,others)
  mergeQueues(pool,at)
  for(const a of pool){
   extend(a)
   const w=a.w,speed=(w.sg[0]||[82,66,53,47,42,32][w[0]])/3.6*a.pace
   let target=speed,remaining=min(a.giveWay,a.end?a.total-a.d:1e3,max(0,(a.restrictedAt??Infinity)-a.d))
   if(w.sg[8]==='roundabout')target=min(target,5.4)
   const u=sin(a.h),v=-cos(a.h)
   for(const p of a.legs){
    if(p.end<a.d)continue
    if(p.end-a.d>max(51,a.v*4))break
    if(p.box&&p.box.start===p.end){
     const gap=p.box.start-a.d-p.box.stop
     const phase=signalPhase(...p.box.light,p.box.h,time)
     if(gap>=-2.4&&(!phase||phase===1&&gap>a.v*1.3-2.2))remaining=min(remaining,max(0,gap))
    }
    if(p.u*u+p.v*v<.76)target=min(target,4.35+(p.end-a.d)*.23)
   }
   for(const b of others){
    if(b===a||abs((b.elev??.07)-a.elev)>2.4)continue
    if(b.spec==='bus'){
     remaining=min(remaining,coachGap(a,b,b===c?preview:forecasts?.get(b)))
     continue
    }
    const dx=b.x-a.x,dz=b.z-a.z,dist=dx*u+dz*v
    if(dist<=.1||dist>48||abs(dx*v-dz*u)>1.97)continue
    const gap=dist-(b.y!=null?4:6.55)
    const facing=cos(a.h-(b.h||0)),ahead=max(0,(b.v||0)*facing)
    // A stopped queue moves from its head. Each following driver first
    // sees the preceding car move, then releases the brake. This prevents
    // the whole line accelerating in the same physics step as the green.
    if(facing<-.5&&dist<14&&b.v<.35&&b.giveWay<.25&&clearsStoppedQueue(a,b,dist))continue
    if(a.v<.35&&facing>.93&&gap<4.2){
     if(ahead<.53)a.release=time+.28
     if(time<a.release)target=0
    }
    if(gap<2)remaining=min(remaining,max(0,gap))
    target=min(target,max(0,ahead+(gap-2.2)*.66),max(0,gap*.74))
   }
   target=min(target,Math.sqrt(max(0,4.65*remaining)))
   a.brake=target<a.v-.32||target<.5
   if(initial){a.v=min(a.v,target);continue}
   a.v=min(a.v+1.92*h,max(a.v-5*h,target))
   const step=max(0,min(a.v*h,remaining,a.total-a.d))
   if(step<.01*h)a.v=0
   const facing=a.h
   a.d+=step;pose(a)
   const delta=atan2(sin(a.h-facing),cos(a.h-facing))
   recordArc(a,step,delta,2.7)
   const turn=step>1e-4?atan2(2.7*delta,step):0
   a.steer=(a.steer||0)+min(1,9*h)*(min(.55,max(-.55,turn))-(a.steer||0))
   while(a.legs.length>1&&a.legs[0].end<a.d-4)a.legs.shift()
  }
  initial=false
 }
 return pool
}
