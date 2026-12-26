import assert from 'node:assert/strict'
import {db,route,saveReport} from './qa/service-check.mjs'
import {checkInterchange} from './qa/check-interchange.mjs'
import {onTrack,point,worldStop,inBlock,distTo} from './dist/sg-net.js'
import {tampines} from './dist/sg-tampines.js'

// 291 and 293 return midway and continue the opposite loop. A terminal
// alighting call cannot be used as another origin for the same service.
const board={
 '23':'A1','81':'A2','8':'A3',
 '65':'B3','292':'B3','293':'B4','10':'B4','969':'B4','969A':'B4',
 '3':'B5','3A':'B5','20':'B5','31':'B5','31A':'B5','67':'B5',
 '68':'B7','68B':'B7','72':'B7','127':'B7','127A':'B7',
 '37':'B8','69':'B8','19':'B9','29':'B9','29A':'B9','291':'B9',
 '4':'B10','28':'B10','38':'B10','296':'B10','460':'B10'
}
const alight={
 '3':'B1','10':'B1','23':'B1','65':'B1','20':'B2','31':'B2','67':'B2','292':'B2'
}
const report=checkInterchange('75009',58,3,(no,dir,i,before,after)=>{
 if(!after)return alight[no]||'B6'
 if(no==='291'&&before)return 'B8'
 if(no==='293'&&before)return 'B3'
 return board[no]
})
assert.equal(report.platforms.length,13)
const {face,entry}=tampines
assert.equal(db.blocks[20118].terminal,'75009')
assert.equal(worldStop('75009').name,'Tampines Int')
assert.equal(worldStop('75019').name,'Tampines Concourse Int')
assert.equal(worldStop('74009').name,'Tampines Nth Int')
assert(distTo(entry,{x:13764.14,z:-538.56})<.02&&!inBlock(entry.x,entry.z,.15))
assert(distTo(entry,worldStop('74009'))>1450)
assert(distTo(entry,worldStop('75019'))>300)
const middle=[['68',20,'76521','B7','76529'],['291',13,'75121','B8','76191'],['293',18,'76051','B3','76191']]
assert.deepEqual(report.shifted.map(q=>[q.no,q.index,q.before,q.stand,q.after]),middle)
const movements=[]
function gate(b,i,u,v,a,kind){
 const [x,z]=face.at(u,v)
 const c=onTrack(b.seg,{x,z},b.list[i].d,b.list[i+1].d)
 const p=point(b.seg,c.d)
 assert(c.dist<3,b.no+' misses '+kind+' by '+c.dist)
 assert(Math.cos(p.h-face.h-a)>.94,b.no+' wrong direction at '+kind)
 movements.push({no:b.no,dir:b.dir,i,kind,gap:+c.dist.toFixed(2)})
}
for(const {no,dir,index:i,after,before,level} of report.calls){
 const b=route(no,dir),s=b.list[i].stand
 assert(Math.abs(level)<.01&&!inBlock(s.x,s.z,0))
 if(before){
  if(['B1','B2','B3'].includes(s.label))gate(b,i-1,-56,-17.7,0,'east in')
  else gate(b,i-1,64.4,51.8,Math.PI/2,'west in')
 }
 if(after){
  if(['B3','B4','B5'].includes(s.label))gate(b,i,-56,-21.5,Math.PI,'east out')
  else gate(b,i,41,99,-Math.PI/2,'west out')
 }
 if(s.endOn)assert(b.reverseEnd>16&&b.reverseEnd<28)
}
assert.equal(movements.length,61)
console.log('Tampines East / West',movements.length,'gate movements, 3 through calls, 3 reversing stands')
saveReport({...report,movements})
