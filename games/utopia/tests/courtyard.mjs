import assert from 'node:assert/strict'
import { Box3, Matrix4, Vector3 } from 'three'
import { Kit, shapes } from '../src/kit.ts'
import { plunge } from '../src/courtyard.ts'
import { drawGarden } from '../src/gardens.ts'
import { blade, dip, hoop, jersey, leaf, lens, shorts, trowel, tyre } from '../src/gardenCraft.ts'
import { cup, upright } from '../src/pottery.ts'
import { lotAngle } from '../src/curves.ts'
import { standingSeams } from '../src/flashing.ts'

const k=new Kit(null)
function parts() {
  const out=[]
  for(const {kind,mat,fx} of k.buckets.values()){
    const g=shapes[kind]
    for(let i=0;i<mat.length;i+=16){
      const m=new Matrix4().fromArray(mat,i), box=new Box3(), p=g.attributes.position
      for(let j=0;j<p.count;j++)box.expandByPoint(new Vector3().fromBufferAttribute(p,j).applyMatrix4(m))
      out.push({kind,m,box,fx:fx.slice(i/4,i/4+4)})
    }
  }
  return out
}
const close=(a,b)=>assert(Math.abs(a-b)<1e-5,a+' vs '+b)
for(const axis of [0,.71,-1.2])for(let turn=0;turn<4;turn++){
  k.reset()
  const lot={x:0,z:0,axis,turn}
  const theta=lotAngle(lot)
  plunge(k,lot)
  assert(!k.near)
  const batch=parts()
  const water=batch.filter(p=>p.fx[0]===94)
  assert.equal(water.length,1)
  const {box,fx}=water[0]
  close(box.max.y,.352)
  close(box.max.z-box.min.z,1.532)
  close(box.max.x-box.min.x,3.432)
  close(fx[1],Math.cos(theta))
  close(fx[2],Math.sin(theta))
  const rails=batch.filter(p=>p.box.max.y>.5)
  assert.equal(rails.length,2)
  for(const r of rails){
    assert(r.box.min.x<box.max.x && r.box.max.x>box.max.x)
    assert(r.box.min.y<.361 && r.box.max.y>.704)
  }
  const coping=batch.filter(p=>p.fx[0]===95)
  assert.equal(coping.length,32)
  for(const p of coping)close(p.box.max.y-box.max.y,.029)
  for(const p of batch){
    assert(p.box.min.z>2.15 && p.box.max.z<3.95)
    assert(p.box.min.x>-.54 && p.box.max.x<3.24)
  }
}
for(const [w,d,x,z,a,b] of [[3.6,5.21,-.41,-.63,1.14,.86],[4.82,4.52,.96,-1.24,.86,.77]]){
  k.reset()
  standingSeams(k,0,0,0,w,d,x,z,a,b,0)
  const footprint=new Box3(new Vector3(x-a/2,.003,z-b/2),new Vector3(x+a/2,.028,z+b/2))
  let n=0
  for(const {box,fx} of parts().filter(p=>p.fx[0]===95)){
    // Sharing a single end plane with the boot is intentional.
    const overlap=box.clone().intersect(footprint)
    assert(overlap.isEmpty() || overlap.getSize(new Vector3()).z<1e-6)
    n++
  }
  assert(n>9)
}

let count=0
for(const kind of [blade,dip,hoop,jersey,leaf,lens,...shorts,trowel,tyre]){
  const g=shapes[kind],p=g.attributes.position,n=g.attributes.normal
  const v=new Vector3(),a=new Vector3(),b=new Vector3()
  for(let i=0;i<g.index.count;i+=3){
    const j=g.index.getX(i),l=g.index.getX(i+1),m=g.index.getX(i+2)
    v.fromBufferAttribute(p,j)
    a.fromBufferAttribute(p,l).sub(v)
    b.fromBufferAttribute(p,m).sub(v)
    assert(a.cross(b).lengthSq()>1e-24,kind+' degenerate '+i)
    for(const id of [j,l,m])close(v.fromBufferAttribute(n,id).length(),1)
    count++
  }
}
function item(kind){
  k.reset()
  drawGarden(k,[{kind,x:0,y:0,z:0,tone:0x456689}])
  const pieces=parts()
  assert(pieces.every(p=>p.box.min.y>=-.001),kind+' below deck')
  return pieces
}
const laundry=item('rack')
for(const kind of [jersey,...shorts]){
  const shirt=laundry.find(p=>p.kind===kind)
  const {attributes:{position}}=shapes[kind]
  let min=1,max=-1
  for(let j=0;j<position.count;j++) {
    min=Math.min(min,position.getZ(j))
    max=Math.max(max,position.getZ(j))
  }
  assert(max-min>.039)
  if(kind===jersey){
    assert(shirt.box.max.y>=.621 && shirt.box.min.y>.26)
    assert.equal(laundry.filter(p=>p.kind==='round'&&p.box.intersectsBox(shirt.box)).length,4)
  }
}
const patio=item('patio'),mug=patio.find(p=>p.kind===cup)
assert(mug.box.intersectsBox(patio.find(p=>p.kind===upright).box))
const watering=item('tools')
close(watering.find(p=>p.kind===trowel).box.min.y,0)
const cycle=item('cycle')
assert.equal(cycle.filter(p=>p.kind===tyre).length,2)
for(const p of cycle.filter(p=>p.kind===tyre))close(p.box.min.y,0)
item('planter')
item('scope')
item('toy')
console.log('PASS inset pool, two rails, 12 orientations, standing seam clearance, laundry, plant and tool meshes',count)
