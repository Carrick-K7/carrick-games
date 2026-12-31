import assert from 'node:assert/strict'
import { Box3, Matrix4, Vector3, Raycaster, Mesh, MeshBasicMaterial, DoubleSide } from 'three'
import { Kit,shapes,distantCanopies } from '../src/kit.ts'
import { village } from '../src/village.ts'
import { bale,wellStone,coping,bucket,bed } from '../src/farmyard.ts'
import { gable } from '../src/farmhouse.ts'
import { homesteads } from '../src/islanders.ts'
import { pedestrian } from '../src/residents.ts'
import { outsole } from '../src/footwear.ts'
import { Simulation } from '../src/simulation.ts'
import { sample } from '../src/city.ts'

const k=new Kit(null,false,true)
village(k)
const objects=[],point=new Vector3(),c=new Vector3()
for(const b of k.buckets.values()){
  const g=shapes[b.kind]
  if(!g.boundingBox)g.computeBoundingBox()
  for(let j=0;j<b.mat.length;j+=16){
    const m=new Matrix4().fromArray(b.mat,j)
    const box=g.boundingBox.clone().applyMatrix4(m)
    const v=new Vector3().setFromMatrixPosition(m)
    objects.push({kind:b.kind,m,v,box,style:b.fx[j/4],effect:b.fx[j/4+1]})
  }
}
const list=name=>objects.filter(q=>q.kind===name)
assert.equal(list(gable).length,8)
assert.equal(list(bale).length,12)
assert.equal(list(coping).length,32)
assert.equal(list(wellStone).length,128)
assert.equal(list(bucket).length,2)
assert.equal(list(bed).length,96)
const near=(value,target)=>assert(Math.abs(value-target)<.00001,[value,target])
let rolls=0
for(const item of list(bale)){
  if(item.v.y<1)near(item.v.y,.401)
  else {
    const bearings=list(bale).filter(p=>p.v.y<1&&item.v.distanceTo(p.v)<.81)
    assert.equal(bearings.length,2)
    for(const p of bearings)near(p.v.distanceTo(item.v),.802)
  }
  for(const p of list(bale))if(p!==item)assert(p.v.distanceTo(item.v)>.80199)
  rolls++
}
const material=new MeshBasicMaterial({side:DoubleSide})
const vRay=new Raycaster(new Vector3(),new Vector3(0,-1,0))
const intersect=(x,y,z,rows)=>{
  vRay.ray.origin.set(x,y,z)
  return vRay.intersectObjects(rows,false)[0]
}
const mesh=({kind,m})=>{
  const a=new Mesh(shapes[kind],material)
  a.matrixWorld.copy(m)
  a.name=kind
  return a
}
let levels=0,plantings=0,walks=0,soles=0,vertices=0
for(const b of list(bucket)){
  const {x,z}=b.v
  near(b.box.min.y,.916)
  const rows=objects.filter(o=>o.box.distanceToPoint(b.v)<1.8&&o.box.min.y<.87).map(mesh)
  for(let i=0;i<128;i++){
    const u=i*Math.PI/64+.023
    const r=intersect(x+.52*Math.cos(u),.851,z-.143+.52*Math.sin(u),rows)
    near(r.point.y,.539)
    levels++
  }
}
for(const q of list(bed)){
  const {x,z}=q.v
  for(const id of [bed,distantCanopies.get(bed)]){
    const row=mesh({...q,kind:id})
    for(let i=0;i<18;i++)for(const shift of [-1,0,1]){
      const hit=intersect(x+.045*shift,.47,z+(i-8.5)*.735+.039*shift,[row])
      near(hit.point.y,.203)
      plantings++
    }
  }
}
const world=new Simulation(sample(),1100),kit=new Kit(null,true),
  vertex=shapes[outsole].attributes.position,pose=new Matrix4(),direction=new Vector3()
const headroom=new Box3(),toe=new Box3()
let ground=Infinity,ceiling=0,doors=0
for(const [id,{x,s}] of homesteads.entries()){
  const farmer=world.people.find(p=>p.farm===id)
  assert(farmer)
  const side=objects.filter(q=>q.box.max.x>=x-.42&&q.box.min.x<=x+.42
    &&s*q.v.z>=0&&Math.abs(q.v.z)<36)
  const path=side.filter(q=>q.kind==='b'&&q.box.max.y<.093).map(mesh)
  headroom.set(point.set(x-.351,.09,Math.min(s*12.332,s*32.702)),
    c.set(x+.351,1.289,Math.max(s*12.332,s*32.702)))
  for(const b of side)assert(!b.box.intersectsBox(headroom),[id,b.kind,b.v.toArray()])
  doors++
  for(let j=0;j<=125;j++){
    const z=s*(12.7+(32.28-12.7)*j/125)
    for(const delta of [-.219,0,.219]){
      const h=intersect(x+delta,.26,z,path)
      assert(h,[x,z,delta])
      near(h.point.y,.07)
      walks++
    }
    kit.reset()
    const actor={...farmer,x,y:.07,z,ox:0,oz:0,a:(j%2?1:-1)*Math.PI/2,
      walk:j*.473,speed:.97,action:'巡视作物'}
    pedestrian(kit,actor,2,false,j*.053)
    const feet=kit.buckets.get(outsole)
    let lowest=Infinity
    for(const start of [0,16]){
      toe.makeEmpty()
      pose.fromArray(feet.mat,start)
      for(let i=0;i<vertex.count;i++){
        toe.expandByPoint(direction.fromBufferAttribute(vertex,i).applyMatrix4(pose))
        vertices++
      }
      // All supporting points on the walking line must have a real surface.
      for(const px of [toe.min.x,toe.max.x])for(const pz of [toe.min.z,toe.max.z]){
        const hit=intersect(px,.26,pz,path)
        assert(hit,[px,pz,id,j])
        near(hit.point.y,.07)
      }
      lowest=Math.min(lowest,toe.min.y-.07)
      soles++
    }
    ground=Math.min(ground,lowest)
    ceiling=Math.max(ceiling,lowest)
  }
}
assert(ground>-.00001&&ceiling<.00001)
console.log('PASS grain beds, well water, banded rolls, farm clearances and foot support',
  {levels,rolls,plantings,walks,doors,soles,vertices,ground,ceiling})
