import assert from 'node:assert/strict'
import { Matrix4,Ray,Vector3,PerspectiveCamera,Raycaster,Mesh } from 'three'
import { CameraRig } from '../src/camera.ts'
import { highlands } from '../src/heights.ts'
import { Kit,shapes,distantCanopies } from '../src/kit.ts'
import { boardHeight,trail,trailAt,trailGround,trailLength,ridgeY } from '../src/places.ts'
import { ridgeDeck,mountainPath,scenicPlatform } from '../src/mountainPath.ts'
import { edge } from '../src/trailFrame.ts'
import { pedestrian } from '../src/residents.ts'
import { outsole } from '../src/footwear.ts'
import { Simulation } from '../src/simulation.ts'
import { sample } from '../src/city.ts'
import { reliefGrid } from '../src/landform.ts'

const hill=reliefGrid(-192,-118,168,156,213,197,ridgeY)
const k=new Kit(null)
mountainPath(k,hill.ground)
scenicPlatform(k,hill.ground)
assert.deepEqual(k.buckets.get(ridgeDeck).fx.slice(0,2),[60,2])
assert([...k.buckets.values()].some(b=>b.fx.some((v,i)=>i%4===0&&v===60&&b.fx[i+1]===3&&b.fx[i+2]===1)))
const footing=new Matrix4().fromArray(k.buckets.get(ridgeDeck).mat)
assert.equal(trail.length,456)
assert.equal(trailLength,218.27735275615305)
assert.deepEqual(trailAt(0),{x:-137,y:.34,z:-97})
assert.deepEqual(trailAt(1),{x:-190,y:45.03,z:-119})
const lip=trail.findIndex(q=>q.x===-186 && q.z===-119)
assert(lip>400)
const cast=new Ray(new Vector3(),new Vector3(0,-1,0))
const a=new Vector3(),b=a.clone(),c=a.clone(),hit=a.clone()
let samples=0,max=0,error=0,room=Infinity,narrow=Infinity
const sampleAt=(p,asset,i,width)=>{
  const {attributes:{position:v},index:ix}=shapes[asset]
  cast.origin.set(p.x,128,p.z)
  for(let t=3*width+6*width*i;t<3*width+6*width*i+12;t+=3){
    a.fromBufferAttribute(v,ix.getX(t)).applyMatrix4(footing)
    b.fromBufferAttribute(v,ix.getX(t+1)).applyMatrix4(footing)
    c.fromBufferAttribute(v,ix.getX(t+2)).applyMatrix4(footing)
    if(cast.intersectTriangle(a,b,c,true,hit))return hit.y
  }
  assert.fail('missing deck at '+JSON.stringify([p,i,width]))
}
for(let i=0;i<trail.length-1;i++){
  const p=trail[i],q=trail[i+1]
  const tangent=Math.hypot(q.x-p.x,q.z-p.z)
  const grade=Math.abs(q.y-p.y)/tangent
  max=Math.max(max,grade)
  narrow=Math.min(narrow,p.plus,p.minus)
  assert(Math.abs(trailGround(p)-p.y)<.00001)
  if(i>=lip)continue
  for(const j of [.137,.383,.72,.929]){
    const center=trailAt((p.d+j*(q.d-p.d))/trailLength)
    for(const [id,width] of [[ridgeDeck,11],[distantCanopies.get(ridgeDeck),5]]){
      const y=sampleAt(center,id,i,width)
      error=Math.max(error,Math.abs(y-center.y))
      samples++
    }
    for(let h=-9;h<=9;h++){
      const l=edge(p,h*.1),r=edge(q,h*.1)
      const pos={x:l.x+(r.x-l.x)*j,z:l.z+(r.z-l.z)*j}
      const y=sampleAt(pos,ridgeDeck,i,11)
      const support=boardHeight(pos.x,pos.z)
      assert(Number.isFinite(support))
      error=Math.max(error,Math.abs(y-support))
      room=Math.min(room,y-hill.ground(pos.x,pos.z))
      samples++
    }
  }
}
console.log('plank joints',{samples,max,error,narrow,room})
assert(error<.00004 && room>.035 && max<.551 && narrow>.38)
const world=new Simulation(sample(),1100)
const body=new Kit(null,true),m=new Matrix4(),v=shapes[outsole].attributes.position
let shoes=0,steps=0,raised=0,worst=Infinity,vertices=0
for(const direction of [-1,1])for(let step=0;step<=832;step++){
  const u=step/832, distance=u*trailLength
  const root=trailAt(u),q=trailAt(u+.008),r=trailAt(u-.008)
  const yaw=u>=1?-.526:Math.atan2(r.z-q.z,q.x-r.x)+(direction<0?Math.PI:0)
  body.reset()
  const person={...world.profiles[0],id:901,...root,y:root.y+.036,a:yaw,ox:0,oz:0,
    walk:distance*4.7,speed:1,clothes:0xea5234}
  pedestrian(body,person,13,false,2.17,undefined,boardHeight)
  const legs=body.buckets.get(outsole)
  assert.equal(legs.mat.length,32)
  let support=Infinity
  for(const row of [0,16]){
    m.fromArray(legs.mat,row)
    let bottom=Infinity
    for(let j=0;j<v.count;j++){
      a.fromBufferAttribute(v,j).applyMatrix4(m)
      const floor=boardHeight(a.x,a.z)
      assert(Number.isFinite(floor),[step,direction,a.x,a.z])
      vertices++
      bottom=Math.min(bottom,a.y-floor)
    }
    support=Math.min(support,bottom)
    worst=Math.min(worst,bottom)
    if(bottom>.013)raised++
    shoes++
  }
  assert(support>.0009 && support<.0013,[direction,step,support])
  steps++
}
console.log('PASS both directions, actual articulated hiker and both outsoles',{shoes,steps,raised,vertices,worst})
assert(shoes===3332&&raised>1200&&vertices===v.count*shoes)

// These checks use the actual camera rig and the triangles submitted at
// high detail. The terrain itself is sampled on the same diagonal as the
// mountain mesh. The leaves are at their modelled rest position.
function passage(){
  const rig=new CameraRig(new PerspectiveCamera(39,16/9,.16,2100))
  world.speed=0
  rig.startActivity('climb',world)
  const scene=new Kit(null),cells=new Map()
  highlands(scene)
  let pieces=0
  for(const {kind,mat,fx} of scene.buckets.values()){
    const g=shapes[kind]
    if(!g.boundingBox)g.computeBoundingBox()
    for(let j=0;j<mat.length;j+=16){
      if([17,18].includes(fx[j/4]))continue
      const m=new Matrix4().fromArray(mat,j)
      const box=g.boundingBox.clone().applyMatrix4(m)
      if(box.max.x< -203||box.min.x> -124||box.max.z< -145||box.min.z> -72)continue
      const item={box,kind,m}
      pieces++
      for(let x=Math.floor(box.min.x/5);x<=Math.floor(box.max.x/5);x++)
        for(let z=Math.floor(box.min.z/5);z<=Math.floor(box.max.z/5);z++){
          const key=4096*x+z
          if(!cells.has(key))cells.set(key,[])
          cells.get(key).push(item)
        }
    }
  }
  assert(pieces>=5000)
  const ray=new Raycaster(),mesh=new Mesh(),goal=new Vector3(),tmp=new Vector3()
  const steps=1296,targets=new Set(),hits=[]
  let rays=0,stations=0,ground=0,minimum=Infinity
  for(const speed of [0,2.12,-2.12,5.6,-5.6])for(let i=0;i<=steps;i++){
    const ride=world.rides
    ride.distance=(speed<0 ? 1-i/steps : i/steps)*trailLength
    rig.update(speed===0 ? 0 : trailLength/(steps*Math.abs(speed)),world,i===0||speed===0)
    const eye=rig.cam.position,h=ride.hike
    assert.equal(rig.activity,ride)
    assert(eye.distanceTo(tmp.set(h.x,h.y+.66,h.z))>2.35)
    stations++
    targets.clear()
    for(let x=Math.floor(Math.min(h.x,eye.x)/5);x<=Math.floor(Math.max(h.x,eye.x)/5);x++)
      for(let z=Math.floor(Math.min(h.z,eye.z)/5);z<=Math.floor(Math.max(h.z,eye.z)/5);z++)
        for(const item of cells.get(4096*x+z)??[])targets.add(item)
    // The centre and both sides of head, chest and waist.
    for(const y of [.91,.66,.44])for(const side of [0,-.125,.125]){
      goal.set(h.x+Math.cos(rig.now.yaw)*side,h.y+y,h.z-Math.sin(rig.now.yaw)*side)
      ray.set(eye,tmp.copy(goal).sub(eye).normalize())
      ray.near=rig.cam.near
      ray.far=eye.distanceTo(goal)-.17
      for(const item of targets){
        if(!ray.ray.intersectsBox(item.box))continue
        mesh.geometry=shapes[item.kind]
        mesh.matrixWorld.copy(item.m)
        mesh.raycast(ray,hits)
        assert.equal(hits.length,0,[speed,i,y,side,item.kind])
      }
      if(y===.44)for(let j=0;j<=32;j++){
        tmp.lerpVectors(eye,goal,j/32)
        minimum=Math.min(minimum,tmp.y-hill.ground(tmp.x,tmp.z))
        ground++
      }
      rays++
    }
  }
  assert(minimum>.06)
  assert.equal(stations,6485)
  assert.equal(rays,58365)
  assert.equal(ground,642015)
  console.log('PASS climb framing at rest, walking and running in both directions',{pieces,stations,rays,ground,minimum})
}
passage()
