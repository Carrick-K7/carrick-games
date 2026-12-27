import assert from 'node:assert/strict'
import {dayType,isPublicHoliday,dayMS} from './dist/sg-dispatch.js'

// https://www.mom.gov.sg/newsroom/press-releases/2025/0616-public-holidays-for-2026
// https://www.mom.gov.sg/newsroom/press-releases/2026/0618-public-holidays-for-2027
const gazette=[
 '01-01 02-17 02-18 03-21 04-03 05-01 05-27 05-31 06-01 08-09 08-10 11-08 11-09 12-25',
 '01-01 02-06 02-07 02-08 03-10 03-26 05-01 05-17 05-20 08-09 10-28 12-25'
]
for(let year=2026;year<2028;year++){
 const days=new Set(gazette[year-2026].split(' '))
 for(let d=Date.UTC(year,0,1);d<Date.UTC(year+1,0,1);d+=dayMS){
  const date=new Date(d),day=date.getUTCDay(),holiday=days.has(date.toISOString().slice(5,10))
  for(const t of [d,d+dayMS-1]){
   assert.equal(isPublicHoliday(t),holiday,date.toISOString())
   assert.equal(dayType(t),holiday||day===0?2:day===6?1:0,date.toISOString())
  }
 }
}
console.log('Singapore 2026–2027 public holidays, ordinary Sundays and replacement Mondays verified')
