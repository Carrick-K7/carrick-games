import assert from 'node:assert/strict'
import * as T from 'three'
import { readFileSync } from 'node:fs'
import { Kit, shapes } from '../src/kit.ts'
import { rand } from '../src/math.ts'
import { fleet } from '../src/fleet.ts'
import { commercial, models } from '../src/coachwork.ts'
import { car } from '../src/motion.ts'
import { coupeArt } from '../src/coupeArt.ts'
import { offset } from '../src/curves.ts'
import { garages, parkingLots } from '../src/parking.ts'
import { tyre, steering } from '../src/runningGear.ts'
import { alloys, roadWheel } from '../src/alloy.ts'
import { avenues } from '../src/avenues.ts'
import { sample } from '../src/city.ts'
import { Simulation } from '../src/simulation.ts'

const near=(a,b,d=.000005)=>assert(Math.abs(a-b)<d,a+' vs '+b)
const material=new T.MeshBasicMaterial({side:T.DoubleSide})
const vector=new T.Vector3(),tau=Math.PI*2
const V=(...x)=>new T.Vector3(...x)
let bores=0,clearance=Infinity,contacts=0,mounts=0,arcs=0
for(let style=0;style<2;style++)for(let fine=0;fine<2;fine++){
  const name=(style?'windmill':'forged')+(fine?'':'Far')
  const data=JSON.parse(readFileSync(new URL('../src/'+name+'.json',import.meta.url)))
  const mesh=shapes[alloys[style][fine]]
  assert.equal(mesh.name,'wheel-face')
  const {position,normal}=mesh.attributes
  assert.equal(position.count,normal.count)
  assert(position.count>data.position.length/3)
  assert.deepEqual([...mesh.index.array.slice(0,data.index.length)],data.index)
  let stem=0
  for(let i=0;i<position.count;i++){
    const {x,y,z}=vector.fromBufferAttribute(position,i)
    near(vector.fromBufferAttribute(normal,i).length(),1,.0001)
    if(i*3<data.position.length) {
      near(x,data.position[3*i])
      near(y,data.position[3*i+1])
      near(z,data.position[3*i+2])
    } else {
      const r=Math.hypot(x,y)*428
      if(r>190){
        const d=Math.hypot(x*428-203*Math.cos(.738),y*428-203*Math.sin(.738))
        assert(r>197 && r<209 && d<5.211 && z*36>=34.99 && z*36<44.31)
        stem++
      }else if(r>38){
        const j=Math.round(Math.atan2(y,x)*5/tau)
        const d=Math.hypot(x*428-54*Math.cos(j*tau/5),y*428-54*Math.sin(j*tau/5))
        if(z*36<22.99) assert(d<8.25)
        assert(d<14)
      }else assert(r<34)
    }
  }
  // Check the actual countersinks rather than a fitted collision cylinder.
  const g=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(data.position,3))
    .setIndex(data.index)
  const test=new T.Mesh(g,material)
  test.scale.set(428,428,36)
  test.updateMatrixWorld()
  const ray=new T.Raycaster()
  function down(x,y){
    ray.set(V(x,y,70),V(0,0,-1))
    return ray.intersectObject(test,false)[0]?.point.z
  }
  assert.equal(stem,132)
  near(down(203*Math.cos(.738),203*Math.sin(.738)),36,.0001)
  for(let j=0;j<5;j++){
    const x=54*Math.cos(j*tau/5),y=54*Math.sin(j*tau/5)
    assert.equal(down(x,y),undefined)
    for(let i=0;i<16;i++){
      const dx=Math.cos(i*tau/16),dy=Math.sin(i*tau/16)
      assert.equal(down(x+7.41*dx,y+7.41*dy),undefined)
      near(down(x+11.76*dx,y+11.76*dy),23,.0001)
      near(down(x+15*dx,y+15*dy),36,.0001)
      for(const [z,fastener] of [[14,7.41],[28,11.76]]){
        ray.set(V(x,y,z),V(dx,dy,0))
        const hit=ray.intersectObject(test,false)[0]
        assert(hit)
        clearance=Math.min(clearance,hit.distance-fastener)
      }
      bores+=5
    }
  }
}
assert(clearance>.49)
console.log('PASS CAD web, seats, shanks, 5×108 bolt pattern and swept fastener clearance',{bores,clearance})

const world=new Simulation(sample()),k=new Kit(null,true)
const entries=kit=>{
  const out=[]
  for(const section of kit.buckets.values())for(let j=0;j<section.mat.length;j+=16)
    out.push({kind:section.kind,m:new T.Matrix4().fromArray(section.mat,j),
      fx:section.fx[j/4],param:section.fx[j/4+1],tread:section.fx[j/4+2]})
  return out
}
const render=(kind,props,fine)=>{
  k.reset()
  if(kind===-1)coupeArt(k,props,true,fine)
  else car(k,props,true,false,true,fine)
  return entries(k)
}
const tyres=parts=>parts.filter(p=>p.kind===tyre)
const rims=parts=>parts.filter(p=>p.fx===49&&p.param>0)
const down=new T.Raycaster()
const flat=new Kit(null)
avenues(flat,rand(118))
const paving=new Kit(null)
parkingLots(paving)
const ground=kit=>entries(kit).filter(p=>p.fx===7).map(p=>{
  const m=new T.Mesh(shapes[p.kind],material)
  m.matrixWorld.copy(p.m)
  return m
})
const roads=ground(flat),floors=ground(paving)
assert(roads.length&&floors.length)
const sides=[-1,1]
function minY(m){
  const a=shapes[tyre].attributes.position
  let y=Infinity
  for(let i=0;i<a.count;i++)y=Math.min(y,vector.fromBufferAttribute(a,i).applyMatrix4(m).y)
  return y
}
for(let kind=-1;kind<14;kind++){
  const source=kind<0?world.coupe:world.cars.find(c=>c.kind===kind&&!c.response)
  const test={...source,x:-77.66,z:-77.44,y:.108,slope:0,a:0,steer:0,parking:undefined}
  const a=render(kind,test,true),b=render(kind,test,false)
  assert.equal(tyres(a).length,4)
  for(const part of [...a,...b].filter(p=>p.fx===50))assert.equal(part.tread<0,part.kind===tyre)
  assert.equal(rims(a).length,4)
  assert.equal(rims(b).length,4)
  for(let i=0;i<4;i++){
    const tyrePart=tyres(a)[i]
    const c=V().setFromMatrixPosition(tyrePart.m)
    down.set(c,V(0,-1,0))
    const hit=down.intersectObjects(roads,false)[0]
    assert(hit)
    near(hit.point.y,minY(tyrePart.m))
    near(hit.point.y,.078)
    const rim=rims(a)[i]
    const base=V().setFromMatrixPosition(rim.m)
    assert(V(0,0,1).transformDirection(rim.m).dot(base.sub(c).normalize())>.99999)
    assert.deepEqual(rim.m,rims(b)[i].m)
    assert.notEqual(rim.kind,rims(b)[i].kind)
    contacts++
  }
  if(kind<0)continue
  const model=models[kind]
  const g=shapes[model?.body??commercial[kind]]
  assert(a.some(p=>p.kind===(model?.body??commercial[kind])&&p.fx===48))
  const r=model?.r??([2,11,13].includes(kind)?.24:.208)
  const axle=fleet[kind][1]*(kind===9?.344:.317)
  for(let i=0;i<g.attributes.position.count;i++){
    vector.fromBufferAttribute(g.attributes.position,i)
    assert(Math.hypot(Math.abs(vector.x)-axle,vector.y-r)>r+.016)
    arcs++
  }
}

const axis=V(),main=V()
let smallest=Infinity
for(const r of [.169,.193,.208,.24])for(const side of sides){
  for(const steering of [-.44,-.23,0,.19,.44])for(const slope of [-.31,0,.286]){
    for(const fine of [false,true])for(const sports of [false,true]){
      k.reset()
      k.at(-3.4,1.03,28.97,.617).grade(slope)
      const w=r===.169?.128:.164
      roadWheel(k,.733,.486*side,r,w,side,steering,.382,sports,fine,0x168277)
      const p=entries(k),[rim]=rims(p)
      const brake=p.find(a=>a.fx===51),caliper=p.find(a=>a.fx===49&&!a.param)
      const direction=axis.set(0,0,1).transformDirection(rim.m)
      const normal=V(0,1,0).transformDirection(brake.m)
      near(direction.dot(normal),side)
      const matrix=rim.m.clone().invert().multiply(caliper.m)
      const pos=shapes[caliper.kind].attributes.position
      for(let i=0;i<pos.count;i++){
        main.fromBufferAttribute(pos,i).applyMatrix4(matrix)
        smallest=Math.min(smallest,-main.z*V().setFromMatrixColumn(rim.m,2).length())
      }
      mounts++
    }
  }
}
assert(smallest>.0034)
console.log('PASS fourteen models and coupe on the actual road, wheel seats, grades, turn, radial arch limits',
  {contacts,arcs,mounts,smallest})

// Raycast every curb cut in both directions. Check the two decks and
// poses that straddle either end of the sloped entrance.
let ramps=0,peak=0
for(const g of garages)for(const end of sides)for(const way of sides){
  const x=end*(g.finish-g.mid-1.37)
  for(let i=0;i<=18;i++){
    const center=offset(g.p,g.p.a,x,2.148+i*.229)
    const test={...world.coupe,...center,y:.213,a:g.p.a+way*Math.PI/2,slope:0,steer:0}
    for(const wheel of tyres(render(-1,test,true))){
      const c=V().setFromMatrixPosition(wheel.m)
      down.set(c,V(0,-1,0))
      const h=down.intersectObjects(floors,false)[0]??down.intersectObjects(roads,false)[0]
      assert(h)
      peak=Math.max(peak,Math.abs(h.point.y-minY(wheel.m)))
      ramps++
    }
  }
}
assert(peak<.0025,peak)
console.log('PASS ramp end transitions and four tyre contacts, in both directions',{ramps,peak})

// Reproduce a continuous drive for every street body. Keep the same car
// instance through each bend and stop, exercising the axle history. The
// garage approach is an independent alignment fixture for long vehicles.
{
  let lampChecks=0,checked=0,peak=0,tilted=0,stops=0
  const states = new Map()
  for (let kind=0;kind<14;kind++){
    const source=world.cars.find(c=>c.kind===kind&&!c.response&&!c.ev&&(kind!==10||c.delivery))
    assert(source)
    const c={...source,parking:undefined,response:undefined,slope:0}
    const [name]=fleet[kind]
    const x=-76.47,z=-77.44
    const R=8
    let last,dwell=0,turned=0
    function measure(frame,where,rate,mode){
      Object.assign(c,where,{speed:rate})
      const parked=mode==='stop'&&frame>=69
      c.parking=parked?{phase:'park'}:undefined
      const parts=render(kind,c,true)
      // Locate the two tail lenses by their physical mould dimensions.
      const size=new T.Vector3()
      const tail=parts.filter(p=>{
        if(p.kind!=='round')return false
        size.setFromMatrixScale(p.m)
        return Math.abs(size.x-.052)<.00001 && Math.abs(size.z-.22*fleet[kind][2])<.00001
      })
      assert.equal(tail.length,2)
      for(const lens of tail)assert.equal(lens.fx,parked?0:rate<.2?10:9)
      const lensH=kind===5?.066:.096
      const front=parts.filter(p=>{
        if(p.kind!=='disc')return false
        size.setFromMatrixScale(p.m)
        return Math.abs(size.y-.004)<.00001 &&
          [lensH*.337,lensH*.219].some(d=>Math.abs(size.x-d)<.00001)
      })
      assert.equal(front.length,8)
      for(const lens of front)assert.equal(lens.fx,parked?0:9)
      lampChecks+=front.length+tail.length
      const rubbers=tyres(parts),rimsNow=rims(parts)
      assert.equal(rubbers.length,4);assert.equal(rimsNow.length,4)
      const contact=mode==='grade'||mode==='stop'
      const turn=steering(c)
      if(mode==='bend'&&rate>0){
        assert(turn>.11&&turn<.44,[name,turn,frame])
        turned++
      }
      for(let j=0;j<4;j++){
        const {m,param}=rubbers[j],hub=rimsNow[j].m
        const center=V().setFromMatrixPosition(m)
        down.set(center,V(0,-1,0))
        const hit=(contact&&down.intersectObjects(floors,false)[0])||down.intersectObjects(roads,false)[0]
        assert(hit,[name,frame,mode,center.toArray()])
        const diff=Math.abs(hit.point.y-minY(m))
        peak=Math.max(peak,diff)
        if(diff>.0025)throw Error(JSON.stringify([kind,name,frame,mode,center.toArray(),hit.point.y,minY(m),diff]))
        const axle=V(0,1,0).transformDirection(m)
        const cap=V(0,0,1).transformDirection(hub)
        const side=j%2?1:-1
        near(axle.dot(cap)*side,1)
        if(!contact){
          const angle=c.a+(j>=2?turn:0)
          near(axle.dot(V(Math.sin(angle),0,Math.cos(angle))),1)
          near(V(1,0,0).transformDirection(hub).y,Math.sin(side*param))
        }
        if(frame>0&&frame<36){
          const ds=frame<18?.067:2*R*Math.sin(.067/(2*R))
          const r=V().setFromMatrixScale(m).x*.5
          const delta=param-last[j].param
          near(Math.atan2(Math.sin(delta),Math.cos(delta)),-ds/r,.00001)
        }
        if(rate===0&&last){
          near(last[j].param,param)
          assert.deepEqual(last[j].m,m)
          stops++
        }
        if(mode==='grade'&&Math.abs(rubbers[0].m.elements[13]-rubbers[2].m.elements[13])>.005)tilted++
        checked++
        states.set(mode,(states.get(mode)||0)+1)
      }
      last=rubbers
      if(rate===0)dwell++
    }
    for(let i=0;i<18;i++)measure(i,{x:x+(i-17)*.067,y:.108,z,a:0},2.01,'straight')
    for(let i=0;i<18;i++){
      const theta=(i+1)*.067/R
      measure(i+18,{x:x+R*Math.sin(theta),y:.108,z:z+R*(Math.cos(theta)-1),a:theta},2.01,'bend')
    }
    const g=garages[2],u=-(g.finish-g.mid-1.37),a=g.p.a-Math.PI/2
    for(let i=0;i<36;i++){
      const l=Math.min(1,i/29)
      const p=offset(g.p,g.p.a,u,2.215+4.541*l*(2-l))
      measure(i+36,{...p,y:.213,a},i<30?Math.max(.01,2*4.541*30/29*(1-l)):0,i<30?'grade':'stop')
    }
    assert.equal(dwell,6);assert.equal(turned,18)
  }
  assert.equal(lampChecks,14*72*10)
  assert.equal(checked,14*72*4)
  assert(tilted>=14*10*4)
  console.log('PASS 14 models, straight, curve, grade, parked',Object.fromEntries(states),{checked,peak,tilted,stops,lampChecks})
}


// The sports car used to have a continuous painted sill behind the two
// wheels. Test entire projected triangles, not just arch vertices: a pair
// of distant vertices can span right across the wheel opening.
let samples=0,radius=0,inner=Infinity
for(let i=-67;i<=67;i++){
  const p={...world.coupe,x:-77.66,z:-77.44,y:.108,slope:0,a:0,steer:i/100}
  const list=tyres(render(-1,p,true))
  for(const wheel of list) {
    const c=V().setFromMatrixPosition(wheel.m)
    const positions=shapes[wheel.kind].attributes.position
    for(let j=0;j<positions.count;j++){
      const v=vector.fromBufferAttribute(positions,j).applyMatrix4(wheel.m)
      inner=Math.min(inner,Math.abs(v.z-p.z))
      radius=Math.max(radius,Math.hypot(v.x-c.x,v.y-c.y))
      samples++
    }
  }
}
const model=render(-1,{...world.coupe,x:-77.66,z:-77.44,y:.108,slope:0,a:0,steer:0},true)
const finish=model.filter(p=>shapes[p.kind].name==='coupe-sill')
const liners=model.filter(p=>shapes[p.kind].name==='coupe-liner')
assert.equal(finish.length,1)
assert.equal(liners.length,4)
const tri=new T.Triangle()
function empty(part){
  let clearance=Infinity
  const mesh=shapes[part.kind],ids=mesh.index?.array
  const pos=mesh.attributes.position
  const center=V(),nearby=V()
  const point=(v,j)=>v.fromBufferAttribute(pos,ids?ids[j]:j).applyMatrix4(part.m)
  for(let i=0;i<(ids?.length??pos.count);i+=3){
    point(tri.a,i);point(tri.b,i+1);point(tri.c,i+2)
    assert(tri.getArea()>1e-12,mesh.name+' collapsed face '+i)
    tri.a.z=tri.b.z=tri.c.z=0
    for(const wheel of tyres(model)){
      center.setFromMatrixPosition(wheel.m)
      center.z=0
      for(const edge of [[tri.a,tri.b],[tri.b,tri.c],[tri.c,tri.a]]){
        if(edge[0].equals(edge[1]))continue
        const seg=new T.Line3(...edge)
        seg.closestPointToPoint(center,true,nearby)
        clearance=Math.min(clearance,center.distanceTo(nearby)-radius)
      }
      if(tri.getArea()>1e-12)assert(!tri.containsPoint(center))
    }
  }
  return clearance
}
const gap=empty(finish[0]),lining=Math.min(...liners.map(empty))
assert(gap>.018&&lining>.01&&inner>.21,{gap,lining,inner})
console.log('PASS coupe paint, liner and underframe outside steered tyre sweep',{samples,radius,inner,gap,lining})

// Inspect the gap above the wheel from the original close-up direction
// and its mirror at all four corners. Liner and tub must meet before the
// view ray reaches the paint across the axle.
const linersAndBody=model.filter(p=>['coupe-liner','coupe-sill','wheel-tub'].includes(shapes[p.kind].name))
const pieces=linersAndBody.map(({kind,m})=>{
  const mesh=new T.Mesh(shapes[kind],new T.MeshBasicMaterial())
  mesh.matrixAutoUpdate=false
  mesh.matrixWorld.copy(m)
  return mesh
})
assert.equal(pieces.filter(p=>p.geometry.name==='wheel-tub').length,2)
const rig=new T.PerspectiveCamera(43,16/9,.01,25), cast=new T.Raycaster()
let sightlines=0,tubMargin=Infinity
for(const p of pieces.filter(p=>p.geometry.name==='wheel-tub')){
  const v=p.geometry.attributes.position
  for(let j=0;j<v.count;j++)tubMargin=Math.min(tubMargin,inner-Math.abs(vector.fromBufferAttribute(v,j).applyMatrix4(p.matrixWorld).z+77.44))
}
assert(tubMargin>.03)
for(const s of [-1,1])for(const end of [-1,1]){
  const rel=(x,y,z)=>V(-77.66+end*x,.108+y,-77.44+s*z)
  rig.position.copy(rel(.783,.297,.867));rig.lookAt(rel(.531,.156,.419));rig.updateMatrixWorld()
  for(let i=0;i<=10;i++)for(let j=0;j<=10;j++){
    const q={x:(1-(322+i*2.8)/402)*s*end,y:1-(63+j*.69)/226}
    cast.setFromCamera(q,rig)
    const hit=cast.intersectObjects(pieces,false)[0]
    assert(hit&&hit.object.geometry.name!=='coupe-sill',JSON.stringify([q,s,end,hit?.point]))
    sightlines++
  }
}
console.log('PASS four wheel wells closed across the back of both arches',{sightlines,tubMargin})
