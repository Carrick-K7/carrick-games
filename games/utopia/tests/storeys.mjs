import assert from 'node:assert/strict'
import { DoubleSide, Matrix4, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { sample } from '../src/city.ts'
import { planServices } from '../src/civicPanel.ts'
import { Simulation } from '../src/simulation.ts'
import { Section } from '../src/sectionView.ts'
import { roomsOf } from '../src/sectionRooms.ts'
import { floors, floorViews } from './floorViews.mjs'
import { Kit, shapes } from '../src/kit.ts'
import { walkable } from '../src/interiors.ts'
import { hull } from '../src/yacht.ts'
import { lecture, tiers } from '../src/academyRooms.ts'
import { sailingClub, modelScale, tearoom } from '../src/clubRooms.ts'
import { freight, optics } from '../src/technicalRooms.ts'
import { accent, curtain } from '../src/reception.ts'
import { clinicSink, ivPole } from '../src/careHardware.ts'
import { clinicCot } from '../src/wardObjects.ts'

function parts(k) {
  const out=[]
  for (const {mat,fx,kind} of k.buckets.values()) {
    const g=shapes[kind]
    if (!g.boundingBox) g.computeBoundingBox()
    for (let i=0; i<mat.length; i+=16) {
      const t=new Matrix4().fromArray(mat,i)
      const [x,y,z]=t.elements.slice(12,15)
      const bounds=g.boundingBox.clone().applyMatrix4(t)
      const size=bounds.getSize(new Vector3())
      const surface=fx.slice(i/4,i/4+4)
      assert([...t.elements,...surface,...size].every(Number.isFinite))
      out.push({kind,t,x,y,z,bounds,surface,w:size.x,h:size.y,d:size.z})
    }
  }
  return out
}
function furniture(draw){
  const k=new Kit(null)
  draw(k)
  return parts(k)
}
const close=(x,y,eps=2e-5)=>Math.abs(x-y)<eps
const same=(x,y,eps)=>assert(close(x,y,eps), x+' vs '+y)
const world=new Simulation(sample(),572)
world.connect(planServices(world))
const lights={morning:[572,0],rain:[1215,3]}
const samples=['floorSun','floorRain'].flatMap(suite=>floorViews(suite,lights))
assert.deepEqual(new Set(floors.map(([k])=>k)),new Set(world.lots.filter(l=>roomsOf(l).length).map(l=>l.kind)))
assert.equal(new Set(samples.map(s=>s.id)).size,280)
const buildings=new Map(world.lots.map(l=>[l.id,l]))
const designs=[11,8,12,15,13,9].map(id=>accent(buildings.get(id)))
assert.equal(new Set(designs).size,6)
let checked=0,panes=0,joins=0,models=0,wallPairs=0
for(const [kind,id,n] of floors){
  const l=buildings.get(id)
  assert.equal(l.kind,kind)
  assert.equal(roomsOf(l).length,n)
  for(let i=0;i<n;i++){
    const section=new Section(l,0,i)
    const rotations=new Set()
    for(const {time,weather,quarter} of samples.filter(p=>p.lot===id && p.cut[1]===i)){
      world.setTime(time)
      world.supply.setWeather(world,weather)
      section.roll(quarter-section.turn)
      section.prepare(world,0,1920,1080,true)
      const pose=section.cam.quaternion.toArray().map(t=>t.toFixed(4)).join(',')
      rotations.add(pose)
      assert.equal(section.floor,i)
      assert.equal(section.u.skyCycle.value.y,Number(weather===3))
      assert.equal(section.u.day.value,Number(weather===0))
      const all=parts(section.model)
      models+=all.length
      const windows=all.filter(q=>q.surface[0]===51)
      const faces=Map.groupBy(windows,p=>{
        const a=new Vector3().setFromMatrixColumn(p.t,0).normalize()
        return Math.round(a.x)+':'+Math.round(a.z)
      })
      // A real corner is visible from each view, except for the opaque
      // library stacks or a closed dwelling door seen from the front.
      assert(faces.size<=2)
      if(faces.size===2)wallPairs++
      for(const line of faces.values()){
        const axis=new Vector3().setFromMatrixColumn(line[0].t,0).normalize()
        const coord=p=>new Vector3(p.x,p.y,p.z).dot(axis)
        const phase=line[0].surface[1]-coord(line[0])
        line.sort((a,b)=>coord(a)-coord(b))
        for(const [j,p] of line.entries()){
          const [_,origin,width,style]=p.surface
          assert(style>=0 && style<=5 && width>0)
          same(Math.max(p.w,p.d),width)
          same(origin-phase,coord(p))
          if(j>0){
            const previous=line[j-1].surface
            same(origin-previous[1]-(width+previous[2])/2,.226)
            joins++
          }
          panes++
        }
      }
      checked++
    }
    assert.equal(rotations.size,4)
    section.low=true
    section.prepare(world,0,1920,1080,true)
    const low=parts(section.model)
    assert(!low.some(p=>p.surface[0]===51))
    // The freestanding clinic screen stays on its poles. Wall curtains
    // in hotel rooms disappear with the window that carries them.
    assert.equal(low.filter(p=>p.kind===curtain).length, kind==='clinic'?1:0, kind)
    section.dispose()
  }
}
assert.equal(checked,280)
assert(panes>500 && joins>260 && wallPairs>60)
console.log('PASS 35 storeys, four camera quadrants, morning and rain, reduced walls, six lobbies', {checked,panes,joins,wallPairs,models})

const classroom=furniture(k=>lecture(k,true))
let legs=0
for(const {top,z,start} of tiers){
  const treads=classroom.filter(p=>close(p.w,.87) && close(p.z,start+.3575,.36) && p.d>.71 && p.d<.72)
  assert(treads.length)
  const deck=classroom.filter(p=>close(p.w,3.152) && close(p.bounds.max.y,top) && close(p.z,start+.715))
  assert.equal(deck.length,2)
  const feet=classroom.filter(p=>close(p.h,.028) && close(p.bounds.min.y,top) && close(p.d,.044))
  assert.equal(feet.length,24)
  for(const p of feet){
    assert(deck.some(d=>d.bounds.min.x<p.bounds.min.x && d.bounds.max.x>p.bounds.max.x && d.bounds.min.z<p.bounds.min.z && d.bounds.max.z>p.bounds.max.z))
    assert(p.z>z+.3)
    legs++
  }
  for(const step of [0,1]){
    const x=classroom.find(p=>close(p.w,.87)&&close(p.z,start+.3575+step*.715))
    same(x.bounds.max.y,top-(1-step)*.076)
  }
}
const tea=furniture(tearoom)
const tops=tea.filter(p=>close(p.w,1.148))
assert.equal(tops.length,4)
for(const t of tops){
  const mat=tea.find(p=>close(p.w,1.003)&&close(p.x,t.x)&&close(p.z,t.z))
  const tray=tea.find(p=>close(p.w,.851)&&close(p.x,t.x)&&close(p.z,t.z))
  assert(mat && tray && mat.bounds.min.y<t.bounds.max.y)
  same(mat.bounds.max.y,tray.bounds.min.y)
}
const club=furniture(sailingClub)
const boat=club.find(p=>p.kind===hull)
const mesh=new Mesh(shapes[hull],new MeshBasicMaterial({side:DoubleSide}))
mesh.matrixAutoUpdate=false
mesh.matrixWorld.copy(boat.t)
const supports=club.filter(p=>close(p.w,.053)&&close(p.bounds.min.y,.87))
assert.equal(supports.length,2)
for(const p of supports){
  const [hit]=new Raycaster(new Vector3(p.x,.86,p.z),new Vector3(0,1,0)).intersectObject(mesh,false)
  assert(hit)
  same(hit.point.y,p.bounds.max.y,.0012)
}
same(boat.w,modelScale*8.68)
assert(club.every(p=>p.bounds.max.y<2.998))
const warehouse=furniture(freight)
const boxes=warehouse.filter(p=>close(p.w,.781))
assert.equal(boxes.length,108)
for(const p of boxes){
  const planks=warehouse.filter(b=>close(b.w,.796)&&close(b.x,p.x)&&close(b.bounds.max.y,p.bounds.min.y)&&b.bounds.min.z<p.z&&b.bounds.max.z>p.z)
  assert.equal(planks.length,1)
  assert(warehouse.filter(b=>close(b.w,.086)&&close(b.bounds.max.y,planks[0].bounds.min.y)&&close(b.x,p.x,.36)&&b.bounds.min.z<p.z&&b.bounds.max.z>p.z).length===3)
}
const lens=furniture(k=>optics(k,0,0,0))
const plate=lens.find(p=>close(p.w,.316))
const objective=lens.find(p=>close(p.h,.125)&&close(p.z,.079))
assert(objective.bounds.min.y>plate.bounds.max.y+.02)
console.log('PASS lecture theatre chair feet, tread heights, tea trays, two hull supports, objective clearance and loaded pallets',{legs,boxes:boxes.length})

const guards=furniture(k=>{clinicSink(k);clinicCot(k,0x92afae)})
const iv=furniture(ivPole)
const clinics=world.lots.filter(l=>l.kind==='clinic')
assert.equal(clinics.length,7)
assert(iv.every(p=>p.bounds.min.x>2.4&&p.bounds.max.z<0))
let blocked=0,passable=0
for(const l of clinics){
  assert(!walkable(l,-2.61,.071))
  for(let a=0;a<=120;a++) {
    const x=-3+a*.05
    for(let b=0;b<=80;b++){
      const z=-2+b*.05
      if(!walkable(l,x,z)){blocked++; continue}
      for(const p of guards){
        const d=Math.hypot(Math.max(0,p.bounds.min.x-x,x-p.bounds.max.x),Math.max(0,p.bounds.min.z-z,z-p.bounds.max.z))
        assert(d>=.143, l.id+' / '+x+' / '+z+' / '+d)
      }
      passable++
    }
  }
  // From the door to the counter, across the lobby and up the staff aisle.
  for(let i=0;i<=90;i++) {
    assert(walkable(l,0,1.83-i*.022))
    assert(walkable(l,-1.83+i*.047,0))
    assert(walkable(l,2.41,-i*.014))
  }
}
console.log('PASS clinic screen, sink, cot and central and staff aisles, IV clearance', {clinics:clinics.length,blocked,passable})
