// Exercise the real RMG decoder, including non-zero view offsets, axes,
// mirrored UVs, shared geometry, bounds, invalid buffers and hostile nodes.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {frame} from './qa/production/frame.mjs'
import {encode,decode} from './qa/production/mesh-codec.mjs'
import {compare} from './qa/production/roundtrip.mjs'
import {master} from './qa/production/mount.mjs'
import {validate} from './qa/production/exchange-log.mjs'
import {verify} from './qa/production/probe.mjs'
const {model,settings}=master()
const bytes=encode(model),copy=new Uint8Array(bytes.length+3)
copy.set(bytes,3)
const slice=copy.subarray(3)
assert.deepEqual(encode(model),slice)
const {meta,unpack,base}=decode(slice)
assert.equal(meta.nodes.length,11)
assert.equal(meta.meshes.length,2)
assert.equal(meta.meshes[1].parts[0].count,6120)
assert.equal(meta.meshes[0].parts[0].count,75816)
for(const [i,n]of meta.nodes.slice(1).entries()){
 assert.equal(n.mesh,1)
 const a=2*Math.PI*i/settings.hub.count,[x,y,z]=n.at
 assert(Math.abs(x-.114*Math.cos(a))<1e-12&&Math.abs(y-.114*Math.sin(a))<1e-12)
 assert.equal(z,.011)
 assert.equal(z,meta.meshes[0].parts[0].low[2]+settings.hub.thickness/1000)
 assert(Math.abs(n.q[3]-Math.cos(a/2))<1e-15)
}
assert.throws(()=>unpack(0,1),/Invalid RMG1/)
for(const at of [0,4,12,16,20,base+26,base+27]){
 const altered=bytes.slice()
 altered[at]^=3
 assert.throws(()=>decode(altered).unpack(0,0),/Invalid RMG1/)
}
for(const [index,value]of [[0,NaN],[0,998],[12,Infinity]]){
 const altered=bytes.slice()
 new DataView(altered.buffer).setFloat32(base+index,value,true)
 assert.throws(()=>decode(altered).unpack(0,0),/Invalid RMG1/)
}
assert.throws(()=>decode(bytes.subarray(0,bytes.length-1)),/Invalid RMG1/)
for(const flaw of [
 m=>m.nodes[4].children.push(0),
 m=>m.nodes[1].q[2]=.7,
 m=>m.nodes[3].at[0]=NaN,
 m=>m.nodes[4].mesh=15,
 m=>m.roots.push(0),
 m=>m.materials[0].id=m.materials[1].id,
 m=>m.meshes[0].parts[0].mat=-1
]){
 const altered=structuredClone(model)
 flaw(altered)
 assert.throws(()=>encode(altered),/Invalid RMG1/)
}
// A tiny triangle in both UV orientations, a constant field, one original
// patch(a,b,c,c) duplicate and the full range of RGB and tile coordinates.
const a=[-1,0,1,-2,0,1,0,0],b=[1,0,-1,3,0,0,1,0],c=[0,.5,-1,0,1,0,0,1]
const flat=p=>p.map((f,j)=>j===3||j===4?0:f)
const output=frame([...a,...b,...c,...a,...c,...b,...flat(a),...flat(b),...flat(c),...a,...b,...b])
assert.deepEqual([output.count,output.skipped,output.constant,output.mirrored],[9,1,1,1])
assert.throws(()=>frame([...a,...b,...c.slice(0,7),NaN]),/Non-finite/)
const tiny={nodes:[{...model.nodes[0],children:[]}],roots:[0],materials:model.materials.slice(0,1),
 meshes:[{parts:[{mat:0,values:output.buffer}]}]}
assert.equal(compare(tiny).mirrored,3)
verify()
// Two identical captures can have identically wrong silhouettes.
const rig=JSON.parse(gunzipSync(readFileSync(new URL('./qa/production/rig.json.gz',import.meta.url))))
for(const [field,reason]of [['transparent',/transparent background/],['border',/image border/]]){
 const gap=structuredClone(rig)
 gap.gpu.rows[2][field]=1
 assert.throws(()=>verify(gap),reason)
}
const receipt=JSON.parse(readFileSync(new URL('./qa/production/exchange.json',import.meta.url)))
console.log('GLB and RMG roundtrips',validate(receipt))
// Swapping a recorded source or supplying evidence for some other
// model family must fail even on a host that did not run the exporter.
for(const corrupt of [
 q=>{delete q.inputs.scene['geo.js']},
 q=>{q.inputs.scene['cloud-park.js']='0'.repeat(64)},
 q=>{q.inputs.env.fonts['NotoSansCJK-Regular.ttc']='0'.repeat(64)},
 q=>{q.rows[0].source='0'.repeat(64)},
 q=>{q.rows[4].model=q.rows[2].model},
 q=>{q.passes.reverse();q.passes.pop()}
]){
 const invalid=structuredClone(receipt)
 corrupt(invalid)
 assert.throws(()=>validate(invalid))
}
