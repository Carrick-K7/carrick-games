// Inspect Carrick's own exchange format again after serialization. Read
// the actual GLB header, accessor strides and local pivots. No GL context.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {stride,layout} from './frame.mjs'

export function open(bytes){
 const u32=i=>bytes.readUInt32LE(i)
 assert.deepEqual([u32(0),u32(4),u32(8),u32(16)],[0x46546c67,2,bytes.length,0x4e4f534a])
 const end=20+u32(12)
 const doc=JSON.parse(bytes.subarray(20,end))
 assert.deepEqual([u32(end),u32(end+4),end+8+u32(end)],[doc.buffers[0].byteLength,0x004e4942,bytes.length])
 const block=i=>{
  const {buffer,byteOffset=0,byteLength}=doc.bufferViews[i]
  assert(buffer===0&&byteOffset>=0&&byteOffset+byteLength<=u32(end))
  return bytes.subarray(end+8+byteOffset,end+8+byteOffset+byteLength)
 }
 function stream(primitive){
  const attr=primitive.attributes,position=doc.accessors[attr.POSITION]
  const {count,bufferView}=position,view=doc.bufferViews[bufferView]
  assert(count>0&&count%3===0&&view.byteStride===stride*4&&view.byteLength===count*stride*4)
  for(const [field,offset] of Object.entries(layout)){
   const a=doc.accessors[attr[field]]
   const type=field==='TEXCOORD_0'?'VEC2':field==='TANGENT'?'VEC4':'VEC3'
   assert(a.bufferView===bufferView&&a.byteOffset===offset*4&&a.componentType===5126&&a.count===count&&a.type===type,field)
  }
  const b=block(bufferView)
  return new Float32Array(b.buffer,b.byteOffset,count*stride)
 }
 return {doc,block,stream}
}

export function audit(bytes){
 const {doc,block,stream}=open(bytes),nodes=new Set(),meshes=new Set()
 const materials=new Set(),vehicles=[],named=new Set()
 let faces=0,uvBacks=0,error=0,parts=0
 const visit=index=>{
  assert(!nodes.has(index))
  nodes.add(index)
  const node=doc.nodes[index]
  assert(node.name&&node.name.length)
  if(node.extras?.part){
   assert.deepEqual(node.extras.pivot,node.translation)
   assert.equal(node.extras.pivot.length,3)
   assert(node.translation.every(Number.isFinite))
   vehicles.push([node.name,node.extras.part,node.translation])
  }
  if(node.mesh!=null){
   assert(doc.meshes[node.mesh]?.name===node.name)
   meshes.add(node.mesh)
  }
  for(const i of node.children??[])visit(i)
 }
 for(const i of doc.scenes[doc.scene].nodes)visit(i)
 assert.equal(nodes.size,doc.nodes.length)
 assert.equal(meshes.size,doc.meshes.length)
 for(const mesh of doc.meshes)for(const p of mesh.primitives){
  const raw=stream(p),position=doc.accessors[p.attributes.POSITION]
  const {min,max}=position
  const lo=[Infinity,Infinity,Infinity],hi=lo.map(v=>-v)
  const m=doc.materials[p.material]
  materials.add(m.name)
  named.add(m.extras.finishId)
  assert(Number.isInteger(m.extras.source))
  const f=m.pbrMetallicRoughness
  assert(f.roughnessFactor>=.02&&f.roughnessFactor<=1&&f.metallicFactor>=0&&f.metallicFactor<=1)
  if(m.extensions?.KHR_materials_unlit)assert(m.extras.flags&2)
  for(let j=0;j<raw.length;j+=stride){
   for(let k=0;k<stride;k++)if(!Number.isFinite(raw[j+k]))throw Error('Non-finite accessor')
   for(let i=0;i<3;i++){
    lo[i]=Math.min(lo[i],raw[j+i]);hi[i]=Math.max(hi[i],raw[j+i])
    if(raw[j+i+5]<0||raw[j+i+5]>1)throw Error('Colour range')
   }
   const x=raw[j+8],y=raw[j+9],z=raw[j+10],u=raw[j+11],v=raw[j+12],w=raw[j+13]
   error=Math.max(error,Math.abs(x*x+y*y+z*z-1),Math.abs(u*u+v*v+w*w-1),Math.abs(x*u+y*v+z*w))
   const a=raw[j+14]
   if(a!==-1&&a!==1)throw Error('Tangent orientation')
   if(a===-1)uvBacks++
   if(j%(stride*3))continue
   const s=j+stride,t=s+stride
   const dx=raw[s]-raw[j],dy=raw[s+1]-raw[j+1],dz=raw[s+2]-raw[j+2]
   const ex=raw[t]-raw[j],ey=raw[t+1]-raw[j+1],ez=raw[t+2]-raw[j+2]
   if(!((dy*ez-dz*ey)*x+(dz*ex-dx*ez)*y+(dx*ey-dy*ex)*z>0))throw Error('Normal against winding')
   const det=(raw[s+3]-raw[j+3])*(raw[t+4]-raw[j+4])-(raw[s+4]-raw[j+4])*(raw[t+3]-raw[j+3])
   if(det*a<0)throw Error('Mirrored island')
  }
  assert.deepEqual(min,lo)
  assert.deepEqual(max,hi)
  faces+=raw.length/stride/3
  parts++
 }
 assert.equal(materials.size,doc.materials.length)
 assert.equal(uvBacks/3,doc.asset.extras.geometry.mirrored)
 assert(error<2e-7)
 for(const a of doc.images){
  assert.equal(a.mimeType,'image/png')
  assert.equal(block(a.bufferView).readUInt32BE(0),0x89504e47)
 }
 if(doc.animations?.length){
  const {channels,samplers}=doc.animations[0],{node,path}=channels[0].target
  assert.equal(path,'rotation')
  assert.match(doc.nodes[node].name,/^右后门/)
  for(const key of ['input','output'])assert.equal(doc.accessors[samplers[0][key]].count,14)
 }
 const wheels=vehicles.filter(p=>p[1]==='wheel')
 assert.deepEqual(wheels.map(q=>q[0]),['左前轮','左后轮','右前轮','右后轮'])
 for(const [name,,[x,y,z]] of wheels){
  assert((name[0]==='左'?x<0:x>0)&&(name[1]==='前'?z<0:z>0)&&y>0)
 }
 return {sha256:createHash('sha256').update(bytes).digest('hex'),nodes:nodes.size,meshes:meshes.size,
  parts,faces,vehicleParts:vehicles.length,materials:materials.size,finishes:[...named].sort(),
  error,geometry:doc.asset.extras.geometry}
}
if(process.argv[1]===fileURLToPath(import.meta.url))console.log(JSON.stringify(audit(readFileSync(process.argv[2]))))
