import assert from 'node:assert/strict'
import {db,route,saveReport} from './qa/service-check.mjs'
import {checkInterchange} from './qa/check-interchange.mjs'
import {onTrack,point,worldStop,inBlock} from './dist/sg-net.js'
import {tampinesConcourse} from './dist/sg-tampines.js'

const report=checkInterchange('75019',2,0,(no,dir,i,before,after)=>{
 assert.equal(no,'39')
 return after?'B1':'A1'
})
assert.equal(report.platforms.length,2)
const {face,entry}=tampinesConcourse
assert(!inBlock(entry.x,entry.z,.15))
assert.equal(worldStop('75019').name,'Tampines Concourse Int')
assert.equal(db.blocks[44683].sg.name,'Tampines Concourse Bus Interchange')
for(const [dir,v,h] of [[0,424.3,Math.PI],[1,433.2,0]]){
 const b=route('39',dir),i=dir?b.list.length-2:0
 assert.equal(b.list[i+1-dir].id,dir?'76051':'76059')
 const [x,z]=face.at(62,v)
 const cross=onTrack(b.seg,{x,z},b.list[i].d,b.list[i+1].d)
 assert(cross.dist<1)
 assert(Math.cos(point(b.seg,cross.d).h-face.h-h)>.96)
 assert(!b.list.some(q=>q.id==='75009'||q.id==='74009'))
}
console.log('Tampines Concourse 39 enters through the northern lane and departs from B1 through the southern lane')
saveReport(report)
