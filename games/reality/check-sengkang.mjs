import assert from 'node:assert/strict'
import {db,route,saveReport} from './qa/service-check.mjs'
import {checkInterchange} from './qa/check-interchange.mjs'
import {inBlock,inside,lowRoof,onTrack,point,tiles,distTo} from './dist/sg-net.js'
import {sengkang} from './dist/sg-sengkang.js'

// Operator boarding plan from 31 October 2026. Subvariants using the
// same queue retain their own display and final destination.
const board={
 '371':'B1','372':'B1','159':'B2','159A':'B2','163':'B2','163A':'B2','163B':'B2','374':'B2',
 '80':'B3','80A':'B3','87':'B3','83':'B4','86':'B4'
}
const alight={'80':'A1','86':'A1','87':'A1','159':'A1','163':'A2','371':'A2','372':'A2','374':'A2','83T':'A2'}
const report=checkInterchange('67009',22,4,(no,dir,i,before,after)=>after?board[no]:alight[no])
assert.equal(report.platforms.length,6)
const {face,entry}=sengkang
assert(distTo(entry,{x:8425.26,z:-4685.16})<.015)
assert(!inBlock(entry.x,entry.z,.15))
const hall=db.blocks[121856]
for(const k of sengkang.halls)assert.equal(db.blocks[k].terminal,'67009')
const station=[...tiles.values()].flatMap(t=>t.metro||[]).find(t=>t.code==='STC')
assert(station&&station.doors.some(d=>d.letter==='B'))
assert.equal(route('83').list[15].stand.label,'B4')
assert.equal(route('83T').list.at(-1).stand.label,'A2')
assert.deepEqual(route('83').list.slice(14,17).map(s=>s.id),['67441','67009','67449'])
assert.deepEqual(report.shifted.map(r=>r.no).sort(),['372','374','83','83T'])
function gate(b,i,u,v,h){
 const [x,z]=face.at(u,v)
 const cross=onTrack(b.seg,{x,z},b.list[i].d,b.list[i+1].d)
 assert(cross.dist<3,b.no+' misses gate by '+cross.dist)
 assert(Math.cos(point(b.seg,cross.d).h-face.h-h)>.9,b.no+' wrong approach')
 return +cross.dist.toFixed(2)
}
let entries=0,north=0,south=0
for(const c of report.calls){
 const {no,dir,index:i,after,before}=c,b=route(no,dir),s=b.list[i].stand
 assert(inside(hall[3],s.x,s.z)&&!lowRoof(s.x,s.z,0,1.29))
 assert(Math.abs(c.level)<.01&&!inBlock(s.x,s.z,0)&&inBlock(s.x,s.z,7))
 if(before){
  c.entryGap=gate(b,i-1,56.8,-20,Math.PI)
  entries++
  const length=b.list[i].d-b.list[i-1].d
  if(before==='67441')assert(Math.abs(length-700)<65,no+' arrival '+length)
 }
 if(after){
  if(after==='67409'||after==='67449'){
   c.exitGap=gate(b,i,55,21,0)
   north++
  }else{
   c.exitGap=gate(b,i,57,-17.4,0)
   south++
  }
  const reference={'67409':200,'67449':800,'67191':400,'67189':400}[after]
  const length=b.list[i+1].d-b.list[i].d
  assert(Math.abs(length-reference)<80,no+' departure '+length)
 }
}
assert.deepEqual([entries,north,south],[10,5,8])
console.log('Sengkang',entries,'east entries',north,'northbound',south,'southbound, STC and exit D')
saveReport(report)
