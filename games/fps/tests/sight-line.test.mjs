// The iron-sight view looks almost tangentially down the top cover.
// Compare actual decoded corners after welding, independent of the baker.
// Use the GLB node order within each fixed material, not a triangle budget.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {unpack} from '../dist/collection.js?v=2.22.63'

const bytes=path=>readFileSync(new URL('../'+path,import.meta.url))
const glb=bytes('tools/props/ak47_baked.glb')
const doc=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)))
const read=(file,level)=>{
 const raw=gunzipSync(bytes('dist/art/'+file+'.bin'))
 return unpack(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))['gear0_'+level]
}
const series=[read('kit',1),read('field-kit',1)]
const portrait=read('portrait0',2)
const target=[
 'Receiver','Cover_Button','DustCover','DustCover_Rib_L','DustCover_Rib_R',
 'DustCover_RibT1','DustCover_RibT2','DustCover_RibT3',
 'FrontSight_Post','RearSight_Leaf','RearSight_Notch','RearSight_Pivot',
 'RearSight_Slider','RearSight_SliderBtn_L','RearSight_SliderBtn_R'
]
const groups=new Map()
for(const node of doc.nodes){
 if(node.mesh===undefined||/^AK_(?:MuzzleBrake|Selector_|Trigger_Blade|Case_|Magazine_|Rounds_|Carrier_|Bolt_)/.test(node.name))continue
 const {material}=doc.meshes[node.mesh].primitives[0]
 const key=doc.materials[material].name
 if(!groups.has(key))groups.set(key,[])
 groups.get(key).push(node.name.slice(3))
}
const surface=(model,key,count)=>{
 const matches=model.filter(o=>o.part==='body'&&o.material===key)
 assert.equal(matches.length,1,key)
 const {g}=matches[0]
 assert.equal(g.userData.chunks.length,8*count,key+' static chunks')
 return g
}
let corners=0
for(const name of target){
 const [key,names]=Array.from(groups).find(([,items])=>items.includes(name))
 const offset=8*names.indexOf(name)
 const high=surface(portrait,key,names.length),a=high.userData.chunks
 assert(a[offset+7]>0,name)
 for(const model of series){
  const low=surface(model,key,names.length),b=low.userData.chunks
  assert.equal(b[offset+7],a[offset+7],name+' face count')
  assert.deepEqual(b.slice(offset,offset+4),a.slice(offset,offset+4),name+' culling bounds')
  for(let i=0;i<a[offset+7];i++){
   const u=high.index.array[a[offset+6]+i],v=low.index.array[b[offset+6]+i]
   for(const channel of ['position','normal','uv']){
    const ref=high.attributes[channel],actual=low.attributes[channel]
    for(let j=0;j<ref.itemSize;j++)
     assert.equal(actual.array[v*actual.itemSize+j],ref.array[u*ref.itemSize+j],name+' '+channel)
   }
   corners++
  }
 }
}
console.log('AK fixed surfaces, verified corners across both opening archives',target.length,corners)
