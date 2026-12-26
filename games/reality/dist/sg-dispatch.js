import {calendar as archive} from './sg-times.js'
import {corrections} from './sg-calendar.js'
import {assignments} from './sg-assignments.js'
export const operators={SBST:'SBS Transit',TTS:'Tower Transit',SMRT:'SMRT',GAS:'Go-Ahead'}
export const models={B9TL:'Volvo B9TL',Citaro:'Mercedes-Benz Citaro',A22:'MAN A22',A95:'MAN A95','A95-3':'MAN A95 三门版',LCK6126EVG:'Zhongtong N12',BC12A04:'BYD B12',E500:'Enviro500',K230UB:'Scania K230UB'}
const drawable=new Set(['B9TL','Citaro','A22','A95','A95-3','K230UB','LCK6126EVG','BC12A04'])
const DD=new Set(['B9TL','A95','A95-3','E500','LCK6126EVGS','ZK6125','BC12A05'])
const deck=m=>DD.has(m)?'DD':'SD'
const holidays={2026:'0101 0217 0218 0321 0403 0501 0527 0531 0601 0809 0810 1108 1109 1225',2027:'0101 0206 0207 0208 0310 0326 0501 0517 0520 0809 1028 1225'}
// MOM published holiday dates and observed Mondays. A Sunday alone does
// not make a public-holiday exception apply to a road restriction.
const holidayDates=new Set(Object.entries(holidays).flatMap(([year,days])=>
 days.split(' ').map(s=>Date.UTC(+year,+s.slice(0,2)-1,+s.slice(2)))))
export function isPublicHoliday(ts){return holidayDates.has(midnight(ts))}
const z=n=>String(n).padStart(2,'0')
export const dayMS=86400000
// Game calendars always use Singapore wall time with UTC accessors, independent of the host zone.
export const localNow=()=>Date.now()+8*3600000
export const midnight=ts=>Math.floor(ts/dayMS)*dayMS
export const minuteAt=ts=>Math.floor((ts-midnight(ts))/60000)
export const hm=n=>z(Math.floor(n/60)%24)+':'+z(Math.floor(n)%60)
export const dateStr=ts=>{const t=new Date(ts);return (t.getUTCMonth()+1)+'月'+t.getUTCDate()+'日 周'+'日一二三四五六'[t.getUTCDay()]}
export function dayType(ts){
 const d=new Date(ts),day=d.getUTCDay()
 if(day===0||isPublicHoliday(ts))return 2
 return day===6?1:0
}
// Never overwrite the dated 2.7/2.8 source tables during a refresh.
export const calendar={...archive}
for(const [key,values]of Object.entries(corrections)){
 calendar[key]={...archive[key],...values}
}
export const timetable=(no,dir)=>calendar[no+'/'+dir]||{}
// MOE secondary schools and NTU undergraduate terms use different breaks.
// Stop selecting academic duties beyond the reviewed calendar horizon.
const terms={
 MOE:[[20260102,20260313],[20260323,20260529],[20260629,20260904],[20260914,20261120],
      [20270104,20270312],[20270322,20270528],[20270628,20270903],[20270913,20271119]],
 NTU:[[20260112,20260227],[20260309,20260508],[20260810,20260925],[20261005,20261204],
      [20270111,20270226],[20270308,20270507]]
}
const schoolClosures=new Set([20260323,20260706,20260904,20270209,20270503,20270705,20270810,20270903])
export function academicDay(code,ts){
 if(dayType(ts)!==0)return false
 const d=new Date(ts),day=d.getUTCFullYear()*10000+(d.getUTCMonth()+1)*100+d.getUTCDate()
 return !(code==='MOE'&&schoolClosures.has(day))&&terms[code]?.some(([a,b])=>day>=a&&day<=b)
}
// A Gali Batu departure covers a non-revenue leg to Blk 634 CP.
// Retain the depot in the odometer and the published stop sequence.
export function firstBoarding(t){
 if(t.list[0].id==='44989'&&t.list[1]?.id==='44069')return 1
 return timetable(t.no,t.dir).boarding||0
}
export function departureState(t,i,auto,departure){
 const first=firstBoarding(t),plan=pace(t)
 const empty=!auto&&i===0&&first>0&&t.list[0].id==='44989'
 const index=auto||empty?Math.max(i,first):i
 const at=t.list[empty?i:index].d,wait=auto?(departure?6:4.6):0
 return {index,at,auto,served:null,paused:false,finished:false,departure,plan,
  runTime:(plan?.[empty?i:index]||0)-wait,wait}
}
export const exactCount=new Set(Object.entries(calendar).filter(([,q])=>q.times).map(([k])=>k.split('/')[0])).size
export function specialDay(row,ts){
 const d=midnight(ts)
 return d===Date.UTC(2026,11,24)||d===Date.UTC(2026,11,31)?row.eve:null
}
// Split peak loops. Both peaks use the same direction, so the exceptional
// afternoon window replaces only the second group of duties. SgWiki's
// full-route times are distinct from short workings at other origins.
const splitDuties=new WeakMap()
for(const no of ['177','454','455','456','460']){
 const times=assignments[no].trips.map(([t])=>60*Number(t.slice(0,2))+Number(t.slice(-2)))
 splitDuties.set(timetable(no,0),[times.filter(t=>t<660),times.filter(t=>t>=660)])
}
export function runsOn(row,ts){
 if(row.term&&!academicDay(row.term,ts))return []
 const eve=specialDay(row,ts),kind=dayType(ts)
 if(eve)return eve.exact||[]
 return kind===0?row.times||[]:row.departures?.[kind]?.map(([m])=>m)||[]
}
export function serviceWindows(row,ts){
 if(row.term&&!academicDay(row.term,ts))return []
 const kind=dayType(ts),eve=specialDay(row,ts),split=splitDuties.get(row)
 const range=times=>[times[0],times.at(-1)]
 if(split)return kind?[]:[range(split[0]),eve?.window||range(split[1])]
 if(eve?.window)return [eve.window]
 if(eve?.exact)return [range(eve.exact)]
 const w=row.windows?.[kind]
 return !w?[]:[eve?.last?[w[0],eve.last[0]]:w]
}
export const runKey=(no,dir,ts,origin=null)=>no+'/'+dir+'/'+ts+(origin?'@'+origin:'')
const boardCache=new WeakMap(),offsetCache=new WeakMap()
// Key by recurring pattern instead of clock time. A 00:20 run belongs to
// the previous service day, even on a Monday after a public holiday.
export function serviceBoard(row,day){
 if(row.term&&!academicDay(row.term,day))return []
 let cache=boardCache.get(row)
 if(!cache)boardCache.set(row,cache=new Map())
 const eve=specialDay(row,day)
 const kind=eve?4:dayType(day)===0&&new Date(day).getUTCDay()===5?3:dayType(day)
 if(cache.has(kind))return cache.get(kind)
 // Only complete, reconciled calendar rows participate in the exact
 // catalogue. A published peak table can also inform a split shift.
 const split=splitDuties.get(row)
 const published=split&&!dayType(day)?eve?split[0]:split.flat():runsOn(row,day)
 const slots=published.map(minute=>({minute,exact:!split,method:split?'register':'schedule'}))
 const bands=frequency(row,day)
 for(const [first,last]of serviceWindows(row,day)){
  if(slots.some(s=>s.minute>=first&&s.minute<=last))continue
  // Unknown headways are simulated explicitly, including special windows
  // with no individual times. Do not inherit the regular evening roster.
  for(let minute=first;minute<=last;){
   const f=!eve&&bands?.[minute<511?0:minute<1020?1:minute<1141?2:3]
   const step=f?Math.max(1,Math.round((f[0]+f[1])/2)):12
   slots.push({minute,exact:false,method:f?'headway':'window'})
   if(minute===last)break
   // Preserve the published endpoints and avoid a one-minute last gap.
   minute=last-minute<step*1.5?last:minute+step
  }
 }
 slots.sort((a,b)=>a.minute-b.minute)
 cache.set(kind,slots)
 return slots
}
export function serviceOffsets(row){
 if(offsetCache.has(row))return offsetCache.get(row)
 if(!row.offsets?.length)return
 const end=row.offsets.at(-1),duration=row.duration?.reduce((a,b)=>a+b,0)*30
 const scale=duration&&end?Math.max(.75,Math.min(1.35,duration/end)):1
 const times=row.offsets.map(v=>v*scale)
 offsetCache.set(row,times)
 return times
}
// Where only the first and last departures are available, make explicit
// estimates based on distances between stops. This is not source evidence.
export function prepareDispatch({lines,stops}){
 for(const [no,dir,,ids]of lines){
  const row=timetable(no,dir)
  if(!row.windows||row.offsets?.length===ids.length)continue
  const times=[0]
  for(let i=1;i<ids.length;i++){
   const [x,z]=stops[ids[i]],p=stops[ids[i-1]]
   times.push(times.at(-1)+Math.round(24+Math.hypot(x-p[0],z-p[1])/7.6))
  }
  const duration=row.duration?.reduce((a,b)=>a+b,0)*30
  offsetCache.set(row,duration?times.map(t=>t*duration/times.at(-1)):times)
 }
}
function lowerBound(slots,time){
 let a=0,b=slots.length
 while(a<b){
  const i=(a+b)>>1
  if(slots[i].minute<time)a=i+1
  else b=i
 }
 return a
}
function call(slot,day,offset,now){
 const ts=day+slot.minute*60000,at=ts+Math.round(offset*1000)
 return {...slot,day,ts,at,m:slot.minute,elapsed:(now-at)/1000}
}
function fullAtStop(row,now,j=0){
 const offset=j===0?0:serviceOffsets(row)?.[j]
 if(!Number.isFinite(offset))return
 const origin=now-Math.round(offset*1000)
 for(const day of [midnight(origin),midnight(origin)-dayMS]){
  const m=(origin-day)/60000,list=serviceBoard(row,day)
  const slot=list[lowerBound(list,m-.94)]
  if(slot&&slot.minute<=m+.05)return call(slot,day,offset,now)
 }
}
function nextFull(row,now,j,kind,minute,onlyExact,fromDay){
 const offset=j===0?0:serviceOffsets(row)?.[j]
 if(!Number.isFinite(offset))return null
 const origin=now-Math.round(offset*1000)
 for(let i=-1;i<(row.term?120:16);i++){
  const day=midnight(origin)+dayMS*i
  if(day<fromDay||kind!=null&&dayType(day)!==kind)continue
  const list=serviceBoard(row,day)
  for(let k=lowerBound(list,(origin-day)/60000);k<list.length;k++){
   const s=list[k]
   if((onlyExact&&!s.exact)||(minute!=null&&s.minute!==minute))continue
   return call(s,day,offset,now)
  }
 }
 return null
}
// A down-route (short working) is a separately published boarding
// opportunity, at a different origin on the same physical line.
export function partialTimes(p,day){
 const kind=dayType(day)
 return p.schedules[kind===0&&p.schedules.length>3&&!academicDay('NTU',day)?3:kind]
}
function shortCall(part,minute,day,seconds,now){
 return call({minute,exact:true,method:'partial',origin:part.origin,start:part.index},day,seconds,now)
}
export function dispatchAtStop(row,now,j=0){
 let result=fullAtStop(row,now,j)
 for(const part of row.partial||[]){
  if(j<part.index)continue
  const offsets=serviceOffsets(row)
  if(!offsets?.[j])continue
  const seconds=offsets[j]-offsets[part.index],stamp=now-Math.round(seconds*1000)
  for(const day of [midnight(stamp),midnight(stamp)-dayMS]){
   const m=(stamp-day)/60000
   for(const minute of partialTimes(part,day)){
    if(minute>m+.05||minute<m-.94)continue
    const short=shortCall(part,minute,day,seconds,now)
    if(!result)result=short
    else if(Math.abs(short.elapsed)<Math.abs(result.elapsed)){
     const {also,...previous}=result
     result={...short,also:[previous,...(also||[])]}
    }else (result.also??=[]).push(short)
   }
  }
 }
 return result
}
export function nextCall(row,now,j=0,kind=null,minute=null,onlyExact=false,fromDay=-Infinity){
 let best=nextFull(row,now,j,kind,minute,onlyExact,fromDay)
 for(const part of row.partial||[]){
  if(j<part.index)continue
  const offsets=serviceOffsets(row)
  if(!offsets?.[j])continue
  const seconds=offsets[j]-offsets[part.index],stamp=now-Math.round(seconds*1000)
  for(let i=-1;i<(row.term?120:16);i++){
   const day=midnight(stamp)+dayMS*i
   if(best&&day>best.at)break
   if(day<fromDay||kind!=null&&dayType(day)!==kind)continue
   const m=partialTimes(part,day).find(m=>m>=(stamp-day)/60000&&(minute==null||minute===m))
   if(m==null)continue
   const short=shortCall(part,m,day,seconds,now)
   if(!best||short.at<best.at)best=short
   else if(short.at===best.at)(best.also??=[]).push(short)
   break
  }
 }
 return best
}
export function nextRun(row,now,minute=null,kind=null){
 return row.times?nextCall(row,now,0,kind,minute,true):null
}
export function selectedRun(row,departure,j){
 if(!departure||!Number.isFinite(departure.ts))return null
 const day=departure.day??midnight(departure.ts),offset=j===0?0:serviceOffsets(row)?.[j]
 if(!Number.isFinite(offset))return null
 if(departure.origin){
  const part=row.partial?.find(p=>p.origin===departure.origin&&p.index<=j)
  if(!part||day!==midnight(day)||day+60000*departure.m!==departure.ts||!partialTimes(part,day).includes(departure.m))return null
  return shortCall(part,departure.m,day,offset-serviceOffsets(row)[part.index],departure.ts)
 }
 const slot=serviceBoard(row,day).find(s=>s.minute===departure.m)
 if(!slot||day+60000*slot.minute!==departure.ts||day!==midnight(day))return null
 return call(slot,day,offset,departure.ts)
}
export const methodLabel=r=>r.origin?'区间发车':r.exact?'计划发车':r.method==='headway'?'班距推算':r.method==='register'?'登记表参考':'时段推算'
export function punctuality(bus,now){
 if(!bus?.departure||!bus.plan||!Number.isFinite(bus.plan[bus.index]))return ''
 const planned=bus.departure.ts+Math.round((bus.plan[bus.index]-(bus.plan[bus.departure.start]||0))*1000)
 const dt=Math.floor((now-planned)/1000)
 const status=dt>=60?'模拟晚点 '+Math.floor(dt/60)+' 分':dt<-60?'预计 '+hm(minuteAt(planned)):dt<0?'还有 '+(-dt)+' 秒':'准点'
 return methodLabel(bus.departure)+' '+hm(bus.departure.m)+' · '+status
}
// Individually rechecked after the December 19 assignment snapshot.
// City Direct 648, Blk 875, weekday 07:33 — SMB1553A, MAN NL323F.
const revisions={
 // As of 26 December the 654 table still names an October transfer
 // for 18:30. Its interlining notes also assign the 18:40 bus to
 // 18:30. Neither entry proves a current trip assignment.
 '654/1/0/1110':{model:null,reason:'原调配已结束'},
 '654/1/0/1120':{model:null,reason:'调配时刻冲突'},
 '648/0/0/453':{model:'A22',source:'https://sgwiki.com/index.php?title=City_Direct_Services_646_-_649&oldid=757953#City_Direct_648'}
}
export function vehicle(no,minute=null,dir=null,ts=null,origin=null){
 const rec=assignments[no]||{operator:'',decks:[],models:[]}
 const direction=dir??(timetable(no,1).times?.includes(minute)?1:0)
 const row=timetable(no,direction)
 const kind=ts==null?0:dayType(ts)
 const part=origin&&row.partial?.find(p=>p.origin===origin)
 const short=part&&ts!=null&&partialTimes(part,ts).includes(minute)
 const scheduled=short||!origin&&minute!=null&&(ts==null?row.times?.includes(minute):!specialDay(row,ts)&&runsOn(row,ts).includes(minute))
 const update=scheduled&&revisions[[no,direction,kind,minute].join('/')]
 const entry=!scheduled?null:short?row.shortStarts?.[origin]?.find(([m])=>m===minute)?.[1]:update?update.model:
  row.departures?row.departures[kind]?.find(([m])=>m===minute)?.[1]:rec.trips?.find(([s])=>s===hm(minute))?.[1]
 const specific=entry&&entry!=='DD'&&entry!=='SD'?entry:null
 const required=specific?deck(specific):entry||((rec.decks||[]).length===1?rec.decks[0]:null)
 const eligible=m=>drawable.has(m)&&(!required||deck(m)===required)
 const assigned=rec.models.filter(eligible)
 const photographed=(row.photoModels||rec.photoModels||[]).filter(eligible)
 const list=assigned.length?assigned:photographed
 // A 6- or 12-minute headway must not always choose the same member
 // of a mixed fleet. A run retains its simulated choice across reloads.
 let index=minute==null?0:Math.floor(minute/3)
 if(minute!=null&&ts!=null&&!scheduled&&list.length>1){
  let seed=(Math.floor(ts/dayMS)*1543+minute*43+direction)|0
  for(const char of no)seed=Math.imul(seed^char.charCodeAt(0),16777619)
  index=(seed^(seed>>>16))>>>0
 }
 const model=drawable.has(specific)?specific:list.length?list[index%list.length]:required==='DD'?'B9TL':'A22'
 const grade=specific===model?'trip':specific||!list.length?'fallback':assigned.length?'line':'photo'
 const proof=grade==='trip'?'班次配车':grade==='line'?'线路配车参考':grade==='photo'?'线路实拍参考':'同层替代'
 const deckOnly=grade==='photo'&&entry&&rec.note==='deck-only'
 const note=(update?.reason?update.reason+' · ':'')+(deckOnly?(entry==='SD'?'单层':'双层')+' · 车型未核，按线路实拍示意':proof)+' · '+models[model]+(specific&&specific!==model?'（原车 '+(models[specific]||specific)+'）':'')
 return {model,operator:rec.operator,note,grade,required,specific,review:update?.reason,operatorSource:rec.operatorSource,source:update?.source||rec.source,photo:row.photoSource||rec.photoSource}
}
export const bandNames=['06:30–08:30','08:31–16:59','17:00–19:00','19:00 后']
export function frequency(row,ts){
 const d=dayType(ts),fri=d===0&&new Date(ts).getUTCDay()===5
 return (fri&&row.bands?.[3])||row.bands?.[d]
}
export function active(row,now,station=0){
 const offset=station===0?0:serviceOffsets(row)?.[station]
 if(!Number.isFinite(offset))return null
 const origin=now-Math.round(offset*1000)
 for(const day of [midnight(origin),midnight(origin)-dayMS]){
  const time=(origin-day)/60000
  const minute=runsOn(row,day).find(m=>time>=m-.18&&time<m+.22)
  if(minute!=null)return {minute,exact:true,day}
  if(row.times&&!specialDay(row,day)?.window)continue
  if(serviceWindows(row,day).some(([a,b])=>time>=a&&time<=b+.25))return {minute:Math.floor(time),exact:false,day}
 }
 return null
}
export function pace(t){
 const row=timetable(t.no,t.dir),times=serviceOffsets(row)
 if(times&&t.ordinals)return t.ordinals.map(i=>times[i])
 if(times?.length===t.list.length)return times.slice()
 const duration=row.duration?.reduce((a,b)=>a+b,0)*30
 return duration?t.list.map(p=>p.d/t.total*duration):null
}

// Check all regular service days and all known directions, including
// unidirectional peak-hour short workings. Holiday substitutions do not
// inherit an ordinary duty's vehicle.
const verified=new Set(),gaps=new Set()
const exampleDays=[Date.UTC(2026,11,21),Date.UTC(2026,11,19),Date.UTC(2026,11,20),Date.UTC(2027,0,11)]
for(const [key,r]of Object.entries(calendar)){
 if(!r.times)continue
 const [no,d]=key.split('/')
 verified.add(no)
 for(const stamp of exampleDays)for(const m of runsOn(r,stamp)){
  if(r.review||vehicle(no,m,+d,stamp).grade!=='trip')gaps.add(no)
 }
}
export const fullRosters=new Set([...verified].filter(n=>!gaps.has(n)&&[0,1].every(d=>{
 const row=calendar[n+'/'+d]
 return !row||!!row.times
})))
