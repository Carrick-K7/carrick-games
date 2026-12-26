import assert from 'node:assert/strict'
import {db,route,saveReport} from './qa/service-check.mjs'
import {checkInterchange} from './qa/check-interchange.mjs'
import {inBlock,inside,lowRoof,onTrack,point} from './dist/sg-net.js'
import {bedok} from './dist/sg-bedok.js'

const board={
 '60':'B1','69':'B1','225G':'B1','225W':'B2','401':'B2','35':'B2','35A':'B2','35M':'B2',
 '196':'B3','196A':'B3','168':'B3','30e':'B4','30':'B4','222':'B4','222A':'B4',
 '197':'B5','228':'B5','14':'B6','14A':'B6','38':'B6','87':'B6',
 '32':'B7','155':'B7','17A':'B7','17':'B7','7':'B8','7A':'B8','16':'B8','16M':'B8',
 '26':'B8','229':'B8','9':'B10','9A':'B10','40':'B10','854':'B10','33':'B10','33B':'B10'
}
const pooled={'84309':'A1','84651':'A2','84541':'A2','84021':'A3','72019':'A3','84039':'A5','84131':'A5'}
const report=checkInterchange('84009',66,6,(no,dir,i,before,after)=>after?board[no]:pooled[before])
assert.equal(report.platforms.length,13)
assert.equal(route('854e').list.at(-2).id,'72019')
assert.equal(route('854e').list.at(-1).alight,true)
assert.equal(route('854',1).list[0].berth,'B10')
assert(!bedok.stands.some(s=>s.label==='B9'||s.label==='A4'))
const hall=db.blocks[86884]
assert.equal(hall.terminal,'84009')
assert.equal(hall[2],62)
assert(!inBlock(bedok.entry.x,bedok.entry.z,.15))
let entrances=0,exits=0,through=0
function gate(b,i,x,z,h){
 const a=b.list[i].d,e=b.list[i+1].d
 const cross=onTrack(b.seg,{x,z},a,e)
 assert(cross.dist<5,b.no+' misses gate '+x+' by '+cross.dist)
 const p=point(b.seg,cross.d-10)
 assert(Math.cos(p.h-h)>.79,b.no+' wrong approach '+p.h)
 return +cross.dist.toFixed(2)
}
for(const c of report.calls){
 const {no,dir,index:i,after,before}=c,b=route(no,dir),s=b.list[i].stand
 assert(Math.abs(c.level)<.01&&inside(hall[3],s.x,s.z)&&!lowRoof(s.x,s.z,0,1.29))
 assert(!inBlock(s.x,s.z,0)&&inBlock(s.x,s.z,7))
 if(before){
  c.entryGap=gate(b,i-1,12203.1,2711.3,2.72)
  entrances++
 }
 if(after){
  c.exitGap=gate(b,i,12076.4,2737.7,-.25)
  exits++
  // Check distances against rounded operator stop intervals. A former
  // detour to the east past EW5 and back added over one kilometre.
  const reference={'84659':500,'84549':600,'84301':600,'84031':700,'84029':700,'84139':700}[after]
  const length=b.list[i+1].d-b.list[i].d
  assert(reference&&Math.abs(length-reference)<170,no+' '+length+' m')
 }
 if(before&&after){assert(['60','69'].includes(no)&&s.label==='B1');through++}
}
assert.equal(through,2)
Object.assign(report,{entrances,exits,through})
console.log('Bedok mall checks',entrances,'east entries',exits,'west exits',through,'through services')
saveReport(report)
