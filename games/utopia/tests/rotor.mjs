import assert from 'node:assert/strict'
import { Box3, Matrix4, Vector3 } from 'three'
import { Kit, shapes, distantCanopies } from '../src/kit.ts'
import { village } from '../src/village.ts'
import { mill, sheet, rotor, tower, millRoof, hub } from '../src/mill.ts'

const {x,z,h,hub:d,speed}=mill
const centre=new Vector3(x,h,z+d)
const frame=new Kit(null,true),city=new Kit(null,false,true)
village(city)
const m=new Matrix4(),a=new Vector3(),b=new Vector3(),bounds=new Box3()
let sheets=0,ties=0,vertices=0,phase=0
const view=new Vector3(x,h,z+d+3)
for(const eye of [view,new Vector3(81,103,35)]){
  for(let i=0;i<160;i++){
    const angle=2*Math.PI*i/160
    frame.reset(eye)
    rotor(frame,angle/speed)
    const s=frame.buckets.get(eye===view?sheet:distantCanopies.get(sheet))
    assert.equal(s.mat.length,64)
    const g=shapes[s.kind]
    for(let j=0;j<4;j++){
      m.fromArray(s.mat,16*j)
      const u=angle+j*Math.PI/2
      assert(a.setFromMatrixPosition(m).distanceTo(centre)<1e-8)
      a.set(1,0,0).transformDirection(m)
      assert(a.distanceTo(b.set(Math.cos(u),Math.sin(u),0))<1e-9)
      const p=g.attributes.position
      let contacts=0
      for(let k=0;k<p.count;k++){
        a.fromBufferAttribute(p,k)
        if(Math.abs((a.x-1.923)/.55-Math.round((a.x-1.923)/.55))<1e-5){
          assert(Math.abs(a.z-.155)<1e-6)
          contacts++
        }
        a.applyMatrix4(m)
        assert(a.y>2.23&&a.z>=z+d+.1549&&a.z<z+d+.235)
        vertices++
      }
      assert.equal(contacts,20*(eye===view?13:5))
      sheets++
      ties+=contacts
    }
    phase++
  }
}
const here=new Vector3()
let reach=0,minR=Infinity,lo=Infinity,hi=-Infinity,parts=0
function visit(k,read){
  for(const bucket of k.buckets.values()){
    const shape=shapes[bucket.kind]
    if(!shape.boundingBox)shape.computeBoundingBox()
    for(let i=0;i<bucket.mat.length;i+=16){
      m.fromArray(bucket.mat,i)
      read(bucket,shape,bounds.copy(shape.boundingBox).applyMatrix4(m),i)
    }
  }
}
frame.reset(view)
rotor(frame,0)
visit(frame,({kind},shape)=>{
  assert(kind===hub||kind===sheet||kind==='b'||kind==='post'||kind==='c'||kind==='lowring')
  parts++
  const p=shape.attributes.position
  for(let i=0;i<p.count;i++){
    a.fromBufferAttribute(p,i).applyMatrix4(m).sub(centre)
    const r=Math.hypot(a.x,a.y)
    if(r<.595)continue // moving central hub seats on the static axle
    minR=Math.min(minR,r)
    reach=Math.max(reach,r)
    lo=Math.min(lo,a.z)
    hi=Math.max(hi,a.z)
  }
})
assert(reach<7&&reach>6.9&&minR>.59)
assert(h-reach>2.2)
// All orientations of the outer assembly are bounded by this cylinder.
// Keep an additional margin around wind-driven vegetation.
let safe=Infinity,checks=0
visit(city,(bucket,g,box,i)=>{
  const style=bucket.fx[i/4]
  if(style===4||style===23||style===5)box.expandByScalar(.28)
  const radius=Math.hypot(Math.max(0,box.min.x-x,x-box.max.x),Math.max(0,box.min.y-h,h-box.max.y))
  const far=Math.hypot(Math.max(box.max.x-x,x-box.min.x),Math.max(box.max.y-h,h-box.min.y))
  if(far<.59)return
  const clearance=Math.max(radius-reach,centre.z+lo-box.max.z,box.min.z-centre.z-hi)
  if(clearance<.05)console.log('near sweep',bucket.kind,style,here.setFromMatrixPosition(m).toArray(),clearance)
  safe=Math.min(safe,clearance)
  checks++
})
assert.equal(city.buckets.get(tower).mat.length,16)
assert.equal(city.buckets.get(millRoof).mat.length,16)
console.log('rotor',{phase,sheets,ties,vertices,reach,lo,hi,safe,checks,parts})
assert(safe>.05)
console.log('PASS linen tension, battens, shaft and continuous mill sweep')
