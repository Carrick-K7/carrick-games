import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inspectFinish,variation} from '../tools/finish/inspect.mjs'

// A periodic ramp and an intentional row discontinuity. The second check
// must detect a repeated full-width scratch even when the average is flat.
const rows=new Uint8Array(8*8*4)
rows.fill(116)
const flat=variation(rows,8,8)
assert.deepEqual(flat.quantiles,[116,116,116])
assert.equal(flat.bands,0)
for(let i=1;i<32;i+=4)rows[i]=176
const line=variation(rows,8,8)
assert.equal(line.bands,30)
assert.equal(line.seamV,60)

const report=await inspectFinish()
assert.equal(Object.keys(report.profiles).length,14)
for(const [key,p] of Object.entries(report.profiles)){
 assert(p.linear&&p.tiled&&p.independent,key)
 assert(p.normalGain>0&&p.normalGain<=1,key)
 assert.equal(p.channel,['uniform','rescue','airframe'].includes(key)?1:0,key)
 const {height:h,response:r}=report.sources[p.source]
 assert(h.min>.98&&h.max<1.02&&h.minZ>0,key)
 assert(Math.abs(h.x)<.001&&Math.abs(h.y)<.001,key)
 assert(r.mean>175&&r.mean<240&&r.sd>3,key)
}
const metal=report.sources[report.profiles.blued.source]
assert.equal(metal.size,512)
assert(metal.height.minZ>.86)
for(const direction of [metal.height.rmsX,metal.height.rmsY])assert(direction>.04&&direction<.12)
assert(metal.response.bands<1.2)
const tint=report.tints.patina
assert.equal(tint.width,2048)
assert.equal(tint.height,1024)
assert(tint.mean>193&&tint.mean<202&&tint.sd>5&&tint.sd<11)
assert(tint.bands<1.6)
assert(tint.bytes<600000)
for(const image of [tint,metal.response]){
 assert(image.seamV<image.dv*1.2&&image.seamU<image.du*1.2)
 assert(image.clipped<64)
}
const cloth=report.tints.ripstop
assert.equal(cloth.width,2048)
assert.equal(cloth.height,2048)
assert(cloth.mean>75&&cloth.mean<85&&cloth.sd>13&&cloth.sd<18)
assert(cloth.bands<3&&cloth.clipped===0)
assert.equal(report.profiles.cloth.source,report.profiles.uniform.source)
const fibre=['cloth','weave','rubber'].map(k=>report.sources[report.profiles[k].source])
assert.equal(new Set(fibre).size,3)
assert.deepEqual(fibre.map(v=>v.size),[512,256,256])
for(const {height:h} of fibre){
 assert(h.minZ>.9&&h.rmsX>.045&&h.rmsX<.11&&h.rmsY>.045&&h.rmsY<.11)
}
for(const r of [cloth,...fibre.map(f=>f.response)]){
 assert(r.seamU<1.2*r.du&&r.seamV<1.2*r.dv)
}
const stocks=['walnut','soft','shellac'].map(k=>report.sources[report.profiles[k].source])
assert.equal(new Set([...stocks,...fibre,metal]).size,7)
const {grain,hide}=report.tints
assert.deepEqual([grain.width,grain.height,hide.width,hide.height],[2048,1024,1024,1024])
assert(grain.mean>156&&grain.mean<165&&grain.sd>17&&grain.sd<22)
assert(grain.dv>grain.du*1.65&&grain.bands<1.5)
assert(hide.mean>41&&hide.mean<49&&hide.sd>9&&hide.sd<15)
for(const source of stocks){
 assert.equal(source.size,512)
 assert(source.height.minZ>.86)
}
const pores=stocks[0].height
assert(pores.rmsY>pores.rmsX*1.25)
for(const r of [grain,hide,...stocks.map(s=>s.response)]){
 assert(r.seamU<1.2*r.du&&r.seamV<1.2*r.dv)
 assert(r.clipped===0)
}
for(const name of ['wash','etch','lichen','grip','selvedge','figure','vessels','resin','nubuck','runoff','chips']){
 const graph=JSON.parse(readFileSync(new URL('../tools/finish/'+name+'.ptex',import.meta.url)))
 assert.equal(graph.nodes.find(n=>n.type==='material').parameters.size,10)
 assert(graph.connections.some(c=>c.to==='Material'&&c.to_port===2))
}
console.log('14 material responses, unit normals, linear channels, wrap edges and neutral alloy tone passed')
