import assert from 'node:assert/strict'
import {shellTrim,wrappedGrip,shoulderPad,magazineCover} from '../tools/trim.mjs'
import * as T from '../dist/vendor/three.core.js'
import {createCanvas} from '@napi-rs/canvas'
import {loadArt} from '../tools/framebench.cjs'
import {trimViews} from '../tools/study-views.mjs'
import {pickAttachment,validMask} from '../dist/attachments.js?v=2.22.57'
import {paint} from '../dist/geo.js?v=2.22.57'
import {finish} from '../dist/finish.js?v=2.22.57'
import {collect,dress,unpack} from '../dist/collection.js?v=2.22.57'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'

const names=['can','shortCan','pbs','brake','comp','flash']
let n=0,checks=0
for(const high of [false,true]){
 function surface(open=false){
  return ()=>({poly(points,faces,normals,levels){
   const edges=new Map(),all=new Set()
   const at=i=>new T.Vector3(...points[i])
   assert.equal(points.length,normals.length)
   assert.equal(points.length,levels.length)
   let volume=0
   for(const [i,j,k] of faces){
    const [a,b,c]=[i,j,k].map(at)
    const normal=new T.Vector3().crossVectors(b.clone().sub(a),c.clone().sub(a))
    assert(normal.length()>1e-6)
    volume+=a.dot(normal)
    for(const [x,y] of [[i,j],[j,k],[k,i]]){
     const u=x+':'+y,v=y+':'+x
     assert(!all.has(u),'duplicate oriented edge '+u)
     all.add(u)
     if(!edges.delete(v))edges.set(u,[x,y])
    }
   }
   if(!open){
    assert.equal(edges.size,0,'open end cap')
    assert(volume>0)
    assert.equal(points.length-all.size/2+faces.length,2,'sphere topology')
   }else{
    // Only the two folded rims of the cloth remain open.
    const degree=new Map()
    for(const [x,y] of edges.values()){
     assert.equal(points[x][1],points[y][1])
     assert([38,-42].includes(points[x][1]))
     degree.set(x,(degree.get(x)||0)+1)
     degree.set(y,(degree.get(y)||0)+1)
    }
    assert(degree.size>=32&&[...degree.values()].every(v=>v===2))
   }
   assert(normals.every(a=>Math.hypot(...a)>1e-5))
   n++
  }})
 }
 shoulderPad(high,surface())
 for(const bent of [true,false])magazineCover(bent,high,surface())
 for(const key of names)shellTrim(key,high,surface())
 wrappedGrip(high,surface(true))
}

// The compact and packaged heel must not show the background between
// ribs. Sample between them, at the centre and around the perimeter.
for(const [file,level] of [['field-gear',1],['addons',1],['addons',2]]){
 const raw=gunzipSync(readFileSync(new URL('../dist/art/'+file+'.bin',import.meta.url)))
 const pack=unpack(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
 const mats=new T.MeshBasicMaterial({side:T.DoubleSide})
 const parts=pack['addon_pad_'+level].map(p=>new T.Mesh(p.g,mats))
 for(let i=-11;i<=11;i++)for(let j=-20;j<=20;j++){
  const start=new T.Vector3(i*.002,j*.002,.06)
  const [hit]=new T.Raycaster(start,new T.Vector3(0,0,-1),.01,.05).intersectObjects(parts,false)
  assert(hit&&hit.point.z>.014,file+' missing heel at '+i+','+j)
  checks++
 }
 // Both sides of every grip rib need a slope. Purely radial normals
 // made the grip read as an almost featureless grey cylinder in shade.
 const bar=pack['addon_vertical_'+level].find(row=>row.material==='rubber').g
 const {position,normal,color}=bar.attributes
 const grooves=Array.from({length:8},()=>({foot:[],crest:[],up:0,down:0}))
 for(let i=0;i<position.count;i++){
  const h=-1000*position.getY(i)-28,ring=Math.floor((h+.27)/6.2),t=h-ring*6.2
  if(ring<0||ring>7)continue
  const g=grooves[ring]
  if(Math.abs(t)<.21)g.foot.push(color.getY(i))
  if(Math.abs(t-1.5)<.21)g.crest.push(color.getY(i))
  g.up=Math.max(g.up,normal.getY(i))
  g.down=Math.min(g.down,normal.getY(i))
 }
 for(const g of grooves){
  const mean=a=>a.reduce((u,v)=>u+v,0)/a.length
  assert(g.up>.24&&g.down<-.14,file+' flat grip rib')
  assert(mean(g.crest)>1.6*mean(g.foot),file+' lost groove contrast')
 }
 mats.dispose()
}

const poses=trimViews(),samples=poses.filter(v=>v.sample)
assert.equal(poses.length,64)
assert.equal(new Set(poses.map(v=>v.name)).size,64)
assert.equal(new Set(samples.map(v=>v.sample[0])).size,30)
for(const item of poses.filter(v=>v.fitting)){
 const mask=pickAttachment(item.gun,0,item.socket,item.fitting)
 assert(mask&&validMask(item.gun,mask),item.name)
}
globalThis.document={createElement:()=>createCanvas(1,1)}
const art=await loadArt(),m=dress(paint(art),art)
finish(m)
const old=m.soft.map
let straps=0,first
for(const {sample:[key]} of samples)for(const level of [1,2]){
 const prop=collect(m,'addon_'+key+'_'+level,true)
 assert(prop.children.length)
 prop.traverse(node=>{
  if(node.material?.name!=='soft')return
  const mat=node.material
  assert(['chargerCase','pouch','loops','cheek'].includes(key))
  assert(mat.userData.binding)
  assert.notEqual(mat,m.soft)
  assert.equal(mat.normalMap,m.soft.normalMap)
  assert.equal(mat.roughnessMap,m.soft.roughnessMap)
  assert.equal(mat.map,m.shellac.map)
  assert(mat.normalScale.x>0&&mat.normalScale.x<m.soft.normalScale.x)
  first??=mat
  assert.equal(first,mat)
  straps++
 })
}
assert.equal(straps,8)
assert.equal(m.soft.map,old)
assert.notEqual(m.soft.map,m.shellac.map)

assert.equal(n,20)
console.log(n,'cosmetic shell meshes, including two open wraps, and',checks,'packed back plate probes,',straps,'leather bindings')
