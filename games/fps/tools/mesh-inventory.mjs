// Local art provenance and decoded geometry fingerprints. No absolute paths,
// development host names, source projects or browser code in this report.
import {readdirSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {loadImage} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
import {galleryItems} from '../dist/loadout.js'
import {restoreGeometry,unpack} from '../dist/collection.js'
import {rigs} from '../dist/rigs.js'
import {chartAudit} from './chart-audit.mjs'

const read=path=>readFileSync(new URL('../'+path,import.meta.url))
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const origin=JSON.parse(read('tools/props/originals.json'))
const production=['kit','addons','arms','atlas','flight','recon',...galleryItems.map(i=>'portrait'+i)].sort()
const field=['field-gear','field-kit','field-units']
const textureGroups={
 contact:['gear-contact'],
 sky:['sky'],surface:['ground','plate','graphite','cement','ripstop','oxide','hide','alloy','grain','patina','pier'],
 character:['operator'],vehicle:['airframe','recovery','scorch']
}
const methods=[
 [/^hands[01]_[12]$|^tideBall[12]$/,'equipment.mjs'],
 [/^addon_(\w+)_[12]$/,'accessories.mjs'],
 [/^atlas[012]$|^stranded$/,'vehicle.mjs'],
 [/^(courier|salvage)[01]$/,'courier.mjs'],
 [/^kestrel[02]$/,'kestrel.mjs'],
 [/^recon[012]$|^patrol$/,'operator.mjs']
]

function provenance(name){
 const id=/^gear(\d+)_[12]$/.exec(name)?.[1]
 if(id){
  assert(rigs[id],'Missing rig '+name)
  const ref=origin[id]
  const recipe=ref?.project?'props/studio.mjs':ref?.export?'props/import.mjs':'portrait.mjs'
  return {recipe,rig:Number(id),...(ref&&{original:ref.project||ref.export,sourceHash:ref.sourceHash})}
 }
 const match=methods.find(([re])=>re.test(name))
 assert(match,'Undocumented mesh '+name)
 const cad=/^addon_(prism|vmx)_/.exec(name)?.[1]
 return {recipe:match[1],...(cad&&{cad:cad+'.py'})}
}
function inspect(name,rows){
 const chunks=[],groups=new Set(),lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x)
 let vertices=0,triangles=0
 for(const {g,part,material} of rows){
  const key=part+'|'+material
  assert(!groups.has(key),'Duplicate part and material '+name+'/'+key)
  groups.add(key)
  const attrs=Object.entries(g.attributes).sort(([a],[b])=>a<b?-1:a>b?1:0)
  const hash=createHash('sha256')
  for(const [k,a] of attrs)hash.update(k).update(a.array)
  hash.update(g.index.array).update(g.userData.chunks)
  const p=g.attributes.position
  vertices+=p.count;triangles+=g.index.count/3
  for(let i=0;i<p.array.length;i++){
   const j=i%3,val=p.array[i]
   lo[j]=Math.min(lo[j],val);hi[j]=Math.max(hi[j],val)
  }
  chunks.push({part,material,count:g.userData.chunks.length/8,
   vertices:p.count,faces:g.index.count/3,digest:hash.digest('hex')})
 }
 const uv=chartAudit(rows)
 return {source:provenance(name),bounds:[lo,hi],vertices,triangles,collapsed:uv.collapsed,
  unmapped:uv.unmapped,stretched:uv.overTwoAreaFraction,parts:chunks}
}
async function textures(){
 const table={}
 async function entry(file,group){
  const data=read('dist/art/'+file),img=await loadImage(data)
  table[file]={group,width:img.width,height:img.height,digest:digest(data)}
 }
 for(const [group,names] of Object.entries(textureGroups))for(const name of names)await entry(name+'.webp',group)
 for(const prefix of ['ak47','mosin'])for(const channel of ['base','n','orm'])
  await entry(prefix+'-'+channel+'.jpg',channel==='base'?'sRGB':'linear')
 return table
}

export async function inventory(){
 const models={},packs={},inputs={}
 for(const record of Object.values(origin)){
  if(record.export)assert.equal(digest(read('tools/props/'+record.export)),record.sourceHash)
 }
 for(const pack of [...production,...field]){
  const data=read('dist/art/'+pack+'.bin')
  const raw=restoreGeometry(Uint8Array.from(gunzipSync(data)).buffer)
  // The flight decoder scales its copy in place. Hash the archive first.
  const decoded=digest(new Uint8Array(raw))
  const meshes=unpack(raw),names=Object.keys(meshes)
  packs[pack]={bytes:data.length,encoded:digest(data),decoded,raw:raw.byteLength,names}
  for(const [name,rows] of Object.entries(meshes)){
   const detail=inspect(name,rows)
   if(field.includes(pack)){
    assert(models[name]&&!models[name].field,'Unexpected opening mesh '+name)
    assert.deepEqual(models[name].detail,detail,name+' changed in opening package')
    models[name].field=pack
   }else{
    assert(!models[name],'Duplicate mesh '+name)
    models[name]={pack,detail}
   }
  }
 }
 const scripts=new Set(['forge.mjs','mesh.mjs','panel-uv.mjs','packing.mjs','bake.cpp','compact.mjs','equipment.mjs',
  'edge-finish.mjs','trim.mjs','field_deflate.py','glove-shape.mjs','glove-cuff.mjs','props/pigment.mjs','atlas-corners.mjs','props/originals.json','props/studio.py','props/read.py','props/response.py','prism_normals.py'])
 for(const {detail:{source}} of Object.values(models)){
  scripts.add(source.recipe)
  if(source.cad)scripts.add(source.cad)
 }
 // Include accessory lofts, offline colour calibration and material
 // sources even when a matching prebuilt atlas was already present.
 for(const file of readdirSync(new URL('./finish/',import.meta.url),{withFileTypes:true}))
  if(file.isFile()&&/^[a-z.-]+\.(mjs|ptex)$/.test(file.name))scripts.add('finish/'+file.name)
 for(const file of [...scripts].sort())inputs['tools/'+file]=digest(read('tools/'+file))
 for(const name of ['rigs','mounts','collection','skin','models','finish','blade-art','geo','demolition-art','rocket-art','port','quays','harbor-water','raster'])inputs['dist/'+name+'.js']=digest(read('dist/'+name+'.js'))
 return {schema:1,version:read('VERSION').toString().trim(),
  space:{up:'+Y',forward:'-Z',positionGrid:8192,aircraftScale:4},
  packs,models,inputs,textures:await textures()}
}
export function compareInventory(before,after){
 assert.equal(before.schema,after.schema)
 assert.deepEqual(after.space,before.space)
 const keys=(a,b)=>[...new Set([...Object.keys(a),...Object.keys(b)])].sort()
 const hashes=(a,b,property)=>keys(a,b).filter(name=>a[name]?.[property]!==b[name]?.[property])
 const parts=x=>Object.fromEntries((x?.detail.parts||[]).map(p=>[p.part+'|'+p.material,p]))
 const changed={}
 for(const name of keys(before.models,after.models)){
  const a=before.models[name],b=after.models[name]
  const diff=hashes(parts(a),parts(b),'digest')
  if(diff.length||a?.pack!==b?.pack||a?.field!==b?.field)changed[name]=diff
 }
 return {before:before.version,after:after.version,
  encoded:hashes(before.packs,after.packs,'encoded'),decoded:hashes(before.packs,after.packs,'decoded'),
  textures:hashes(before.textures,after.textures,'digest'),changed}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [, ,flag,file]=process.argv
 const report=await inventory()
 if(flag){
  assert(file&&['--compare','--lossless'].includes(flag),'Use --compare or --lossless with an earlier inventory')
  const delta=compareInventory(JSON.parse(readFileSync(file)),report)
  console.log(JSON.stringify(delta,null,1))
  if(flag==='--lossless'){
   assert.deepEqual(delta.decoded,[])
   assert.deepEqual(delta.textures,[])
   assert.deepEqual(delta.changed,{})
  }
 }else console.log(JSON.stringify(report,null,1))
}
