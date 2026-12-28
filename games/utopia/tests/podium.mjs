import { skybridge } from '../src/towerDetails.ts'
import { spanMounts } from '../src/towerTrim.ts'
import { pillow, seam } from '../src/bedroom.ts'
import assert from 'node:assert/strict'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Matrix4, Vector3 } from 'three'
import { Kit, shapes, distantCanopies, labels } from '../src/kit.ts'
import { makeLot, size } from '../src/city.ts'
import { titleOf } from '../src/designs.ts'
import { hotelFront, pitched, skyPool } from '../src/hotel.ts'
import { webPlate, socket } from '../src/diagrid.ts'
import { westTiles, eastTiles } from '../src/roofTiles.ts'
import { taskChair, monitor, guestBeds, suiteLamp, visitorChair, waitingSofa } from '../src/workplaces.ts'
import { furnish } from '../src/sectionRooms.ts'

const approx=(a,b,t=1e-5)=>assert(Math.abs(a-b)<=t,a+' != '+b)
const basic=new MeshBasicMaterial({side:DoubleSide}), ray=new Raycaster()
const angleSet=[0,Math.PI/2,Math.PI,3*Math.PI/2,.864]
const kit=new Kit(null)
function inspect(k,frame=new Matrix4(),far=false){
  const out=[],v=new Vector3()
  for(const {kind,mat,fx,near}of k.buckets.values()){
    for(let i=0;i<mat.length;i+=16){
      const m=new Matrix4().fromArray(mat,i).premultiply(frame)
      const [x,y,z]=m.elements.slice(12,15)
      const [style,u,w,d]=fx.slice(i/4,i/4+4)
      const g=shapes[(far&&distantCanopies.get(kind))||kind]
      const low=new Vector3(Infinity,Infinity,Infinity),high=low.clone().negate()
      const p=g.attributes.position
      for(let j=0;j<p.count;j++){
        v.fromBufferAttribute(p,j).applyMatrix4(m)
        low.min(v);high.max(v)
      }
      out.push({ends:[-.5,.5].map(y=>new Vector3(0,y,0).applyMatrix4(m)),kind,near,style,u,w,d,x,y,z,low,high,triangles:(g.index?.count??p.count)/3})
    }
  }
  return out
}
function pieces(draw,yaw=0,far=false){
  kit.reset()
  const base=kit.at(64,0,-29,yaw).base.clone()
  draw(kit)
  assert(kit.base.equals(base)&&!kit.near)
  return inspect(kit,base.invert(),far)
}

let probes=0, smallest=100
for(const kind of [webPlate,distantCanopies.get(webPlate)]){
  const m=new Mesh(shapes[kind],basic)
  m.scale.set(680,920,104)
  m.updateMatrixWorld(true)
  // The stem and the head are checked separately against the actual
  // tessellated wall. Include the inscribed radius of the low mesh.
  for(const [x,y] of [[0,0],[-222,333],[-222,-333],[222,333],[222,-333]]){
    const cuts=x?[[22,34,30],[76,60,55]]:[[30,139,131],[77,186,178]]
    for(const [z,radius,head] of cuts)for(let i=0;i<48;i++){
      const a=i*Math.PI/24
      ray.set(new Vector3(x,y,z),new Vector3(Math.cos(a),Math.sin(a),0))
      const t=ray.intersectObject(m,false)[0]
      assert(t&&t.distance>head&&t.distance<=radius+.02)
      smallest=Math.min(smallest,t.distance-head)
      probes++
    }
  }
}
for(const yaw of angleSet)for(const sign of [-1,1]){
  const all=pieces(k=>socket(k,3.19,9.912,sign),yaw)
  const plate=all.find(p=>p.kind===webPlate)
  assert.equal(all.length,18)
  approx(plate.high.x-plate.low.x,.34)
  approx(plate.high.y-plate.low.y,.46)
  approx(plate.high.z-plate.low.z,.052)
  approx(sign>0?plate.low.z:-plate.high.z,3.232)
  assert(all.every(p=>p.near))
  for(const a of [-1,1])for(const b of [-1,1]){
    const axis=all.filter(p=>Math.abs(p.x-3.19-.111*a)<1e-5&&Math.abs(p.y-9.912-.1665*b)<1e-5)
    assert.equal(axis.length,3)
    const end=axis.flatMap(p=>[Math.abs(p.high.z),Math.abs(p.low.z)]).sort()
    for(const [i,z] of [3.232,3.261,3.261,3.267,3.267,3.293].entries())approx(end[i],z)
  }
}
console.log('PASS diagrid bearing, four bolt axes, inward and outward shoulders and both meshes',{probes,smallest})

let approaches=0
for(const yaw of angleSet)for(const design of [0,1,2])for(const r of [.08,.89]){
  const lot={...makeLot('hotel',0,0,10,0,16),design}
  let calls=0
  const depth=design?5.87:5.43+r*.82
  const parts=pieces(k=>hotelFront(k,lot,design?6.8:6.23+r*.79,depth,()=>{calls++;return r}),yaw)
  assert.equal(calls,3)
  assert.deepEqual(parts.filter(p=>p.style===5).map(p=>labels[p.u]),[titleOf(lot)])
  for(const {low,high} of parts){
    assert(high.y<2.63&&low.y>.17)
    assert(Math.max(-low.x,-low.z,high.x,high.z)<size(lot)/2)
    if(high.x>-.893&&low.x<.893&&low.y<1.82&&high.y>.209)
      assert(high.z<depth/2-.098)
  }
  approaches++
}
for(const side of [-1,1]){
  const parts=pieces(k=>pitched(k,side*1.68,14,.412,0xb05832))
  for(const id of [westTiles,eastTiles]){
    const tile=parts.find(p=>p.kind===id)
    assert(tile.near && tile.style===93 && tile.low.y>14.11 && tile.high.y<15.1)
  }
}
const pool=pieces(k=>skyPool(k,makeLot('hotel',0,0,10,0,16),16))
const water=pool.filter(p=>p.style===94)
assert.equal(water.length,1)
approx(water[0].high.y,16.307)
assert.equal(pool.filter(p=>p.style===35).length,8)
console.log('PASS hotel signs and approaches, stepped roof tiles, pool and eight glass panels',approaches)

let wheels=0
for(const sign of [-1,1]){
  const chair=pieces(k=>taskChair(k,0,0,sign,0x765432))
  const feet=chair.filter(p=>Math.abs(p.low.y-.218)<1e-5)
  assert.equal(feet.length,5)
  for(const p of feet)approx(Math.hypot(p.x,p.z),.212)
  wheels+=feet.length
  const things=pieces(k=>monitor(k,0,0,sign))
  assert.equal(things.filter(p=>p.style===38).length,2)
  approx(Math.min(...things.map(v=>v.low.y)),.8)
}
const lamp=pieces(k=>suiteLamp(k,.755,-2.55))
approx(Math.min(...lamp.map(v=>v.low.y)),.755)
let rooms=0, maxCost=0
for(let design=0;design<3;design++){
  const beds=pieces(k=>guestBeds(k,design))
  assert.equal(beds.filter(p=>Math.abs(p.low.y-.218)<1e-5).length,2)
  for(const floor of [0,1])for(const view of [0,1,2,3]){
    const lot={...makeLot('hotel',0,0,10,0,16),design}
    const {width,depth,height}=furnish(kit,null,lot,0,floor,view,false)
    const parts=inspect(kit)
    let tris=0
    for(const p of parts){
      assert(p.low.y>-.301&&p.high.y<=height+.29)
      assert(Math.max(-p.low.x,p.high.x)<width/2+.211)
      assert(Math.max(-p.low.z,p.high.z)<depth/2+.211)
      tris+=p.triangles
    }
    assert(tris<90000)
    maxCost=Math.max(maxCost,tris)
    const signs=parts.filter(p=>p.style===5).map(p=>labels[p.u])
    assert.deepEqual(signs,floor||view===1||view===2?[]:[titleOf(lot)])
    rooms++
  }
}
console.log('PASS hotel rooms, beds, casters, desk accessories and lamps',{rooms,maxCost,wheels})

let gussets=0, bolts=0
for(const yaw of angleSet){
  const level=11.516
  const members=pieces(k=>skybridge(k,level),yaw)
  const fittings=pieces(k=>spanMounts(k,level),yaw)
  const joints=fittings.filter(p=>Math.abs(Math.abs(p.z)-2.122)<.00001)
  assert.equal(joints.length,10)
  const bars=members.filter(p=>p.high.y-p.low.y>1.4)
  assert.equal(bars.length,8)
  for(const g of joints){
    const s=Math.sign(g.z)
    const joined=bars.filter(b=>{
      if(s!==Math.sign(b.z))return false
      // Use the endpoints of the submitted diagonal, not a second model
      // of the alternating rises. A plate at the wrong end must fail.
      return b.ends.some(p=>Math.abs(p.x-g.x)<1e-6&&Math.abs(p.y-g.y)<1e-6)
    })
    assert.equal(joined.length,Math.abs(g.x)>.9?1:2)
    for(const b of joined)assert(g.low.z<=b.high.z&&g.high.z>=b.low.z)
    const pair=fittings.filter(p=>Math.abs(p.x-g.x)<.00001&&Math.abs(Math.abs(p.y-g.y)-.052)<.00001&&Math.abs(p.z-2.1735*s)<.00001)
    assert.equal(pair.length,2)
    for(const p of pair){
      assert(g.low.z<p.high.z&&g.high.z>p.low.z)
      assert(p.low.x>g.low.x&&p.high.x<g.high.x&&p.low.y>g.low.y&&p.high.y<g.high.y)
      bolts++
    }
    gussets++
  }
  const roof=fittings.filter(p=>p.low.y>level+.852)
  const glass=roof.filter(p=>p.style===35)
  assert.equal(glass.length,2)
  const gables=roof.filter(p=>Math.abs(Math.abs(p.z)-1.589)<1e-6)
  assert.equal(gables.length,2)
  for(const p of gables){
    almostGable(p,level)
    for(const pane of glass)assert(pane.low.y<p.low.y&&pane.high.y>p.high.y)
  }
}
function almostGable(g,y){approx(g.low.y,y+.972);approx(g.high.y,y+1.089)}
console.log('PASS bridge truss nodes, paired fixings and both pitched gables',{gussets,bolts})
for(let d=0;d<3;d++){
  const beds=pieces(k=>guestBeds(k,d))
  const pads=beds.filter(p=>p.kind===pillow)
  assert.equal(pads.length,8)
  for(const p of pads){
    approx(p.low.y,.8155)
    assert.equal(beds.filter(s=>s.kind===seam&&s.x===p.x&&s.y===p.y&&s.z===p.z).length,1)
    assert(p.high.z < -1.79)
  }
  const scarves=beds.filter(p=>Math.abs(p.z+.344)<.00001&&p.y===0)
  assert.equal(scarves.length,2)
  for(const p of scarves){
    approx(p.low.y,.674)
    approx(p.high.y,.984)
    assert(p.high.x-p.low.x>2.13)
  }
}
console.log('PASS contact for 24 pillows, matching welts and six draped runners')

let throwsTested=0,tips=0
for(const yaw of angleSet){
  for(const [w,floor] of [[2.12,.218],[2.33,.218],[3.57,.2445]]){
    const sofa=pieces(k=>waitingSofa(k,0,0,w,undefined,floor),yaw)
    approx(Math.min(...sofa.map(p=>p.low.y)),floor)
    for(const s of [-1,1]){
      const group=sofa.filter(p=>s*p.x>.01&&p.high.y>floor+.7)
      assert.equal(group.length,2)
      const pad=sofa.find(p=>s*p.x>.01&&Math.abs(p.high.y-floor-.4725)<1e-5)
      const back=sofa.find(p=>p.z<-.3)
      const edge=sofa.find(p=>s*p.x>w*.5-.1)
      approx(Math.min(...group.map(p=>p.low.y)),pad.high.y)
      approx(Math.min(...group.map(p=>p.low.z)),back.high.z)
      for(const p of group)assert(s>0?p.high.x<edge.low.x:p.low.x>edge.high.x)
      throwsTested++
    }
  }
  for(const floor of [.218,.2445])for(const dir of [-1,1]){
    const seats=pieces(k=>visitorChair(k,0,0,dir,undefined,floor),yaw)
    const feet=seats.filter(p=>Math.abs(p.low.y-floor)<1e-5)
    assert.equal(feet.length,4)
    const body=seats.find(p=>p.z===0||Math.abs(p.z)<1e-6)
    for(const foot of feet){
      const leg=seats.find(p=>p!==foot&&Math.hypot(p.x-foot.x,p.z-foot.z)<1e-6)
      assert(foot.high.y>=leg.low.y&&leg.high.y>=body.low.y)
      tips++
    }
  }
}
console.log('PASS visitor seating support and cushion envelopes',{throwsTested,tips})
