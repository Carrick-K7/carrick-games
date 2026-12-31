import assert from 'node:assert/strict'
import * as T from 'three'
import { Kit, shapes, distantCanopies } from '../src/kit.ts'
import { strand, shoreline } from '../src/shoreline.ts'
import { wrack, pieces, names } from '../src/wrack.ts'
import { strandViews } from './strandViews.mjs'
import { inside } from '../src/map.ts'
import { beachOutline } from '../src/places.ts'

function draw(shift){
  const city=new Kit(null,false,true)
  city.originX=shift
  const shells=shoreline(city)
  assert.equal(shells.length,56)
  wrack(city,shells)
  assert.equal(city.near,false)
  assert(city.base.equals(new T.Matrix4().makeTranslation(shift,0,0)))
  for(const [j,a] of shells.entries()){
    if(j<56)continue
    for(let i=0;i<j;i++)assert(!a.intersectsSphere(shells[i]),[j,i])
    assert(!inside(a.center,beachOutline))
  }
  return city
}
const k=draw(0),other=draw(117)
const sand=new T.Mesh(shapes[strand])
const down=new T.Vector3(0,-1,0),p=new T.Vector3(),q=new T.Vector3()
const matrix=new T.Matrix4(),center=new T.Vector3()
const local=new T.Triangle(),r=new T.Raycaster(),normal=p.clone()
let samples=0,rayCount=0,low=1,high=-1,tightest=Infinity,triangles=0
const counts=[],distances=[]
function transforms(city,id){
  const out=[]
  for(const b of city.buckets.values())if(b.kind===id)
    for(let i=0;i<b.mat.length;i+=16)out.push(b.mat.slice(i,i+16))
  return out.sort((a,b)=>a[14]-b[14])
}
const original=sand.geometry.attributes.position
for(const [type,id] of pieces.entries()){
  const near=shapes[id],mid=shapes[distantCanopies.get(id)]
  assert(near.index.count>mid.index.count)
  for(const g of [near,mid]){
    const u=g.attributes.position
    const face=new T.Triangle(),a=new T.Vector3(),b=a.clone(),c=a.clone()
    let volume=0
    for(let j=0;j<g.index.count;j+=3){
      const [x,y,z]=[0,1,2].map(i=>g.index.getX(j+i))
      face.setFromAttributeAndIndices(u,x,y,z)
      assert(face.getArea()>1e-10,[id,j])
      volume+=a.copy(face.a).dot(b.crossVectors(face.b,face.c))
      for(const i of [x,y,z])assert(c.fromBufferAttribute(g.attributes.normal,i).length()>.9999,[id,i])
      triangles++
    }
    assert(volume>0,id)
  }
  const actual=transforms(k,id),offset=transforms(other,id)
  assert.equal(actual.length,offset.length)
  assert(actual.length>=44)
  counts.push(actual.length)
  for(const [i,m] of actual.entries()){
    for(let j=0;j<m.length;j++)assert(Math.abs(m[j]+(j===12?117:0)-offset[i][j])<1e-9)
    matrix.fromArray(m)
    center.setFromMatrixPosition(matrix)
    r.set(p.copy(center).addScaledVector(down,-1),down)
    const hit=r.intersectObject(sand,false)[0]
    rayCount++
    assert(hit.point.distanceTo(center)<1e-5)
    const f=hit.face
    local.setFromAttributeAndIndices(original,f.a,f.b,f.c)
    local.getNormal(normal)
    assert(q.setFromMatrixColumn(matrix,1).normalize().dot(normal)>.999999)
    const scale=matrix.getMaxScaleOnAxis()
    for(const g of [near,mid]){
      let below=1,above=-1
      const xyz=g.attributes.position
      for(let j=0;j<xyz.count;j++){
        p.fromBufferAttribute(xyz,j).applyMatrix4(matrix)
        local.getBarycoord(p,q)
        assert(Math.min(q.x,q.y,q.z)>.00199)
        p.sub(center)
        const h=p.dot(normal)
        below=Math.min(below,h)
        above=Math.max(above,h)
        assert(p.length()<=scale*.576,[type,p.length()/scale])
        samples++
      }
      assert(below<-.0004&&above>.004,[type,below,above])
      tightest=Math.min(tightest,-below)
      low=Math.min(low,below)
      high=Math.max(high,above)
    }
    if(i)distances.push(center.distanceTo(q.setFromMatrixPosition(new T.Matrix4().fromArray(actual[i-1]))))
  }
}
assert.equal(counts.length,6)
assert(Math.min(...distances)<.25&&Math.max(...distances)>10)
// Check the real placements, not just the sky or water behind them. Each
// context shot must keep the specimen under the original macro target.
const light = { morning: [572, 0], rain: [1215, 3] }
const macros = strandViews('beachcombing', light)
const contexts = strandViews('strandContext', light)
const focus = { spiral: 'whelk', coral: 'coral', stone: 'pebble', branch: 'driftwood', blades: 'kelp', dollar: 'sandDollar' }
assert.equal(macros.length, 32)
assert.equal(contexts.length, macros.length)
const checked = new Set()
for (const [i, shot] of contexts.entries()) {
  const macro = macros[i]
  assert.equal(shot.id, macro.id + '-shore')
  for (const key of ['time', 'weather', 'elapsed']) assert.equal(shot[key], macro[key])
  const [lightID, label] = macro.id.split('-')
  const kind = focus[label]
  if (!kind) continue
  const target = new T.Vector3(...macro.aim)
  const camera = new T.PerspectiveCamera(shot.fov, 16 / 9, .052, 1500)
  camera.position.set(...shot.eye)
  camera.lookAt(...shot.aim)
  camera.updateMatrixWorld()
  const insideFrame = transforms(k, pieces[names.indexOf(kind)]).some((m) => {
    const seat = new T.Vector3(m[12], m[13], m[14])
    if (seat.distanceTo(target) > .03) return false
    const { x, y, z } = seat.project(camera)
    return Math.abs(x) < .25 && y > -.65 && y < 0 && z > -1 && z < 1
  })
  assert(insideFrame, shot.id)
  checked.add(lightID + '-' + kind)
}
assert.equal(checked.size, 12)
console.log('PASS paired shoreline views retain six specimen families by day and on rainy nights')
k.flush()
k.detail(new T.Vector3(188,341,162),0)
for(const b of k.buckets.values())if(pieces.includes(b.kind))assert(!b.mesh.visible)
console.log('PASS six families of strand debris, dry footprint, tilted support, separation and origin shift',{counts,triangles,rayCount,samples,low,high,tightest})
