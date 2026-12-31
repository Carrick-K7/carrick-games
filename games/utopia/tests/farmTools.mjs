import assert from 'node:assert/strict'
import { Matrix4, Vector3, Box3 } from 'three'
import { Kit,shapes } from '../src/kit.ts'
import { edge,shank,hoePose,farmArm } from '../src/fieldTools.ts'
import { pedestrian } from '../src/residents.ts'
import { outsole } from '../src/footwear.ts'
import { Simulation } from '../src/simulation.ts'
import { sample } from '../src/city.ts'
import { cropShapes, fields } from '../src/crops.ts'
import { homesteads } from '../src/islanders.ts'

const g=shapes[edge],idx=g.index,p=g.attributes.position
let volume=0
const links=new Set()
for(let i=0;i<idx.count;i+=3){
  const ids=[0,1,2].map(j=>idx.getX(i+j))
  const [a,b,c]=ids.map(j=>new Vector3().fromBufferAttribute(p,j))
  assert(b.clone().sub(a).cross(c.clone().sub(a)).length()>1e-10)
  volume+=a.dot(b.cross(c))/6
  for(let j=0;j<3;j++){
    const u=ids[j],v=ids[(j+1)%3]
    assert(!links.has(u+'/'+v))
    if(!links.delete(v+'/'+u))links.add(u+'/'+v)
  }
}
assert(volume>.00005&&links.size===0)
const world=new Simulation(sample(),1100),k=new Kit(null,true)
const farmers=world.people.filter(p=>p.farm!==undefined)
assert.equal(farmers.length,8)
const v=new Vector3(),s=new Vector3(),q=new Vector3(),m=new Matrix4(),n=new Matrix4()
const soles=shapes[outsole].attributes.position
const toe=new Box3(),blade=new Box3()
let gap=Infinity,max=0,low=Infinity,lift=Infinity,ground=-Infinity
let postures=0,grips=0,vertices=0
for(const f of farmers)for(const dist of [1,25])for(const speed of [0,.97]){
  let closest=Infinity
  const groundY=.07
  for(let i=0;i<96;i++){
    const time=(Math.PI*2*i/96-f.id)/4.3+Math.PI*2*60/4.3
    const p0={...f,x:0,y:.07,z:0,ox:0,oz:0,speed,walk:i*.357,
      a:i%2?0:Math.PI,action:'松土除草',hidden:false}
    k.reset()
    pedestrian(k,p0,dist*dist,false,time)
    const wood=k.buckets.get(shank),metal=k.buckets.get(edge),legs=k.buckets.get(outsole)
    assert.equal(metal?.mat.length,16)
    assert.equal(wood.mat.length,dist===1?64:32)
    m.fromArray(wood.mat)
    const a=new Vector3(0,-.5,0).applyMatrix4(m)
    const b=new Vector3(0,.5,0).applyMatrix4(m)
    const pose=hoePose(time,p0.id,speed)
    const bob=speed?.016*(1-Math.sin(p0.walk*1.36)**2):.003*Math.cos(time*2.9+p0.id)
    const orbs=k.buckets.get('orb').mat
    for(const side of [-1,1]){
      const {palm,joint}=farmArm(pose,side,bob)
      assert(Math.abs(palm.distanceTo(joint)-.192)<.000001)
      assert(Math.abs(s.set(0,.601+bob,side*.149).distanceTo(joint)-.181)<.000001)
      const hand=side<0?.061:.199
      v.copy(a).lerp(b,hand/.621)
      let best=Infinity
      for(let j=0;j<orbs.length;j+=16){
        n.fromArray(orbs,j)
        best=Math.min(best,q.setFromMatrixPosition(n).distanceTo(v))
      }
      max=Math.max(max,best)
      grips++
    }
    m.fromArray(metal.mat)
    assert(q.setFromMatrixPosition(m).distanceTo(b)<.000001)
    blade.makeEmpty()
    for(let j=0;j<p.count;j++)blade.expandByPoint(v.fromBufferAttribute(p,j).applyMatrix4(m))
    if(speed)lift=Math.min(lift,blade.min.y-groundY)
    else low=Math.min(low,blade.min.y-groundY)
    closest=Math.min(closest,blade.min.y-groundY)
    for(const j of [0,16]){
      n.fromArray(legs.mat,j)
      toe.makeEmpty()
      for(let r=0;r<soles.count;r++){
        toe.expandByPoint(v.fromBufferAttribute(soles,r).applyMatrix4(n))
        vertices++
      }
      // Lower bound on separation of two disjoint world boxes.
      const d=Math.max(blade.min.x-toe.max.x,toe.min.x-blade.max.x,blade.min.y-toe.max.y,
        toe.min.y-blade.max.y,blade.min.z-toe.max.z,toe.min.z-blade.max.z)
      gap=Math.min(gap,d)
    }
    postures++
  }
  if(!speed)ground=Math.max(ground,closest)
}
console.log('hoe measurements',{volume,postures,grips,vertices,max,gap,low,ground,lift})
assert.equal(grips,6144)
assert(max<.00001&&gap>.005&&low>.0005&&ground<.004&&lift>.01)
console.log('PASS farmer hands, rigid handle and blade clearance at rest and in motion')

// Bound every cut at its maximum growth and width. Include both axes of
// the wind, even if the strongest gust and flutter never coincide.
const crops=cropShapes.map((family,crop)=>{
  const strength=[.772,.177,.896,.187][crop]
  let radius=0
  for(const [stage,cut] of family.entries()){
    const growth=[.27,.48,.71,1][stage]
    const width=(.358+.625*growth)*.947
    const sway=Math.SQRT2*.062*(.812+.074+.179)*strength*(.702+.359*growth)
    for(const mesh of cut){
      const p=shapes[mesh].attributes.position
      for(let i=0;i<p.count;i++){
        v.fromBufferAttribute(p,i)
        radius=Math.max(radius,width*Math.hypot(v.x,v.z)+sway*Math.max(0,v.y))
      }
    }
  }
  return radius
})
k.reset()
k.at()
fields(k,147.38,{x:0,y:0,z:0})
const plots=homesteads.map(()=>[])
for(const {mat} of k.buckets.values())for(let j=0;j<mat.length;j+=16){
  const x=mat[j+12],z=mat[j+14]
  const i=homesteads.findIndex(p=>Math.abs(p.x-x)<7&&p.s*z>0)
  assert(i>=0)
  plots[i].push({x,z,r:crops[i%4]})
}
let cropGap=Infinity,railGap=Infinity,toolVertices=0,poses=0
for(const farmer of farmers){
  const {x,s}=homesteads[farmer.farm],plants=plots[farmer.farm]
  assert.equal(plants.length,216)
  for(const plant of plants)railGap=Math.min(railGap,33.54-.139-Math.abs(plant.z)-plant.r)
  const z=32.28*s
  for(const speed of [0,.97])for(const side of [-1,1])for(let i=0;i<180;i++){
    poses++
    const time=(Math.PI*2*(60+i/180)-farmer.id)/4.3
    const a=speed?Math.PI*side/2:side>0?Math.PI:0
    k.reset()
    pedestrian(k,{...farmer,x,y:.07,z,ox:0,oz:0,speed,walk:i*.357,a,
      action:'松土除草',hidden:false},1,false,time)
    for(const kind of [shank,edge]){
      const {mat}=k.buckets.get(kind),p=shapes[kind].attributes.position
      for(let j=0;j<mat.length;j+=16){
        m.fromArray(mat,j)
        blade.makeEmpty()
        for(let t=0;t<p.count;t++){
          blade.expandByPoint(v.fromBufferAttribute(p,t).applyMatrix4(m))
          toolVertices++
        }
        for(const plant of plants){
          const dx=Math.max(0,plant.x-blade.max.x,blade.min.x-plant.x)
          if(dx>plant.r+cropGap)continue
          // In transit the whole lane must clear the tool at every stride.
          const dz=speed?0:Math.max(0,plant.z-blade.max.z,blade.min.z-plant.z)
          cropGap=Math.min(cropGap,Math.hypot(dx,dz)-plant.r)
        }
      }
    }
  }
}
assert.equal(poses,5760)
assert(Number.isFinite(cropGap)&&cropGap>.005&&railGap>.19&&toolVertices>0,{cropGap,railGap,toolVertices})
console.log('PASS moving and working hoe and end rails clear the wind envelope',{cropGap,railGap,toolVertices})
