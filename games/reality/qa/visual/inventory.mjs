// Inventory in-memory channels as well as standalone files. The verifier
// has no writer. Preview a proposal on stdout, review before adoption.
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync,realpathSync} from 'node:fs'
import {resolve,sep} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {gunzipSync} from 'node:zlib'
import {loadImage} from '@napi-rs/canvas'

const home=realpathSync(fileURLToPath(new URL('../../',import.meta.url)))
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const path=name=>{
 assert(/^[a-z0-9][a-z0-9/-]*\.[a-z]+$/.test(name),name)
 const p=resolve(home,name)
 assert(p.startsWith(home+sep)&&realpathSync(p)===p)
 return p
}
const file=name=>readFileSync(path(name))
const tag=name=>({path:name,sha256:hash(file(name))})
const scripts=readdirSync(resolve(home,'dist')).filter(p=>p.endsWith('.js')).sort()
const consumers=f=>scripts.filter(s=>file('dist/'+s).includes("'./"+f+"'"))
const authors={
 mm:{software:'Material Maker',version:'1.8',toolLicense:'MIT'},
 cad:{software:'build123d',version:'0.15.0',toolLicense:'Apache-2.0'},
 blender:{software:'Blender',version:'5.2.1',toolLicense:'GPL'}
}
const tools={
 surfaces:[
  ['sz.3b.travertine','facade/travertine','cloud-travertine','vein',262144,'512² Y8','pack-travertine'],
  ['sg.road.lane','materials/asphalt','sg-asphalt','asphaltGrain',65536,'256×512 Y4','pack-asphalt'],
  ['sg.road.chip','materials/chip','sg-chip','aggregate',393216,'512² R8 + 256×512 G4 B4','pack-chip'],
  ['sg.ntu.glass','facade/glass','sg-ntu-glass','reflection',8192,'128² Y4','pack'],
  ['sg.building.slab','facade/slab','sg-slab','concreteGrain',8192,'128² Y4','pack'],
  ['sg.hardware.hairline','facade/brushed','sg-brushed','hairline',16384,'256×128 Y4','pack'],
  ['sg.a22.sidewall','facade/rubber','sg-rubber','vulcanised',16384,'256×128 Y4','pack'],
  ['sz.b203.oak','facade/oak','cloud-oak','grain',131072,'512×256 Y8','pack-oak']
 ],
 geometry:[
  ['sz.3b.counter','cad','visual/reception','cloud-counter','0.1 mm','floor contact, +Z to glass','front'],
  ['sg.a22.centre','cad','wheel-pilot/build','sg-a22-centre','1 mm','wheel centre, +Z outward','wheel'],
  ['sg.a22.axles','cad','wheel-pilot/press','sg-a22-press','1 mm','wheel centre, +Z outward','wheel'],
  ['sg.621.panel','cad','visual/lift','sg-lift-panel','1 mm','panel rear centre, +Z out','front'],
  ['sg.621.cassette','cad','visual/cassette','sg-cassette','0.01 mm','mailbox centre, +Z out','front'],
  ['sg.78.pull','cad','visual/pull','sg-pull','0.1 mm','upright grip, +Z out','front'],
  ['sg.78.jacket','blender','visual/jacket','sg-jacket','0.5 mm','centre seam, +Z to glass','front'],
  ['sz.b203.bread','blender','visual/oven','cloud-pastries','0.1 mm','tray contact, +Z to glass','front']
 ]
}
function exported(id,tool,source,script){
 const result=tag('dist/'+script+'.js')
 result.readers=consumers(script+'.js')
 assert(result.readers.length,id+' has no renderer')
 return {id,author:'Carrick Reality',tool:authors[tool],source:tag('qa/'+source),result}
}
function network(name){
 const graph=JSON.parse(file(name))
 assert.equal(graph.type,'graph')
 const nodes=new Map(graph.nodes.map(n=>[n.name,n]))
 assert.equal(nodes.size,graph.nodes.length)
 const roots=graph.nodes.filter(n=>n.type==='material')
 assert.equal(roots.length,1)
 const active=new Set(),seen=new Set()
 function visit(k){
  assert(nodes.has(k)&&!active.has(k),name+' invalid path '+k)
  if(seen.has(k))return
  const node=nodes.get(k)
  assert(node.seed_locked===true&&Number.isInteger(node.seed_int))
  active.add(k)
  for(const edge of graph.connections.filter(c=>c.to===k))visit(edge.from)
  active.delete(k)
  seen.add(k)
 }
 visit(roots[0].name)
 assert.equal(seen.size,nodes.size)
 for(const e of graph.connections)assert(nodes.has(e.to)&&nodes.has(e.from))
 return {graph:graph.name,nodes:nodes.size,edges:graph.connections.length}
}
async function surfaces(){
 const rows=[]
 for(const [id,source,script,key,length,encoding,tool]of tools.surfaces){
  const row=exported(id,'mm',source+'.ptex',script)
  const desc=network(row.source.path)
  const pack=tag('qa/'+source.split('/')[0]+'/'+tool+'.mjs')
  const text=file(row.result.path).toString()
  const png=text.match(/SHA-256 ([a-f0-9]{64})\b/)?.[1]
  assert(png,id+' missing exported PNG provenance')
  // Do not evaluate arbitrary asset code. The generated module consists
  // solely of a named string constant and Base64 line fragments.
  const parts=text.replace(/^\/\/.*$/gm,'').trim()
  const prefix='export const '+key+'='
  assert(parts.startsWith(prefix))
  const encoded=parts.slice(prefix.length).trim().split(/\s*\+\s*\n/).map(x=>{
   const m=/^'([a-zA-Z0-9=+/]+)'$/.exec(x.trim())
   assert(m,id+' broken chunk')
   return m[1]
  }).join('')
  const data=Buffer.from(encoded,'base64')
  assert.equal(data.length,length)
  assert.equal(data.toString('base64'),encoded)
  rows.push({...row,...desc,pack,exported:{width:512,height:512,sha256:png},
   encoding,length,channelHash:hash(data)})
 }
 return rows
}
function geometry(){
 return tools.geometry.map(([id,tool,source,script,unit,origin,frame])=>{
  const row=exported(id,tool,source+'.py',script)
  assert(file(row.result.path).includes(row.source.path))
  return {...row,unit,origin,metres:frame==='wheel'?'[side*z,x,y]/1000':'[x,y,z] * unit in metres'}
 })
}
const mounts={
 'bantian.webp':'index.html, bantian.html',
 'sg-cover.webp':'index.html',
 'people.webp':'scene-art.js',
 'windows.webp':'scene-art.js',
 'snacks.webp':'catalog.js',
 'drinks.webp':'catalog.js',
 'fresh.webp':'catalog.js',
 'produce.webp':'catalog.js',
 'marketside.webp':'catalog.js'
}
const storage={'views.js':['scene-art.js',2],'fleet-views.js':['service-ui.js',34],'shots.js':['carsheet.mjs',20]}
function world(){
 // Fingerprint the geographic inputs separately from authored meshes. Their
 // attributions are per data source in DATA.md, not the licences of the tools.
 const sg=['areas','blocks','fronts','land','links','markings','places','profiles','roads','streets','transit','volumes','walk']
 const sz=['geodata','traffic-data','transit-data']
 assert.deepEqual(readdirSync(resolve(home,'dist/sg')).filter(k=>k.endsWith('.bin')).sort(),sg.map(k=>k+'.bin'))
 const bundles=sg.map(k=>{
  const name='dist/sg/'+k+'.bin',bytes=file(name)
  const json=gunzipSync(bytes,{maxOutputLength:256*1024*1024})
  assert([91,123].includes(json[0]),'Expected an array or object for '+k)
  return {path:name,sha256:hash(bytes),bytes:bytes.length,decoded:hash(json)}
 })
 const streetData=sz.map(k=>{
  const name='dist/'+k+'.js',bytes=file(name)
  assert(bytes.includes('OSM')||bytes.includes('OpenStreetMap'),name)
  if(k==='geodata')for(const token of ['3D-GloBFP','CMAB','ODbL'])assert(bytes.includes(token))
  return {path:name,sha256:hash(bytes),bytes:bytes.length}
 })
 return {attribution:'DATA.md',sg:bundles,sz:streetData}
}
async function image(key,bytes){
 assert.equal(bytes.subarray(0,4).toString(),'RIFF')
 assert.equal(bytes.subarray(8,12).toString(),'WEBP')
 assert.equal(bytes.readUInt32LE(4)+8,bytes.length)
 const {width,height}=await loadImage(bytes)
 assert(width>=64&&height>=64)
 return {key,width,height,bytes:bytes.length,sha256:hash(bytes)}
}
async function rasters(){
 const names=readdirSync(resolve(home,'dist')).filter(n=>/\.(webp|png|jpg|jpeg|avif|glb|gltf|ktx2|hdr|exr)$/i.test(n)).sort()
 assert.deepEqual(names,Object.keys(mounts).sort())
 assert.deepEqual(scripts.filter(s=>file('dist/'+s).includes('data:image/')),Object.keys(storage).sort())
 const rows=[]
 for(const name of names){
  const use=mounts[name]
  for(const m of use.split(', '))assert(file('dist/'+m).includes(name))
  rows.push({file:tag('dist/'+name),use,images:[await image(name,file('dist/'+name))]})
 }
 for(const [name,[use,size]]of Object.entries(storage)){
  const b=file('dist/'+name).toString()
  const matches=[...b.matchAll(/data:image\/webp;base64,([A-Za-z0-9+/=]+)/g)]
  assert.equal(matches.length,size)
  assert.equal(b.match(/data:image\//g).length,size)
  assert(file((use.endsWith('.mjs')?'':'dist/')+use).includes(name))
  const images=[]
  for(const [i,m]of matches.entries())images.push(await image(name+'#'+i,Buffer.from(m[1],'base64')))
  rows.push({file:tag('dist/'+name),use,images})
 }
 return {origin:'c3c68552f248bb8b3f9b7e9d6da0affc2b76e4f6',status:'existing game only; separate provenance review for new uses',rows}
}
export async function inventory(){
 const sources=await surfaces(),models=geometry(),legacy=await rasters()
 assert.equal(new Set([...sources,...models].map(r=>r.id)).size,sources.length+models.length)
 // Existing top-level survey scripts are data tools. Authoring tools live
 // inside QA subdirectories. Inspect new subdirectories as well to catch
 // untracked graphs, CAD sources or accidentally saved modelling drafts.
 const inputs=readdirSync(resolve(home,'qa'),{recursive:true}).map(k=>k.split(sep).join('/'))
  .filter(n=>/\.(ptex|blend\d*|step|stp|glb|gltf|obj|fbx)$/i.test(n)||/\/.+\.py$/i.test(n))
  .map(n=>'qa/'+n)
 const prototype=tag('qa/sign-pilot/make.py')
 // QA-only authoring inputs have their own receipts. Never count them
 // as shipped models or allow arbitrary unregistered Python scripts.
 const calibration=['datum.py','datum-blender.py'].map(f=>tag('qa/visual/'+f))
 const bench=['sections.py','bench.py','edge-radii.py'].map(name=>'qa/production/'+name)
 assert.deepEqual(inputs.sort(),[...sources,...models].map(r=>r.source.path)
  .concat(prototype.path,calibration.map(r=>r.path),bench).sort())
 return {format:2,sources,models,prototype,calibration,legacy,world:world()}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 if(process.argv.length!==3||process.argv[2]!=='--preview')throw Error('Use --preview and review the proposed record separately')
 console.log(JSON.stringify(await inventory(),null,1))
}
