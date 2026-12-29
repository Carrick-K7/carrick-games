import assert from 'node:assert/strict'
import * as T from '../dist/vendor/three.core.js'
import {boneNames} from '../dist/motion.js?v=2.22.29'
import {mannequin,weighted} from '../dist/skin.js?v=2.22.29'
import {loadArt} from '../tools/framebench.cjs'
import {operatorViews} from '../tools/study-views.mjs'

const {meshes:assets}=await loadArt(),m={assets}
const poses=Object.fromEntries(boneNames.map(name=>[name,new T.Matrix4()]))
const axis=new T.Vector3(0,0,1),scale=.001957
let shift=0,lowest=1,area=1,rays=0,triangles=0,routes=0,rim=0
const A=new T.Vector3(),B=A.clone(),C=A.clone(),N=A.clone(),Q=A.clone()
// Rejoin vertices split by paint or UVs at the packed coordinates.
// The largest component has only an outer perimeter. An unattached
// sclera, open canthus or gap would add an inner boundary.
function enclosure(g){
 const p=g.attributes.position,ix=g.index.array,edgeCount=new Map(),links=new Map()
 const a=Array.from({length:p.count},(_,i)=>[p.getX(i),p.getY(i),p.getZ(i)].join(','))
 for(let i=0;i<ix.length;i+=3)for(let k=0;k<3;k++){
  const u=a[ix[i+k]],v=a[ix[i+(k+1)%3]]
  const e=u<v?u+'|'+v:v+'|'+u
  if(!links.has(u))links.set(u,new Set())
  links.get(u).add(v)
  edgeCount.set(e,(edgeCount.get(e)||0)+1)
 }
 const shapes=[]
 while(links.size){
  const seed=links.keys().next().value
  const shape=new Set([seed])
  for(const p of shape){
   for(const n of links.get(p)||[])shape.add(n)
   links.delete(p)
  }
  shapes.push(shape)
 }
 const [skin]=shapes.sort((a,b)=>b.size-a.size)
 const edges=[...edgeCount].filter(([key,n])=>skin.has(key.split('|')[0])&&n!==2)
 for(const [key,n] of edges){
  assert.equal(n,1,'non-manifold face')
  for(const endpoint of key.split('|')){
   const [x,y]=endpoint.split(',').map(Number)
   assert(Math.abs(x)>=.059||y<=1.662||y>=1.72,'open boundary inside eye or bridge')
  }
 }
 console.log('face vertices',skin.size,'outer edges',edges.length)
}
function triangle(n,g,i){
 const p=g.attributes.position
 A.fromBufferAttribute(p,g.index.getX(i))
 B.fromBufferAttribute(p,g.index.getX(i+1))
 C.fromBufferAttribute(p,g.index.getX(i+2))
 return n.crossVectors(B.sub(A),C.sub(A))
}
enclosure(assets.recon0.find(o=>o.part==='head'&&o.material==='painted').g)
for(const name of ['recon1','recon2']){
 for(const {material} of assets[name])m[material]??=new T.MeshBasicMaterial({side:T.DoubleSide,name:material})
 const groups=weighted(assets[name]),base=groups.find(o=>o.g.userData.face).g
 enclosure(base)
 const gl=mannequin(m,name,false),soft=mannequin(m,name,true)
 const faces=[],colours=[]
 const body=gl.children.filter(o=>o.isMesh&&o.name!=='painted')
 const materials=body.map(o=>o.material),parts=body.map(o=>o.geometry)
 const helmets=assets[name].filter(o=>o.part==='head'&&o.material!=='painted').map(p=>new T.Mesh(p.g,m[p.material]))
 const originals=base.attributes
 for(const id of [0,1,2,3,4,5,12,17,7,6]){
  gl.updatePose(poses,id)
  soft.updatePose(poses,id)
  for(let j=0;j<body.length;j++){
   assert.equal(body[j].geometry,parts[j]);assert.equal(body[j].material,materials[j])
  }
  const g=gl.getObjectByName('painted').geometry
  const out=soft.getObjectByName('painted').geometry.attributes
  assert.equal(g.index,base.index)
  for(const key of ['uv','skinIndex','skinWeight'])assert.equal(g.attributes[key],originals[key])
  for(const key of ['position','color','normal'])assert.deepEqual(out[key].array,g.attributes[key].array)
  if(id>=6){assert.equal(g,faces[id%6]);routes++;continue}
  const {position:p,normal:n,color:c}=g.attributes
  faces.push(g);colours.push(c.array)
  const target=new T.Mesh(g,m.painted)
  for(let i=0;i<p.count;i++){
   const a=A.fromBufferAttribute(p,i),b=B.fromBufferAttribute(originals.position,i)
   const d=a.distanceTo(b)
   shift=Math.max(shift,d)
   if(b.y>1.739||b.y<1.654||Math.abs(b.x)>.09)rim=Math.max(rim,d)
   // The stock stream stores each signed component in units of 1/127.
   assert(Math.abs(N.fromBufferAttribute(n,i).length()-1)<(id?.0002:Math.sqrt(3)/254))
   assert(Number.isFinite(C.fromBufferAttribute(c,i).length()))
  }
  for(let i=0;i<g.index.count;i+=3){
   triangle(N,base,i);triangle(Q,g,i)
   if(N.lengthSq()<1e-20)continue
   area=Math.min(area,Q.length()/N.length())
   lowest=Math.min(lowest,N.normalize().dot(Q.normalize()))
   triangles++
  }
  for(const sign of [-1,1])for(let x=9;x<=24;x++)for(let y=66;y<=73;y++){
   const origin=new T.Vector3(sign*x*scale,(932-y)*scale,-.4)
   const hit=new T.Raycaster(origin,axis).intersectObjects([target,...helmets],false)[0]
   assert(hit?.object===target,[name,id,sign,x,y])
   rays++
  }
 }
 assert.equal(new Set(faces).size,6)
 for(let i=0;i<6;i++)for(let j=0;j<i;j++){
  assert(!colours[i].every((a,k)=>a===colours[j][k]))
  assert(!faces[i].attributes.position.array.every((a,k)=>a===faces[j].attributes.position.array[k]))
 }
}
const shots=operatorViews().filter(v=>v.actor.person!==undefined)
assert.equal(shots.length,24)
assert.equal(new Set(shots.map(v=>v.actor.person%6)).size,6)
console.log({shift,rim,lowest,area,triangles,rays,routes})
assert(shift<.005&&rim<.00015&&lowest>.80&&area>.59)
