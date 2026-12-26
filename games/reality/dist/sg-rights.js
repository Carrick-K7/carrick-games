// Mode-specific access for route suggestions and simulated drivers.
// No state in this module takes control of a player's pedals or steering.
import {windows,permissions,roadRules,laneRules,controls,viaNode,viaWay} from './sg-rule-data.js'
import {busOpenings} from './sg-bus-openings.js'
import {canonicalRoad} from './sg-coincident.js'
import {db,junctionKey} from './sg-net.js'
import {dayMS,localNow,minuteAt,isPublicHoliday} from './sg-dispatch.js'
const CAR=1,TAXI=2,BUS=4,FOOT=8,ONLY=16
const modeBits={car:CAR,taxi:TAXI,bus:BUS,foot:FOOT}
const rights=new Map(roadRules.map(([id,i])=>[id,permissions[i]]))
const gates=new Map(controls.map(([key,rule,type])=>[key,{rule,type}]))
const bands=new Map(laneRules.map(([id,a,b,k])=>[id,{car:a.split('|'),bus:b.split('|'),k}]))
const breaks=new Map()
for(const [id,j,target]of busOpenings){
 if(!breaks.has(id))breaks.set(id,new Map())
 const at=breaks.get(id)
 if(!at.has(j))at.set(j,new Set())
 at.get(j).add(target)
}
const turns=new Map()
for(const [id,j,to,mask,when] of viaNode){
 const r=[canonicalRoad(id),j,canonicalRoad(to),mask,when]
 if(!turns.has(r[0]))turns.set(r[0],[])
 turns.get(r[0]).push(r)
}
export const roadControl=key=>gates.get(key)
const bits=t=>(1<<new Date(t).getUTCDay())|(isPublicHoliday(t)?128:0)|(isPublicHoliday(t+dayMS)?256:0)
export function activeWindows(windows,now){
 const minute=minuteAt(now),day=bits(now),prev=bits(now-dayMS),date=Math.floor(now/dayMS)
 const scheduled=new Uint8Array(windows.length)
 scheduled[0]=1
 function active(d,mask){
  return !!(d&mask)&&(!(mask&512)||!(d&128))
 }
 for(let j=1;j<windows.length;j++){
  for(const [mask,start,end,on]of windows[j]){
   if((on==null||on===date)&&start<=minute&&minute<end&&active(day,mask)||
      (on==null||on===date-1)&&minute+1440<end&&active(prev,mask)){
    scheduled[j]=1
    break
   }
  }
 }
 return scheduled
}
export function routeOptions({mode='car',now=localNow(),height,width,kg,local=false}={}){
 const bit=modeBits[mode]
 if(!bit||!Number.isFinite(now))throw new RangeError('Singapore route mode or time')
 const minute=minuteAt(now),day=bits(now),scheduled=activeWindows(windows,now)
 const work=!(day&129)
 const full=work&&minute>=450&&minute<1380
 const peak=work&&!(day&64)&&(minute>=450&&minute<570||minute>=1020&&minute<1200)
 // Clearances include the tallest of the three player cars; a specific
 // coach or smaller car may provide its own geometry and mass.
 const size=bit===BUS?[4.42,2.55,19000]:[1.56,1.94,1800]
 return {bit,mode,now,scheduled,day,minute,full,peak,local,
  height:Math.ceil((height??size[0])*100),width:Math.ceil((width??size[1])*100),kg:kg??size[2]}
}
export function permitted(a,o,d=1,local=o.local){
 if(!a)return true
 const {bit}=o
 let pass=a[0]&bit
 if(!local&&(a[1]&bit))return false
 if(a[5])for(const [mask,set,when]of a[5]){
  if(!(mask&bit))continue
  if(when<0){if(!o.scheduled[-when])return false}
  else if(o.scheduled[when]){
   if(set===2){if(d<0)return false}
   else pass=set
  }
 }
 if(!pass)return false
 if(bit===FOOT)return true
 return (!a[2]||a[2]>=o.height)&&(!a[3]||a[3]>=o.kg)&&(!a[4]||a[4]>=o.width)
}
// Punggol Flyover (LTA sign 6871367) has no permitted reverse
// approach. The only reverse exit of the short Yio Chu Kang link is
// forbidden by OSM 20590159. Preserve the source flags and foot rights.
export const oneDirection=w=>!!(w[3]&1)||w[8]===32911||w[8]===141036
export function wayOpen(w,m,o){
 if(o.bit!==FOOT&&m<0&&oneDirection(w))return false
 if(w.walk)return o.bit===FOOT&&permitted(w.walk,o.walking||o,m)
 if(w.duplicateOf!=null)return false
 // Airport cargo checkpoint. The Airline Road entry's outer lane
 // crosses the gate before the centreline ends. Its one-way approach
 // has no public exit. The second service spur is wholly behind it.
 if(w[8]===138000||w[8]===106070&&o.bit!==BUS)return false
 const rule=rights.get(w[8])
 if(w.spur){
  if(o.bit!==FOOT&&!(w.traffic&o.bit))return false
  const local=o.local||!!(w.area&&o.areas?.has(w.area))
  if(w.area&&o.bit!==FOOT&&!local)return false
  return permitted(rule,o,m,local)
 }
 if(rule)return permitted(rule,o,m,o.local||!!(w.area&&o.areas?.has(w.area)))
 if(w[8]>=143584||w.sg?.[16]==='busway')return o.bit===BUS
 if(w[3]&16)return false
 return o.bit===FOOT?w[0]>1:w[0]!==7
}
export function controlOpen(key,o,from,to){
 const gate=gates.get(key)
 const local=o.local||o.areas?.has(from?.area)||o.areas?.has(to?.area)
 return !gate||permitted(gate.rule,o,1,local)
}
// A way sequence is not a ban at its last junction for all approaches.
// Keep the longest live prefix and its suffixes as part of each search
// state, so a legal detour through the same junction remains discoverable.
const states=[{next:new Map(),fail:0,checks:[]}]
for(const [source,mask,when]of viaWay){
 const path=source.map(canonicalRoad)
 let at=0
 for(let j=0;j<path.length-1;j++){
  const w=path[j],q=states[at]
  if(!q.next.has(w)){
   q.next.set(w,states.length)
   states.push({next:new Map(),fail:0,checks:[]})
  }
  at=q.next.get(w)
 }
 states[at].checks.push([path.at(-1),mask,when||0])
}
const queue=[...states[0].next.values()]
for(let i=0;i<queue.length;i++){
 const q=states[queue[i]]
 for(const [w,k]of q.next){
  const link=states[k].fail=advanceTurn(q.fail,w)
  states[k].checks.push(...states[link].checks)
  queue.push(k)
 }
}
export function advanceTurn(at,id){
 while(at&&!states[at].next.has(id))at=states[at].fail
 return states[at].next.get(id)||0
}
export function turnOpen(w,j,m,b,d,context,o){
 if(o.bit===FOOT)return true
 const to=b[8],same=b===w
 // A manoeuvre at a junction cannot be represented by instant reversal
 // of the incoming edge. Dedicated turn lanes have their own way history.
 if(same&&m!==d)return false
 const list=turns.get(w[8])
 if(list)for(const [,via,id,mask,when]of list){
  if(via!==j||!(mask&o.bit)||when&&!o.scheduled[when])continue
  if((id===to&&!same)!==!!(mask&ONLY))return false
 }
 if(!same&&context)for(const [id,mask,when]of states[context].checks){
  if(mask&o.bit&&o.scheduled[when]&&(id===to)!==!!(mask&ONLY))return false
 }
 return true
}
export function laneCount(w,d){
 if(oneDirection(w)||w[2]===1)return w[2]
 const f=w.sg?.[15]||Math.ceil(w[2]/2)
 return Math.max(1,d>0?f:w[2]-f)
}
export const offset=(w,lane)=>w[1]*.05-(lane+.5)*w[1]*.1/w[2]
// Left-hand traffic. lane 0 is always the leftmost lane in the current
// travel direction, both on a two-way road and on a divided expressway.
export function busLane(w,d,lane,o){
 const tags=w.sg
 if(!tags)return false
 const tagged=bands.get(w[8])
 if(tagged?.bus[lane]==='designated')return true
 const left=tags[20]==='lane',right=tags[21]==='lane'
 const both=!(w[3]&1)&&parseInt(tags[3])===2
 if(!((d>0?left:right)||both)||lane!==0)return false
 if(tagged?.k)return !!o.scheduled[tagged.k]
 if(tags[19]){
  if(tags[19].includes('23:00'))return o.full&&(!tags[19].includes('Mo-Fr')||!(o.day&64))
  return o.peak
 }
 return true
}
export function openLanes(w,m,o){
 if(o.bit===FOOT)return 1
 const n=laneCount(w,m)
 let mask=0
 const r=bands.get(w[8])
 for(let i=0;i<n;i++){
  if(o.bit===BUS){
   if(r?.bus[i]==='no')continue
   if(r?.car[i]==='no'&&r.bus[i]!=='designated'&&r.bus[i]!=='yes')continue
  }else if(r?.car[i]==='no'||busLane(w,m,i,o))continue
  mask|=1<<i
 }
 return mask
}
const labels={left:1,sharp_left:1,slight_left:1,merge_to_left:1,through:2,slight_right:4,right:4,sharp_right:4,merge_to_right:4,reverse:8}
// Woodlands Link, Bulim Street and Greenwich Drive each keep the
// markings of the next stop line on both sides of a left diverge.
// LTA arrows 2828076, 2837821 and 2899494/2899488 locate the earlier
// slip. A vehicle still has to approach from the leftmost lane.
// Signed approach -> left pocket, continuing road, continuing lanes.
// These branch upstream of a later signed turn. The near entrances
// share the first lane. All other lanes keep their later assignment.
const pockets=new Map([
 [93004,[4184,17570,3]],[105144,[12445,51158,7]],[72506,[14488,45303,3]],
 [111596,[16622,51167,3]],[37240,[16968,33358,3]],[125718,[19750,40868,3]],
 [56392,[19888,55866,3]],[57184,[20057,20418,7]],[-63186,[23238,-26985,1]],
 [103020,[23533,103019,3]],[66258,[23781,113688,3]],[-83318,[24191,-69280,3]],
 [-38223,[24456,-621,3]],[-71084,[24464,-66035,1]],[-68719,[24491,-38215,3]],
 [78787,[24547,24300,3]],[98646,[27764,53705,3]],[63624,[34185,63549,3]],
 [120127,[34523,120128,1]],[54087,[36048,54090,3]],[-100533,[36144,-61981,1]],
 [119208,[43781,119207,1]],[63972,[44731,14993,3]],[31852,[110233,117200,3]],
 [109722,[130359,119620,7]],[135190,[135365,130962,3]],[139611,[138809,106330,7]]
])
export const slipApproach=id=>id===49776||pockets.has(id)?1:
 id===105274||id===142640||pockets.has(-id)?-1:0
export function arrows(w,m){
 const text=w.sg?.[m===1?1:2]
 if(!text)return null
 const markers=text.split('|')
 if(markers.length!==laneCount(w,m))return null
 const result=markers.map(s=>s.split(';').reduce((n,k)=>n|(labels[k]||0),0))
 // Preserve the OSM values verbatim. These two through arrows have a
 // missing "t" or doubled "u" in the feed, in the mainline lane.
 if(m===1&&w[8]===4513&&markers[3]==='hrough')result[3]=2
 if(m===1&&w[8]===141691&&markers[0]==='throuugh')result[0]=2
 // These three service ways have no LTA lane ribbon in the renderer.
 // On a main road, retain every observed stop-line arrow farther back.
 if(w[0]===6&&slipApproach(w[8])===m)result[0]|=1
 return result
}
// These signed reversals reach the opposite carriageway by a physical
// connector. Several start at less than 30 degrees from straight ahead.
// Keep the set separate from ordinary right turns, and check both the
// source and the next road. Only the lane with a reverse arrow may enter.
const returning=new Map([
 [26613,57861],[31078,107812],[31282,16298],[31914,45756],[31961,31932],
 [33083,34935],[37227,32871],[38843,22806],[48278,93476],[50684,102342],
 [55680,94009],[55689,30630],[57986,92666],[58906,9242],[60990,36092],
 [63089,92717],[63399,130956],[63692,31519],[64787,94558],[88072,112190],
 [89975,113495],[91456,27050],[92126,28515],[92427,8915],[92777,52139],
 [93546,3431],[94178,25653],[113942,33781],[125549,35200]
])
// U-turn plates 3008 at six crossovers where the approach markings
// only show through traffic. Do not invent a normal right turn at the
// Yio Chu Kang opening. The signed reversal uses the narrow reverse
// lane of 2661 and then 18045. Sign evidence in check-road-diverges.
const signedReturns=new Map([[12347,-2661],[67314,-40792],[31973,98525],
 [93006,118386],[125628,138678],[25294,140510]])
// A slip starts almost parallel to the main road. Classifying both by
// a fixed angle makes through-only lanes feed a turn. At a true fork,
// compare the directions of *all* outgoing arms, including splits at an
// interior OSM node. Each node is resolved once per approach direction.
const markedArms=new WeakMap()
function markedJunctions(){
 // Drawing and ambient driving use the main network only. Lane guidance
 // must also include the direction of a service entrance or car park.
 if(db.markedJoints)return db.markedJoints
 const map=new Map()
 for(const w of db.roads){
  if(w.duplicateOf!=null||!w.sg?.[1]&&!w.sg?.[2])continue
  for(let j=0;j<w[5].length;j+=2){
   const key=junctionKey(w,j)
   if(!map.has(key))map.set(key,[])
  }
 }
 for(const w of db.roads){
  if(w.duplicateOf!=null)continue
  for(let j=0;j<w[5].length;j+=2){
   const q=map.get(junctionKey(w,j))
   if(!q)continue
   q.push(w[8])
   if(j&&j<w[5].length-2)q.push(w[8])
  }
 }
 return db.markedJoints=map
}
function split(w,j,m,signs){
 let cache=markedArms.get(w)
 if(!cache){cache=new Map();markedArms.set(w,cache)}
 const at=j+(m<0?1:0)
 if(cache.has(at))return cache.get(at)
 const key=junctionKey(w,j),ids=markedJunctions().get(key)
 const a=w[5],x=a[j],z=a[j+1],u=x-a[j-2*m],v=z-a[j-2*m+1]
 const list=[]
 if(ids)for(const id of new Set(ids)){
  const b=db.roads[id],p=b[5]
  for(let k=0;k<p.length;k+=2){
   if(p[k]!==x||p[k+1]!==z||junctionKey(b,k)!==key)continue
   for(const d of [1,-1]){
    if(b===w&&m!==d||d<0&&oneDirection(b))continue
    const q=k+2*d
    if(q<0||q>=p.length)continue
    const dx=p[q]-x,dz=p[q+1]-z
    if(!dx&&!dz)continue
    const angle=Math.atan2(u*dz-v*dx,u*dx+v*dz)
    const same=b===w||w[4]&&b[4]===w[4]&&w[0]===b[0]
    list.push({b,d,angle,score:Math.abs(angle)-(same?.27:0)})
   }
  }
 }
 const straight=list.reduce((a,b)=>a&&a.score<b.score?a:b,null)
 let through=signs.some(s=>!s||s&2)&&straight?.score<.56?straight:null
 // A diverging carriageway can begin almost tangent to the incoming
 // lane while the main road curves away. At such forks the order of
 // the arrows describes the two branches more reliably than a fixed
 // angle threshold or the road name alone.
 const movements=signs.reduce((mask,n)=>mask|n,0)
 const forward=list.filter(r=>Math.abs(r.angle)<.84&&r.b[0]<=5&&oneDirection(r.b))
 // Parallel lanes on Gateway Avenue separate for the access gates
 // and share the same exit node. The through arrow leads to either,
 // subject to each gate's independent access rule.
 const paired=forward.length===2&&w[4]&&forward.every(({b})=>b[4]===w[4]&&b[0]===w[0]&&b!==w)&&
  junctionKey(forward[0].b,forward[0].b[5].length-2)===junctionKey(forward[1].b,forward[1].b[5].length-2)
 // Two carriageways can retain the same road class at a flyover.
 // At Holland Road the single lane keeps the street name while three
 // lanes go straight up the bridge. Name affinity must not reverse them.
 const divided=forward.length===2&&forward.every(r=>r.b!==w&&r.b[0]===w[0])&&
  forward.every(r=>Math.abs(r.angle)<.54)&&!(movements&8)
 const fork=forward.length===2&&oneDirection(w)&&(divided||paired||forward.some(r=>r.b[3]&8||r.b[0]<2))&&
  !list.some(r=>Math.abs(r.angle)<2.6&&r.b[0]<=5&&!forward.includes(r))
 let parallel
 if(fork&&movements&2){
  const [left,right]=forward.sort((a,b)=>a.angle-b.angle)
  if(!forward.some(r=>r.b===w)){
   if((movements&5)===1)through=right
   if((movements&5)===4)through=left
  }
  if(movements===2){
   // Parallel lanes can all point straight while the pavement splits
   // into two roads. Preserve lane order and allow the common lane if
   // one of the branches widens. A single lane may feed either arm.
   const n=signs.length,l=laneCount(left.b,left.d),r=laneCount(right.b,right.d)
   const mid=n*l/(l+r),cut=Math.max(1,Math.min(n-1,Math.round(mid)))
   const share=l+r>n&&n>1
   const a=Math.min(n,cut+Number(share&&mid>cut)),b=Math.max(0,cut-Number(share&&mid<cut))
   parallel=[left,right,(1<<a)-1,n===1?1:((1<<n)-1)^((1<<b)-1)]
  }
 }
 let sides=0
 for(const r of list){
  const dir=r===through?2:Math.abs(r.angle)>2.57?8:r.angle<(through?.angle??0)?1:4
  sides|=dir
  let mask=0
  for(let i=0;i<signs.length;i++)if(!signs[i]||signs[i]&dir)mask|=1<<i
  r.mask=mask
 }
 // The arrows on a two-lane exit can point to the same later turn
 // even where the physical lanes are already separate. Respect order
 // only if the two arms really consume all the approaching lanes.
 if(fork&&(movements===1||movements===4)&&forward.some(r=>!r.mask)){
  const [a,b]=forward.sort((a,b)=>a.angle-b.angle)
  const left=laneCount(a.b,a.d),right=laneCount(b.b,b.d)
  if(left+right===signs.length)parallel=[a,b,(1<<left)-1,((1<<right)-1)<<left]
 }
 if(parallel){
  const [l,r,a,b]=parallel
  l.mask=a;r.mask=b
 }
 if(through){
  const b=through.b,later=arrows(b,through.d)
  let mask=through.mask
  // A pocket can open one split before its turn. Preserve that lane
  // past the first split if its arrow continues into the next section.
  if(later)for(let i=0;i<signs.length;i++){
   if(later.some(r=>r&signs[i]&~sides))mask|=1<<i
  }
  through.mask=mask
 }
 if(movements&8){
  const target=returning.get(w[8]*m)
  const spur=list.find(r=>r.d*r.b[8]===target)
  if(spur){
   spur.mask=signs.reduce((bits,s,i)=>s&8?bits|1<<i:bits,0)
   // The opposite Beach Road lane returns via 102342. The left lane
   // continues over Crawford Street before making its own right turn.
   if(w[8]===50684)for(const r of list)if(r.b[8]===102341)r.mask=1
  }
 }
 const pocket=pockets.get(w[8]*m)
 if(pocket&&list.some(r=>r.b[8]*r.d===pocket[0])){
  for(const r of list){
   if(r.b[8]*r.d===pocket[0])r.mask=1
   if(r.b[8]*r.d===pocket[1])r.mask=pocket[2]
  }
 }
 // North Bridge Road divides around the block before reaching the
 // bridges. Its two left and two right lanes each feed a separate arm.
 if(w[8]===4826&&m===1)for(const r of list){
  if(r.b[8]===26044)r.mask=3
  if(r.b[8]===27971)r.mask=12
 }
 // Two surveyed turn pockets can both carry the same arrow before
 // their carriageways separate (Keng Lee Road and Republic Boulevard).
 if(fork&&signs.length===2&&(movements===1||movements===4)&&forward.every(r=>
  arrows(r.b,r.d)?.every(s=>s===movements))&&forward.some(r=>!r.mask)){
  forward.sort((a,b)=>a.angle-b.angle)
  forward[0].mask=1;forward[1].mask=2
 }
 // The right-turn markings on these approaches continue to a later
 // stop line. A service drive or a return slip is not the only exit.
 if(m===1&&(w[8]===54022||w[8]===92502))for(const r of list){
  if(r.b[8]===(w[8]===54022?53474:27847))r.mask=(1<<signs.length)-1
  if(r.b[8]===(w[8]===54022?54028:28996))r.mask=1<<(signs.length-1)
 }
 const crossing=signedReturns.get(w[8]*m)
 if(crossing)for(const r of list)if(r.b[8]*r.d===crossing)r.mask=1<<(signs.length-1)
 cache.set(at,list)
 return list
}
// The near half of a divided junction can only be crossed in one
// direction. A right-turn pocket feeds the *far* carriageway. Return
// the distinct masks that still apply at the second node.
export function deferredArrow(w,j,m,b,d,angle,o,context){
 if(w===b||Math.abs(angle)>.48||b[7]>30||b.sg[8]==='roundabout'||arrows(b,d))return null
 const signs=arrows(w,m)
 if(!signs||!signs.some(s=>s&5)||!signs.some(s=>s&2))return null
 if(b[4]!==w[4]||b[0]!==w[0])return null
 const arms=split(w,j,m,signs)
 if(arms.some(r=>r.b!==b&&Math.abs(r.angle)<2.85&&wayOpen(r.b,r.d,o)&&
   turnOpen(w,j,m,r.b,r.d,context,o)&&openLanes(r.b,r.d,o)))return null
 const tail=d>0?b[5].length-2:0
 const far=markedJunctions().get(junctionKey(b,tail))||db.joints.get(junctionKey(b,tail))
 return far?.length>=3?signs:null
}
// Approach, vertex index, left arm and lanes, right arm and lanes.
// Masks constrain only existing turns. Access, gate, height and via-way
// checks are evaluated separately for every mode and incoming history.
const exitOrder=new Map([
// Use the physical arm order for exits with only left and right arrows.
// The two branches often both curve to one side.
 [397,12,3392,1,24590,14],[9304,8,135028,3,105756,6],[14383,8,7446,3,10777,6],
 [29672,2,15088,1,3492,6],[34834,6,104238,1,104234,14],[91599,4,60229,1,1166,14],
 [92905,2,49175,7,5151,28],[98106,8,9672,1,62410,14],[100147,2,91400,3,3799,4],
// At Joo Koon the first slip opens ahead of the six-lane split. At
// Ang Mo Kio and Choa Chu Kang the far right turn follows the slip.
 [17699,6,3877,1,91402,63],[56576,4,3397,3,30011,14],[63099,2,22302,3,24444,14],
// At these physical forks the signed left lane(s) feed a matching
// one- or two-lane slip. Blank turn:lanes cells continue on the main
// road. Retain the shared second lane at both AYE 6 and AYE 13.
 [5271,2,103362,1,28450,30],[5711,6,3838,1,11172,14],[27064,6,888,1,20969,6],
 [28405,4,3839,1,11173,14],[89315,2,851,1,89314,126],[89406,6,652,1,30700,14],
 [89454,2,1305,1,89587,14],[91674,4,134316,1,134315,14],[98049,2,727,1,301,30],
 [108767,2,6671,3,5276,14],[112431,2,3821,3,5305,14],[113238,2,3840,1,5712,14],
// At the numbered motorway junctions below there is no complete
// turn:lanes row. Fit the exit lanes to the left branch and keep
// continuing lanes to the right, including a shared lane where needed.
// The two KPE exits on 2234 are different vertices of the same way.
 [50,38,96462,3,96463,6],[2234,34,2465,1,2234,7],[2234,50,2412,1,2234,7],
 [4355,66,4340,1,4355,7],[4747,10,61360,3,4747,14],[10531,2,3793,1,10531,7],
 [10703,10,138886,1,138890,6],[12202,20,3072,1,12202,7],[12622,14,111997,1,107245,14],
 [14289,34,128107,1,141535,7],[25299,6,58738,3,25298,14],[29103,4,2811,3,13370,6],
 [99860,4,14019,3,15054,30],[137143,12,4086,3,49069,28],[139496,4,102059,1,16938,31],
 [139684,6,3786,1,139684,7],
// Unnumbered ramp forks and approaches. Keep the right turns on Mandai
// Road and Woodlands Road on the side marked by the preceding section.
 [953,10,137662,1,97704,3],[10497,2,3843,1,60510,7],[12254,2,60438,7,8099,12],
 [54460,4,54461,1,17191,7],[80046,8,106264,7,139607,8],[80047,10,80048,3,88910,6],
 [92856,2,4025,1,9641,2],[92920,6,16385,1,16386,3],[105320,4,55074,3,935,4],
 [115406,2,30261,7,63607,8],[128584,2,3768,1,128583,7],
].map(([id,j,...arms])=>[id*65536+j,arms]))
export function laneChoices(w,j,m,b,angle,o,d=1,context=0){
 const pass=openLanes(w,m,o)
 if(o.bit===FOOT||!pass)return pass
 // During the reserved period the route approaches in the first
 // general lane. Only this signed turn may cross the surveyed dotted
 // break. Keep the bus lane closed to approaching and through traffic.
 if(o.bit!==BUS&&(pass&3)===2&&angle<=-.24&&busLane(w,m,0,o)&&
  breaks.get((w[8]+1)*m)?.get(j)?.has((b[8]+1)*d))return 2
 if(m===1&&d===1){
  const exit=exitOrder.get(w[8]*65536+j)
  if(exit){
   if(b[8]===exit[0])return pass&exit[1]
   if(b[8]===exit[2])return pass&exit[3]
  }
 }
 const signs=arrows(w,m)
 if(!signs)return pass
 // At a roundabout every signed exit starts by joining the circulating
 // lane. The exit itself is selected farther around the ring.
 if(w.sg[8]!=='roundabout'&&b.sg[8]==='roundabout')return pass
 const joint=markedJunctions().get(junctionKey(w,j))
 if(!joint||joint.length<2)return pass
 // Turn markings often repeat on each surveyed section of a widening
 // approach. The entrance to the next section is not a turning decision.
 if(joint.length===2&&Math.abs(angle)<.47&&w[0]===b[0]&&w[4]===b[4])return pass
 const arms=split(w,j,m,signs)
 const arm=arms.find(r=>r.b===b&&r.d===d)
 // A service loop may close on an internal vertex of its own road.
 // Preserve continuity through the split. nextArcs and turnOpen still
 // reject the reverse edge and any explicit turn or access restriction.
 const interior=j>0&&j<w[5].length-2
 if(b===w&&interior&&!arm?.mask)return pass
 if(!arm)return 0
 if(deferredArrow(w,j,m,b,d,angle,o,context))return pass
 if(arm.mask)return pass&arm.mask
 // A kerb access or a slip can open before the marked junction. Lane
 // markings for the *later* turn do not ban this entrance. Use only
 // the outside lane on that side and keep every explicit no-turn rule.
 // A single-lane parking aisle marked through is not a through-only
 // restriction at each intermediate bay. It is still destination-only.
 if(w[0]===6&&b[0]===6&&signs.length===1&&signs[0]===2&&Math.abs(angle)<2.38)return pass
 if((b[0]===6&&w[0]!==6&&Math.abs(angle)<2.38||
     interior&&b[3]&8&&Math.abs(angle)<.87)&&b!==w){
  return pass&(angle<0?1:1<<(laneCount(w,m)-1))
 }
 // 37521822: the three right-turn lanes approach a divided road.
 // 37521823 continues the turn beyond the first carriageway.
 if(w[8]===3393&&b[8]===3394&&m>0&&d>0)return pass&3
 // At a divided crossing the lane arrows may point to a movement
 // beyond the near carriageway. Keep them through a compulsory section.
 // The actual one-way, gate and via-way rules still apply to every arc.
 let n=0,left=null,right=null,front=null
 for(const r of arms){
  if(Math.abs(r.angle)>2.85||!wayOpen(r.b,r.d,o)||!turnOpen(w,j,m,r.b,r.d,context,o)||!openLanes(r.b,r.d,o))continue
  if(r.mask)return 0
  if(!left||r.angle<left.angle)left=r
  if(!right||r.angle>right.angle)right=r
  if(!front||r.score<front.score)front=r
  n++
 }
 // A single 'through' arrow on a one-lane driveway can't assign lanes
 // at the T junction at its other end.
 if(n===1||signs.length===1&&signs[0]===2)return pass
 // A curved two-way fork can have both exits to the same side of the
 // incoming tangent. Their relative order still determines the arrows.
 let result=0
 for(let i=0;i<signs.length;i++){
  if(arm===left&&signs[i]&1||arm===right&&signs[i]&4||arm===front&&signs[i]&2)result|=1<<i
 }
 return pass&result
}
