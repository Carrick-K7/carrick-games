import assert from 'node:assert/strict'
import * as T from 'three'
import { Kit, shapes, distantCanopies, horizonCanopies, mapCanopies } from '../src/kit.ts'
import { sails, envelope } from '../src/sailShell.ts'
import { capsule, radome } from '../src/skylineHardware.ts'
import { staging, works } from '../src/siteWorks.ts'
import { viewer, exhibition } from '../src/exhibits.ts'
import { sample } from '../src/city.ts'
import { floors, zoneLot } from '../src/growth.ts'
import { building } from '../src/architecture.ts'
import { skylineViews } from './skylineViews.mjs'

const V=(...x)=>new T.Vector3(...x)
const near=(a,b,d=.00001)=>assert(Math.abs(a-b)<d,a+' vs '+b)
const material=new T.MeshBasicMaterial({side:T.DoubleSide})
const levels=key=>[key,distantCanopies.get(key),horizonCanopies.get(key),mapCanopies.get(key)]
let triangles=0,seams=0,minWall=Infinity,minOverlap=Infinity
function solid(name){
  const mesh=shapes[name],p=mesh.attributes.position
  const verts=[],ids=[],weld=new Map(),edges=new Set()
  for(let i=0;i<p.count;i++){
    const v=V().fromBufferAttribute(p,i),n=V().fromBufferAttribute(mesh.attributes.normal,i)
    near(n.length(),1)
    assert(v.toArray().every(Number.isFinite))
    const key=v.toArray().map(x=>Math.round(x*10000)).join(':')
    if(!weld.has(key))weld.set(key,weld.size)
    verts.push(v)
    ids.push(weld.get(key))
  }
  const cross=V()
  let volume=0
  for(let i=0;i<mesh.index.count;i+=3){
    const idx=[0,1,2].map(j=>mesh.index.getX(i+j))
    const [a,b,c]=idx.map(j=>verts[j])
    volume+=a.dot(cross.crossVectors(b,c))/6
    assert(cross.crossVectors(V().subVectors(b,a),V().subVectors(c,a)).length()>1e-8,'collapsed '+mesh.name)
    for(let j=0;j<3;j++){
      const u=ids[idx[j]],v=ids[idx[(j+1)%3]],key=u+':'+v
      assert.notEqual(u,v)
      assert(!edges.has(key),mesh.name+' same winding '+key)
      edges.add(key)
    }
    triangles++
  }
  assert(volume>1,mesh.name+' winding '+volume)
  for(const edge of edges)assert(edges.has(edge.split(':').reverse().join(':')),mesh.name+' open edge')
  return new T.Mesh(mesh,material)
}
for(const key of [...levels(capsule),...levels(radome)])solid(key)
const top=levels(sails[0]),under=levels(sails[1])
for(let level=0;level<4;level++){
  const roof=solid(top[level]), wall=solid(under[level])
  const n=[48,24,12,6][level],m=[140,70,40,20][level]
  assert.equal(roof.geometry.index.count,wall.geometry.index.count)
  for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
    const p=V(...envelope(i/n,j/m))
    const vertex=(mesh,index)=>V().fromBufferAttribute(mesh.geometry.attributes.position,index)
    const a=vertex(roof,i*(m+1)+j)
    const b=vertex(roof,(n+1)*(m+1)+2*(n+m+2)+i*(m+1)+j)
    const c=vertex(wall,(n+1)*(m+1)+2*(n+m+2)+i*(m+1)+j)
    near(p.distanceTo(b),0)
    near(b.x,a.x);near(b.z,a.z)
    near(b.x,c.x);near(b.z,c.z)
    minWall=Math.min(minWall,b.y-a.y)
    minOverlap=Math.min(minOverlap,c.y-a.y)
    assert(Math.hypot(c.x/7.7,c.z/6.26)<1)
    seams++
  }
  const ray=new T.Raycaster()
  for(let i=1;i<=9;i++)for(let j=1;j<=14;j++){
    const [x,,z]=envelope(i/10,(j+.27)/16)
    ray.set(V(x,15,z),V(0,-1,0))
    const ys=ray.intersectObject(roof,false).map(t=>t.point.y)
    assert(ys.length>=2)
    near(ys[0]-ys.at(-1),.238)
  }
}
assert(minWall>.23799 && minOverlap>.01499)
console.log('PASS closed sail skins, contact with the vertical screen, observatory profiles',
  {seams,triangles,minWall,minOverlap})

const k=new Kit(null,true)
const each=fn=>{
  for(const b of k.buckets.values())for(let j=0;j<b.mat.length;j+=16){
    const m=new T.Matrix4().fromArray(b.mat,j)
    assert(m.elements.every(Number.isFinite))
    fn(shapes[b.kind],m,b.fx.slice(j/4,j/4+4),V().setFromMatrixPosition(m))
  }
}
let poses=0,rigs=0,lowest=Infinity,mastGap=Infinity
for(const zone of ['home','office','business']){
  const l=zoneLot(zone,0,0,632)
  for(const height of [...floors[zone],48]){
    l.h=height
    let last=-1
    for(const progress of [0,.0001,.08,.1666,.167,.3333,.334,.5,.511,.66666,.667,.834,.99999]){
      l.growth.progress=progress
      const {hook,deck,boom}=staging(l)
      k.reset()
      k.at()
      works(k,l)
      assert(!k.near)
      assert(deck>=last)
      last=deck
      let shafts=0,forms=0,lifts=0
      each((g,m,fx,c)=>{
        g.computeBoundingBox()
        const b=g.boundingBox.clone().applyMatrix4(m)
        assert(b.min.x>=-4.25&&b.max.x<=4.25&&b.min.z>=-4.25&&b.max.z<=4.25)
        assert(b.max.y<boom+1.603)
        if(Math.abs(c.y-(deck+1.677))<.00001&&Math.abs(c.z)>2.5)forms++
        if(Math.abs(c.y-(boom*.5+.237))<.00001){shafts++;mastGap=Math.min(mastGap,b.min.x-2.854)}
        if(Math.abs(c.x+2.509)<.0001&&Math.abs(c.y-(hook+.164))<.0001)lifts++
        if(c.y>hook-.13 && c.y<hook+.55 && c.x<0 && Math.abs(c.z+2.81)<.2)
          lowest=Math.min(lowest,b.min.y-deck-1.858)
      })
      assert.equal(lifts,progress?1:0)
      assert.equal(shafts,progress?4:0)
      assert.equal(forms,progress?24:0)
      if(progress)rigs++
      poses++
    }
  }
}
assert(lowest>.081 && mastGap>.24)
console.log('PASS crane suspension, slab forms and reinforcement', {poses,rigs,lowest,mastGap})

let sculptures=0, collars=0
k.reset();k.at()
exhibition(k)
each((g,m)=>{
  if(!g.name.startsWith('tidal-study-'))return
  g.computeBoundingBox()
  const b=g.boundingBox.clone().applyMatrix4(m)
  near(b.min.y,1.028)
  assert(b.max.y<2.51)
  sculptures++
})
for(const s of [-1,1]){
  k.reset();k.at()
  viewer(k,s)
  each((g,m,fx,c)=>{
    if(g!==shapes.disc)return
    const direction=V(0,1,0).transformDirection(m)
    const expected=V(-Math.sin(.34*s)*Math.cos(.186),Math.sin(.186),-Math.cos(.34*s)*Math.cos(.186))
    near(direction.distanceTo(expected),0)
    near(c.sub(V(3.04*s,1.601,-.912)).cross(expected).length(),0)
    collars++
  })
}
assert.equal(sculptures,3)
assert.equal(collars,26)
const city=sample()
for(const [id,kind] of [[1,'spire'],[2,'twin'],[5,'shell'],[6,'needle'],[7,'mall']]){
  const lot=city.find(l=>l.id===id)
  assert.equal(lot.kind,kind)
  k.reset();building(k,lot)
  assert(!k.near)
  each(()=>{})
}
const views=['icons','vistas','building','compass'].flatMap(key=>skylineViews(key,{morning:[572,0],rain:[1215,3]}))
for(const row of views)assert(city.some(l=>l.id===row.lot && (row.progress===undefined||l.growth)))
console.log('PASS exhibit bases, optical axes, five landmarks and views',{sculptures,collars,views:views.length})
