// Reconcile independent driving probes, the dated road register and the
// rendered street signs. Nothing in this program edits acceptance records.
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {areaIndex} from './dist/sg-areas.js'
import {indexData,tiles} from './dist/sg-net.js'
import {components} from './qa/roads-components.mjs'
import {routeOptions} from './dist/sg-rights.js'
import {access,when,proof} from './qa/pavement-survey.mjs'
import {clipAreas} from './qa/area-clip.mjs'

const dir=process.argv[2]
assert(dir,'Usage: node audit-areas.mjs <pavement-results-directory>')
const files={},load=f=>{
 const bytes=readFileSync('dist/'+f)
 files[f]=createHash('sha256').update(bytes).digest('hex')
 return JSON.parse(gunzipSync(bytes))
}
const raw=k=>load('sg/'+k+'.bin')
for(const file of [...proof,'sg-directions.js','sg-dispatch.js']){
 files[file]=createHash('sha256').update(readFileSync('dist/'+file)).digest('hex')
}
globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {prepareExits,exitTile}=await import('./dist/sg-exits.js')
files['sg-exit-data.js']=createHash('sha256').update(readFileSync('dist/sg-exit-data.js')).digest('hex')
const {model}=await import('./dist/geo.js')
const {setCollector}=await import('./dist/render.js')
const {masks}=await import('./dist/sg-world.js')
const db=indexData(...['roads','blocks','land','transit','places'].map(raw),masks,raw('streets'),raw('volumes'))
const register=load('validation/roads.json.gz'),origin=load('validation/lineage.json.gz')
const corrections=load('validation/volume-sources.json.gz')
const districts=areaIndex(raw('areas')),split=clipAreas(districts)
const {kinds,heights}=origin
assert.equal(origin.blocks.length,db.blocks.length)
assert.equal(heights.length,db.blocks.length)
const goals=new Map(readFileSync('MILESTONES.md','utf8').split('## 分区索引')[1].split('\n')
 .map(s=>s.match(/^\| (M\d+) \| ([^|]+) \| (.+) \|$/)).filter(Boolean).map(([,id,area,names])=>[area,{id,names:names.split('、')}]))
assert.equal(goals.size,55)
const rows=new Map()
for(const d of [...districts.areas,{code:'outside',name:'OUTSIDE',area:'OUTSIDE'}]){
 const group=goals.get(d.area)
 if(d.code!=='outside')assert(group?.names.includes(d.name),d.area+' '+d.name)
 rows.set(d.code,{id:group?.id??null,code:d.code,name:d.name,area:d.area,metres:0,checked:0,clear:0,open:0,through:0,destination:0,driven:0,unblocked:0,
  circuit:0,roundTrip:0,entryOnly:0,exitOnly:0,unlinked:0,noLane:0,
  entries:0,unknown:0,walk:0,motor:0,ends:0,signs:0,installed:0,verified:0,buildings:0,
  initialEstimated:0,mixed:0,partial:0,underground:0,...Object.fromEntries(kinds.map(k=>[k,0]))})
}
const rowAt=(x,z)=>rows.get(districts.at(x,z)?.code||'outside')
for(const [,x,z,,access] of register.entries){
 assert(['unknown','walk','motor'].includes(access))
 const r=rowAt(x,z)
 r.entries++;r[access]++
}
for(const [,x,z] of register.ends)rowAt(x,z).ends++
// Compare independent lengths, before splitting into the smaller game
// mesh sections used for the driving trials.
const roadState=components(routeOptions({mode:'car',now:when,local:true}))
const {graph,open,enter,leave,main}=roadState
function segmentStatus(i){
 if(!(open[i]||open[i+1]))return 'noLane'
 if(main[i]||main[i+1])return 'circuit'
 const to=enter[i]||enter[i+1],from=leave[i]||leave[i+1]
 return to&&from?'roundTrip':to?'entryOnly':from?'exitOnly':'unlinked'
}
for(const [i,w] of db.roads.entries()){
 const original=register.roadIds[i]==='motor'
 const {sides,publicWay}=access(w)
 if(!original&&!sides.length)continue
 const a=w[5]
 for(let j=2;j<a.length;j+=2)split(a[j-2],a[j-1],a[j],a[j+1],(d,len)=>{
  const r=rows.get(d?.code||'outside')
  if(original)r.metres+=len
  if(!sides.length)return
  r.open+=len
  r[segmentStatus(graph.base[i]+j-2)]+=len
  if(publicWay)r.through+=len
  else r.destination+=len
 })
}
// The centroid of the largest triangle stays inside concave footprints
// and clear of courtyards. Assign one outline to just one district.
for(const [i,b] of db.blocks.entries()){
 const a=b[3],tri=b[4]
 let best=0,x,z
 for(let j=0;j<tri.length;j+=3){
  const p=tri[j]*2,q=tri[j+1]*2,s=tri[j+2]*2
  const area=Math.abs((a[p]-a[s])*(a[q+1]-a[s+1])-(a[q]-a[s])*(a[p+1]-a[s+1]))
  if(area<=best)continue
  best=area;x=(a[p]+a[q]+a[s])/3;z=(a[p+1]+a[q+1]+a[s+1])/3
 }
 assert(best>0,'Degenerate block '+i)
 const r=rowAt(x,z)
 const kind=kinds[heights[i]]
 if(kind==='estimated')r.initialEstimated++
 if(b.source===4){r.underground++;continue}
 r.buildings++
 if(kind!=='estimated'){r[kind]++;continue}
 if(b.source===1){r.hdbFloors++;continue}
 if(b.source===2){
  const methods=new Set(corrections[i][2].map(v=>v[2]))
  if(methods.size===2)r.mixed++
  else if(methods.has('height'))r.taggedHeight++
  else r.osmFloors++
  continue
 }
 if(b.source===3)r.partial++
 r.estimated++
}
// Count a directed exit once, at the rendered advance face. Its marker
// may be in another tile or subzone. Neither the road centreline nor the
// location of the fork necessarily falls in the sign's subzone.
const signs=prepareExits(),faces=new Map()
setCollector(b=>b.clear())
try{
 for(const tile of tiles.values()){
  const boards=tile.exitSigns,markers=tile.exitMarkers
  if(!boards.length&&!markers.length)continue
  tile.labels=[];model(()=>exitTile(tile))
  assert.equal(tile.labels.length,boards.length+markers.length)
  for(const [i,site]of [...boards,...markers].entries()){
   assert(!faces.has(site))
   faces.set(site,tile.labels[i])
  }
 }
}finally{setCollector(null)}
assert.equal(faces.size,2*signs.length)
for(const s of signs){
 const board=faces.get(s),marker=faces.get(s.marker)
 assert(board?.advance&&board.ref===s.ref&&board.express===s.code)
 assert(marker?.exit&&marker.name==='EXIT  '+s.ref)
 const r=rowAt(board.x,board.z)
 r.signs++
 if(s.installed&&s.marker.installed)r.installed++
 // An inferred sign is never evidence for the real sign's legend or location.
}
const measurements=original=>['e200','carrera','jazz'].map(model=>{
 const data=JSON.parse(readFileSync(join(dir,(original?'base-':'pavement-')+model+'.json'),'utf8'))
 assert.equal(data.summary.original,original)
 assert.equal(data.summary.when,when)
 for(const f of proof)assert.equal(data.files[f],files[f],f+' changed during driving trials')
 assert.equal(data.summary.model,model);assert.deepEqual(data.issues,[])
 return data
})
const trials=measurements(true),openTrials=measurements(false)
for(const r of rows.values())for(const [batch,field,checked,clear]of [[trials,'metres','checked','clear'],[openTrials,'open','driven','unblocked']]){
 const tests=batch.map(v=>v.areas[r.code])
 for(const t of tests){
  assert(Math.abs(r[field]-t.length)<.001,[r.name,field,r[field],t.length].join(' '))
  assert(t.checked<=t.length&&t.clear<=t.checked)
 }
 r[checked]=Math.min(...tests.map(t=>t.checked))
 r[clear]=Math.min(...tests.map(t=>t.clear))
}
const counts=Object.keys(rows.get('outside')).slice(4)
function sum(areas){
 return Object.fromEntries(counts.map(k=>[k,areas.reduce((n,r)=>n+r[k],0)]))
}
const outside=rows.get('outside')
rows.delete('outside')
const zones=[...rows.values()]
const areas=[...goals].map(([area,{id,names}])=>{
 const parts=zones.filter(r=>r.area===area)
 assert.equal(parts.length,names.length)
 return {id,area,zones:parts.length,...sum(parts)}
})
const total=sum([...zones,outside])
const directions=Object.fromEntries(Object.entries({open,main,enter,leave}).map(([k,a])=>[k,a.reduce((x,y)=>x+y,0)]))
console.log('original source directions',directions)
const result={directions,version:JSON.parse(readFileSync('package.json')).version,files,probes:trials.map(d=>d.summary),openProbes:openTrials.map(d=>d.summary),
 total,areas,zones,outside}
console.log(total,'outside',outside)
console.log('no open road',zones.filter(r=>!r.open).map(r=>r.name))
assert.equal(total.entries,31539);assert.equal(total.ends,2522)
assert.equal(total.buildings+total.underground,124293);assert.equal(total.initialEstimated,86194)
assert.equal(total.signs,216);assert.equal(total.installed,total.signs);assert.equal(total.verified,0)
writeFileSync(join(dir,'areas.json'),JSON.stringify(result,(k,v)=>typeof v==='number'?+v.toFixed(4):v,1)+'\n')
