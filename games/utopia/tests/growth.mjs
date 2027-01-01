import assert from 'node:assert/strict'
import { Vector3, Matrix4 } from 'three'
import { polypMesh, reefForms, species } from '../src/polyps.ts'
import { Kit, shapes, distantCanopies } from '../src/kit.ts'
import { patches, reefShape, reefArt, floorAt } from '../src/reef.ts'
import { speciesAt, reefLife } from '../src/oceanArt.ts'
import { sandY } from '../src/bathymetry.ts'

let faces=0,components=0,min=Infinity
for(const name of reefForms)for(const fine of [true,false]){
  const mesh=polypMesh(name,fine)
  const {position:p,normal:n,uv}=mesh.attributes
  assert.equal(n.count,p.count)
  assert.equal(uv.count,p.count)
  const edges=new Map(),ii=mesh.index.array
  let volume=0
  for(let i=0;i<p.count;i++){
    assert(Math.abs(new Vector3().fromBufferAttribute(n,i).length()-1)<1e-5,[name,i])
    assert(Number.isFinite(uv.getX(i)+uv.getY(i)))
  }
  for(let i=0;i<ii.length;i+=3){
    const ids=[ii[i],ii[i+1],ii[i+2]]
    const [a,b,c]=ids.map(j=>new Vector3().fromBufferAttribute(p,j))
    const cross=b.sub(a).cross(c.sub(a))
    const area=cross.length()
    assert(area>1.e-11,[name,i,area])
    min=Math.min(min,area)
    volume+=a.dot(cross)/6
    for(let j=0;j<3;j++){
      const u=ids[j],v=ids[(j+1)%3]
      const key=Math.min(u,v)*p.count+Math.max(u,v)
      const e=edges.get(key)??[0,0]
      e[0]++;e[1]+=u<v?1:-1
      edges.set(key,e)
    }
  }
  for(const [count,d] of edges.values())assert(count===2&&!d,name)
  assert(volume>1.e-6,[name,volume])
  faces+=ii.length/3
  components+=(p.count-edges.size+ii.length/3)/2
}
assert(components>=100)
console.log('PASS closed oriented polyp, shelf, grass and shore specimens',{forms:reefForms.length,faces,components,min})
const kit=new Kit(null,false,true)
reefArt(kit)
assert.equal(patches.length,41)
const counts={},byName={},socket=new Map(),central=[]
for(const k of reefForms)byName[reefShape(k)]=k
const keyFor=(x,z)=>x.toFixed(4)+'/'+z.toFixed(4)
const seams=new Map()
let tiles=0,shared=0,bottomVertices=0
for(const {kind,mat,fx} of kit.buckets.values()){
  const name=byName[kind],g=shapes[kind]
  if(!name){
    assert.equal(fx[0],11)
    tiles++
    const {position:p,normal:n}=g.attributes
    bottomVertices+=p.count
    g.computeBoundingBox()
    const {min,max}=g.boundingBox
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i)
      assert(Math.abs(p.getY(i)-sandY(x,z))<.000004)
      if(x!==min.x&&x!==max.x&&z!==min.z&&z!==max.z)continue
      const axis=[p.getY(i),n.getX(i),n.getY(i),n.getZ(i)]
      const tag=keyFor(x,z)
      if(seams.has(tag)){
        assert.deepEqual(axis,seams.get(tag))
        shared++
      }else seams.set(tag,axis)
    }
    continue
  }
  counts[name]=(counts[name]||0)+mat.length/16
  if(fx[0]!==12)continue
  for(let i=0;i<mat.length;i+=16){
    const x=mat[i+12],z=mat[i+14]
    assert(Math.abs(mat[i+13]-floorAt(x,z))<1e-6)
    socket.set(keyFor(x,z),mat[i+13]+.417*mat[i+5])
  }
}
assert.equal(tiles,56)
assert(shared>9000&&bottomVertices>500000)
let highest=-Infinity,anchors=0,vertices=0
const w=new Vector3(),m=new Matrix4()
for(const {kind,mat,fx} of kit.buckets.values()){
  const name=byName[kind]
  if(!name)continue
  const other=distantCanopies.get(kind)
  assert(other)
  for(let i=0;i<mat.length;i+=16){
    m.fromArray(mat,i)
    const x=mat[i+12],z=mat[i+14],y=mat[i+13],reef=species.includes(name)
    if(reef){
      assert(Math.abs(socket.get(keyFor(x,z))-y)<1e-7)
      central.push([x,z])
      assert.equal(fx[i/4],13+species.indexOf(name))
    }
    for(const key of [kind,other]){
      const p=shapes[key].getAttribute('position')
      let lo=Infinity,hi=-Infinity
      for(let j=0;j<p.count;j++){
        w.fromBufferAttribute(p,j).applyMatrix4(m)
        lo=Math.min(w.y,lo)
        hi=Math.max(w.y,hi)
      }
      assert(lo<y&&hi>y,[name,lo,y,hi])
      highest=Math.max(highest,hi)
      vertices+=p.count
      anchors++
    }
  }
}
assert(highest< -4.781,highest)
for(const name of species)assert.equal(counts[name],41)
assert.equal(counts.ribbon+counts.grass,492)
assert.equal(counts.star,41)
assert.equal(counts.shell,82)
for(const [x,z] of patches)assert(central.some(([u,v])=>u===x&&v===z))
let gap=Infinity,distance=Infinity,animals=0
for(let j=0;j<5;j++)for(let i=0;i<=4096;i++){
  const p=speciesAt(j,i/48)
  assert(p.x>66&&p.x<125&&p.z>228&&p.z<266)
  gap=Math.min(gap,p.y-highest)
  distance=Math.min(distance,p.y-floorAt(p.x,p.z))
  animals++
}
assert(gap>1.24&&distance>2.)
console.log('PASS contiguous lagoon, both growth levels, submersion and all five observation paths',
  {tiles,bottomVertices,shared,vertices,anchors,highest,gap,distance,animals,counts})

// Bound the complete travelling poses, including small fish in the wake.
// Ignore the air bubbles, which must originate below the swimming band.
const moving=new Kit(null,true)
let parts=0,air=0,low=Infinity,high=-Infinity
for(let i=0;i<=640;i++){
  moving.reset()
  reefLife(moving,i/8)
  for(const b of moving.buckets.values()){
    const g=shapes[b.kind]
    if(!g.boundingBox)g.computeBoundingBox()
    for(let j=0;j<b.mat.length;j+=16){
      if(b.fx[j/4]===22){air++;continue}
      m.fromArray(b.mat,j)
      const box=g.boundingBox.clone().applyMatrix4(m)
      low=Math.min(low,box.min.y)
      high=Math.max(high,box.max.y)
      parts++
    }
  }
}
assert(air===641*90&&low>highest&&high<-.87&&parts>100000,{air,parts,low,high})
console.log('PASS schools and five species inside the water column',{parts,air,low,high,clearance:low-highest})
