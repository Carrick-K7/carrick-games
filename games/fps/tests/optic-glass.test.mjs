import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createCanvas} from '@napi-rs/canvas'
import * as T from '../dist/vendor/three.core.js'
import {collect,unpack} from '../dist/collection.js?v=2.22.35'
import {paintGlass} from '../dist/mounts.js?v=2.22.35'

const open={micro:[42,21.3,21.3],holo:[47,26.5,21.5],reflex:[30,15.5,12.5],enclosed:[32,16.2,13.2]}
const curved={compact:45,prism:48,precision:49,variable:52}
const v=(...p)=>new T.Vector3(...p)
const ctx=createCanvas(512,512).getContext('2d')
const cam=new T.PerspectiveCamera(20,1,.007,5)
let samples=0,panes=0,views=0,faces=0
for(const [level,file] of [[1,'field-gear'],[1,'addons'],[2,'addons']]){
 const raw=gunzipSync(readFileSync(new URL('../dist/art/'+file+'.bin',import.meta.url)))
 const assets=unpack(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
 const materials={assets}
 for(const {material} of Object.values(assets).flat())
  materials[material]??=new T.MeshStandardMaterial({name:material,side:T.DoubleSide})
 function get(key){
  const part=collect(materials,'addon_'+key+'_'+level,true)
  part.updateMatrixWorld(true);part.name=key
  return part
 }
 for(const [key,[height,rx,ry]] of Object.entries(open)){
  const part=get(key),gun={visible:true,userData:{reflector:part}}
  const label=key+' '+file+' '+level
  // Scan the clear bore all the way out to the seal. Dials must not
  // protrude into the sight from the sides or above.
  for(let n=0;n<96;n++){
   const a=Math.PI*n/48
   const origin=v(.000985*rx*Math.cos(a),.001*height+.000985*ry*Math.sin(a),.22)
   const hit=new T.Raycaster(origin,v(0,0,-1),.008,.45).intersectObject(part,true)
   assert(!hit.length,label+' angle '+n+' at '+hit[0]?.point.toArray())
   samples++
  }
  for(const z of [-.29,.29])for(const x of [-.073,0,.073]){
   cam.position.set(x,height*.001+.005,z)
   cam.lookAt(0,height*.001,0);cam.updateMatrixWorld(true)
   ctx.clearRect(0,0,512,512)
   paintGlass(ctx,512,512,cam,gun)
   const pixels=ctx.getImageData(0,0,512,512).data
   let active=0,max=0
   for(let i=3;i<pixels.length;i+=4){
    const a=pixels[i]
    if(!a)continue
    active++;max=Math.max(a,max)
    assert(Math.abs(((i>>2)%512)-256)<190&&Math.abs((i>>11)-256)<180,label+' outside')
   }
   assert(active>150&&max>12&&max<180,label+' pixels '+active+' peak '+max)
   assert(!ctx.getImageData(253,253,6,6).data.some(v=>v),label+' tinted centre')
   views++
  }
  cam.position.set(.3,.001*height,0);cam.lookAt(0,.001*height,0);cam.updateMatrixWorld(true)
  ctx.clearRect(0,0,512,512)
  paintGlass(ctx,512,512,cam,gun)
  assert(!ctx.getImageData(0,0,512,512).data.some(v=>v),label+' side leak')
 }
 for(const [key,axis] of Object.entries(curved)){
  const part=get(key),glass=[]
  part.traverse(o=>{if(o.isMesh&&o.material.name==='coating')glass.push(o)})
  assert.equal(glass.length,1,key)
  assert(glass[0].userData.curvedLens)
  const g=glass[0].geometry,{position:p,normal:n}=g.attributes
  const depths=[new Set(),new Set()]
  const eye=[0,0]
  for(let j=0;j<p.count;j++){
   const sign=Math.sign(n.getZ(j)),side=+(sign===1)
   assert(Math.abs(n.getZ(j))>.94)
   assert(sign*p.getZ(j)>0)
   eye[side]=Math.max(eye[side],Math.hypot(n.getX(j),n.getY(j)))
   depths[side].add(Math.round(p.getZ(j)*8192))
  }
  assert(depths.every(row=>row.size>=(level===1?4:6)),key+' flat')
  assert(eye.every(v=>v>.20&&v<.26))
  for(let i=0;i<g.index.count;i+=3){
   const [a,b,c]=[0,1,2].map(k=>v().fromBufferAttribute(p,g.index.getX(i+k)))
   const z=b.sub(a).cross(c.sub(a)).z
   assert(z*n.getZ(g.index.getX(i))>0,key+' reversed face')
   faces++
  }
  const ray=new T.Raycaster(v(.00013,axis*.001+.00034,.36),v(0,0,-1))
  assert.equal(ray.intersectObject(glass[0]).length,2)
  panes+=2
 }
}
console.log(samples,'open sight edge rays,',views,'reflection views,',panes,'curved faces of glass and',faces,'triangles')
