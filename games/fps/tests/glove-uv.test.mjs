import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Vector3,Triangle} from '../dist/vendor/three.core.js'
import {unpack} from '../dist/collection.js?v=2.22.61'
import {chartAudit} from '../tools/chart-audit.mjs'
import {reliefChart} from '../tools/mesh.mjs'
import {studyViews} from '../tools/study-views.mjs'

function read(archive){
 const data=gunzipSync(readFileSync(new URL('../dist/art/'+archive+'.bin',import.meta.url)))
 return unpack(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
}
const hands=read('arms'),field=read('field-gear')
// Rendering a packed fingertip from the side can reveal a reversed strip
// inside a sharp turn. Join UV splits on the final position grid. Each
// directed edge on the closed fabric needs exactly one opposite edge.
function checkShape({part,g},label){
 const {position,normal}=g.attributes,faces=g.index.array
 const point=(a,i)=>new Vector3().fromBufferAttribute(a,i)
 const ids=new Map(),edges=new Set()
 const id=Array.from({length:position.count},(_,i)=>{
  const key=point(position,i).toArray().join()
  if(!ids.has(key))ids.set(key,ids.size)
  return ids.get(key)
 })
 for(let i=0;i<faces.length;i+=3){
  const tri=[faces[i],faces[i+1],faces[i+2]]
  const axis=tri.reduce((s,j)=>s.add(point(normal,j)),new Vector3()).normalize()
  const face=new Triangle(...tri.map(j=>point(position,j)))
  assert(face.getNormal(new Vector3()).dot(axis)>.05,label+'/'+part+' fold '+i/3)
  for(let j=0;j<3;j++){
   const a=id[tri[j]],b=id[tri[(j+1)%3]]
   assert(!edges.has(a+'-'+b),label+'/'+part+' doubled edge')
   edges.add(a+'-'+b)
  }
 }
 for(const key of edges)assert(edges.has(key.split('-').reverse().join('-')),label+'/'+part+' seam')
 return faces.length/3
}
let fingers=0,count=0
for(const stance of [0,1])for(const level of [1,2]){
 const key='hands'+stance+'_'+level,records=hands[key]
 for(const mesh of records)if(/^(?:digit|grip|thumb)/.test(mesh.part)&&mesh.material==='weave')fingers+=checkShape(mesh,key)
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
console.log(fingers,'closed fabric faces,',count,'mapped rubber faces, both hands, both LODs and the compact archive,',views.length,'study poses.')
