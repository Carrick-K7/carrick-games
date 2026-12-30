import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {header,packMeshes,meshPayload} from '../tools/packing.mjs'
import {restoreGeometry} from '../dist/collection.js?v=2.22.46'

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
 assert.equal(z[3],0xf0,id)
 if(id.startsWith('field-'))assert(z.equals(meshPayload([decode(z)],undefined,z[0]&3)),id+' plane data')
 assert(decode(z).equals(decode(gunzipSync(packMeshes([decode(z)])))),id)
}
console.log('Predictive normals, signed extremes, exact bounds and legacy byte planes verified.')
