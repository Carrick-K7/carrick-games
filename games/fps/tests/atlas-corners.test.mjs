import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {restoreAtlasUV,unpack} from '../dist/collection.js'
import {atlasCorners} from '../tools/atlas-corners.mjs'
import {archive,Sculpt} from '../tools/mesh.mjs'
import {chartError} from '../tools/props/atlas-check.mjs'
import {header} from '../tools/packing.mjs'
import {chartAudit} from '../tools/chart-audit.mjs'
import {readAtlasGeometry} from '../tools/props/import.mjs'

// A plausible but incomplete cached blend must fail before the new mesh is baked.
assert.throws(()=>readAtlasGeometry(Buffer.from('{"0_1":[],"0_2":[],"5_1":[],"5_2":[]}')),/Unexpected FPS GLB extraction/)

const read=bytes=>unpack(Uint8Array.from(gunzipSync(bytes)).buffer)
for(const invalid of [[],[1,0],[-1,0,0],[2,0,0],[0,0,0,0,1,0],[1,0,0,0,0,1],[0,1,NaN],[.5,0,0],[0,0,-307],[0,1,78],[0,-1,0]]){
 assert.throws(()=>restoreAtlasUV(new Float32Array(4),invalid),/atlas/)
}

// A mirrored island only 0.02 texels wide on a 2K sheet. Repeat the first
// source UV on an almost collinear neighbour and on a wide control face.
const model=new Sculpt('gear0_2')
const corners=[[.5000123,.5],[.5000023,.5],[.5,.6]]
function face(name,points,scale=1){
 model.use(name,0xffffff,p=>points[p[0]?1:p[1]?2:0])
 model.poly([[0,0,0],[scale,0,0],[0,scale,0]],[[0,1,2]])
}
face('AK_test',corners)
const adjacent=[corners[0],[.9,.2],[.1,.8]]
face('MN_test',adjacent)
face('AK_control',[corners[0],[.82,.23],[.1,.64]])
const restored=read(archive([model],false)).gear0_2
const [a,b,c]=restored.map(p=>p.g.attributes.uv.array)
assert.deepEqual(a,Float32Array.from(corners.flat()))
assert(a[0]>a[2])
assert.equal(b[0],a[0])
assert.deepEqual(b,Float32Array.from(adjacent.flat()))
assert.equal(c[0],a[0])
assert.equal(c[2],Math.round(.82*65536)/65536)
// The mapping can stretch without changing the determinant. Also check
// equal area shear, mirrored coordinates, and the old signed representation.
const basis=[[0,0],[.25,0],[0,.5]]
assert.equal(chartError(basis,basis),0)
assert.equal(chartError(basis,[[0,0],[.25,0],[.125,.5]]),.25)
assert.equal(chartError(basis,[[0,0],[.25,0],[0,.4375]]),.125)
assert.equal(chartError(basis,[[0,0],[.25,0],[0,-.5]]),2)
const old=Buffer.alloc(16)
old.writeInt16LE(8192,12)
old.writeInt16LE(-2048,14)
const legacy=Buffer.concat([header([['gear0_1','body','AK_test',1,0,0]]),old])
const previous=unpack(Uint8Array.from(legacy).buffer).gear0_1
assert.deepEqual(previous[0].g.attributes.uv.array,new Float32Array([.5,-.125]))
const empty=[[0,0],[0,0],[0,0]]
face('AK_short',empty,.000001)
assert.doesNotThrow(()=>atlasCorners(model.parts.values(),2))
face('AK_broken',empty)
assert.throws(()=>atlasCorners(model.parts.values(),2),/Missing authored UV/)

let triangles=0
for(const file of ['kit','field-kit','portrait0','portrait5']){
 const models=read(readFileSync(new URL('../dist/art/'+file+'.bin',import.meta.url)))
 for(const id of file.startsWith('portrait')?[file.at(-1)]:[0,5]){
  const rows=models['gear'+id+'_'+(file.startsWith('portrait')?2:1)]
  const audit=chartAudit(rows.filter(p=>/^(AK|MN)_/.test(p.material)))
  assert(audit.triangles>0)
  assert.equal(audit.collapsed,0,file)
  assert.equal(audit.unmapped,0,file)
  triangles+=audit.triangles
 }
}
console.log('Authored atlas triangles checked',triangles)
