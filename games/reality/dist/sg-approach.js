// Distances are measured along the service path, including the inside of
// a turn. Looking down a single forward ray misses cross traffic at bends.
import {nearby,point,busHeight} from './sg-net.js'
import {coachGap,signalPhase} from './sg-flow.js'
import {signalGroup} from './sg-signals.js'
import {terminalStopOffset,terminalGate} from './sg-terminals.js'
const {abs,min,max,cos,sin,sqrt,atan2}=Math
const signals=new WeakMap(),committed=new WeakMap()
export function stopLines(b){
 if(signals.has(b.seg))return signals.get(b.seg)
 const lines=[],corners=[]
 let previous
 for(const seg of b.seg){
  const {x,z,u,v,l,start}=seg
  nearby(x,z,tile=>{
   for(const [a,c] of tile.s){
    const dx=a-x,dz=c-z,d=dx*u+dz*v
    // A signal beside an outer bend can project beyond the previous
    // segment and before this one. The common vertex is then the nearest
    // point. Confirm it against the crossing or entrance below.
    const corner=d<0&&previous&&dx*previous.u+dz*previous.v>0&&dx*dx+dz*dz<(terminalGate(a,c)?81:20.25)
    if(!corner&&(d<0||d>l||abs(dx*v-dz*u)>9))continue
    const at=start+(corner?0:d)
    if(abs(busHeight(b,at))>1.2)continue
    const h=point(b.seg,at-10).h
    ;(corner?corners:lines).push({x:a,z:c,d:at,h})
   }
  },1+Math.floor(l/240))
  previous=seg
 }
 for(const corner of corners){
  const group=signalGroup(corner.x,corner.z)
  // At a mapped single-head entrance the gate confirms the corner.
  // Preserve the two-head check at ordinary junctions.
  if(terminalGate(corner.x,corner.z)||group&&lines.some(q=>q.d>corner.d&&q.d-corner.d<30&&
   (q.x!==corner.x||q.z!==corner.z)&&signalGroup(q.x,q.z)===group)){
   // At a kink, arc length overstates the actual nose clearance. Reserve
   // four metres ahead of a 12.5 m coach, measured on its heading.
   const p=lookahead(b,0,corner.d-10.5)
   const along=(corner.x-p.x)*p.s-(corner.z-p.z)*p.c
   corner.back=min(3,max(0,10.25-along))
   lines.push(corner)
  }
 }
 lines.sort((a,c)=>a.d-c.d)
 // Multiple nodes on the effective stop line and the far crossing of a
 // junction should latch a single decision before entering the junction.
 const result=lines.filter((p,i)=>!i||p.d-lines[i-1].d>36)
 for(const q of result){
  const back=terminalStopOffset(q.x,q.z)
  if(back)q.back=max(q.back||0,back)
 }
 signals.set(b.seg,result)
 return result
}
const slow=gap=>gap<=.12?0:min(gap*1.3,sqrt(4.4*gap))
export function lightLimit(b,c,t){
 if(b.reverseEnd&&b.at<b.reverseEnd||c.elev>2||c.elev< -1)return Infinity
 const line=stopLines(b).find(q=>q.d>b.at+7.2)
 if(!line||line.d>b.at+69)return Infinity
 const gap=line.d-b.at-10.5-(line.back||0)
 const pass=committed.get(b)
 if(pass&&(pass.line!==line||b.at<pass.at-.01))committed.delete(b)
 if(committed.has(b)||gap< -1.5)return Infinity
 const phase=signalPhase(line.x,line.z,line.h,t)
 if(phase===2||phase===1&&gap<c.v*1.4+.6){
  if(gap<max(.8,c.v*1.25))committed.set(b,{line,at:b.at})
  return Infinity
 }
 return slow(max(0,gap))
}
function lookahead(b,dist,a=b.at+dist){
 const p=point(b.seg,a),u=point(b.seg,a+5.1),v=point(b.seg,a-4.7)
 const h=atan2(u.x-v.x,v.z-u.z)
 return {x:p.x*.61+(u.x+v.x)*.195,z:p.z*.61+(u.z+v.z)*.195,
  h,s:sin(h),c:cos(h),dist,elev:.072+busHeight(b,a)}
}
// Project both rectangles on all four axes. Cars parallel to a coach on
// the adjacent lane do not need to stop behind its rear bumper.
function touches(q,p,pad=0){
 const dx=p.x-q.x,dz=p.z-q.z
 if(abs(dx)>14||abs(dz)>14||abs(q.elev-p.elev)>2.4)return false
 const l=(p.spec==='bus'?6.37:2.59)+pad,w=(p.spec==='bus'?1.36:1.05)+pad
 const s=abs(sin(p.h-q.h)),c=abs(cos(p.h-q.h))
 return abs(dx*q.c+dz*q.s)<1.42+l*s+w*c&&abs(dx*q.s-dz*q.c)<6.58+l*c+w*s&&
  abs(dx*cos(p.h)+dz*sin(p.h))<w+6.58*s+1.42*c&&abs(dx*sin(p.h)-dz*cos(p.h))<l+6.58*c+1.42*s
}
export function busPreview(c,b){
 if(!b||b.finished||b.reverseEnd&&b.at<b.reverseEnd||c.elev<0)return
 const forecast=[]
 const reach=min(b.total-b.at,max(42,c.v*c.v/4.2+12))
 // Look far enough ahead to brake, but only hold cross traffic over the
 // distance the coach can actually enter. A stopped 179 on St 63 used to
 // reserve the next road 42 m ahead. That held the 258 across a car queue
 // whose tail in turn blocked the 179. Keep the physical boxes at all times.
 const reserve=min(reach,14+abs(c.v)*2.4+c.v*c.v/4.2)
 for(let i=0;i<reach;i++){
  const q=lookahead(b,i+1+Math.floor(b.at)-b.at)
  // During a manual turn the front corner can still be over the previous
  // lane after the route tangent has turned. Start at the real chassis and
  // blend its current steering arc into the route over one wheelbase.
  if(!b.auto&&q.dist<5.92){
   const turn=Math.tan(c.steer||0)*q.dist/5.92,t=1-q.dist/5.92
   const h=c.h+turn-q.h
   q.x+=(c.x+sin(c.h+turn*.5)*q.dist-q.x)*t
   q.z+=(c.z-cos(c.h+turn*.5)*q.dist-q.z)*t
   q.h+=atan2(sin(h),cos(h))*t
   q.s=sin(q.h);q.c=cos(q.h)
  }
  // A hand-steered turn can tighten after the coach commits. The rear
  // overhang sweeps outwards, beyond the centreline-based preview.
  if(!b.auto&&q.dist<=reserve){
   const turn=sin(q.h-c.h)
   if(abs(turn)>.18)q.swing=turn
  }
  forecast.push(q)
 }
 // Yield before the front overhang sweeps across the opposing lane on
 // a right turn. A car committed to crossing must be allowed to leave.
 // Testing only its present position lets both vehicles enter together.
 function priority(p){
  if(!p.legs||cos(p.h-c.h)>-.86||sin((forecast[15]?.h??c.h)-c.h)<.63)return
  const u=sin(p.h),v=-cos(p.h),dx=c.x-p.x,dz=c.z-p.z
  const ahead=dx*u+dz*v,side=dx*v-dz*u
  if(ahead<0||ahead>55||side>-.1||side< -9)return
  // A slight bend upstream can aim the car away from the stop point.
  // Check the actual two-axle path while there is still room to stop
  // before the front of the coach swings out across the opposing lane.
  if(ahead>18&&p.v>2){
   const horizon=min(54,4.4*p.v+8)
   if(ahead>horizon+8)return
   for(let i=0;i<min(forecast.length,16);i++){
    if(coachGap(p,forecast[i],null,horizon)<Infinity)return slow(i-3.4)
   }
   return
  }
  if(ahead>33)return
  // The upstream vehicle keeps priority until its rear is past the turn.
  // Do not claim a crossing 30 m ahead against an unrelated straight lane.
  const reach=max(8,2*p.v+2)
  for(let i=0;i<min(forecast.length,16);i++){
   const q=forecast[i],k=(q.x-p.x)*u+(q.z-p.z)*v
   const margin=1.04+1.51*abs(cos(q.h-p.h))+6.67*abs(sin(q.h-p.h))
   if(k< -5||k>reach+8||abs((q.x-p.x)*v-(q.z-p.z)*u)>margin)continue
   return slow(i-3.4)
  }
 }
 return {
  forecast,priority,
  // Suppress new merges into a turning coach's swept lane. A vehicle
  // already in that lane must be allowed to leave it first.
  conflict(p){
   const dx=p.x-c.x,dz=p.z-c.z
   if(abs(dx)>65||abs(dz)>65||abs(c.elev-p.elev)>2.4)return
   const along=dx*sin(c.h)-dz*cos(c.h)
   // A car already alongside the front corner can leave the junction
   // before the back of the coach swings out. Holding it here can also
   // trap the following queue across the exit of the bend.
   if(priority(p)!=null)return
   if(along> -6&&along<11&&cos(p.h-c.h)<-.94)return
   if(along>0&&forecast.some(q=>touches(q,p,.38)))return
   // Do not reserve the far side against a car that is already crossing.
   // It still has to stop for the coach's actual body in coachGap.
   if(along>13&&p.legs?.some(l=>l.box?l.box.start-l.box.stop<p.d-2.4&&l.box.last>p.d-5:
    l.crossing&&l.end-p.d<8&&l.end-p.d> -4))return
   if(along>5&&cos(p.h-c.h)>.89)return
   return position=>{
    for(let i=0;i<forecast.length;i++){
     const q=forecast[i]
     if(q.dist>reserve)break
     if(touches(q,position,.38))return true
     if(q.swing&&abs(cos(position.h-q.h))<.72){
      const x=position.x-q.x,z=position.z-q.z
      if(x*q.s-z*q.c<0&&(x*q.c+z*q.s)*q.swing<0&&
       touches(q,position,.38+min(1.25,2.65*abs(q.swing))))return true
     }
    }
    return false
   }
  }
 }
}
export function busApproach(c,b,vehicles,time,preview=busPreview(c,b)){
 if(!preview)return Infinity
 b.following=Infinity
 const leaving=b.auto&&b.index>0&&b.at-b.list?.[b.index-1]?.d<85
 let limit=lightLimit(b,c,time)
 const {forecast}=preview,reach=forecast.length
 for(const p of vehicles){
  const dx=p.x-c.x,dz=p.z-c.z
  const offset=dx*sin(c.h)-dz*cos(c.h)
  if(dx*dx+dz*dz>(reach+14)**2||abs(p.elev-c.elev)>3.2||offset< -7)continue
  limit=min(limit,preview.priority?.(p)??Infinity)
  const facing=cos(c.h-p.h)
  if(offset< -1&&facing>-.6)continue
  // A car ahead on the inside lane needs room for its rear corner to
  // swing out. Keep its exit clear before the bus reaches the bend.
  const side=dx*cos(c.h)+dz*sin(c.h)
  // A moving car can be in front of a coach leaving its stop before
  // it intersects the sampled path on a bend. Ease off progressively
  // through busTick, preserving the separate hard limit for a hazard.
  if(leaving&&p.legs&&p.v>.5&&offset>9&&offset<34&&facing>.75&&abs(side)<2.7){
   const room=offset-13.2-.72*c.v+4*max(0,abs(side)-1.3)
   b.following=min(b.following,max(0,p.v*facing+.57*room))
  }
  const inside=p.legs&&offset>0&&offset<19&&facing>.96&&abs(side)>2.37&&abs(side)<3.8&&
   p.legs.find(e=>e.end>p.d&&e.start<p.d+13&&Math.sign(side)*(e.u*cos(c.h)+e.v*sin(c.h))>.7)
  // Test up to the turn, not just the first few metres ahead of a car
  // that may still be queuing. Do not yield if it cannot already clear
  // this coach. That would put both vehicles into a mutual wait.
  const sweep=inside&&max(4.3,inside.start-p.d+1)
  const passing=sweep&&coachGap(p,c)>sweep
  // Parallel entries can feed one circulating lane. Leave a saloon
  // already ahead room to turn, or our rear corner can sweep into it
  // after our nose has stopped it halfway through the merge.
  const merge=p.legs&&offset>0&&offset<19&&abs(side)>2.37&&abs(side)<5&&
   p.legs.find(e=>e.funnel&&e.end>p.d-2.45&&e.end-p.d<14&&e.u*sin(c.h)-e.v*cos(c.h)>.89)
  const entry=merge&&max(4.3,merge.end-p.d+2.45)
  let yielding=entry&&coachGap(p,c)>entry
  for(let i=0;i<reach;i++){
   const q=forecast[i]
   if(yielding&&q.dist<offset+6.06&&coachGap(p,{...q,v:c.v})<=entry){
    // Use service braking while the car is still on the other lane.
    // The direct body check below keeps its hard stop.
    const pace=slow(q.dist-4.8)
    if(b.auto)b.following=min(b.following,pace)
    else limit=min(limit,pace)
    yielding=false
   }
   if(!touches(q,p)&&!(passing&&q.dist<offset+3&&coachGap(p,{...q,v:c.v})<=sweep))continue
   limit=min(limit,slow(i-(cos(p.h-q.h)<.85?4.8:1.65)))
   break
  }
 }
 return limit
}
