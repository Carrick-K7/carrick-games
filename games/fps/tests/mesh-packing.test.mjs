import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {header,packMeshes,meshPayload} from '../tools/packing.mjs'
import {restoreGeometry} from '../dist/collection.js?v=2.22.64'

function decode(bytes){
 return Buffer.from(restoreGeometry(Uint8Array.from(bytes).buffer))
}
// Test arbitrary bytes, not just unit normals. The third signed component
// must be exactly invertible at -128, at the poles and beyond the unit sphere.
const n=256*16
function row(offset){
 const points=Buffer.alloc(16*n)
 for(let i=0;i<n;i++){
  points[i*16+6]=[0,1,127,128,255,91,170,90][(i>>>8)%8]
  points[i*16+7]=[0,127,128,1,255,64,73,142][((i>>>8)+offset)%8]
  points[i*16+8]=i
  for(const a of [0,1,2,3,4,5,9,10,11,12,13,14,15])points[i*16+a]=(i+offset)*(a+113)
 }
 const idx=Buffer.from(new Uint32Array([0,1,2,12,15,255,256,257,n-1]).buffer)
 const bounds=Buffer.from(new Float32Array([0,-0,-.8,1.5,0,256,0,6,1.3,1.1,-1.2,.62,256,n-256,6,3]).buffer)
 return Buffer.concat([points,idx,bounds])
}
const meta=header([['shape','first','edge',n,9,16],['shape','second','blued',n,9,16]])
const raw=Buffer.concat([meta,row(0),row(7)])
const blob=gunzipSync(packMeshes([raw]))
assert.equal(blob[3],0xf0)
assert.equal(blob.length,raw.length-4*12)
assert(decode(blob).equals(raw))
for(let literal=0;literal<4;literal++){
 const candidate=meshPayload([raw],undefined,literal)
 assert.equal(candidate[0]&3,literal)
 assert(decode(candidate).equals(raw),'Changed signed extrema or triangle ordering')
}
for(const invalid of [-1,4,1.25])assert.throws(()=>meshPayload([raw],undefined,invalid))
const broken=Buffer.from(blob)
broken[broken.length-1]++
assert.throws(()=>decode(broken),/mesh chunks/)
assert.throws(()=>decode(blob.subarray(0,blob.length-1)),/mesh/)
const invalid=Buffer.from(raw)
invalid.writeFloatLE(3,invalid.length-16)
assert.throws(()=>packMeshes([invalid]),/gap/)
invalid.writeFloatLE(256,invalid.length-16)
invalid.writeFloatLE(65536,invalid.length-12)
assert.throws(()=>packMeshes([invalid]),/chunk size/)

// The field form predicts a new vertex or revisits one of the last
// ten. A skipped ID and a revisit after eviction use signed offsets.
// These parts restart their windows even where the previous one ended.
{
 const order=[0,1,2,2,0,1,9,3,4,5,6,7,8,1,2,0,10,11]
 const count=12,metadata=header(['one','two'].map(k=>['field',k,'test',count,order.length,0]))
 const mesh=Buffer.concat([Buffer.alloc(count*16),Buffer.from(Uint32Array.from(order).buffer)])
 const original=Buffer.concat([metadata,mesh,mesh])
 for(let literal=0;literal<4;literal++){
  const packed=meshPayload([original],undefined,literal,true)
  assert.equal(packed[3],0xf8)
  assert(decode(packed).equals(original))
  const start=metadata.length+Math.ceil(2*count/8)+2*count*10
  for(const row of [0,1]){
   const i=start+row*order.length
   assert.deepEqual([...packed.subarray(i,i+9)],[0,0,0,1,3,3,19,15,7])
  }
  packed[start+order.length]=127
  assert.throws(()=>decode(packed),/mesh index/)
 }
 const invalid=Buffer.from(original)
 invalid.writeUInt32LE(count,metadata.length+count*16)
 assert.throws(()=>meshPayload([invalid],undefined,0,true),/mesh index/)
}
// Repeat positions across an unaligned part boundary. Normals, UVs
// and colour still vary independently, including wrapped hue residuals.
{
 const counts=[11,6]
 const meta=header(counts.map((n,i)=>['span','grip'+i,'weave',n,3,0]))
 const pieces=counts.map((n,row)=>{
  const p=Buffer.alloc(n*16+12)
  for(let j=0;j<n;j++){
   const i=row*counts[0]+j
   p.writeUInt16LE(i<2?65535:i<12?1:0,j*16+4)
   p.set([128,127,i,i,240,255-i,255-i],j*16+6)
  }
  p.writeUInt32LE(n-1,n*16+4)
  return p
 })
 const source=Buffer.concat([meta,...pieces])
 for(let literal=0;literal<4;literal++){
  const packed=meshPayload([source],undefined,literal,true)
  assert.deepEqual([...packed.subarray(meta.length,meta.length+3)],[5,16,0])
  assert(decode(packed).equals(source))
  assert.throws(()=>decode(packed.subarray(0,-1)),/mesh/)
  packed[meta.length]^=4
  assert.throws(()=>decode(packed),/mesh/)
 }
}
// Repeated normals must retain the predicted Z component even when
// encoded literally, including the first vertex and part boundaries.
{
 const count=19
 const meta=header([['fold','wrist','weave',count,3,0]])
 const points=Buffer.alloc(16*count)
 for(let j=0;j<count;j++)points.set(j<9?[0,0,127]:j<16?[128,255,128]:[128,255,127],16*j+6)
 const source=Buffer.concat([meta,points,Buffer.alloc(12)])
 for(let literal=0;literal<4;literal++){
  const packed=meshPayload([source],undefined,literal,true,true)
  assert.equal(packed[3],0xfc)
  assert.deepEqual([...packed.subarray(meta.length,meta.length+6)],[0,0,0,0,2,1])
  assert(decode(packed).equals(source))
  assert(decode(meshPayload([raw],undefined,literal,true,true)).equals(raw))
  packed[meta.length+4]^=2
  assert.throws(()=>decode(packed),/mesh/)
 }
}
// A hard edge can revisit any XYZ in the preceding 255 points of this
// draw. Keep the signed extremes, delta after a copy, and per-corner data.
{
 const count=260
 const meta=header(['a','b'].map(k=>['rig',k,'uniform',count,3,0]))
 const part=Buffer.alloc(16*count+12)
 for(let i=0;i<count;i++){
  const at=16*i
  const p=i===255||i===256?0:i===257?1:i
  part.writeUInt16LE(p,at)
  part.writeInt16LE(p%2?32767:-32768,at+2)
  part.writeUInt16LE(65535-p,at+4)
  part.set([i,255-i,i*37,i*13,11,i*27],at+6)
  part.writeUInt16LE(101*i,at+12)
  part.writeUInt16LE(237*i,at+14)
 }
 part.writeUInt32LE(255,count*16+4)
 part.writeUInt32LE(259,count*16+8)
 const src=Buffer.concat([meta,part,part])
 assert.throws(()=>meshPayload([src],undefined,0,true,false,{shared:true}),/local normals/)
 for(let literal=0;literal<4;literal++){
  const pack=b=>meshPayload([b],undefined,literal,true,true,{shared:true})
  const z=pack(src)
  assert.equal(z[3],0xfe)
  for(const start of [meta.length,meta.length+count]){
   assert.equal(z[start],0)
   assert.deepEqual([...z.subarray(start+254,start+260)],[0,255,1,0,0,0])
  }
  assert(decode(z).equals(src))
  assert(decode(pack(raw)).equals(raw))
  assert.throws(()=>decode(z.subarray(0,-1)),/mesh/)
  const bad=Buffer.from(z)
  bad[meta.length+count]=1
  bad[meta.length+count+255]=0
  assert.throws(()=>decode(bad),/shared position/)
 }
}
// Earlier plane archives carry their bounds unchanged and use a delta
// for all three normal components. Keep a minimal independent fixture.
const original=header([['plain','whole','grey',1,3,8]])
const range=Buffer.from(new Float32Array([.03,-.1,.2,.8,0,1,0,3]).buffer)
const point=Buffer.alloc(16)
point.set([31,207,128,42,21,14],6)
const legacy=Buffer.concat([original,point,Buffer.alloc(12),range])
legacy[3]=0xe0
legacy[original.length+9]=21
legacy[original.length+11]=249
assert(decode(legacy).equals(Buffer.concat([original,point,Buffer.alloc(12),range])))
for(const id of ['kit','recon','atlas','flight','arms','addons','field-gear','field-kit','field-units']){
 const z=gunzipSync(readFileSync(new URL('../dist/art/'+id+'.bin',import.meta.url)))
 const field=id.startsWith('field-')
 if(field)assert.equal(z[3],0xfe,id)
 else assert.equal(z[3],0xf0,id)
 if(id==='field-gear'||id==='field-units'){
  const crew=id==='field-units'
  const names=crew?['atlas','recon','flight']:['arms','addons']
  const parts=names.map(name=>decode(gunzipSync(readFileSync(new URL('../dist/art/'+name+'.bin',import.meta.url)))))
  const expected=decode(meshPayload(parts,name=>crew?!name.endsWith('2'):name.endsWith('1')))
  assert(decode(z).equals(expected),id+' changed from its selected meshes')
 }
 if(field)assert(z.equals(meshPayload([decode(z)],undefined,z[0]&3,true,true,{shared:true})),id+' plane data')
 assert(decode(z).equals(decode(gunzipSync(packMeshes([decode(z)])))),id)
}
console.log('Shared XYZ, local index windows, predictive normals, signed extremes, exact bounds and legacy byte planes verified.')
