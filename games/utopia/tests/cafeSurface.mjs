import assert from 'node:assert/strict'
import { Matrix4, ShaderMaterial } from 'three'
import { Kit, shapes } from '../src/kit.ts'
import { cafeFinish as tag } from '../src/cafeSurface.ts'
import { steam } from '../src/cafeSteam.ts'
import { cafeMotion } from '../src/cafeArt.ts'
import { building } from '../src/architecture.ts'
import { furnish } from '../src/sectionRooms.ts'
import { sample } from '../src/city.ts'
import { Simulation } from '../src/simulation.ts'

const mat = new ShaderMaterial(), roomMat = new ShaderMaterial()
const world = new Simulation(sample(), 572), shop = world.lots.find(l => l.id === 19)
const street = new Kit(mat, false, true), section = new Kit(roomMat)
function entries(kit) {
  const rows = []
  for (const { mesh, kind } of kit.buckets.values()) {
    if (!mesh?.count) continue
    const { fx } = mesh.geometry.attributes
    for (let i=0; i<mesh.count; i++) {
      const tag = fx.getX(i), slot = fx.getY(i)
      if (tag < 66 && tag !== 50) continue
      const t = new Matrix4()
      mesh.getMatrixAt(i, t)
      assert(t.elements.every(Number.isFinite))
      assert(t.determinant() > 0)
      rows.push({ tag, slot, kind, x: t.elements[12], y: t.elements[13], z: t.elements[14],
        m: t.elements, mesh, params: [fx.getZ(i), fx.getW(i)] })
    }
  }
  return rows
}
const near = (x,y) => assert(Math.abs(x-y) < .00001, x+' vs '+y)
function furniture(rows, cut) {
  const floor = rows.filter(q => cut ? q.tag===50 && q.slot===74 : q.tag===tag.floor)
  assert.equal(floor.length,1)
  near(floor[0].params[1],4.36)
  const seats = rows.filter(q=>q.tag===tag.weave && q.slot===1)
  assert.equal(seats.length,2)
  for (const q of seats) {
    const g=shapes[q.kind]
    g.computeBoundingBox()
    near(q.y+g.boundingBox.max.y,.452)
  }
  assert.equal(rows.filter(q=>q.tag===tag.dial).length,2)
  assert.equal(rows.filter(q=>q.tag===tag.display).length,1)
  assert.equal(rows.filter(q=>q.tag===tag.case[0] && q.slot===1).length,1)
  assert.equal(rows.filter(q=>q.tag===tag.porcelain && q.slot===1 && Math.abs(q.y-1.48392)<.0001).length,3)
  return floor[0].params
}
building(street,shop)
street.flush()
const scene=entries(street), span=furniture(scene,false)
assert.equal(scene.filter(q=>q.tag===tag.tile).length,105)
let tiled=0
for(let quarter=0;quarter<4;quarter++) {
  furnish(section,world,shop,0,0,quarter,false)
  const room=entries(section)
  assert.deepEqual(furniture(room,true),span)
  const tiles=room.filter(q=>q.tag===tag.tile)
  assert([0,105].includes(tiles.length))
  if(tiles.length) tiled++
}
assert.equal(tiled,2)

const props=new Kit(mat,true)
function serve(kit,stage,u,seats=[]) {
  kit.reset()
  cafeMotion(kit,{stage,u,t:1.4,stock:3,lot:19,seats,wet:true,worker:1,sandwich:true})
  kit.flush()
  return entries(kit)
}
let diameter=0
for(let i=0;i<=60;i++){
  const items=serve(props,'brew',i/60)
  const coffee=items.filter(q=>q.tag===tag.coffee)
  if(!coffee.length){ assert.equal(diameter,0); continue }
  assert.equal(coffee.length,1)
  const [q]=coffee
  assert(q.m[0]>=diameter && q.m[0]<.188)
  near(q.m[0],q.m[10])
  diameter=q.m[0]
  const steamCount = items.filter(p=>p.kind===steam).length
  assert.equal(steamCount, q.slot>.81 ? 1 : 0)
}
assert(diameter>.184)
const breakfast=serve(props,'serve',.99,[0,1])
assert.equal(breakfast.filter(q=>q.tag===tag.coffee && q.slot===1).length,3)
const toast=breakfast.filter(q=>q.tag===tag.crumb && q.slot===2)
assert.equal(toast.filter(q=>q.z< -1.5).length,2) // unserved provisions in the cooler
assert.equal(toast.filter(q=>q.z> -1.5).length,6)
const vapour=breakfast.filter(q=>q.kind===steam)
assert.equal(vapour.length,3)
const shader=vapour[0].mesh.material
assert(shader.transparent && !shader.depthWrite && shader.depthTest)
assert(shapes[steam].getAttribute('position').array.every(q=>q===0),'Must not cast a square shadow')
assert.equal(serve(props,'serve',.88).find(q=>q.kind===steam).mesh.material,shader)
assert.notEqual(serve(new Kit(roomMat,true),'serve',.88).find(q=>q.kind===steam).mesh.material,shader)
assert(!serve(props,'idle',0).some(q=>q.kind===steam))
let disposed=0
shader.addEventListener('dispose',()=>disposed++)
mat.dispose()
roomMat.dispose()
assert.equal(disposed,1)
console.log('PASS cafe furniture, two gauges, 105 tiles, floor, serving, filled cups and steam lifetime')
