// Singapore wall time, 24 December 2026, 18:00 to the last bus.
// Operator notices and the LTA street map are recorded in DATA.md.
// Membership is explicit: 16M, 502A, 190A, 174e, etc. are not inferred.
import {biologyGap,beforeBiology,biologyCode,biologyDay} from './sg-biology.js'
import {db,busTrip} from './sg-net.js'
import {roadRoute} from './sg-directions.js'
import {midnight,dayMS,timetable,serviceOffsets,nextCall} from './sg-dispatch.js'
const eventDay=Date.UTC(2026,11,24),start=eventDay+18*3600000
const diversions=new Map()
for(const [codes,stops]of [
 ['36 36B 77 124 143 167 174 190 518 972 972A 972M',['09047']],
 ['7 7B 106 111 123 502',['09048']],
 ['14 16 65 175',['13191','09048']]
])for(const no of codes.split(' '))diversions.set(no,stops)
const variants=new WeakMap()
export const eventCode='orchard-20261224'
export function exception(line,run){
 if(!run)return
 const earlier=biologyGap(line,run.day)
 if(earlier||run.day!==eventDay)return earlier
 const [no,dir,,ids]=line,skip=diversions.get(no)
 if(!skip)return
 const from=ids.indexOf(skip[0])
 if(from<=0||!skip.every((id,i)=>id===ids[from+i]))return
 const seconds=serviceOffsets(timetable(no,dir))?.[from+skip.length-1]
 // Divert before entering the closed block if the final affected
 // stop would be reached during the closure. A 17:58 first call must
 // not send this bus into a barricade at 18:00.
 if(run.ts+1000*(seconds||0)<start)return
 return {from,to:from+skip.length-1,skip}
}
export function boardingRun(line,now,i,kind=null){
 const row=timetable(line[0],line[1])
 const run=nextCall(row,now,i,kind)
 const gap=exception(line,run)
 if(gap&&i>=gap.from&&i<=gap.to)return nextCall(row,now,i,kind,null,false,gap.until??eventDay+dayMS)
 return run
}
function detour(line,gap){
 const [no,dir,title,ids]=line
 if(variants.has(line))return variants.get(line)
 const t=busTrip(line),a=t.list[gap.from-1].bay,b=t.list[gap.to+1].bay
 // Force the eastern Grange Road carriageway and Orchard Link, never
 // the closed Orchard Road segment. No new path cuts through blocks.
 const via={x:1448,z:5542,h:1.53,road:64639}
 const options={mode:'bus',now:start,radius:40}
 const left=roadRoute(a,via,options),right=roadRoute(via,b,options)
 if(!left||!right)return null
 const path=[...left.path,...right.path.slice(2)].map(p=>Math.round(p*10))
 const positions=ids.map((_,i)=>i).filter(i=>i<gap.from||i>gap.to)
 const variant=[no,dir,title,positions.map(i=>ids[i]),line[4]]
 variant.ordinals=positions
 variant.alternate={start:gap.from-1,path}
 variant.detour=eventCode
 variants.set(line,variant)
 return variant
}
export function datedLine(line,run){
 const gap=exception(line,run)
 return gap?.until?beforeBiology(line,gap):gap?detour(line,gap):line
}
export function boardingChoice(t,index,now,selected){
 const line=db.lines.find(l=>l[0]===t.no&&l[1]===t.dir)
 const i=t.ordinals?.[index]??index
 const offset=serviceOffsets(timetable(t.no,t.dir))?.[i]||0
 const slot=selected||{day:midnight(now),ts:now-offset*1000}
 const gap=exception(line,slot)
 const closed=gap&&i>=gap.from&&i<=gap.to
 return {line,gap,closed,i,slot}
}
export function restoreLine(line,code,serviceDay){
 // A departure on the preceding service day keeps its original calls,
 // even when passengers reach the campus after midnight.
 const old=biologyGap(line,code===biologyCode?biologyDay-1:serviceDay??biologyDay)
 if(old)return beforeBiology(line,old)
 if(code!==eventCode)return line
 const gap=exception(line,{day:eventDay,ts:start})
 return gap?detour(line,gap):null
}
