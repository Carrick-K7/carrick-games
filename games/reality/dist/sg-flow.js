// Ambient traffic follows connected OSM ways. A path is extended at nodes,
// never recycled at the end of a short way. Only simulated traffic queues.
import {indexSignals,signalPhase} from './sg-signals.js'
import {recordArc} from './sg-running.js'
import {db,nearby,roadPitch,junctionKey} from './sg-net.js'
import {nanyangFlare,atPioneerBox,pioneerBox} from './sg-ntu-turns.js'
const {min,max,sin,cos,abs,hypot,round,atan2}=Math
const node=(x,z)=>round(x*10)+round(z*10)*1000000
let pool=[],lastTime=-1,next=0,previous=null,serial=0,random=4036
let lights=new Map()
const rand=()=>((random=Math.imul(random,1664525)+1013904223>>>0)/4294967296)
const routable=w=>w[0]<=5&&!(w[3]&16)&&(!(w[3]&4)||w.tunnel)&&w[1]>=38&&((w[3]&1)||w[2]>1)
export {signalPhase}
export function prepareFlow(){
 indexSignals(db.signals)
 lights.clear()
 for(const s of db.signals)lights.set(node(s[0],s[1]),s)
 pool=[];previous=null;lastTime=-1;next=0;serial=0;random=4036
}
function continuation(leg){
 const {w,m,u,v}=leg,a=w[5]
 let j=leg.j
 // Consecutive source nodes less than 10 cm apart can share a rendered
 // position. Traverse the zero-length edge on this way only.
 while(j+2*m>=0&&j+2*m<a.length&&a[j]===a[j+2*m]&&a[j+1]===a[j+2*m+1])j+=2*m
 const x=a[j],z=a[j+1]
 const join=junctionKey(w,j),list=db.joints.get(join)
 const ring=w.sg[8]==='roundabout'
 let best=-Infinity,choice=null
 function consider(b,start,d){
  const p=b[5],k=start+d*2
  if(k<0||k>=p.length||d<0&&b[3]&1)return
  const dx=p[k]-x,dz=p[k+1]-z,L=hypot(dx,dz)
  if(L<.02)return
  const dot=(dx*u+dz*v)/L
  const exit=ring&&b.sg[8]!=='roundabout'
  if(dot<(exit?-.83:-.39))return
  // Continuously taking the straightest segment locks every car on the
  // circulating lane. Choose an exit and count actual branches, not nodes.
  const leave=exit&&(leg.exits>=1||rand()<.51)
  const rank=dot*2.3+(b[4]&&w[4]===b[4]?.65:0)-abs(w[0]-b[0])*.26+(list?rand()*.85:0)+(leave?6:0)
  if(rank>best){best=rank;choice={w:b,m:d,j:k,x,z,l:L,u:dx/L,v:dz/L}}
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
 if(choice&&ring)choice.exits=(leg.exits||0)+Number(passed)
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
function lane(w,m,band){
 const count=w[3]&1?w[2]:m===1?w.sg[15]||Math.ceil(w[2]/2):w[2]-(w.sg[15]||Math.ceil(w[2]/2))
 const right=band&&count>1&&(w[3]&1||w[2]>=4)?1:0
 return w[1]*.05-(right+.5)*w[1]*.1/w[2]
}
function extend(a){
 let k=0
 while(!a.end&&a.total<a.d+145&&k++<80){
  const p=a.next
  if(!p){a.end=true;return}
  const b=continuation(p)
  const x=p.w[5][p.j],z=p.w[5][p.j+1]
  const r=lane(p.w,p.m,a.band)+nanyangFlare(x,z,p.u,p.v)
  const diff=b?lane(b.w,b.m,a.band)+nanyangFlare(x,z,b.u,b.v):r
  const target=b?min(r+.9,max(r-.9,diff)):r
  // The lane at a roundabout mouth is offset by the full approach
  // width. Averaging with the ring's zero offset makes opposite cars
  // turn into the same centre point and then block each other.
  const leave=b&&(p.w.sg[8]==='roundabout'&&b.w.sg[8]!=='roundabout'||(p.w[3]&1)&&!(b.w[3]&1))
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
   const leg={x:a.x1,z:a.z1,u:(xx-a.x1)/l,v:(zz-a.z1)/l,l,start:a.total,end:a.total+l,light,w:p.w,crossing}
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
   a.legs.push(leg)
   a.total+=l;a.x1=xx;a.z1=zz
  }
  a.next=b
 }
}
// Reserve a junction before the front axle enters it. Cars already in the
// intersection leave before a conflicting turn is admitted. Keep opposing
// straight-through movements and parallel queues independent.
function junctionQueues(pool,time){
 const crossings=new Map()
 for(const a of pool){
  a.giveWay=Infinity
  let island=null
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
   crossings.get(p.crossing).push({a,p,d,hold,inside,approach})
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
  list.sort((x,y)=>Number(y.d<8)-Number(x.d<8)||Number(y.inside)-Number(x.inside)||
   (x.approach?.queuedAt??time)-(y.approach?.queuedAt??time)||
   x.a.w[0]-y.a.w[0]||x.hold-y.hold||x.a.id-y.a.id)
  for(let i=1;i<list.length;i++){
   const {a,p,inside,d}=list[i]
   // Keep the first stop line when entering. Even with priority through
   // a divided road, a blocked car must not roll into an occupied far
   // crossing as its own leader starts to move.
   if(inside&&d<8)continue
   const hold=inside?d-8.8:list[i].hold
   for(let j=0;j<i;j++){
    const q=list[j]
    if(q.a===a||inside&&!q.inside||!q.inside&&q.hold>2&&q.a.v<1)continue
    // A stopped follower cannot reserve a second node beyond the
    // leading vehicle. Otherwise right of way can cycle between the
    // follower, crossing traffic and the leader at the far stop line.
    if(q.d>=8&&q.a.v<.35&&waitingForLeader(q.a))continue
    // A follower may be committed to an earlier node on a split road.
    // It never owns the exit ahead of the front car in its own lane.
    const dx=q.a.x-a.x,dz=q.a.z-a.z
    if(cos(a.h-q.a.h)>.88&&dx*sin(a.h)-dz*cos(a.h)<-.1&&abs(dx*cos(a.h)+dz*sin(a.h))<2.15)continue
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
// The front bumper changes lanes first. Follow the actual curve through a
// merge and project the body onto both vehicles' axes, not a centre ray.
export function coachGap(a,b,preview){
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
 const beside=along<0&&facing>.98&&a.v<5.5&&abs(b.v)<4.2
 const W=beside?1.34:1.51,L=beside?6.42:6.67,w=beside?1:1.04,l=beside?2.49:2.55
 const upper=min(a.total-a.d,34,along+14)
 for(let k=max(0,along-12);k<upper;k+=beside?.25:1){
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
 a.w=leg.w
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
    for(const m of (w[3]&1?[1]:[-1,1]))offers.push({s,t,m,score:d+rand()*126-forward*.3+w[0]*9})
   }
  }
 },2)
 offers.sort((a,b)=>a.score-b.score)
 let added=0
 for(const v of offers){
  if(pool.length>=38||added>=(initial?38:5))break
  const p=pathFrom(v.s,v.t,v.m)
  if(!p)continue
  const band=rand()>.48||!!p.w.sg[3],r=lane(p.w,p.m,band)+nanyangFlare(p.x,p.z,p.u,p.v)
  const x=p.x+p.v*r,z=p.z-p.u*r
  if(atPioneerBox(x,z)&&!(p.w[3]&6))continue
  if(pool.some(a=>hypot(a.x-x,a.z-z)<(a.w===p.w?17:9)))continue
  const a={id:++serial,band,x1:x,z1:z,d:0,next:p,total:0,legs:[],end:false,v:4+rand()*4,pace:.7+.26*rand(),elev:.073,brake:false}
  extend(a)
  if(a.total<51)continue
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
 // At a dead end the car stays stopped until it leaves the visible area.
 pool=pool.filter(a=>hypot(c.x-a.x,c.z-a.z)<390)
 if(spawn||time>next){seed(c,spawn,time,obstacles);next=time+.94}
 const others=[...pool,...obstacles,c]
 while(dt>0){
  const h=min(dt,.1);dt-=h
  junctionQueues(pool,time)
  for(const a of pool){
   extend(a)
   const w=a.w,speed=(w.sg[0]||[82,66,53,47,42,32][w[0]])/3.6*a.pace
   let target=speed,remaining=min(a.giveWay,a.end?a.total-a.d:1e3)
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
    if(a.v<.35&&facing>.93&&gap<4.2){
     if(ahead<.53)a.release=time+.28
     if(time<a.release)target=0
    }
    if(gap<2)remaining=min(remaining,max(0,gap))
    target=min(target,max(0,ahead+(gap-2.2)*.66),max(0,gap*.74))
   }
   target=min(target,Math.sqrt(max(0,4.65*remaining)))
   a.brake=target<a.v-.32||target<.5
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
 }
 return pool
}
