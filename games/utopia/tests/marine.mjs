import assert from 'node:assert/strict'
import * as T from 'three'
import { Kit, shapes, distantCanopies } from '../src/kit.ts'
import { vessels, sea } from '../src/water.ts'
import { ferry, gondola } from '../src/places.ts'
import { yards, sections, frame, clothPoint, floating, waterLine } from '../src/shipyard.ts'
import { ropeScenes, waterScenes, marineViews } from './marineViews.mjs'

const V=(...v)=>new T.Vector3(...v), near=(a,b,d=.00001)=>assert(Math.abs(a-b)<d,a+' != '+b)
let faces=0,planks=0
for(const [i,set]of yards.entries()){
  const h=sections[i+2]
  for(const shape of Object.values(set))for(const id of [shape,distantCanopies.get(shape)]){
    const g=shapes[id],pos=g.attributes.position
    const a=V(),b=V(),c=V(),cr=V()
    const edge=new Set()
    let volume=0
    for(let j=0;j<pos.count;j++){
      const {x,y,z}=a.fromBufferAttribute(pos,j)
      assert(Math.abs(x)<=.5*h.length+.00001&&Math.abs(z)<=.5*h.beam+.00001)
      assert(y>=-h.draft-.00001&&y<=h.bulwark+h.bow+.045)
      near(a.fromBufferAttribute(g.attributes.normal,j).length(),1)
    }
    for(let j=0;j<g.index.count;j+=3){
      const [A,B,C]=g.index.array.subarray(j,j+3)
      a.fromBufferAttribute(pos,A);b.fromBufferAttribute(pos,B);c.fromBufferAttribute(pos,C)
      cr.crossVectors(b.sub(a),c.sub(a))
      assert(cr.length()>1e-11)
      volume+=a.dot(cr)/6
      for(const [u,v]of [[A,B],[B,C],[C,A]]){
        assert(!edge.has(u*pos.count+v))
        edge.add(u*pos.count+v)
      }
      faces++
    }
    for(const k of edge)assert(edge.has(k%pos.count*pos.count+Math.floor(k/pos.count)),g.name)
    assert(volume>0)
    planks++
  }
}
const k=new Kit(null,true),m=new T.Matrix4(),point=V()
let wakes=0,stops=0,stamp=0,low=Infinity,high=Infinity
for(let j=0;j<=5600;j++){
  const t=j*.1,traffic=vessels(t)
  for(const [i,v] of traffic.entries()){
    const style=[2,0,4,3,5][i]
    const angle=i===3?ferry(t).a:Math.atan2(-v.w,v.z)
    const y=waterLine(t,v.x,v.y),h=sections[style]
    const draft=sea-y+h.draft
    low=Math.min(low,draft)
    high=Math.min(high,y+h.bulwark-sea)
    assert(draft>.251&&y+h.bulwark>sea+.36)
    if(Math.hypot(v.z,v.w)>.01){
      assert(v.z*Math.cos(angle)-v.w*Math.sin(angle)>.99999*Math.hypot(v.z,v.w))
      wakes++
    }else stops++
    if(j%71)continue
    k.reset()
    floating(k,v.x,v.y,angle,t,style)
    const set=yards[Math.max(0,style-2)]
    let count=0
    for(const {kind,mat}of k.buckets.values()){
      if(kind!==set.hull)continue
      for(let n=0;n<mat.length;n+=16){
        m.fromArray(mat,n)
        const a=point.setFromMatrixPosition(m)
        near(a.y,y);near(Math.hypot(a.x-v.x,a.z-v.y),style===3?.94:0)
        near(m.elements[0],Math.cos(angle));near(m.elements[2],-Math.sin(angle))
        count++
      }
    }
    assert.equal(count,style===3?2:1)
    stamp+=count
  }
}
assert(wakes>27000&&stops>50)
for(const main of [true,false]){
  for(let j=0;j<=64;j++){
    const [x,y,z]=clothPoint(main,j/64,0)
    near(z,0)
    near(y,main?1.772:1.624)
    assert(x>=-1.946&&x<=2.041)
    const [a,b,c]=clothPoint(main,0,j/64)
    assert(Math.abs(a-.23)<.055&&b<=5.89&&Math.abs(c)<.001)
  }
}
for(const [i,t,x,z,a] of waterScenes){
  const v=vessels(t)[i]
  near(v.x,x);near(v.y,z);near(a,i===3?ferry(t).a:Math.atan2(-v.w,v.z))
}
for(const [t,x,y,z,yaw]of ropeScenes){
  const p=gondola(t,0)
  near(p.x,x);near(p.y,y);near(p.z,z);near(p.yaw,yaw)
}
const photos=['vessels','ropeway'].flatMap(mode=>marineViews(mode,{morning:[572,0],rain:[1215,3]}))
assert.equal(new Set(photos.map(s=>s.id)).size,70)
for(const s of photos)assert([...s.eye,...s.aim,s.fov,s.elapsed].every(Number.isFinite))
for(const h of new Set(sections))for(let i=0;i<=100;i++)assert(frame(h,i/100).half>0)
console.log('PASS closed hulls, wake direction, sail seams, matched photography and drafts',
  {faces,planks,wakes,stops,stamp,low,high})

// A continuous plinth used to fill the lower half of both cabins.
// Intersect the actual assembled mesh, not the target seat dimensions.
const {pad}=await import('../src/marineSeat.ts')
const {cableCars}=await import('../src/ropeway.ts')
const solids=new Kit(null,true), local=new T.Matrix4(), pt=new T.Vector3(),size=new T.Vector3()
let seams=0,triangleCount=0,feet=0,backs=0,contacts=0,rests=0
for(const key of [pad,distantCanopies.get(pad)]){
  const g=shapes[key],edges=new Set(),idx=g.index.array,pos=g.attributes.position
  let volume=0
  for(let h=0;h<idx.length;h+=3){
    const points=[]
    for(let j=0;j<3;j++){
      const a=idx[h+j],b=idx[h+(j+1)%3]
      assert(!edges.has(a+'-'+b))
      edges.add(a+'-'+b)
      const p=V().fromBufferAttribute(pos,a)
      points.push(p)
      assert(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<=.5000001)
    }
    const [a,b,c]=points
    const n=b.clone().sub(a).cross(c.clone().sub(a))
    assert(n.lengthSq()>1e-18)
    volume+=a.dot(n)/6
    triangleCount++
  }
  for(const e of edges)assert(edges.has(e.split('-').reverse().join('-')))
  assert(volume>.42&&volume<.882,volume)
  seams+=edges.size
}
function checkRoom(pose,floor,length,width,height,count) {
  assert([pose.x,pose.y,pose.z,pose.a].every(Number.isFinite),'Invalid cabin origin')
  const inv=new T.Matrix4().makeRotationY(pose.a).setPosition(pose.x,pose.y,pose.z).invert()
  const bounds=new T.Box3(), decks=[],foot=[], cushions=[],restsInRoom=[]
  let pads=0
  for(const {kind,mat}of solids.buckets.values()){
    const g=shapes[kind];if(!g.boundingBox)g.computeBoundingBox()
    for(let j=0;j<mat.length;j+=16){
      local.fromArray(mat,j).premultiply(inv)
      pt.setFromMatrixPosition(local)
      if(Math.abs(pt.x)>length*.5||Math.abs(pt.z)>width*.5||pt.y<floor-.11||pt.y>height)continue
      size.setFromMatrixScale(local)
      bounds.copy(g.boundingBox).applyMatrix4(local)
      if((kind==='b'||kind==='round')&&size.x>length*.7&&size.z>width*.7){
        if(pt.y<floor){
          decks.push(bounds.max.y)
          assert(bounds.max.y<=floor+.00001)
        }else assert(bounds.min.y>=height-.00001,JSON.stringify({floor,pt,size}))
      }
      if(kind==='c'&&Math.abs(size.x-.177)<1e-6)foot.push(bounds.clone())
      if(kind==='round'&&Math.abs(size.x-.294)<1e-6&&Math.abs(size.z-.033)<1e-6){
        for(const other of restsInRoom)assert(!other.intersectsBox(bounds))
        restsInRoom.push(bounds.clone())
        rests++
      }
      if(kind!==pad)continue
      if(Math.abs(size.y-.114)<1e-6)cushions.push(bounds.clone())
      pads++
      if(Math.abs(size.y-.413)<1e-6)backs++
      assert(bounds.max.y<height)
    }
  }
  assert.equal(restsInRoom.length,count===6?8:count*2)
  assert.equal(foot.length,count)
  assert.equal(pads,4*count)
  assert.equal(cushions.length,count)
  for(const footpad of foot){
    assert(decks.some(h=>Math.abs(footpad.min.y-h)<1e-5))
    const c=footpad.getCenter(new T.Vector3())
    assert(cushions.some(b=>Math.abs(b.getCenter(pt).x-c.x)<.0001&&Math.abs(pt.z-c.z)<.0001))
    feet++
  }
  for(let i=0;i<cushions.length;i++)for(let j=0;j<i;j++){
    assert(!cushions[i].intersectsBox(cushions[j]))
    contacts++
  }
}
// Also test away from the origin. Both horizontal coordinates contribute
// to wave displacement, even with the same cabin and simulation clock.
for(const style of [0,2,3])for(const [x,z,t] of [[0,0,0],[-125.4,81.2,48]]){
  solids.reset()
  const y=waterLine(t,x,z),a=.37
  floating(solids,x,z,a,t,style)
  const ferry=style===3,offset=ferry?-.031:-.439
  checkRoom({x:x+offset*Math.cos(a),y,z:z-offset*Math.sin(a),a},ferry?.701:.574,
    ferry?4.441:2.804,ferry?2.119:1.51,ferry?1.904:1.347,ferry?13:7)
}
solids.reset()
cableCars(solids,8.473)
for(let n=0;n<8;n++){
  const p=gondola(8.473,n)
  checkRoom({...p,a:p.yaw},-.601,2.223,1.606,.63,6)
}
assert.equal(backs,feet)
console.log('PASS hollow cabins, cushion solids, seat plinths and clear aisles',
  {seams,triangleCount,feet,backs,rests,contacts})
