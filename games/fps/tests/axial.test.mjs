import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from '../dist/vendor/three.module.js'
import {axialCharts,unpack} from '../dist/collection.js?v=2.22.58'
import {galleryItems} from '../dist/loadout.js?v=2.22.58'
import {finish} from '../dist/finish.js?v=2.22.58'
import {weighted} from '../dist/skin.js?v=2.22.58'
import {chartAudit} from '../tools/chart-audit.mjs'

// Three perpendicular faces, each corner lies in two or three charts.
const grid=new DataView(new ArrayBuffer(64))
grid.setInt16(16,8192,true);grid.setInt16(34,-8192,true);grid.setInt16(52,8192,true)
const faces=Uint32Array.of(0,1,2,0,2,3,0,3,1)
const box=Float32Array.of(0,0,0,1,0,4,0,9)
const triangle=faces.slice(),chunk=box.slice()
const codes=axialCharts(grid,0,4,triangle,chunk)
assert.equal(chunk[5],9)
assert.deepEqual(Array.from(triangle,i=>codes[i]>>>2),[...faces])
assert.deepEqual(Array.from(triangle,i=>codes[i]&3),[2,2,2,0,0,0,1,1,1])
assert.throws(()=>axialCharts(grid,0,4,Uint32Array.of(0,1,4),box.slice()),/chart vertex/)
assert.throws(()=>axialCharts(grid,0,4,Uint32Array.of(1,1,2),box.slice()),/chart face/)
assert.throws(()=>axialCharts(grid,0,4,faces.slice(),box.slice(0,-1)),/chart spans/)
assert.throws(()=>axialCharts(grid,0,4,faces.slice(),Float32Array.of(0,0,0,1,0,3,0,9)),/crosses chunk/)

const palette=Object.fromEntries(['uniform','cloth','weave','rescue','airframe','metal','blued','silver',
 'painted','edge','walnut','soft','rubber','shellac'].map(k=>[k,new T.MeshStandardMaterial()]))
finish(palette)
for(const maps of ['normalMap','roughnessMap']){
 for(const [k,m] of Object.entries(palette))assert.equal(m[maps].channel,['uniform','rescue','airframe'].includes(k)?1:0,k)
 assert.equal(palette.rescue[maps].source,palette.metal[maps].source)
 assert.equal(palette.uniform[maps].source,palette.cloth[maps].source)
 assert.notEqual(palette.uniform[maps].source,palette.weave[maps].source)
}
const read=name=>unpack(Uint8Array.from(gunzipSync(readFileSync(new URL('../dist/art/'+name+'.bin',import.meta.url)))).buffer)
const guns=new Set()
let total=0,overlay=0
for(const pack of ['kit','recon','atlas','flight','field-kit','field-units',...galleryItems.map(id=>'portrait'+id)]){
 for(const [name,rows] of Object.entries(read(pack))){
  if(name.startsWith('gear'))guns.add(name)
  for(const {g,material,part} of rows){
   const label=name+'/'+part+'/'+material
   const burnt=name.startsWith('salvage')&&(part==='hulk'||part==='twisted')&&material==='painted'
   const folded=name==='stranded'&&part==='buckled'&&material==='painted'
   const dual=['uniform','rescue','airframe'].includes(material)||burnt||folded||
    (name.startsWith('courier')&&part==='coachwork'&&material==='painted')
   assert.equal(!!g.attributes.uv1,dual,label)
   if(burnt||folded){
    const w=folded?5.76:5.4,h=folded?1.69:2.54
    const {uv,uv1,position:p}=g.attributes
    for(let i=0;i<p.count;i++){
     const u=uv.getX(i),v=uv.getY(i)
     assert(Math.abs(u-(.5+p.getX(i)/w))<1e-6||Math.abs(u-(.5+p.getZ(i)/w))<1e-6,label)
     assert(Math.abs(v-(.5+p.getX(i)/2.54))<1e-6||Math.abs(v-p.getY(i)/h)<1e-6,label)
     assert(Number.isFinite(uv1.getX(i)+uv1.getY(i)),label)
    }
   }
   if(dual){
    assert.equal(g.attributes.uv.count,g.attributes.uv1.count)
    assert.notDeepEqual(g.attributes.uv.array,g.attributes.uv1.array)
    overlay+=g.index.count/3
   }
   // Imported GLB normal/ORM atlases, unit tape, windows and lamps have
   // no repeatable surface texture. Their original corner UVs stay intact.
   if(/^(AK|MN)_/.test(material)||['airGlass','unit','lume','glass'].includes(material))continue
   const audit=chartAudit([{g}],true)
   assert.equal(audit.unmapped,0,label)
   assert.equal(audit.overTwoAreaFraction,0,label)
   assert.equal(audit.collapsed,0,label)
   total+=audit.triangles
   if(!name.startsWith('gear'))continue
   const scale=5,along=material==='walnut'?4.375:scale
   const {uv,position:p}=g.attributes
   for(let i=0;i<p.count;i++){
    assert(uv.getX(i)===p.getZ(i)*along||uv.getX(i)===p.getX(i)*along,label)
    assert(uv.getY(i)===p.getY(i)*scale||uv.getY(i)===-p.getX(i)*scale,label)
   }
  }
  if(/^recon[012]$/.test(name)){
   const {g}=weighted(rows).find(r=>r.material==='uniform')
   assert.equal(g.attributes.uv1.count,g.attributes.skinWeight.count)
   assert.equal(chartAudit([{g}],true).overTwoAreaFraction,0)
  }
 }
}
assert.equal(guns.size,galleryItems.length*2)
assert(total>800000&&overlay>30000)
console.log(guns.size,'gun models,',total,'tiled faces including',overlay,'separate relief faces with field copies')
