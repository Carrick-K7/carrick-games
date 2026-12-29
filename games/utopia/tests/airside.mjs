import assert from 'node:assert/strict'
import * as T from 'three'
import { Kit, shapes, labels, distantCanopies } from '../src/kit.ts'
import { airport, traffic } from '../src/airport.ts'
import { gates, scheduled, flightAt } from '../src/flights.ts'
import { runways,airportShift } from '../src/places.ts'
import { handling, windscreen } from '../src/airside.ts'
import { lanes, deck, checkIn, cushions, seat } from '../src/concourse.ts'
import { transitPane } from '../src/transitGlass.ts'
import { gasket, pad, contactX, cabFace, coupling } from '../src/boardingBridge.ts'
import { pavement } from '../src/undercarriage.ts'
import { skin, fuselage } from '../src/aeroLoft.ts'
import { flightViews } from './flightViews.mjs'

const k=new Kit(null),m=new T.Matrix4(),p=new T.Vector3()
const near=(a,b,d=.0001)=>assert(Math.abs(a-b)<d,a+' '+b)
airport(k)
assert.equal(k.originX,0)
const fixed=gates.filter((z,i)=>!scheduled.includes(i)),signs=new Set(),stands=new Set(),strips=[]
let tower=0,carts=0
function each(k,fn){
  for(const {mat,kind,fx} of k.buckets.values())for(let i=0;i<mat.length;i+=16){
    m.fromArray(mat,i)
    const [x,y,z]=m.elements.slice(12,15)
    fn(kind,x-airportShift,y,z,fx[i/4],fx[i/4+1])
  }
}
each(k,(kind,x,y,z,style,id)=>{
  if(kind===fuselage){assert(fixed.includes(z));near(x,223);stands.add(z)}
  if(kind==='plane'&&style===5&&Math.abs(x-212.669)<.001){
    const index=Math.round((z-2.86-gates[0])/24)
    near(z,gates[index]+2.86)
    assert.equal(labels[id],'A'+(index+1))
    assert(m.elements[8]>.999)
    signs.add(index)
  }
  if(kind===gasket){assert(fixed.some(q=>Math.abs(z-cabFace-q)<.00001));near(x,contactX)}
  if(kind==='c' && style===50 && x>215 && x<221 && Math.abs(m.elements[9]+.342)<1e-5){
    near(y+.5*m.elements[9],pavement)
    carts++
  }
  if(kind===transitPane && y>17){
    tower++
    near(Math.hypot(x-191,z-54),2.799*Math.cos(Math.PI/16))
    assert(m.elements[9]<-.211)
  }
  if(kind==='b'&&style===7&&id===-1){
    strips.push(x)
    near(y+m.elements[5]/2,pavement,.00051)
  }
})
assert.equal(tower,16)
assert.equal(carts,96)
assert.deepEqual([...signs].sort(),[0,1,2,3,4,5])
assert.deepEqual([...stands].sort(),fixed.slice().sort())
assert.deepEqual(strips,runways)


// Ray-test the full belt through the cabinet from above. Solid desk
// blocks previously clipped the last four rollers at the back.
let rollers=0,pedestals=0,windows=0
for(const a of lanes){
  const bench=new Kit(null)
  checkIn(bench,a)
  const pieces=[]
  each(bench,(kind,x,y,z,style)=>{
    const mesh=new T.Mesh(shapes[kind])
    mesh.matrixWorld.copy(m)
    if(kind==='c'&&Math.abs(y-5.181)<.0001){
      near(z,a+.622)
      near(y-.5*m.elements[0],5.141)
      near(m.elements[14],z)
      rollers++
    }
    if(kind==='b'&&Math.abs(y-deck-.053)<.0001){
      near(y-m.elements[5]/2,deck)
      pedestals++
    }
    pieces.push(mesh)
  })
  for(let i=0;i<14;i++)for(const side of [-.198,0,.198]){
    const ray=new T.Raycaster(new T.Vector3(-3.408+.095*i,6,a+.622+side),new T.Vector3(0,-1,0))
    const hit=ray.intersectObjects(pieces,false)[0]
    assert.equal(hit.object.geometry,shapes.c)
    near(hit.point.y,5.221,.001)
  }
  for(const offset of [-.106,0,.09]){
    const ray=new T.Raycaster(new T.Vector3(-4,5.671+offset,a-.338),new T.Vector3(1,0,0))
    const hit=ray.intersectObjects(pieces,false)[0]
    assert(hit.point.x< -2.934)
    assert(hit.point.x> -2.96)
    windows++
  }
}
assert.equal(rollers,112)
assert.equal(pedestals,8)
console.log('PASS check-in lane roller channels, screens and floor supports',{rollers,pedestals,windows})

const link=new Kit(null,true)
let compress=Infinity,release=Infinity,samples=0,rim=0
for(const key of [gasket,distantCanopies.get(gasket)]){
  const vertices=shapes[key].attributes.position
  for(let j=0;j<vertices.count;j++){
    p.fromBufferAttribute(vertices,j)
    const z=pad(p.x,p.y)
    if(Math.abs(p.z+cabFace-z)>.00001)continue
    rim++
    const dx=5.71-p.x
    const [,cy,r]=skin(dx,0,1)
    near(z-Math.sqrt(r*r-(p.y-.126-cy)**2),.003)
    for(let i=0;i<=120;i++){
      const e=i/120
      const c=coupling(e)
      const x=223-(c.x+p.x),Z=c.z+p.z*(.643+.357*c.seal)
      const [,h,R]=skin(x,0,1)
      const d=Z-Math.sqrt(Math.max(0,R*R-(p.y-.126-h)**2))
      compress=Math.min(compress,d)
      if(i===0)release=Math.min(release,d)
      samples++
    }
  }
}
assert(compress>.0029)
assert(release>.821)
assert(rim>=144)
let sleeves=0,wheels=0
for(const start of [8,187]){
  for(let i=0;i<=200;i++){
    const phase=start+i*.02
    for(let id=0;id<=1;id++){
      const t=(phase+141+100*id)%200,f=flightAt(t,id)
      near(f.x,223+airportShift)
      const e=start===8?1-i/200:i/200,{x,z}=coupling(e)
      link.reset()
      traffic(link,t)
      const gate=gates[scheduled[id]]
      each(link,(kind,X,y,Z,style)=>{
        if(Math.abs(Z-gate)>4)return
        if(kind===gasket){near(X,x);near(Z,z+gate);sleeves++}
        if(kind==='c'&&style===50&&Math.abs(m.elements[9]+.286)<1e-5){
          near(y-.143,pavement)
          assert(Math.abs(Z-gate)>1)
          wheels++
        }
      })
    }
  }
}
assert.equal(sleeves,804);assert.equal(wheels,sleeves*2)
const shots=['airframes','gates','terminal'].flatMap(n=>flightViews(n,{morning:[572,0],rain:[1215,3]}))
assert.equal(shots.length,84)
assert.equal(new Set(shots.map(s=>s.id)).size,shots.length)
for(const s of shots){
  assert([...s.eye,...s.aim,s.fov,s.elapsed].every(Number.isFinite))
  assert(s.fov>=32&&s.fov<=65)
}
console.log('PASS six gates, sloped control-room glazing, tower, carts and bridges',
  {carts,sleeves,wheels,rim,samples,compress,release,views:shots.length})

// Check the support of both the pan and head pad against the actual
// curving back at three depths. Keep the previous seat centres and aisle.
let joined=0,closest=Infinity,aisle=Infinity,strap=1,handles=0,links=0,clear=1
const ds=new T.Vector3(),bar=new T.Vector3()
const seats=cushions.map(id=>k.buckets.get(id))
assert(seats.every(b=>b.mat.length===40*16))
for(const side of [-1,1])for(const x of [1.92,4.975])for(let j=0;j<10;j++){
  const bank=new Kit(null)
  const z=side*(3.56+.726*j)
  seat(bank,x,z,j)
  for(const reduced of [false,true]){
    const pack=cushions.map(id=>{
      const mesh=new T.Mesh(shapes[reduced?distantCanopies.get(id):id],new T.MeshBasicMaterial({side:T.DoubleSide}))
      mesh.matrixWorld.fromArray(bank.buckets.get(id).mat)
      return mesh
    })
    for(const piece of pack){
      const box=new T.Box3().setFromBufferAttribute(piece.geometry.attributes.position).applyMatrix4(piece.matrixWorld)
      closest=Math.min(closest,Math.abs(z)-box.getSize(ds).z*.5-(3.197+.726*j+.0345))
      aisle=Math.min(aisle,Math.abs(z)-box.getSize(ds).z*.5-1.155)
    }
    for(const offset of [-.154,0,.154]){
      const sideView=new T.Raycaster(bar.set(x+1,5.356,z+offset),ds.set(-1,0,0))
      const pillow=sideView.intersectObject(pack[2])[0]
      const back=sideView.intersectObject(pack[1])[0]
      assert(pillow&&back&&pillow.distance<back.distance)
      assert(sideView.intersectObject(pack[2]).at(-1).distance>=back.distance)
      const along=new T.Raycaster(new T.Vector3(x-.182,6,z+offset),new T.Vector3(0,-1,0))
      const pan=along.intersectObject(pack[0])[0]
      const foot=along.intersectObject(pack[1]).at(-1)
      assert(pan&&foot&&foot.distance>=pan.distance,[offset,reduced,pan?.distance,foot?.distance])
      joined+=2
    }
  }
}
assert(closest>.014&&aisle>2,[closest,aisle])
for(const [id,z] of gates.entries()){
  const tools=new Kit(null)
  handling(tools,z,id)
  const carts=Array.from({length:4},()=>new T.Box3())
  const couplers=[]
  let windows=0
  for(const {mat,kind}of tools.buckets.values())for(let i=0;i<mat.length;i+=16){
    m.fromArray(mat,i)
    const {x,y,z:w}=p.setFromMatrixPosition(m)
    if(Math.abs(w-z+6.83)>.92||x<214.9||x>220.15)continue
    const shape=shapes[kind]
    if(!shape.boundingBox)shape.computeBoundingBox()
    const bounds=shape.boundingBox.clone().applyMatrix4(m)
    if(kind==='b'&&Math.abs(y-.266)<.0001){couplers.push(bounds);continue}
    if(kind===windscreen)windows++
    const index=Math.max(0,Math.min(3,Math.round((x-215.66)/1.25)))
    carts[index].union(bounds)
    if(kind==='round'&&Math.abs(y-1.002)<.0001){
      strap=Math.min(strap,1.0305-bounds.max.y)
      handles++
    }
  }
  assert.equal(windows,1)
  assert.equal(couplers.length,3)
  for(const [i,c]of carts.entries()){
    near(c.min.y,pavement)
    assert(c.min.z>z-7.85&&c.max.z<z-5.81)
    if(i){
      clear=Math.min(clear,c.min.x-carts[i-1].max.x)
      const count=couplers.filter(link=>link.intersectsBox(c)&&link.intersectsBox(carts[i-1])).length
      assert.equal(count,1)
      links++
    }
  }
}
assert(links===18&&handles===54&&strap>.014&&clear>.067,[links,handles,strap,clear])
console.log('PASS both seat meshes, boarding aisle, suitcases under cart roofs and couplers',{joined,closest,aisle,strap,handles,links,clear})
