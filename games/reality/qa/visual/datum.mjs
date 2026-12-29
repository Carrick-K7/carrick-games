// Inspect an actual Blender GLB in game coordinates. The in-tree receipt
// contains the three small byte streams, not a list of claimed tolerances.
import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {gzipSync,gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import validator from 'gltf-validator'
import {createCanvas} from '@napi-rs/canvas'

const sha=data=>createHash('sha256').update(data).digest('hex')
const inputs=['datum-cad.json','datum.glb','datum-readback.json']
const scripts=Object.fromEntries(['datum.py','datum-blender.py'].map(k=>[k,sha(read(new URL(k,import.meta.url)))]))
const [first,second,out]=process.argv.slice(2)
function collect(){
 assert(first&&second&&out&&first!==second)
 const runs=[first,second].map(dir=>Object.fromEntries(inputs.map(k=>[k,read(join(dir,k)).toString('base64')])))
 const receipts=runs.map(row=>inputs.map(k=>sha(Buffer.from(row[k],'base64'))))
 assert.deepEqual(receipts[0],receipts[1])
 return {scripts,bytes:runs[0],receipts}
}
const data=first?collect():JSON.parse(gunzipSync(read(new URL('datum.json.gz',import.meta.url))))
assert.deepEqual(data.scripts,scripts)
const files=inputs.map(k=>Buffer.from(data.bytes[k],'base64'))
assert.deepEqual(data.receipts,[files.map(sha),files.map(sha)])
const [source,binary,back]=files
const cad=JSON.parse(source),returned=JSON.parse(back)
assert.deepEqual([cad.version,cad.unit,returned.version],['0.15.0','mm','5.2.1 LTS'])
const validation=await validator.validateBytes(binary,{writeTimestamp:false})
const {numWarnings,numErrors}=validation.issues
assert.deepEqual([numWarnings,numErrors],[0,0],JSON.stringify(validation.issues.messages.slice(0,3)))
const u32=i=>binary.readUInt32LE(i)
assert.equal(u32(0),0x46546c67)
const end=20+u32(12),doc=JSON.parse(binary.subarray(20,end))
assert.deepEqual([u32(4),u32(8),u32(16),u32(end+4)],[2,binary.length,0x4e4f534a,0x004e4942])
function values(i,type,format,d){
 const a=doc.accessors[i],view=doc.bufferViews[a.bufferView]
 assert.deepEqual([a.type,a.componentType,view.buffer],[type,format,0])
 const get=format===5126?k=>binary.readFloatLE(k):k=>binary.readUInt16LE(k)
 const b=format===5126?4:2
 const pos=end+8+(view.byteOffset??0)+(a.byteOffset??0)
 return Array.from({length:a.count},(_,k)=>Array.from({length:d},(_,j)=>get(pos+k*(view.byteStride??b*d)+j*b)))
}
const anchors={
 bar:[[-500,0,-90],[500,44,90],[.48,.52,.56]],
 forward:[[33.5,44,-81],[126.5,96,-43],[.14,.26,.72]],
 right:[[386,44,31],[434,136,79],[.74,.17,.07]],
 up:[[-211,44,9.5],[-183,422,36.5],[.12,.52,.26]]
}
const names=Object.keys(anchors).sort()
for(const a of [Object.keys(cad.parts),Object.keys(returned.points),doc.nodes.map(p=>p.name)])assert.deepEqual(a.sort(),names)
const cadToGame=([x,y,z])=>[x*.001,z*.001,-y*.001]
const rebased=([x,y,z])=>[x,z,-y]
let maxError=0,total=0,unique=0
const distance=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])
const close=(a,b,t=1e-5)=>assert(Math.abs(a-b)<t,a+' vs '+b)
function match(points,expected){
 // Bidirectional checks catch both spurious vertices and missing features.
 const key=p=>p.map(x=>Math.round(1e6*x)).join()
 const set=new Map(expected.map(p=>[key(p),p])),seen=new Set()
 for(const p of points){
  const direct=set.get(key(p))
  if(direct){seen.add(key(p));maxError=Math.max(maxError,1000*distance(p,direct))}
  else{
   const q=expected.reduce((a,b)=>distance(p,a)<distance(p,b)?a:b)
   assert(distance(p,q)<1e-6,'displaced marker '+p)
   seen.add(key(q))
   maxError=Math.max(maxError,1000*distance(p,q))
  }
 }
 assert.equal(seen.size,set.size)
}
globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {setCollector}=await import('../../dist/render.js')
const {model,local,face}=await import('../../dist/geo.js')
setCollector(a=>a)
for(const node of doc.nodes){
 const name=node.name,part=cad.parts[name],expected=part.vertices.map(cadToGame)
 const [lo,hi,tint]=anchors[name]
 assert.deepEqual(Object.keys(node).sort(),['mesh','name'])
 const mesh=doc.meshes[node.mesh]
 assert.equal(mesh.name,name)
 assert.equal(mesh.primitives.length,1)
 const p=mesh.primitives[0],paint=doc.materials[p.material]
 assert.equal(paint.name,name)
 const m=paint.pbrMetallicRoughness
 tint.forEach((v,k)=>close(m.baseColorFactor[k],v))
 close(m.metallicFactor,name==='bar'?.43:0)
 close(m.roughnessFactor,.37)
 const xyz=values(p.attributes.POSITION,'VEC3',5126,3),normal=values(p.attributes.NORMAL,'VEC3',5126,3)
 assert.equal(xyz.length,normal.length)
 for(const n of normal)close(Math.hypot(...n),1,.00002)
 const indices=values(p.indices,'SCALAR',5123,1).flat()
 assert.equal(indices.length,part.triangles.length*3)
 const verts=indices.map(i=>xyz[i])
 // Traverse the same local transform and 32-byte vertex layout as the game.
 const [x,y,z]=[3,1.25,-7]
 const batch=model(()=>local(x,y,z,Math.PI/2,()=>{
  for(let i=0;i<verts.length;i+=3)face(verts[i],verts[i+1],verts[i+2],null)
 }))
 const raw=new Float32Array(batch.get(0))
 const backPoints=Array.from({length:raw.length/8},(_,i)=>[raw[8*i+2]-z,raw[8*i+1]-y,x-raw[8*i]])
 assert.equal(backPoints.length,indices.length)
 const returnedPoints=returned.points[name].map(rebased)
 match(verts,expected);match(returnedPoints,expected);match(backPoints,expected)
 for(let j=0;j<3;j++){
  const values=backPoints.map(p=>p[j]*1000)
  close(Math.min(...values),lo[j],1)
  close(Math.max(...values),hi[j],1)
 }
 let volume=0
 for(let i=0;i<verts.length;i+=3){
  const [a,b,c]=verts.slice(i,i+3)
  volume+=a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0])
 }
 close(volume*1e9/(6*part.volume),1,.005)
 unique+=returnedPoints.length
 total+=indices.length/3
}
assert(maxError<=1)
console.log('1 m CAD / GLB / Blender / game',unique,'points',total,'triangles',maxError.toFixed(6),'mm max,',
 numErrors,'glTF errors,',numWarnings,'warnings',sha(binary))
if(out)write(out,gzipSync(JSON.stringify(data),{level:9}),{flag:'wx'})
