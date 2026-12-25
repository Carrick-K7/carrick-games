// Mode-specific access for route suggestions and simulated drivers.
// No state in this module takes control of a player's pedals or steering.
import {windows,permissions,roadRules,laneRules,controls,viaNode,viaWay} from './sg-rule-data.js'
import {dayMS,localNow,minuteAt,isPublicHoliday} from './sg-dispatch.js'
const CAR=1,TAXI=2,BUS=4,FOOT=8,ONLY=16
const modeBits={car:CAR,taxi:TAXI,bus:BUS,foot:FOOT}
const rights=new Map(roadRules.map(([id,i])=>[id,permissions[i]]))
const gates=new Map(controls.map(([key,rule,type])=>[key,{rule,type}]))
const bands=new Map(laneRules.map(([id,a,b,k])=>[id,{car:a.split('|'),bus:b.split('|'),k}]))
const turns=new Map()
for(const r of viaNode){
 if(!turns.has(r[0]))turns.set(r[0],[])
 turns.get(r[0]).push(r)
}
export const roadControl=key=>gates.get(key)
const bits=t=>(1<<new Date(t).getUTCDay())|(isPublicHoliday(t)?128:0)|(isPublicHoliday(t+dayMS)?256:0)
export function activeWindows(windows,now){
 const minute=minuteAt(now),day=bits(now),prev=bits(now-dayMS)
 const scheduled=new Uint8Array(windows.length)
 scheduled[0]=1
 function active(d,mask){
  return !!(d&mask)&&(!(mask&512)||!(d&128))
 }
 for(let j=1;j<windows.length;j++){
  for(const [mask,start,end]of windows[j]){
   if(start<=minute&&minute<end&&active(day,mask)||minute+1440<end&&active(prev,mask)){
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
export function permitted(a,o,d=1){
 if(!a)return true
 const {bit}=o
 let pass=a[0]&bit
 if(!o.local&&(a[1]&bit))return false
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
export function wayOpen(w,m,o){
 if(o.bit!==FOOT&&m<0&&w[3]&1)return false
 if(w.walk)return o.bit===FOOT&&permitted(w.walk,o.walking||o,m)
 const rule=rights.get(w[8])
 if(rule)return permitted(rule,o,m)
 if(w[8]>=143584||w.sg?.[16]==='busway')return o.bit===BUS
 if(w[3]&16)return false
 return o.bit===FOOT?w[0]>1:w[0]!==7
}
export function controlOpen(key,o){
 const gate=gates.get(key)
 return !gate||permitted(gate.rule,o)
}
// A way sequence is not a ban at its last junction for all approaches.
// Keep the longest live prefix and its suffixes as part of each search
// state, so a legal detour through the same junction remains discoverable.
const states=[{next:new Map(),fail:0,checks:[]}]
for(const [path,mask,when]of viaWay){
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
 if(w[3]&1||w[2]===1)return w[2]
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
export function arrows(w,m){
 const text=w.sg?.[m===1?1:2]
 if(!text)return null
 const markers=text.split('|')
 if(markers.length!==laneCount(w,m))return null
 return markers.map(s=>s.split(';').reduce((n,k)=>n|(labels[k]||0),0))
}
// Entry arms may have intermediate survey nodes just before an actual
// intersection. Apply the turn arrows at its end, not to those vertices.
export function laneChoices(w,j,m,b,angle,o){
 let pass=openLanes(w,m,o)
 if(o.bit===FOOT||j!==(m===1?w[5].length-2:0))return pass
 const signs=arrows(w,m)
 if(!signs)return pass
 const straight=Math.abs(angle)<.47
 const dir=angle<0?1:4
 const kind=Math.abs(angle)>2.57?8:straight?2:dir
 const link=b[3]&8&&!(w[3]&8)
 let matching=0
 for(let i=0;i<signs.length;i++){
  const bits=signs[i]
  if(!bits||bits&kind||straight&&link&&bits&dir||
     Math.abs(angle)<.91&&(bits&2)&&w[4]===b[4])matching|=1<<i
 }
 // A short approach slip with no outgoing alternative can carry e.g.
 // a painted left arrow before its centreline begins to curve.
 if(!matching&&straight&&(link&&signs.every(r=>r&dir)||
    w[4]&&w[4]===b[4]&&w[0]===b[0]&&!(b[3]&8)))matching=pass
 return pass&matching
}
