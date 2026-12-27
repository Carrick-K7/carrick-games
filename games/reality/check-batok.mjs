import assert from 'node:assert/strict'
import {route,db,saveReport,busPose} from './qa/service-check.mjs'
import {checkInterchange} from './qa/check-interchange.mjs'
import {point,onTrack,inBlock} from './dist/sg-net.js'
import {standAt} from './dist/sg-terminals.js'
import {batok} from './dist/sg-bukit-batok.js'

// Published ranges, separate from the actual simulated dispatch.
const groups=[
 ['173 173A',3,4],['947',5,7],['77',8,10],['991 991A',11,12],
 ['990',13,14],['852',15,16]
]
const north={'106':'B3','106A':'B3','177':'B3','61':'B4','941':'B4','945':'B4',
 '189':'B5','189A':'B5','453':'B5','992':'B5'}
const south={
 '173':['A4','A4'],'173A':['A3'],'947':['A7','A5'],'77':['A10','A8'],
 '991':['A12','A12'],'991A':['A11'],'990':['A14','A13'],'852':['A15','A16']
}
const report=checkInterchange('43009',32,6,(no,dir,i,before)=>{
 if(south[no])return south[no][Number(!!before)]
 if(!before)return north[no]
 return before==='43411'||before==='43751'?'B2':'B1'
})
assert.equal(db.blocks[8663].terminal,'43009')
assert.equal(report.platforms.length,17)
assert.deepEqual(batok.reserve.map(s=>s.label),['A1','A2','A6','A9','A17'])
for(const r of batok.reserve)assert(!standAt(r.wait))
const {face}=batok
// The northern parking rows are open at street level. The narrow
// eastern wall, upper garage and structural space are still solid.
assert(!inBlock(...face.at(0,25),0))
assert(inBlock(...face.at(0,25),7))
assert(inBlock(...face.at(57.2,18),0))
let endOn=0,ingress=0,egress=0,reversing=0
for(const row of report.calls){
 const {no,dir,before,stand}=row
 const b=route(no,dir),i=Math.max(0,row.index-1),start=b.list[i].d,end=b.list[i+1].d
 const s=b.list[row.index].stand,arrive=!!before
 const group=groups.find(([list])=>list.split(' ').includes(no))
 let u,v
 if(group){
  endOn++
  const n=Number(stand.slice(1))
  assert(s.endOn&&stand[0]==='A'&&n>=group[1]&&n<=group[2])
  u=arrive?53.13:49.1;v=12
  const [x,z]=face.at(u,v)
  assert(!inBlock(x,z,0)&&inBlock(x,z,7))
  if(!arrive){
   assert(b.reverseEnd>20&&b.reverseEnd<27)
   const p=point(b.seg,b.reverseEnd)
   assert(Math.cos(p.h-face.h)<-.999)
   const a=busPose(b,b.reverseEnd-.01),z=busPose(b,b.reverseEnd+.01)
   assert(Math.cos(z.h-a.h)>.9997,no+' steering discontinuity')
   row.change=+b.reverseEnd.toFixed(2);reversing++
  }
 }else{
  assert(!s.endOn)
  u=arrive?36.65:-75.6;v=59
 }
 const [x,z]=face.at(u,v)
 const pass=onTrack(b.seg,{x,z},start,end)
 assert(pass.dist<1.46,no+' gate '+pass.dist)
 const h=point(b.seg,pass.d).h
 assert(Math.cos(h-face.h-(arrive?1:-1)*Math.PI/2)>.985,no+' wrong direction')
 row.gate=+pass.dist.toFixed(3)
 if(arrive)ingress++
 else egress++
 // Do not drive past the exit, U-turn at the next junction and return.
 const length=end-start
 assert(length<(no==='453'?2700:590),no+' '+dir+' length '+length)
 row.metres=+length.toFixed(2)
}
assert.deepEqual([ingress,egress,endOn,reversing],[14,18,14,8])
console.log('Bukit Batok',ingress,'entries',egress,'exits',endOn,'south calls',reversing,'back-outs')
saveReport(Object.assign(report,{ingress,egress,endOn,reversing}))
