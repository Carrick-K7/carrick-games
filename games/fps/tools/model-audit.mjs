// Read the shipped mesh archives and runtime layout. Counts include hidden
// parts and spare magazines, not just triangles submitted in a particular view.
import {readFileSync,statSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {unpack} from '../dist/collection.js'
import {kits,makePort} from '../dist/world.js'
import {galleryItems} from '../dist/loadout.js'
import {sockets,variantsFor} from '../dist/attachments.js'
import {halls} from '../dist/layout.js'
import {roofs} from '../dist/roofs.js'
import {register} from '../dist/registry.js'
import {chartAudit} from './chart-audit.mjs'

const file=name=>new URL('../dist/art/'+name+'.bin',import.meta.url)
const bytes=name=>statSync(file(name)).size
const sources=JSON.parse(readFileSync(new URL('props/originals.json',import.meta.url)))
const meshes={},archives={}
for(const pack of ['kit','recon','arms','addons','atlas','flight',...galleryItems.map(i=>'portrait'+i)]){
 const data=gunzipSync(readFileSync(file(pack)))
 const entries=unpack(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
 for(const name of Object.keys(entries)){
  if(archives[name])throw Error('Duplicate model '+name)
  archives[name]=pack+'.bin'
 }
 Object.assign(meshes,entries)
}
const triangles=key=>meshes[key].reduce((sum,{g})=>sum+g.index.count/3,0)
const guns=galleryItems.map(id=>({
 id,name:kits[id].name,source:sources[id]?'Blender':'原创',
 field:triangles('gear'+id+'_1'),portrait:triangles('gear'+id+'_2'),bytes:bytes('portrait'+id)
}))
const parts={}
for(const id of galleryItems)for(const {bit} of sockets[id]){
 const options=parts[bit]??=new Set()
 for(const {key} of variantsFor(id,bit))if(key!=='iron'&&key!=='factory')options.add(key)
}
const boxes=makePort()
const count=type=>boxes.filter(b=>b.type===type).length
const field=Object.fromEntries(['kit','units','gear','surfaces'].map(k=>[k,bytes('field-'+k)]))
const models=field.kit+field.units+field.gear
function startup(surfaces,audio){
 const effects=statSync(new URL('../dist/art/'+audio+'.mp3',import.meta.url)).size
 return {models,surfaces,effects,bytes:models+surfaces+effects}
}
const report={
 guns,parts:Object.fromEntries(Object.entries(parts).map(([bit,keys])=>[bit,[...keys].sort()])),
 totals:{
  originals:guns.filter(g=>sources[g.id]).length,
  attachments:Object.values(parts).reduce((sum,set)=>sum+set.size,0),
  addonPairs:Object.keys(meshes).filter(name=>/^addon_.*_1$/.test(name)&&meshes[name.slice(0,-1)+'2']).length,
  fieldBytes:Object.values(field).reduce((sum,n)=>sum+n,0),
  portraitBytes:guns.reduce((sum,g)=>sum+g.bytes,0)
 },
 field,
 startup:{compact:startup(field.surfaces,'field-bank'),opening:startup(bytes('field-mips'),'field-fx')},
 triangles:Object.fromEntries(Object.keys(meshes).filter(k=>!k.startsWith('gear')&&!k.startsWith('addon_')).map(k=>[k,triangles(k)])),
 map:{halls:halls.length,
  stations:halls.map(h=>({room:h.sign,units:boxes.filter(b=>b.type==='crate'&&b.area===h.id).length})),
  streetCrates:boxes.filter(b=>b.type==='crate'&&b.area===undefined).length,
  registrations:register(boxes).length,serviceVans:boxes.filter(b=>b.type==='car'&&!b.c).length,
  roofLadders:roofs.filter(r=>r.ladder).length,wrecks:boxes.filter(b=>b.type==='car'&&b.c).length,
  ...Object.fromEntries(['tank','depot','customs','car','crate','panel','container','wagon'].map(type=>[type,count(type)]))}
}
if(process.argv.includes('--charts')){
 report.charts=Object.fromEntries(Object.entries(meshes).map(([name,rows])=>{
  const groups=Map.groupBy(rows,r=>r.material)
  return [name,{archive:archives[name],joints:[...new Set(rows.map(r=>r.part))],
   relief:Object.fromEntries([...groups].map(([key,items])=>[key,chartAudit(items,true)])),
   surfaces:Object.fromEntries([...groups].map(([key,items])=>[key,chartAudit(items)]))}]
 }))
}
console.log(JSON.stringify(report,null,2))
