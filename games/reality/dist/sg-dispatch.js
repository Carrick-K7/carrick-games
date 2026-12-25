import {calendar} from './sg-times.js'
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
export const timetable=(no,dir)=>calendar[no+'/'+dir]||{}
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
export function runsOn(row,ts){
 const e=specialDay(row,ts)
 if(e)return e.exact||[]
 const t=dayType(ts)
 return t===0?row.times||[]:row.departures?.[t].map(([m])=>m)||[]
}
export function nextRun(row,now,minute=null,kind=null){
 if(!row.times)return null
 for(let i=0;i<16;i++){
  const day=midnight(now)+dayMS*i
  if(kind!=null&&dayType(day)!==kind)continue
  for(const m of runsOn(row,day)){
   if(minute!=null&&m!==minute)continue
   const ts=day+60000*m
   if(ts>=now)return {ts,m}
  }
 }
 return null
}
export function vehicle(no,minute=null,dir=null,ts=null){
 const rec=assignments[no]||{operator:'',decks:[],models:[]}
 const row=timetable(no,dir??(timetable(no,1).times?.includes(minute)?1:0))
 const kind=ts==null?0:dayType(ts)
 const entry=minute==null||ts!=null&&specialDay(row,ts)?null:
  row.departures?row.departures[kind]?.find(([m])=>m===minute)?.[1]:rec.trips?.find(([s])=>s===hm(minute))?.[1]
 const specific=entry&&entry!=='DD'&&entry!=='SD'?entry:null
 const required=specific?deck(specific):entry||((rec.decks||[]).length===1?rec.decks[0]:null)
 const eligible=m=>drawable.has(m)&&(!required||deck(m)===required)
 const assigned=rec.models.filter(eligible)
 const photographed=(row.photoModels||rec.photoModels||[]).filter(eligible)
 const list=assigned.length?assigned:photographed
 const model=drawable.has(specific)?specific:list.length?list[(minute==null?0:Math.floor(minute/3))%list.length]:required==='DD'?'B9TL':'A22'
 const grade=specific===model?'trip':specific||!list.length?'fallback':assigned.length?'line':'photo'
 const proof=grade==='trip'?'班次配车':grade==='line'?'线路配车参考':grade==='photo'?'线路实拍参考':'同层替代'
 const deckOnly=grade==='photo'&&entry&&rec.note==='deck-only'
 const note=(deckOnly?(entry==='SD'?'单层':'双层')+' · 车型未核，按线路实拍示意':proof)+' · '+models[model]+(specific&&specific!==model?'（原车 '+(models[specific]||specific)+'）':'')
 return {model,operator:rec.operator,note,grade,required,specific,operatorSource:rec.operatorSource,source:rec.source,photo:row.photoSource||rec.photoSource}
}
export const bandNames=['06:30–08:30','08:31–16:59','17:00–19:00','19:00 后']
export function frequency(row,ts){
 const d=dayType(ts),fri=d===0&&new Date(ts).getUTCDay()===5
 return (fri&&row.bands?.[3])||row.bands?.[d]
}
export function active(row,now,station=0){
 if(!row.windows||station<0||row.offsets&&station>=row.offsets.length)return null
 const origin=now-1000*(row.offsets?.[station]||0)
 // A 00:20 last departure belongs to the preceding operating day.
 for(const day of [midnight(origin),midnight(origin)-dayMS]){
  const e=specialDay(row,day)
  const win=e?.window||row.windows[dayType(day)]
  if(!win)continue
  const time=(origin-day)/60000
  if(row.times){
   const minute=runsOn(row,day).find(m=>time>=m-.18&&time<m+.22)
   if(minute!=null)return {minute,exact:true,day}
  }else if(time>=win[0]&&time<=(e?.last?.[0]??win[1])+.25)return {minute:Math.floor(time),exact:false,day}
 }
 return null
}
export function pace(t){
 const row=timetable(t.no,t.dir)
 const duration=row.duration?.reduce((a,b)=>a+b,0)*30
 if(row.offsets?.length===t.list.length){
  const times=row.offsets.slice()
  // Use the published travel time as the duration if the stop times describe
  // a fast early/late trip. Individual intermediate calls remain simulated.
  const scale=duration?Math.max(.75,Math.min(1.35,duration/times.at(-1))):1
  return times.map(v=>v*scale)
 }
 return duration?t.list.map(p=>p.d/t.total*duration):null
}


// Check all regular service days and all known directions, including
// unidirectional peak-hour short workings. Holiday substitutions do not
// inherit an ordinary duty's vehicle.
const verified=new Set(),gaps=new Set()
const exampleDays=[Date.UTC(2026,11,21),Date.UTC(2026,11,19),Date.UTC(2026,11,20)]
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
