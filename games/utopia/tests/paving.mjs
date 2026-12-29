import assert from 'node:assert/strict'
import * as T from 'three'
import { Simulation } from '../src/simulation.ts'
import { sample } from '../src/city.ts'
import { Kit, shapes } from '../src/kit.ts'
import { accessCovers } from '../src/paving.ts'
import { edges } from '../src/map.ts'
import { margin, nearest, sampleAt } from '../src/curves.ts'
import { garageAt } from '../src/parking.ts'
import { pedestrian } from '../src/residents.ts'
import { through } from '../src/express.ts'

const kit = new Kit(null)
const pos = new T.Vector3()
let count = 0, curves = 0
for (const e of edges) {
  if (through(e.a, e.b)) continue
  kit.reset()
  const frame = kit.at(7, 8, 9, -.7).base.clone()
  accessCovers(kit, e, margin(e.a), e.span - margin(e.b))
  assert(kit.base.equals(frame) && !kit.near)
  const g = garageAt(e)
  const pieces = kit.buckets.get('!b')?.mat ?? []
  if (e.bridge || e.walkOnly) assert.equal(pieces.length, 0)
  for (let i = 0; i < pieces.length; i += 16) {
    pos.fromArray(pieces, i + 12)
    const { gap, d } = nearest(pos, e)
    assert(gap < 3.04 && gap > 1.78 && Math.abs(gap - 2.76) > .045)
    assert(d > margin(e.a) && d < e.span - margin(e.b))
    const p = sampleAt(e, d)
    assert(pos.y + pieces[i + 5] / 2 > p.y + .078)
    if (g) {
      const side = Math.sign((pos.x - p.x) * Math.sin(p.a) + (pos.z - p.z) * Math.cos(p.a))
      assert.equal(side, g.reverse ? 1 : -1)
    }
  }
  if (pieces.length) {
    count++
    if (e.line.some(p => Math.cos(p.a - e.line[0].a) < .998)) curves++
  }
}
assert(count > 100 && curves > 20)

// Walk the original street in both directions. Use the real itinerary,
// including its lateral offset, instead of assigning a handedness in the test.
const w = new Simulation(sample())
const ma = w.people.find(p => p.name === '马雨桐')
const m = new T.Matrix4()
let sweeps = 0
for (const direction of [-1, 1]) for (const side of [-1, 1]) {
  const start = w.network.nodes[direction === 1 ? 0 : 1]
  const destination = w.lots.find(l => l.id === (direction === 1 ? 33 : 32))
  for (const id of [364, 369, 366, ma.id]) {
    const p = { ...ma, id, node: start, x: start.center.x + direction * 2, z: -76 + side * 4, y: .24,
      at: undefined, visit: undefined, ride: undefined, back: [], ox: 0, oz: 0, speed: 1 }
    w.plan(p, true, destination)
    const poleX = -122 + 5.75 + (side > 0 ? .27 : .73) * (32 - 11.5)
    const step = p.route.find(q => q.umbrellaSide && Math.abs(q.x - poleX) < 1)
    assert(step)
    assert.equal(step.umbrellaSide, direction * side)
    Object.assign(p, { x: poleX, z: step.z, a: direction === 1 ? 0 : Math.PI, route: [step] })
    for (const distance of [2, 23, 55]) {
      kit.reset()
      pedestrian(kit, p, distance ** 2, true, 0)
      let tip = 0
      for (const { kind, mat } of kit.buckets.values()) {
        const vertices = shapes[kind].attributes.position
        for (let j = 0; j < mat.length; j += 16) {
          m.fromArray(mat, j)
          for (let n = 0; n < vertices.count; n++) {
            pos.fromBufferAttribute(vertices, n).applyMatrix4(m)
            // Projecting onto Z tests the entire swept street, not just a
            // single frame with the figure abreast of the post.
            if (pos.y > 1) assert(side * (pos.z + 76) > 3.41 + .093 / 2)
            tip = Math.max(tip, pos.y)
          }
        }
      }
      assert(tip > 1.65, 'missing umbrella')
      sweeps++
    }
  }
}
console.log('PASS covers, garage cuts and umbrella sweeps', { count, curves, sweeps })

// The filleted corners have a different crosswalk setback. Test the
// actual geometric placements, including near the four-way junctions.
const { alertTile, guide, setback, warningPads }=await import('../src/tactile.ts')
const { distantCanopies }=await import('../src/kit.ts')
const { nodes, between }=await import('../src/map.ts')
const { bearing }=await import('../src/curves.ts')
const heads=[]
let flat=0, skipped=0, bosses=0, arcs=0
for(const key of [alertTile,distantCanopies.get(alertTile)]){
  const geo=shapes[key]
  geo.computeBoundingBox()
  const bounds=geo.boundingBox
  assert(Math.abs(bounds.max.y+guide.base-guide.top)<1e-6)
  assert(Math.abs(bounds.min.y)<1e-6)
  const p=geo.attributes.position, tri=geo.index
  const a=new T.Vector3(),b=a.clone(),c=a.clone()
  for(let i=0;i<tri.count;i+=3){
    a.fromBufferAttribute(p,tri.getX(i))
    b.fromBufferAttribute(p,tri.getX(i+1))
    c.fromBufferAttribute(p,tri.getX(i+2))
    assert(b.sub(a).cross(c.sub(a)).y>1e-8,'inverted stud or bevel')
    if(Math.abs(a.y+guide.base-guide.top)<1e-6)bosses++
  }
}
for (const n of nodes) for (const id of n.next) {
  const b=nodes[id],e=between(n,b),distance=setback(n,e)
  if(n.footbridge||e.rapid||e.walkOnly||e.bridge||e.raised) {
    assert.equal(distance,undefined)
    skipped++
    continue
  }
  kit.reset()
  kit.at(n.center.x,0,n.center.z,bearing(n,b))
  const frame=kit.base.clone()
  warningPads(kit,distance)
  assert(!kit.near && kit.base.equals(frame))
  const mat=[...kit.buckets.values()].find(v=>v.kind===alertTile).mat
  assert.equal(mat.length,32)
  for(let j=0;j<32;j+=16){
    const global=new T.Matrix4().fromArray(mat,j)
    const tile=shapes[alertTile].boundingBox.clone()
    const bb=tile.clone().applyMatrix4(frame.clone().invert().multiply(global))
    assert(bb.min.x>distance-.54 && bb.max.x<distance+.54)
    const z=[Math.abs(bb.min.z),Math.abs(bb.max.z)]
    assert(Math.min(...z)>3.2 && Math.max(...z)<guide.axis-guide.half)
    assert(Math.abs(bb.max.y-.232)<1e-6 && Math.abs(bb.min.y-.225)<1e-6)
    const pos=new T.Vector3().setFromMatrixPosition(global)
    assert(heads.every(o=>o.distanceTo(pos)>.52),'warning tiles overlap')
    heads.push(pos)
    if(n.fillet||n.rotary)arcs++
    else flat++
  }
}
assert(heads.length>500 && flat>400 && skipped>12 && arcs>0)
console.log('PASS ribbed paving and flush tactile panels on marked approaches',{flat,skipped,bosses,arcs})
