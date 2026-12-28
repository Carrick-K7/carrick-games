import { referenceBounds } from './boundsReference.mjs'
import assert from 'node:assert/strict'
import { Matrix4, Vector3, Box3, Mesh, MeshBasicMaterial, DoubleSide, Raycaster, PerspectiveCamera, Frustum } from 'three'
import { Kit, distantCanopies, marketParts, shapes } from '../src/kit.ts'
import { makeLot } from '../src/city.ts'
import { roomFront } from '../src/interiors.ts'
import { shops } from '../src/shops.ts'
import { awning } from '../src/storefront.ts'
import { order, tradeTable, tradeCounter } from '../src/market.ts'
import { cone, scoop } from '../src/parlor.ts'
import { rack, rounded } from '../src/marketGeometry.ts'

const point=(p,i)=>new Vector3().fromBufferAttribute(p,i)
function assembly(draw,far=false){
  const kit=new Kit(null)
  draw(kit)
  const pieces=[]
  for(const {kind,mat,fx} of kit.buckets.values()){
    const geo=shapes[far?distantCanopies.get(kind)??kind:kind]
    for(let i=0;i<mat.length;i+=16){
      const frame=new Matrix4().fromArray(mat,i)
      const [x,y,z]=frame.elements.slice(12,15)
      const [style,role,trade,number]=fx.slice(i/4,i/4+4)
      pieces.push({kind,geo,frame,x,y,z,style,role,trade,number})
    }
  }
  return pieces
}
function bounds({frame,geo}){
  const p=geo.attributes.position
  const result=new Box3()
  const v=new Vector3()
  for(let i=0;i<p.count;i++)result.expandByPoint(v.fromBufferAttribute(p,i).applyMatrix4(frame))
  return result
}
function model({geo,frame}){
  const mesh=new Mesh(geo,new MeshBasicMaterial({side:DoubleSide}))
  mesh.matrixAutoUpdate=false
  mesh.matrixWorld.copy(frame)
  return mesh
}
function close(a,b,delta=2e-6){
  assert(Math.abs(a-b)<delta,'expected '+b+', got '+a)
}

// Look through the actual high and low CAD pieces in the game. In each
// cross section the cone has to clear the straight bore and rest on the
// break at the upper lip. Check both sides of the 28 mm fixing holes too.
let triangles=0,probes=0
for(const far of [false,true]){
  const parts=assembly(k=>order(k,0,-.022,0,8,0),far)
  const plate=parts.find(p=>p.kind===rack)
  const mesh=model(plate)
  const face=plate.geo
  const edges=new Map()
  const points=face.attributes.position
  const normals=face.attributes.normal
  for(let j=0;j<face.index.count;j+=3){
    const t=[0,1,2].map(k=>face.index.getX(j+k))
    const [a,b,c]=t.map(k=>point(points,k).applyMatrix4(plate.frame))
    const n=t.reduce((v,k)=>v.add(point(normals,k)),new Vector3())
    assert(b.clone().sub(a).cross(c.clone().sub(a)).dot(n)>0)
    for(const [s,e] of [[a,b],[b,c],[c,a]]){
      const id=[s,e].map(v=>v.toArray().join()).sort().join('/')
      edges.set(id,(edges.get(id)??0)+1)
    }
    triangles++
  }
  assert([...edges.values()].every(n=>n===2))
  const pass=(x,z)=>new Raycaster(new Vector3(x,1,z),new Vector3(0,-1,0)).intersectObject(mesh)
  const shell=parts.filter(p=>p.kind===cone)
  assert.equal(shell.length,3)
  assert.equal(parts.filter(p=>p.kind===scoop).length,3)
  for(const part of shell){
    close(Math.abs(part.x),Math.abs(part.x)>.01?.222:0)
    close(part.z,0)
    const waffle=model(part)
    assert.equal(pass(part.x,0).length,0)
    assert.equal(pass(part.x+.0515,0).length,0)
    assert(pass(part.x+.056,0).length>=2)
    const first=(target,y,direction)=>{
      const v=new Raycaster(new Vector3(part.x,y,0),direction,0,.084).intersectObject(target)
      assert(v.length)
      return v[0].distance
    }
    for(let m=0;m<24;m++){
      const t=(m+.136)*Math.PI/12
      const axis=new Vector3(Math.cos(t),0,Math.sin(t))
      let nearest=1
      for(const h of [.14326,.147,.155,.15887,.15952,.15972,.15989,.1604,.16082]){
        const clearance=first(mesh,h,axis)-first(waffle,h,axis)
        assert(clearance>-.000002,'wafer clips metal by '+(-clearance))
        if(h<.156)assert(clearance>.001)
        nearest=Math.min(nearest,clearance)
        probes++
      }
      assert(nearest<.000051,'unsupported cone '+nearest)
    }
  }
  for(const a of [-1,1])for(const b of [-1,1]){
    const x=.315*a,z=.069*b
    assert.equal(pass(x,z).length,0)
    close(pass(x+.0088,z)[0].point.y,.157)
    close(pass(x+.0136,z)[0].point.y,.161)
    const bolts=parts.filter(p=>Math.abs(p.x-x)<1e-5&&Math.abs(p.z-z)<1e-5&&p.kind==='c')
    const head=bolts.find(p=>Math.abs(p.y-.159)<.00001)
    const shank=bolts.find(p=>Math.abs(p.y-.15)<.00001)
    const h=bounds(head),s=bounds(shank)
    assert(h.max.x-x<.011 && s.max.x-x<.007)
    close(h.min.y,.157)
    close(h.max.y,.161)
    assert(s.max.y>h.min.y&&s.min.y<.143)
  }
}
console.log('PASS drilled ice cream stands, radial clearances, flush bolts and wafer seats',{triangles,probes})

// Independently check the clear route and actual geometry, including the
// underside in the cutaway with the wall lowered. Origin is the shop floor.
const styles=new Set(),materials=new Set(),heights=new Set()
let orders=0,samples=0,legs=0,aisle=1
for(const far of [false,true]){
  const used=new Set()
  for(let style=1;style<shops.length;style++){
    for(let n=0;n<=5;n++){
      const parts=assembly(k=>order(k,0,0,0,style,n),far)
      const trays=parts.filter(p=>p.style===99&&p.role===19)
      assert.equal(trays.length,[2,3,7].includes(style)?0:1)
      const top=trays.length?.022:0
      const rests=new Set()
      const trade=new Set()
      for(const part of parts){
        const {kind,role,style:fx}=part
        const box=bounds(part)
        samples+=part.geo.attributes.position.count
        assert(box.min.x>=-.399&&box.max.x<=.399,'tray width '+style)
        assert(box.min.z>=-.2&&box.max.z<=.2,'tray depth '+style)
        assert(box.min.y>-.00001&&box.max.y<.575,'height '+style+' '+kind+' '+box.min.y)
        if(fx===99){
          materials.add(role)
          if(role<19)trade.add(role)
        }
        if(box.min.y<top+.00001&&box.min.y>top-.00001)rests.add(part)
      }
      assert(rests.size>0,'unsupported goods '+style)
      // Every variety touches its support at an actual vertex.
      if(style===1)for(const x of [-.246,0,.246])
        assert([...rests].some(p=>Math.abs(p.x-x)<.001),'baked goods')
      if(style===4)for(const x of [-.246,0,.246])for(const z of [-.077,.077])
        assert([...rests].some(p=>Math.hypot(p.x-x,p.z-z)<.055),'produce')
      if(style===5)assert.equal(rests.size,2)
      if(style===6)assert.equal(rests.size,3)
      if(style===8)assert.equal(rests.size,4)
      if(n===0&&!far)styles.add([...trade].sort().join())
      orders++
    }
    for(const a of [-1,1]){
      const parts=assembly(k=>tradeTable(k,a*1.77,1.35,style),far)
      const table=parts.find(p=>p.style===99&&p.role===20)
      close(bounds(table).max.y,.6755)
      close(table.trade,style)
      assert.equal(table.number,a>0?1:0)
      const pad=parts.find(p=>p.style===97&&p.role===1)
      close(bounds(pad).max.y,.452)
      const touches=parts.filter(p=>Math.abs(bounds(p).min.y-.2185)<.00001)
      assert.equal(touches.length,6)
      legs+=touches.length
    }
    for(const short of [true,false]){
      const parts=assembly(k=>tradeCounter(k,style,short),far)
      const cabinet=parts.filter(p=>p.style===99&&p.role===21)
      assert.equal(cabinet.length,short?2:4)
      const top=parts.find(p=>p.style===99&&p.role===22)
      close(bounds(top).max.y-.107,.83)
      for(const shelf of cabinet){
        close(shelf.trade,style)
        heights.add(bounds(shelf).max.y.toFixed(4))
      }
      let rear=-3,front=2
      for(const part of parts){
        const b=bounds(part)
        assert(b.min.y-.107>.21849,'base '+part.kind)
        if(part.z<-1.35)rear=Math.max(rear,b.max.z)
        else{
          assert(b.max.z<-.5684&&b.max.x<=1.0391,'service edge '+style)
          front=Math.min(front,b.min.z)
        }
      }
      // Employee centres move between -1.36 and -1.34 at the till.
      assert(rear< -1.617&&front> -1.012,'staff lane '+style+' '+rear+' '+front)
      aisle=Math.min(aisle,front-rear)
    }
    const lot={...makeLot('shop',0,0,3019),design:style}
    const draw=(section)=>assembly(k=>roomFront(k,lot,6.23,2.59,shops[style].color,section),far)
    const whole=draw(), cut=draw({rear:true,left:true,right:false})
    const wire=p=>p.style===99&&p.role===15&&p.kind==='c'&&p.y>2.25
    assert.equal(whole.filter(wire).length,4)
    assert.equal(cut.filter(wire).length,0)
    assert.equal(whole.filter(p=>p.style===10&&p.role===1).length,2)
    assert.equal(cut.filter(p=>p.style===10).length,0)
    const visible=parts=>parts.filter(p=>p.style===99&&p.kind!==awning&&!wire(p))
      .map(p=>[p.kind,p.x,p.y,p.z,p.role,p.trade,p.number].join('/')).sort()
    assert.deepEqual(visible(whole),visible(cut))
    assert.equal(whole.filter(p=>p.kind===awning&&p.style===99&&p.role===16&&p.trade===1).length,10)
    for(const part of whole){
      if(marketParts.has(part.kind))used.add(part.kind)
      if(part.style===99)materials.add(part.role)
    }
  }
  assert.deepEqual(used,marketParts)
}
assert.equal(styles.size,8)
assert.deepEqual(heights,new Set(['0.6745','1.0500','1.7100']))
assert.deepEqual(materials,new Set(Array.from({length:23},(_,i)=>i)))
assert(marketParts.has(rounded))
console.log('PASS eight shop trades, feet, lamps, cutaways and staff passage',{orders,legs,aisle,samples})

// Inspect the pouring end along the last segment and the return wall.
// A filled cap would be hit on the centre line. Both ceramic walls
// should instead be hit transversely with a clear opening between.
let edges=0
for(const far of [true,false]){
  const set=assembly(k=>order(k,.128,-.022,0,6,1),far)
  const pipe=set.find(t=>t.style===99&&t.role===6&&bounds(t).max.x>.217&&t.x<.01)
  const m=model(pipe)
  const origin=new Vector3(.224,.182,0),axis=new Vector3(.028,.015,0).normalize()
  const cap=new Raycaster(origin.clone().addScaledVector(axis,.012),axis.clone().negate(),0,.03)
  assert.equal(cap.intersectObject(m).length,0)
  const a=origin.clone().addScaledVector(axis,-.012)
  for(const b of [-1,1]){
    const pierce=new Raycaster(a,new Vector3(0,0,b),0,.054).intersectObject(m)
    assert(pierce.length>=2)
    const inside=pierce[0].distance,width=pierce.at(-1).distance-inside
    assert(inside>.011&&inside<.021&&width>.004&&width<.008)
    edges++
  }
  const flowers=assembly(k=>order(k,0,0,0,2,0),far)
  const vase=flowers.find(p=>p.style===99&&p.role===6)
  const rim=model(vase)
  const down=x=>new Raycaster(new Vector3(x,.25,0),new Vector3(0,-1,0)).intersectObject(rim)[0].point.y
  close(down(0),.026)
  assert(down(.071)>.18)
  const book=assembly(k=>order(k,0,0,0,3,0),far)
  const bookmark=book.find(p=>p.style===99&&p.role===16)
  const cover=bounds(book.find(p=>p.kind===rounded&&p.y===.007))
  const ribbon=bounds(bookmark)
  assert(ribbon.max.z<cover.max.z&&ribbon.max.z>.18&&ribbon.min.y>cover.max.y)
}
console.log('PASS hollow teapot, vase floor, rolled rim and folded bookmark',edges)

// The main camera may exclude goods behind a solid side, roof or back.
// The aperture test must not touch the sun, local light or mirror layers.
const interior=new Kit(null,false,true)
const camera=new PerspectiveCamera(64,16/9,.08,1600)
let checks=0
for(let style=1;style<=8;style++){
  const lot={...makeLot('shop',0,0,3019),design:style}
  for(const yaw of [0,.467,Math.PI/2,Math.PI]){
    interior.reset()
    interior.at(133,0,-106,yaw)
    const frame=interior.base.clone()
    const world=p=>new Vector3(...p).applyMatrix4(frame)
    roomFront(interior,lot,6.23,2.59,shops[style].color)
    interior.flush()
    interior.detail(world([0,1,0]),150)
    const bins=[...interior.buckets.values()].filter(b=>b.mat.length&&marketParts.has(b.kind))
    assert(bins.length>0)
    for (const b of bins) assert.equal(b.shops.size,1)
    const boxes=new Map(bins.map(b=>[b,referenceBounds(b)]))
    for(const [at,look,hidden] of [
      [[0,1.19,5.61],[0,1,0],false],
      [[4.77,1.38,4.6],[1.77,.876,1.35],false],
      [[-11.26,1.28,6.875],[-1.77,.81,1.35],false],
      [[0,1.16,.572],[1.77,.86,1.35],false],
      [[1.77,1.176,1.971],[1.95,1.22,-1.75],false],
      [[0,1.19,-7],[0,1,0],true],
      [[6.2,1.39,.2],[0,1,0],true],
      [[-6.2,2.1,-.5],[0,1,0],true],
      [[0,8.1,.13],[0,.13,.37],true],
    ]){
      camera.position.copy(world(at))
      camera.lookAt(world(look))
      camera.updateMatrixWorld(true)
      const frustum=new Frustum().setFromProjectionMatrix(
        new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
      for(const layer of [3,1,2,4])interior.clip(camera,layer)
      let hits=0
      for(const b of bins){
        const hit=frustum.intersectsObject(b.mesh)&&frustum.intersectsBox(boxes.get(b))
        if(hit)hits++
        for(const layer of [1,2,3,4]){
          assert.equal(b.mesh.layers.isEnabled(layer),hit&&(!hidden||layer!==1))
          checks++
        }
      }
      assert(hits>0)
    }
  }
}
// A mixed bucket can be seen from any of the contributing shops.
// Reset must remove all old clipping state before the next city.
interior.reset()
for(const angle of [0,Math.PI]){
  interior.at(9,0,10,angle)
  interior.enterShop(6.23,2.18,2.59)
  interior.add(rack,0,1,.351,.72,.018,.24,0xabcdef)
  interior.leaveShop()
}
interior.flush()
const shared=[...interior.buckets.values()].find(b=>b.kind===rack&&b.mat.length)
assert.equal(shared.shops.size,2)
for(const dir of [1,-1]){
  camera.position.set(9,1,10+dir*5)
  camera.lookAt(9,1,10)
  camera.updateMatrixWorld(true)
  interior.clip(camera,1)
  assert(shared.mesh.layers.isEnabled(1))
}
interior.reset()
interior.at(9,0,10).add(rack,0,1,0,.72,.018,.24,0xabcdef)
interior.flush()
assert.equal(shared.shops,null)
console.log('PASS rotated shops, aperture, side walls, inside views, mixed buckets, shadows and reuse',checks)
