import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {loadArt} from '../tools/framebench.cjs'
import {Group,Vector3,Raycaster,MeshStandardMaterial} from '../dist/vendor/three.module.js'
import {paint,PropPack} from '../dist/geo.js?v=2.22.44'
import {dress,collect} from '../dist/collection.js?v=2.22.44'
import {rocketArt} from '../dist/rocket-art.js?v=2.22.44'
import {demolitionArt} from '../dist/demolition-art.js?v=2.22.44'
import {hardwareViews} from '../tools/study-views.mjs'
import {chartAudit} from '../tools/chart-audit.mjs'

// Check the sealed profiles before they are merged. Duplicate UV vertices
// belong to the same surface and are welded only for the topology check.
function sealed(g){
 const {position:p,normal:n}=g.attributes
 const edges=new Map(),ids=new Map(),vertices=[]
 for(let i=0;i<p.count;i++){
  const v=new Vector3().fromBufferAttribute(p,i).toArray().map(x=>Math.round(x*1e6)).join('/')
  if(!ids.has(v))ids.set(v,ids.size)
  vertices.push(ids.get(v))
  assert(Math.abs(new Vector3().fromBufferAttribute(n,i).length()-1)<1e-6)
 }
 const {array:face}=g.index
 for(let i=0;i<face.length;i+=3){
  const [a,b,c]=[0,1,2].map(j=>new Vector3().fromBufferAttribute(p,face[i+j]))
  const normal=b.sub(a).cross(c.sub(a)).normalize()
  for(let j=0;j<3;j++){
   const u=vertices[face[i+j]],v=vertices[face[i+(j+1)%3]],key=u+'/'+v
   assert(!edges.has(key)&&u!==v,'duplicate half-edge')
   edges.set(key,v+'/'+u)
   assert(normal.dot(new Vector3().fromBufferAttribute(n,face[i+j]))>0,'flipped normal')
  }
 }
 for(const key of edges.values())assert(edges.has(key),'open edge')
 assert.equal(ids.size-edges.size/2+face.length/3,2)
}
for(const kind of ['pad','turn']){
 const p=new PropPack()
 if(kind==='pad')p.pad(0,0,0,.302,.174,.068,0x424848,'test',.018,.006)
 else p.turn(0,0,[[-.375,.012],[-.362,.024],[-.23,.10],[-.19,.10],[-.177,.078]],0x767c52,'test')
 sealed(p.build({test:new MeshStandardMaterial()}).children[0].geometry)
}
globalThis.document={createElement:()=>createCanvas(1,1)}
const art=await loadArt(),materials=dress(paint(art),art)
const s=new Group(),vm=new Group(),lens={aspect:1.6},view={s,vm,lens,materials,soft:false,cfg:{quality:2}}
const adjust=demolitionArt(view),[held]=vm.children,[world]=s.children
const animate=rocketArt(view),mount=animate.mount,copy=vm.getObjectByName('Launcher')
const totals=[]
for(const group of [world,mount,collect(materials,'tideBall1',true),collect(materials,'tideBall2',true)]){
 const parts=[]
 group.traverse(o=>{
  if(!o.geometry)return
  assert(o.material?.isMaterial&&o.material.vertexColors,'missing material')
  parts.push({g:o.geometry})
 })
 const a=chartAudit(parts)
 assert.equal(a.collapsed,0)
 assert.equal(a.unmapped,0)
 assert(a.worstMappedRatio<1.734)
 assert(parts.length<=11)
 totals.push([parts.length,a.triangles,+a.worstMappedRatio.toFixed(4)])
}
for(const [a,b] of [[held,world],[mount,copy]]){
 for(const [i,part] of a.children.entries()){
  if(!part.geometry)continue
  assert(part.geometry===b.children[i].geometry)
  assert(part.material===b.children[i].material)
 }
}
// A vertical test line must find the foot, riser, and bridge of each
// sight. A second line just inside the foot must hit the barrel as well.
mount.updateMatrixWorld(true)
for(const z of [-.47,-.223]){
 const levels=x=>new Raycaster(new Vector3(x,.15,z),new Vector3(0,-1,0)).intersectObject(mount)
  .map(hit=>hit.point.y)
 const bridge=levels(-.052)
 for(const top of [.038,.0545,.056])assert(bridge.some(y=>Math.abs(y-top)<.0003),'missing pedestal')
 const foot=levels(-.026)
 assert(foot.some(y=>y>.019&&y<.041)&&foot.length>=2)
}
assert(world.children.at(-1).children.length>0)
const p={hp:100},r={p,operator:p,carrier:p,time:7,format:2}
for(const sent of [false,true])for(let i=0;i<=8;i++){
 r.sent=sent;r.channel=(.16+i*.085)*(sent?7:4)
 assert(adjust(r)&&held.visible&&!world.visible)
 held.children.slice(-16).forEach((o,k)=>assert.equal(o.visible,k%8<i&&(k>>3)===Number(sent)))
}
const poses=hardwareViews()
assert.equal(new Set(poses.map(o=>o.name)).size,68)
console.log('World case, shoulder prop, compact and full enamel [calls, triangles, worst UV ratio]',totals)
