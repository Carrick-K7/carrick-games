// Read Blender's independent indexed, split-normal representation. Recover
// CAD points by their float32 coordinates and preserve cyclic face order.
import assert from 'node:assert/strict'
import {readFileSync as read,writeFileSync,lstatSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {fileURLToPath} from 'node:url'
import validator from 'gltf-validator'
import {open} from './exchange.mjs'
import {master} from './mount.mjs'

const sha=b=>createHash('sha256').update(b).digest('hex')
const source=n=>read(new URL(n,import.meta.url))
const recipe=['bench.py','../visual/datum-blender.py','hardware.json','sections.json.gz']
const parts=JSON.parse(Buffer.from(JSON.parse(gunzipSync(source('sections.json.gz'))).cad,'base64')).parts
const {model}=master()
const pbr={
 mat_paint_blue_01:[0,.31],
 mat_steel_zinc_01:[.91,.32],
 mat_steel_turned_01:[.98,.25],
 mat_steel_brushed_01:[.98,.34]
}
const homes={'tube.body':[.519,0,0],'channel.body':[.381,0,0],
 'hinge.pin':[.69,.081,.022],'hub.body':[.871,.688,0]}
for(const p of ['left','right','top'])homes['railing.'+p]=[-.465,0,0]
const mount={'clamp.body':'tube.body'}
for(const p of ['moving','lower','upper'])mount['hinge.'+p]='hinge.pin'
const stud=i=>'nut.'+String(i).padStart(2,'0')
for(let i=0;i<10;i++)mount[stud(i)]='hub.body'
const near=(a,b)=>{
 assert.equal(a.length,b.length)
 for(let k=0;k<a.length;k++)assert(Math.abs(a[k]-b[k])<.0000004,a+' vs '+b)
}
const oriented=([a,b,c])=>a<b&&a<c?[a,b,c]:b<c?[b,c,a]:[c,a,b]
const triangles=faces=>sha(faces.map(ids=>oriented(ids).join(',')).sort().join(';'))
const production=name=>{
 const t=name.split('.')[0]
 if(t==='nut'||t==='hinge')return 'mat_steel_zinc_01'
 if(t==='channel'||t==='clamp')return 'mat_paint_blue_01'
 return t==='hub'?'mat_steel_turned_01':'mat_steel_brushed_01'
}
function checkParents(doc){
 const roots=doc.scenes[doc.scene].nodes
 const name=i=>doc.nodes[i].name,entries=doc.nodes.map(q=>q.name)
 assert.deepEqual([...entries].sort(),[...Object.keys(homes),...Object.keys(mount)].sort())
 assert.deepEqual(roots.map(name).sort(),Object.keys(homes).sort())
 const children=new Set()
 for(const {name:n,mesh,children:k=[],translation:p=[0,0,0],rotation:q=[0,0,0,1],matrix,scale}of doc.nodes){
  assert(!matrix&&!scale)
  for(const index of k){
   assert.equal(mount[name(index)],n)
   assert(!children.has(index))
   children.add(index)
  }
  const nut=n.startsWith('nut.')
  assert.equal(doc.meshes[mesh].name,nut?'nut.body':n)
  if(nut){
   // Compose the CAD X rotation with this child transform: Blender
   // (x, z, -y) becomes the upright rig's (x, y, z) in both renderers.
   const id=Number(n.slice(4)),r=model.nodes[id+1]
   const [x,y,z]=p
   near([x,-z,y],r.at)
   const [a,b,c,d]=q,t=[a,-c,b,d]
   // q and -q are the same rotation. At half a turn the scalar part
   // is zero, so choose the representation by the full dot product.
   const dot=t.reduce((s,v,i)=>s+v*r.q[i],0)
   near(t.map(v=>v*(dot<0?-1:1)),r.q)
  }else{
   near(p,homes[n]??(n==='clamp.body'?[0,.45,0]:[0,0,0]))
   near(q,n==='hub.body'?[Math.SQRT1_2,0,0,Math.SQRT1_2]:[0,0,0,1])
  }
 }
 assert.equal(children.size,Object.keys(mount).length)
}
async function inspect(bytes){
 const {doc,block}=open(bytes)
 checkParents(doc)
 const {issues:{numErrors,numWarnings,numInfos,numHints,truncated}}=await validator.validateBytes(bytes)
 assert.deepEqual([numErrors,numWarnings,numInfos,numHints,truncated],[0,0,0,0,false])
 const materials=doc.materials.map(q=>{
  const {metallicFactor:m=1,roughnessFactor:r=1}=q.pbrMetallicRoughness
  near([m,r],pbr[q.name])
  return q.name
 })
 assert.deepEqual([...materials].sort(),Object.keys(pbr).sort())
 function data(key,index=false){
  const a=doc.accessors[key],v=doc.bufferViews[a.bufferView]
  assert(!a.sparse&&!a.normalized&&!v.byteStride)
  assert.deepEqual([a.componentType,a.type],index?[5123,'SCALAR']:[5126,'VEC3'])
  const b=block(a.bufferView)
  const view=new DataView(b.buffer,b.byteOffset+(a.byteOffset||0))
  return Array.from({length:a.count},(_,i)=>index?view.getUint16(i*2,true):
   [0,4,8].map(k=>view.getFloat32(i*12+k,true)))
 }
 const meshes={}
 for(const {name,primitives}of doc.meshes){
  assert(name in parts&&!(name in meshes))
  assert.equal(primitives.length,1)
  const {attributes,indices,material,mode=4}=primitives[0]
  assert.equal(mode,4)
  const vertices=data(attributes.POSITION),normals=data(attributes.NORMAL),faces=data(indices,true)
  const {xyz,tri}=parts[name]
  const keys=new Map(xyz.map(([x,y,z],i)=>[[x,z,-y].map(n=>Math.fround(n*.001)).join(),i]))
  assert.equal(keys.size,xyz.length)
  const ids=vertices.map(v=>keys.get(v.join()))
  assert.equal(normals.length,ids.length)
  assert.equal(faces.length,tri.length*3)
  assert(ids.every(Number.isInteger),name+' new or displaced point')
  assert.equal(new Set(ids).size,xyz.length)
  const patterns=new Map(),list=[]
  for(const [i,n]of normals.entries()){
   assert(Math.abs(Math.hypot(...n)-1)<.000001)
   const id=ids[i]
   if(!patterns.has(id))patterns.set(id,new Set())
   patterns.get(id).add(n.join())
  }
  for(let i=0;i<faces.length;i+=3)list.push(faces.slice(i,i+3).map(v=>ids[v]))
  const facesHash=triangles(list)
  assert.equal(facesHash,triangles(tri))
  meshes[name]={material:materials[material],corners:ids.length,facesHash,
   splits:[...patterns.values()].filter(set=>set.size>1).length}
 }
 return {generator:doc.asset.generator,materials,nodes:doc.nodes.length,meshes,
  digest:sha(bytes),issues:[numErrors,numWarnings,numInfos,numHints]}
}
export function verify(record=JSON.parse(source('bench.json'))){
 const {pair,programs,data}=record
 assert.deepEqual(programs,recipe.map(f=>sha(source(f))))
 assert.equal(data.generator,'Khronos glTF Blender I/O v5.2.40')
 assert.deepEqual(pair,[data.digest,data.digest])
 assert.match(data.digest,/^[a-f0-9]{64}$/)
 assert.deepEqual(data.issues,[0,0,0,0])
 assert.equal(data.nodes,21)
 assert.deepEqual(Object.keys(data.meshes).sort(),Object.keys(parts).sort())
 assert.deepEqual([...data.materials].sort(),Object.keys(pbr).sort())
 let count=0,split=0
 for(const [name,{xyz,tri}]of Object.entries(parts)){
  const {material,facesHash,corners,splits}=data.meshes[name]
  assert.equal(material,production(name))
  assert.equal(facesHash,triangles(tri))
  assert(Number.isInteger(splits)&&splits>0&&splits<=xyz.length,name)
  assert(Number.isInteger(corners)&&corners>=xyz.length+splits&&corners<=tri.length*3)
  count+=tri.length
  split+=splits
 }
 return {nodes:data.nodes,meshes:Object.keys(parts).length,count,split,materials:data.materials.length}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const [a,b,out]=process.argv.slice(2)
 if(!a)console.log(verify())
 else{
  const file=p=>{const st=lstatSync(p);assert(st.isFile());return [st.dev,st.ino]}
  assert.notDeepEqual(file(a),file(b))
  const data=await inspect(read(a)),again=await inspect(read(b))
  assert.deepEqual(data,again)
  const record={programs:recipe.map(f=>sha(source(f))),pair:[data.digest,again.digest],data}
  console.log(verify(record))
  writeFileSync(out,JSON.stringify(record,null,1)+'\n',{flag:'wx'})
 }
}
