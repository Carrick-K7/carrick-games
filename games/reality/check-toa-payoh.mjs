import assert from 'node:assert/strict'
import {route,saveReport} from './qa/service-check.mjs'
import {checkInterchange} from './qa/check-interchange.mjs'
import {inBlock} from './dist/sg-net.js'
import {toa} from './dist/sg-toa-payoh.js'
import {standAt} from './dist/sg-terminals.js'

// Boarding changes on 5 December 2026. Inbound single-ended services
// use the same platform; sawtooth services terminate at the linear bay.
const board={
 '143':'A1','139':'A2','139A':'A2','145':'A3','8':'A5','90':'A6','90A':'A6','155':'A7',
 '88':'A10','141':'A11','26':'A12','28':'A13','31':'A14',
 '142':'B1','142A':'B1','231':'B1','238':'B1','230M':'B2','232':'B2','235':'B2',
 '73':'B3','163':'B3','157':'B4','159':'B4'
}
const report=checkInterchange('52009',45,19,(no,dir,i,before,after)=>
 !after&&(no==='73T'||board[no]?.startsWith('B'))?'L':board[no])
assert.equal(report.platforms.length,16)
assert.deepEqual(toa.unused.map(s=>s.label),['A4','A8','A9'])
for(const s of toa.unused)assert(!standAt(s.wait))
assert(!inBlock(toa.entry.x,toa.entry.z,.15)&&inBlock(3046,1923,.15)&&inBlock(3046,1995,7))
assert.equal(route('142').list[0].berth,'B1')
assert.equal(route('142').list.at(-1).berth,'L')
assert.equal(route('143',1).list.at(-1).berth,'A1')
assert.equal(route('232').list.at(-2).id,'52189')
assert(route('232').total-route('232').list.at(-2).d<400)
assert.deepEqual(route('73').list.slice(27,30).map(q=>q.id),['52501','52009','52509'])
for(const row of report.drives){
 const [no,dir]=row.label.split('/')
 const t=route(no,+dir)
 const reverse=row.calls[0].id==='52009'&&board[no].startsWith('A')
 if(reverse)assert(t.reverseEnd>20&&t.reverseEnd<32&&row.reverse>20)
 else assert(!row.reverse)
}
saveReport(report)
