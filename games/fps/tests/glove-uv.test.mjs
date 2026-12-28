import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {unpack} from '../dist/collection.js?v=2.22.12'
import {chartAudit} from '../tools/chart-audit.mjs'
import {reliefChart} from '../tools/mesh.mjs'
import {studyViews} from '../tools/study-views.mjs'

function read(archive){
 const data=gunzipSync(readFileSync(new URL('../dist/art/'+archive+'.bin',import.meta.url)))
 return unpack(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
}
const hands=read('arms'),field=read('field-gear')
let count=0
for(const stance of [0,1])for(const level of [1,2]){
 const key='hands'+stance+'_'+level,records=hands[key]
 const all=chartAudit(records)
 assert.equal(all.collapsed,0,key+' degenerate faces')
 const rubber=records.filter(r=>r.material==='rubber')
 for(const side of ['sleeveL','sleeveR'])assert(rubber.some(r=>r.part===side),side+' missing '+key)
 const stats=chartAudit(rubber)
 assert(stats.area>0&&stats.triangles>400)
 assert.equal(stats.unmapped,0,key+' unmapped rubber')
 assert.equal(stats.overTwoAreaFraction,0,key+' UV stretch')
 assert(stats.worstMappedRatio<=Math.sqrt(3)+1e-6,key+' dominant plane')
 const density=Math.sqrt(stats.uvArea/stats.area)
 assert(density>=12/Math.pow(3,.25)&&density<=12,key+' surface density')
 if(level===1)assert.deepEqual(stats,chartAudit(field[key].filter(r=>r.material==='rubber')))
 count+=stats.triangles
}
// A small shoulder that snaps to an X-facing surface must not fall onto XY.
const chart=reliefChart(1000,12).chart([[0,0,0],[0,.12,0],[.01,0,.13]],[[0,1,2]])
assert.deepEqual(chart(0,1),[6/4096,0])
assert.deepEqual(chart(0,2),[0,6/4096])
assert.throws(()=>reliefChart(1000,13))
const views=studyViews()
assert.equal(new Set(views.map(v=>v.name)).size,views.length)
assert.equal(views.filter(v=>v.action==='turn'&&!v.optic).length,34)
assert.deepEqual(views.filter(v=>v.action==='turn'&&v.optic==='vmx').map(v=>v.gun),[14,9])
assert(views.every(v=>v.pose.every(Number.isFinite)))
console.log(count,'mapped rubber faces, both hands, both LODs and the compact archive,',views.length,'study poses.')
