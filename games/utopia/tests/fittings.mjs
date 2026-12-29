import assert from 'node:assert/strict'
import * as T from 'three'
import { Kit, shapes, labels } from '../src/kit.ts'
import { fleet } from '../src/fleet.ts'
import { sample } from '../src/city.ts'
import { Simulation } from '../src/simulation.ts'
import { CourierGround } from '../src/courierGround.ts'
import { landscape } from '../src/landscape.ts'
import { building } from '../src/architecture.ts'
import { outsole } from '../src/footwear.ts'
import { portraitSurface } from '../src/portraitSurface.ts'
import { courier, courierPose, handover } from '../src/courier.ts'
import { tyrePlane } from '../src/tyrePlane.ts'
import { busBody } from '../src/bus.ts'
import { transitPane } from '../src/transitGlass.ts'

// Static and moving windows share the same lighting in one renderer.
// A cutaway with another parent must retain its own material and lifetime.
{
  const pane=parent=>{
    const panes=new Kit(parent,true)
    panes.add(transitPane,0,0,0,1,1,1,0x347590)
    panes.flush()
    const material=panes.root.children[0].material
    panes.reset()
    return material
  }
  assert.equal(pane(null),null)
  const uniforms={sun:{value:new T.Vector3(0,1,0)},day:{value:.65},
    topSky:{value:new T.Color(0xaadfff)},haze:{value:new T.Color(0xffeded)}}
  const parent=new T.ShaderMaterial({uniforms}),second=parent.clone()
  const a=pane(parent),b=pane(parent),cut=pane(second)
  assert.equal(a,b)
  assert.notEqual(a,cut)
  for(const key of Object.keys(uniforms)){
    assert.equal(a.uniforms[key],parent.uniforms[key])
    assert.equal(cut.uniforms[key],second.uniforms[key])
  }
  assert(a.transparent&&!a.depthWrite&&a.forceSinglePass&&a.side===T.DoubleSide)
  let freed=0
  a.addEventListener('dispose',()=>freed++)
  cut.addEventListener('dispose',()=>freed++)
  parent.dispose()
  parent.dispose()
  assert.equal(freed,1)
  second.dispose()
  assert.equal(freed,2)
}

const v=(...p)=>new T.Vector3(...p)
const k=new Kit(null,true)
const mat=new T.MeshBasicMaterial()
function read(frame=new T.Matrix4()){
  const parts=[]
  for(const b of k.buckets.values())for(let i=0;i<b.mat.length;i+=16){
    const g=shapes[b.kind],mesh=new T.Mesh(g,mat)
    const m=mesh.matrixWorld.fromArray(b.mat,i).premultiply(frame)
    assert(m.determinant()>0)
    if(!g.boundingBox)g.computeBoundingBox()
    const box=g.boundingBox.clone().applyMatrix4(m)
    const fx=b.fx.slice(i/4,i/4+4)
    parts.push({mesh,m,box,fx,g,kind:b.kind,center:v().setFromMatrixPosition(m)})
  }
  return parts
}
const w=new Simulation(sample(),204,0)
let buses=0,seats=0,panes=0,boards=0
const ray=new T.Raycaster()
for(const c of w.cars){
  if(![2,11,13].includes(c.kind))continue
  const [,l,width]=fleet[c.kind],n=c.kind===11?2:1
  k.reset()
  k.at()
  busBody(k,c,true,true)
  const parts=read()
  const pads=parts.filter(p=>p.g.name==='bus seat')
  const glass=parts.filter(p=>p.kind===transitPane)
  assert.equal(glass.length,n*4)
  assert(pads.length>=n*10)
  const posts=parts.filter(p=>p.kind==='post')
  assert(posts.length>=6)
  for(const p of pads){
    assert(p.box.min.z>-width/2+.06 && p.box.max.z<width/2-.06)
    assert(p.box.max.x<l/2-.073 && p.box.min.x>-l/2+.073)
    assert(p.box.max.y<1.148 || (n===2 && p.box.min.y>1.35 && p.box.max.y<1.748))
    if(p.center.z>0 && p.center.y<1){
      const doors=c.kind===13?[[.393,.57]]:[[-.19*l,.489],[.416*l,.32]]
      for(const [x,span] of doors)assert(p.box.min.x>x+span*.5||p.box.max.x<x-span*.5,'seat in door pocket '+[c.kind,x,p.box.min.x,p.box.max.x])
    }
    const pad=parts.find(o=>o!==p&&o.kind==='b'&&Math.abs(p.center.z-o.center.z)<.001&&
      Math.abs(p.center.x-o.center.x)<.001&&o.box.intersectsBox(p.box))
    assert(pad,'seat overhang')
  }
  for(const pane of glass){
    const n=v(0,0,1).transformDirection(pane.m)
    assert(n.dot(pane.center)>.4)
    for(const a of [-.5,.5])for(const b of [-.5,.5]){
      const corner=v(a,b,0).applyMatrix4(pane.m)
      assert(Math.abs(corner.x)<l/2 && Math.abs(corner.z)<width/2)
    }
    assert(pane.g.attributes.position.array.every(x=>x===0),'glazing occludes AO')
  }
  const objects=parts.map(p=>p.mesh)
  for(const {mesh,m,fx} of parts.filter(o=>o.fx[0]===5)){
    assert(labels[fx[1]])
    for(const x of [-.4,0,.4]){
      const eye=v(x,0,2).applyMatrix4(m)
      ray.set(eye,v(0,0,-1).transformDirection(m))
      assert(ray.intersectObjects(objects,false)[0]?.object===mesh,'covered destination')
      boards++
    }
  }
  seats+=pads.length
  panes+=glass.length
  buses++
}
assert(buses>10)
console.log('PASS buses, deck contact, exposed signs and glass corners',{buses,seats,panes,boards})

const b=w.breakfast
b.mode=0
w.supply.setWeather(w,0)
w.step(2)
const groundKit=new Kit(null)
landscape(groundKit)
building(groundKit,b.shop)
const floorSurface=new CourierGround([groundKit])
let routeChecks=0,wheelContacts=0
let poses=0,closest=Infinity,rests=0,shoes=0,landed=0,raised=0
let closestFace=Infinity,closestVisor=Infinity,peakStep=0
// Project the actual vertices into the box frame, including during the
// pivot. World axis bounds would report a clash even on a clear diagonal.
function separation(part,frame) {
  const matrix=frame.clone().multiply(part.m),p=v()
  const pos=part.g.attributes.position
  let gap=Infinity
  for(let i=0;i<pos.count;++i){
    p.fromBufferAttribute(pos,i).applyMatrix4(matrix)
    const lower=Math.max(-.172-p.x,p.x-.196,-.121-p.y,p.y-.118,Math.abs(p.z)-.219)
    const lid=Math.max(Math.abs(p.x)-.185,.097-p.y,p.y-.154,Math.abs(p.z)-.219)
    gap=Math.min(gap,lower,lid)
  }
  return gap
}
for(const loading of [true,false]){
  assert.equal(b.phase,loading?'crate':'unload')
  const c=b.truck
  const start=b.elapsed
  assert.equal(tyrePlane(c).y,loading?.148:.078)
  const world=new T.Matrix4().makeRotationY(c.a).setPosition(c.x,tyrePlane(c).y,c.z)
  const path=courierPose(b).path
  floorSurface.prepare([...path.line,{x:c.x-2,z:c.z-2},{x:c.x+2,z:c.z+2}])
  for(const x of [-1,1])for(const z of [-1,1]){
    const p=v(x*fleet[10][1]*.317,0,z*.52).applyMatrix4(world)
    assert(Math.abs(floorSurface.height(p.x,p.z)-p.y)<.00001)
    wheelContacts++
  }
  const stops=loading?[[0,.1605],[57,.163],[97,.148]]:[[0,.078],[9,.244],[17,.225],[51,0],[98,.189]]
  for(const [i,h] of stops){
    b.elapsed=i*.01*(loading?8:7)
    const p=courierPose(b).p
    assert(Math.abs(floorSurface.height(p.x,p.z)-h)<.00001)
  }
  // Both journeys, including the empty-handed return leg and pivots.
  for(let i=0;i<=240;i++){
    b.elapsed=(loading?11:12)*i/240
    const {left,right}=handover(b,courierPose(b),floorSurface)
    k.reset()
    courier(k,b,floorSurface)
    const feet=k.buckets.get(outsole).mat
    assert.equal(feet.length,32)
    const soleY=shapes[outsole].attributes.position
    let low=Infinity
    for(let j=0;j<soleY.count;j++)low=Math.min(low,soleY.getY(j))
    const gaps=[feet[13]+low-left,feet[29]+low-right].sort((a,b)=>a-b)
    assert(gaps[0]>=0&&gaps[0]<.006&&gaps[1]<.08101)
    routeChecks++
  }
  const inverse=world.invert()
  for(let i=0;i<=300;i++){
    b.elapsed=loading?7+i*.01:i*.003
    const pose=courierPose(b)
    const {yaw,left,right}=handover(b,pose,floorSurface)
    assert(Number.isFinite(yaw))
    k.reset()
    courier(k,b,floorSurface)
    const parts=read(inverse)
    const tray=parts.find(p=>Math.abs(p.center.x+2.031)<1e-5 && p.kind==='round')
    const box=parts.find(p=>p.kind==='round'&&Math.abs(p.m.elements[5]-.241)<1e-5)
    assert(tray && box)
    const soles=parts.filter(a=>a.kind===outsole)
    assert.equal(soles.length,2)
    const [foot,lift]=soles.map((p,j)=>p.box.min.y+tyrePlane(c).y-(j?right:left)).sort((a,b)=>a-b)
    assert(foot>=0&&foot<.006,'support shoe off the walking plane '+foot)
    assert(lift>=0&&lift<=.08101)
    shoes+=2
    landed++
    if(lift>.006)raised++
    peakStep=Math.max(lift,peakStep)
    const face=parts.find(p=>p.fx[0]===portraitSurface.face)
    const nose=parts.find(p=>p.fx[0]===12&&Math.abs(p.m.elements[5]-.022)<1e-6)
    const visor=parts.find(p=>p.kind==='orb'&&Math.abs(p.m.elements[10])<=.323&&p.box.max.y-p.box.min.y<.07&&
      Math.abs(new T.Vector3().setFromMatrixColumn(p.m,0).length()-.279)<1e-5)
    assert(face&&nose&&visor)
    const frame=new T.Matrix4().extractRotation(box.m).setPosition(box.center).invert()
    closestFace=Math.min(closestFace,separation(face,frame),separation(nose,frame))
    closestVisor=Math.min(closestVisor,separation(visor,frame))
    assert(closestFace>.006&&closestVisor>.006,'case contact '+[loading,b.elapsed,closestFace,closestVisor])
    if((loading&&i>=100)||(!loading&&!i)){
      assert(Math.abs(box.box.min.y-tray.box.max.y)<1e-6)
      assert(Math.abs(box.center.x+2.09)<.00001 && Math.abs(box.center.z+.073)<.00001)
      assert(box.box.min.x>=tray.box.min.x && box.box.max.x<=tray.box.max.x)
      assert(box.box.min.z>=tray.box.min.z && box.box.max.z<=tray.box.max.z)
      rests++
    }
    if(box.box.min.z<tray.box.max.z && box.box.max.z>tray.box.min.z &&
          box.box.min.x<tray.box.max.x && box.box.max.x>tray.box.min.x){
      assert(box.box.min.y>tray.box.max.y-.00001,'box intersects receiver')
    }
    if(box.box.min.z<.618&&box.box.max.z>-.618){
      closest=Math.min(closest,-box.box.max.x-1.804)
      assert(box.box.max.x<-1.804,'box intersects doors at '+b.elapsed)
    }
    poses++
  }
  b.elapsed=start
  if(loading)for(let i=0;i<690*4&&b.phase!=='unload';i++)w.step(.25)
}
assert.equal(rests,202)
assert(landed===poses&&raised>poses*.8&&peakStep>.08)
console.log('PASS both work shoes, face and cap clearance at handover',{shoes,landed,raised,peakStep,closestFace,closestVisor,routeChecks,wheelContacts})
console.log('PASS cold-chain tray with a full load and the actual first delivery',{poses,rests,closest})
