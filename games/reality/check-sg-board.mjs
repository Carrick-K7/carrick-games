import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {calendar} from './dist/sg-times.js'
import {dayMS,dayType,active,dispatchAtStop,frequency,methodLabel,nextCall,nextRun,pace,prepareDispatch,punctuality,runsOn,selectedRun,serviceBoard,serviceWindows,specialDay,timetable,vehicle,runKey} from './dist/sg-dispatch.js'

const [stops,lines]=JSON.parse(gunzipSync(readFileSync(new URL('./dist/sg/transit.bin',import.meta.url))))
prepareDispatch({lines,stops})
const mon=Date.UTC(2026,11,21)
const time=s=>60*Number(s.slice(0,2))+Number(s.slice(-2))
// LTA 2026 Christmas and New Year eves, independently transcribed from
// XmasNYEve_OpHrAdjustmentPM_20261224.pdf, pages 1–2. '&' denotes a pair
// of departures, '-' denotes a window. An unpaired value is a last bus.
const adjustments=[
 ['77009','6','1500'],
 ['03222','10e','1315-1400'],['03222','196e','1315-1339'],['03222','646','1315&1330'],['03222','648 650','1300&1320'],
 ['09048','14e','1300-1324'],['16069','30e','1300-1348'],['92059','43e','1250-1600'],['95151','44','1215-1415'],
 ['95051','89e','1130-1330'],['02101','97e','1300-1400'],['10499','174e','1251-1345'],
 ['43009','177','1130-1330'],['43009','453','1300-1630'],['43571','451','1300-1530'],['42151','452','1300-1630'],
 ['74009','454','1200-1530'],['45009','455','1300-1630'],['52499','456','1215-1545'],
 ['70289','457 458 459','1230-1430'],['75009','460','1200-1530'],['59049','461','1230-1600'],
 ['03241','656 663','1315&1330'],['03241','652','1310&1325'],['03241','654','1310-1340'],
 ['03241','660','1312-1340'],['03241','660M','1305-1333'],['03241','665','1300&1320'],
 ['03539','649 684','1300&1320'],['03539','651 653 657','1315-1330'],['03539','655 667','1320&1335'],
 ['03539','661 668','1310&1325'],['03539','670','1320-1335'],['03539','674','1315-1415'],
 ['02151','647','1300&1320'],['02151','666','1308&1323'],['02151','671','1225-1324'],['02151','672','1253-1323'],
 ['02149','673 677','1305&1320'],['02149','675 676 678','1310&1325'],['02149','679','1300&1315'],
 ['08041','680','1305&1320'],['08041','682','1300&1315'],['50119','681','1305&1320'],['50119','683','1300&1315'],
 ['14009','963e','1300&1320'],['47121','981','1240-1510']
]
const split=['177','454','455','456','460']
const checked=new Set()
let calls=0
for(const [stop,numbers,record]of adjustments)for(const no of numbers.split(' ')){
 const dir=no==='6'||split.includes(no)?0:1
 const row=timetable(no,dir),id=no+'/'+dir,minutes=record.split(/[-&]/).map(time)
 const kind=record.includes('&')?'exact':record.includes('-')?'window':'last'
 assert.equal(lines.find(([n,d])=>n===no&&d===dir)[3][0],stop,id)
 assert(!checked.has(id));checked.add(id)
 for(const day of [mon+3*dayMS,mon+10*dayMS]){
  assert.deepEqual(specialDay(row,day),{[kind]:minutes},id)
  for(const other of [day-1,day+dayMS,Date.UTC(2027,11,24),Date.UTC(2027,11,31)])assert(!specialDay(row,other))
  const board=serviceBoard(row,day),last=minutes.at(-1),first=kind==='last'?380:minutes[0]
  const revised=board.filter(s=>s.minute>=first)
  assert.equal(revised[0]?.minute,first,id)
  assert.equal(revised.at(-1).minute,last,id)
  if(kind==='exact')assert.deepEqual(revised.map(s=>s.minute),minutes,id)
  if(split.includes(no)){
   assert.deepEqual(serviceWindows(row,day)[0],no==='177'?[350,520]:[390,600])
   assert.deepEqual(board.filter(s=>s.minute<first),serviceBoard(row,mon).filter(s=>s.minute<660))
   assert(!active(row,day+660*60000))
  }else assert.equal(board.length,revised.length,id)
  assert(!dispatchAtStop(row,day+(last+1)*60000))
  for(const s of revised){
   const ts=day+s.minute*60000
   const run=dispatchAtStop(row,ts)
   assert.equal(run?.exact,kind==='exact');assert.equal(run.ts,ts)
   assert.equal(nextCall(row,ts).ts,ts)
   assert.equal(!!active(row,ts),true,id)
   assert.notEqual(vehicle(no,s.minute,dir,day).grade,'trip')
   calls++
  }
  if(row.times)for(const m of row.times){
   if(m>last){
    assert(!dispatchAtStop(row,day+m*60000))
    assert(!nextRun(row,day,m)||nextRun(row,day,m).ts>=day+dayMS)
   }
  }
 }
}
assert.equal(checked.size,59)
assert.deepEqual(new Set(Object.keys(calendar).filter(k=>calendar[k].eve)),checked)
const windows={
 '179/0':[[360,1440],[360,1440],[390,1460]],
 '95/0':[[420,1410],[420,1410],[420,1410]],
 '123/0':[[345,1425],[345,1425],[360,1425]],
 '123/1':[[360,1425],[360,1425],[375,1425]]
}
const unique=new Set()
let stopsChecked=0
for(const [key,intervals]of Object.entries(windows)){
 const row=calendar[key],[no,dir]=key.split('/')
 const plan=pace({no,dir:+dir,list:row.offsets})
 for(let d=-7;d<=14;d++){
  const day=mon+d*dayMS,kind=dayType(day),[start,end]=intervals[kind]
  assert.deepEqual(serviceWindows(row,day),[[start,end]])
  assert.deepEqual(runsOn(row,day),[])
  assert.equal(nextRun(row,day),null)
  const board=serviceBoard(row,day)
  assert.equal(board[0].minute,start)
  assert.equal(board.at(-1).minute,end)
  assert.equal(frequency(row,day),row.bands[kind===0&&new Date(day).getUTCDay()===5&&row.bands[3]?3:kind])
  let last=-1
  for(const s of board){
   assert(s.minute>last);last=s.minute
   assert(!s.exact&&methodLabel(s)==='班距推算')
   const ts=day+s.minute*60000,id=runKey(no,dir,ts)
   assert(!unique.has(id));unique.add(id)
   const run=nextCall(row,ts)
   assert.equal(run.ts,ts);assert.equal(run.day,day)
   for(let i=0;i<plan.length;i++){
    const target=ts+Math.round(plan[i]*1000)
    const selected=selectedRun(row,run,i),waiting=nextCall(row,target,i),passing=dispatchAtStop(row,target,i)
    assert.equal(selected.at,target)
    for(const call of [selected,waiting,passing]){
     assert.equal(call.ts,ts);assert.equal(call.day,day);assert.equal(call.at,target)
     assert(!call.exact)
    }
    assert.equal(runKey(no,dir,passing.ts),id)
    stopsChecked++
   }
   assert.equal(selectedRun(row,{...run,m:s.minute+1},0),null)
  }
 }
}
for(const no of ['95','199','123']){
 const choices=new Set()
 for(const {minute}of serviceBoard(timetable(no,0),mon)){
  const ts=mon+60000*minute
  const v=vehicle(no,minute,0,ts)
  assert.notEqual(v.grade,'trip')
  assert.equal(v.model,vehicle(no,minute,0,dispatchAtStop(timetable(no,0),ts,0).ts).model)
  choices.add(v.model)
 }
 assert(choices.size>1,no+' does not rotate simulated vehicles')
}
const peak=timetable('648',0),first=nextCall(peak,mon)
assert.equal(vehicle('648',453,0,mon).model,'A22')
assert.equal(vehicle('648',453,0,mon).grade,'trip')
assert.notEqual(vehicle('648',453,1,mon).grade,'trip')
assert.notEqual(vehicle('648',453,0,mon+5*dayMS).grade,'trip')
assert.equal(first.m,435)
assert.equal(nextCall(peak,mon+4*dayMS).day,mon+7*dayMS)
assert.match(punctuality({departure:first,index:0,plan:[0]},first.ts+61000),/计划发车 07:15 · 模拟晚点 1 分/)
assert.match(punctuality({departure:first,index:0,plan:[0]},first.ts-4000),/还有 4 秒/)
assert.equal(selectedRun(peak,first,80),null)
console.log('Eves',checked.size,'x 2, calls',calls,'headway runs',unique.size,'through-stop checks',stopsChecked)
