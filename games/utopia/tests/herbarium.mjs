import assert from 'node:assert/strict'
import { Vector3, Matrix4, Box3 } from 'three'
import { Kit, shapes, distantCanopies, fineFoliage } from '../src/kit.ts'
import { flowering, variety, meadow, treeBed } from '../src/meadow.ts'
import { varieties } from '../src/wildflowers.ts'
import { avenues } from '../src/avenues.ts'
import { rand } from '../src/math.ts'
import { borders } from './fieldViews.mjs'

let pieces=0,faces=0,roots=0,maximum=0,minVolume=1,pollen=0
const patterns=new Set()
const v=()=>new Vector3()
const frame=new Matrix4()
const probe=new Kit(null,false,true)
meadow(probe,0,0,0,1,.31,0)
treeBed(probe,4.71,.29)
const [grass,tree]=[...probe.buckets.values()].map(b=>b.kind)
for(const kind of [...flowering,tree,grass]){
  const ring=kind===tree
  assert(fineFoliage.has(kind)&&distantCanopies.has(kind))
  const mesh=shapes[kind],far=shapes[distantCanopies.get(kind)]
  assert(mesh.index.count>far.index.count)
  const {position,normal,uv}=mesh.attributes
  const points=Array.from({length:position.count},(_,j)=>v().fromBufferAttribute(position,j))
  const links=new Map()
  const adjacency=Array.from(points,()=>[])
  const triangles=new Map()
  for(let i=0;i<mesh.index.count;i+=3){
    const ids=[...mesh.index.array.slice(i,i+3)]
    const [a,b,c]=ids.map(i=>points[i])
    for(let j=0;j<3;j++){
      const u=ids[j],w=ids[(j+1)%3]
      const edge=u*points.length+w
      assert(!links.has(edge))
      links.set(edge,true)
      adjacency[u].push(w)
    }
    assert(v().subVectors(b,a).cross(v().subVectors(c,a)).length()>1e-10)
    const volume=a.dot(v().crossVectors(b,c))/6
    triangles.set(ids[0],(triangles.get(ids[0])??0)+volume)
    faces++
  }
  for(const [edge]of links)assert(links.has((edge%points.length)*points.length+Math.floor(edge/points.length)))
  const visited=new Set()
  const counts=new Map()
  let rooted=0
  for(let i=0;i<points.length;i++){
    if(visited.has(i))continue
    let vol=0
    const group=[],todo=[i],tone=uv.getY(i)
    while(todo.length){
      const j=todo.pop()
      if(visited.has(j))continue
      visited.add(j)
      group.push(points[j])
      vol+=triangles.get(j)??0
      assert.equal(tone,uv.getY(j))
      assert(Math.abs(v().fromBufferAttribute(normal,j).length()-1)<1e-5)
      const p=points[j]
      const sway=Math.max(0,p.y)*Math.SQRT2*.062*(ring?.36:1)
      const reach=Math.hypot(p.x,p.z)*.86
      assert(reach+sway<(ring?.435:.495),[kind,reach,sway])
      if(ring)assert(reach-sway>.232)
      todo.push(...adjacency[j])
    }
    const box=new Box3().setFromPoints(group)
    assert(vol>1e-11,[kind,i,vol,tone])
    minVolume=Math.min(vol,minVolume)
    if(tone===0){
      assert(box.min.y<0&&box.max.y>.16)
      rooted++
      roots++
    }else{
      assert(box.min.y>.79)
      if(tone===8)pollen++
    }
    counts.set(tone,(counts.get(tone)??0)+1)
    pieces++
  }
  const farRoots=[]
  const fp=far.attributes.position
  for(let j=0;j<fp.count;j+=1)if(fp.getY(j)<0)farRoots.push(v().fromBufferAttribute(fp,j))
  // The distant stem has two crossing strips. Both centre lines meet
  // the same physical root as the solid stem.
  for(const p of points.filter(p=>p.y<0)){
    assert(farRoots.some(a=>farRoots.some(b=>a.clone().lerp(b,.5).distanceTo(p)<1e-6)))
  }
  if(kind===grass)assert.equal(rooted,23)
  else{
    const type=varieties[Math.max(0,flowering.indexOf(kind))]
    patterns.add(type.palette.join('-'))
    assert.equal(rooted,18)
    assert.equal(counts.get(7),2)
    assert.equal(counts.get(8),14)
    for(const shade of type.palette)assert.equal(counts.get(shade),type.petals)
  }
  maximum=Math.max(maximum,mesh.index.count/3)
}
assert.equal(patterns.size,6)
const city=new Kit(null,false,true),sites=new Set()
for(let x=-5;x<=5;x++)for(let z=-5;z<=5;z++){
  city.at(x*2,0,z*2)
  const id=variety(city,0,0)
  sites.add(id)
  meadow(city,0,.08,0,.84,.29,.114,0x557b32,true)
  city.at()
  assert.equal(id,variety(city,x*2,z*2))
}
assert.equal(sites.size,6)
city.flush()
let switches=0
for(const b of city.buckets.values()){
  const {center,radius}=b.mesh.boundingSphere
  for(const delta of [-.02,.02,-.02]){
    const eye=center.clone().add(new Vector3(0,0,9+radius+delta))
    city.detail(eye,150)
    assert(b.mesh.visible)
    assert.equal(b.mesh.geometry,delta<0?b.full:b.reduced)
    assert.equal(b.full.attributes.tint,b.reduced.attributes.tint)
    assert.equal(b.full.attributes.fx,b.reduced.attributes.fx)
    for(let j=0;j<b.mat.length;j+=16){
      frame.fromArray(b.mat,j)
      assert(frame.determinant()>0)
    }
    switches++
  }
}
// Exercise the actual promenade, including its repeating local transforms.
// Each reviewed bed must show its own species at the recorded location.
const street = new Kit(null, false, true)
avenues(street, rand(41))
const beds = new Map()
for (const b of street.buckets.values()) {
  const kind = flowering.indexOf(b.kind)
  if (kind < 0) continue
  for (let j = 0; j < b.mat.length; j += 16) {
    const address = [b.mat[j+12], b.mat[j+13], b.mat[j+14]].map(x => x.toFixed(2)).join(',')
    assert(!beds.has(address), address)
    beds.set(address, kind)
  }
}
assert.equal(borders.length, varieties.length)
assert.equal(new Set(beds.values()).size, varieties.length)
for (const [kind, [name, x, z]] of borders.entries()) {
  const address = [x, .6, z].map(v => v.toFixed(2)).join(',')
  assert.equal(beds.get(address), kind, name)
}
console.log('PASS six stable flower combinations, closed blades, pollen, roots and dual meshes',
  {pieces,faces,roots,pollen,maximum,minVolume,switches})
