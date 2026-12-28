import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from '../dist/vendor/three.module.js'
import {unpack,dress,finishProp} from '../dist/collection.js?v=2.22.13'
import {viewmodel,Carriage,poseHands} from '../dist/models.js?v=2.22.13'
import {propAtlas} from '../dist/preparation.js?v=2.22.13'
import {customize} from '../dist/attachments.js?v=2.22.13'
import {fitModel} from '../dist/mounts.js?v=2.22.13'
import {loadPlan} from '../dist/handling.js?v=2.22.13'

const read=path=>readFileSync(new URL('../'+path,import.meta.url))
const art={meshes:{}}
for(const pack of ['kit','addons','arms','portrait0','portrait5','recon']){
 const b=gunzipSync(read('dist/art/'+pack+'.bin'))
 Object.assign(art.meshes,unpack(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)))
}
const sources=[[0,'ak47','AK_'],[5,'mosin','MN_']]
for(const [id,tag] of sources){
 assert.equal(propAtlas(id),tag)
 const glb=read('tools/props/'+tag+'_baked.glb')
 const n=glb.readUInt32LE(12),doc=JSON.parse(glb.subarray(20,n+20))
 assert.equal(doc.images.length,3)
 for(const pic of doc.images){
  const name=tag+'-'+({Normal:'n',BaseColor:'base',ORM:'orm'})[pic.name.split('_').at(-1)]
  const view=doc.bufferViews[pic.bufferView],at=n+28+(view.byteOffset||0)
  assert(read('dist/art/'+name+'.jpg').equals(glb.subarray(at,at+view.byteLength)),name)
  art[name]={width:2048,height:2048}
 }
}
const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}}
globalThis.document={createElement:()=>({getContext:()=>ctx})}
const m=dress({},art)
for(const [id,tag,prefix] of sources){
 finishProp(m,art,tag)
 let coarse
 for(const level of [1,2]){
  const list=art.meshes['gear'+id+'_'+level]
  const tris=list.reduce((n,p)=>n+p.g.index.count/3,0)
  if(level===1){assert(tris<15000);coarse=tris}
  else assert(tris>coarse*4)
  for(const {material,g}of list){
   if(!material.startsWith(prefix))continue
   const mat=m[material]
   assert.equal(mat.map.image,art[tag+'-base'])
   assert.equal(mat.map.colorSpace,T.SRGBColorSpace)
   assert.equal(mat.normalMap.image,art[tag+'-n'])
   assert.equal(mat.normalMap.colorSpace,T.NoColorSpace)
   assert.equal(mat.roughnessMap.image,art[tag+'-orm'])
   assert.equal(mat.roughnessMap,mat.aoMap)
   assert.equal(mat.metalnessMap,mat.aoMap)
   assert(g.attributes.uv.array.every(Number.isFinite))
   const chunks=g.userData.chunks
   for(let i=0;i<chunks.length;i+=8)assert(chunks[i+5]<4096)
  }
  const rack=viewmodel(id,m,true,level),shown=rack.userData.parts
  assert(!shown.brass.parent&&!shown.rail.visible)
  if(id===5)assert(!shown.round.parent&&!shown.bridge.parent&&shown.factoryLens.visible)
  fitModel(rack,m,63)
  rack.updateMatrixWorld(true)
  const socket=bit=>rack.userData.accessories.find(o=>o.userData.socket===bit)
  const surface=(o,sign,z)=>{
   const ray=new T.Raycaster(new T.Vector3(0,sign*.23,z),new T.Vector3(0,-sign,0))
   const hit=ray.intersectObject(o,true)[0]
   assert(hit,'missing mount surface')
   return hit.point.y
  }
  const under=socket(4),z=under.position.z
  assert(surface(under,1,z)>=surface(shown.body,-1,z),'floating fore-end accessory')
  const mount=socket(1).position.z
  assert(surface(shown.rail,1,mount)>=surface(socket(1),-1,mount),'floating optic')
  const gun=viewmodel(id,m,false,level),d=gun.userData,p=d.parts
  const pose=(mask,params={})=>{
   fitModel(gun,m,mask)
   const k=customize(id,mask)
   const q={gun:k,activeKit:id,visualGun:k,visualKit:id,p:{hp:100,vy:0,moving:0},
    sprint:0,inspectTime:0,recoil:0,swap:0,throwTime:0,actionTime:0,reload:0,
    time:2,scopeMix:0,ads:0,loadPlan:loadPlan(id,k),...params}
   poseHands(gun,q,new Carriage())
   gun.traverseVisible(o=>assert(o.matrixWorld.elements.every(Number.isFinite),o.name))
  }
  pose(3,{time:1.033,lastShot:1,lastArm:id,shells:[{id,at:1.015,seed:1}]})
  assert(p.rail.visible&&p.trigger.rotation.x<0)
  assert(d.shells[0].o.visible)
  assert.equal(d.shells[0].o.children[0].geometry,p.brass.children[0].geometry)
  if(id===0){
   assert(!p.cap.visible&&p.action.position.z>.05)
   pose(0,{reload:customize(0).reload*.45,reloadEmpty:true})
   assert(p.cap.visible&&!p.rail.visible&&!p.topRound.visible)
   assert.equal(p.topRound.parent,p.pack)
   assert(d.newPack.visible&&d.newPack.getObjectByName('topRound').visible)
  }else{
   pose(128,{actionTime:.55})
   assert(!p.factoryLens.visible&&!p.rail.visible)
   assert(p.slide.rotation.z>1&&p.cock.position.z>.09)
   pose(128,{reload:customize(5,128).reload*.45,reloadEmpty:true})
   assert(d.clip===p.bridge&&d.clip.visible&&d.carrier.visible)
   assert.equal(d.rounds.filter(o=>o.visible).length,5)
   assert(d.rounds.every(o=>o.children[0].geometry===p.round.children[0].geometry))
   pose(0,{reload:loadPlan(5,customize(5)).span*.805,reloadEmpty:true})
   assert(p.factoryLens.visible&&!d.clip.visible&&d.carrier.visible)
   assert.equal(d.rounds.filter(o=>o.visible).length,1)
   pose(0)
   assert(!d.carrier.visible&&!p.slide.position.z&&!p.cock.position.z)
  }
  pose(0)
  assert(!d.shells.some(s=>s.o.visible))
  console.log(tag,'level',level,tris,'triangles')
 }
}
// The stock belongs on the service weapon only, never on an unarmed body.
assert(art.meshes.gear0_1.some(p=>p.material==='AK_Wood_Stock'))
for(const key of ['recon2','recon1','recon0','patrol']){
 assert(art.meshes[key].every(p=>!p.material.startsWith('AK_')&&p.part!=='arms'),key)
}
console.log('GLB maps, CPU / GPU material roles, action nodes and loading props passed.')
