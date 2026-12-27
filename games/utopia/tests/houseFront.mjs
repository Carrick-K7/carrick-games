import assert from 'node:assert/strict'
import * as T from 'three'
import { building } from '../src/architecture.ts'
import { sample } from '../src/city.ts'
import { lotAngle } from '../src/curves.ts'
import { outsole, sock } from '../src/footwear.ts'
import { local, room, street } from '../src/interiors.ts'
import { Kit, shapes } from '../src/kit.ts'
import { pedestrian } from '../src/residents.ts'
import { Simulation } from '../src/simulation.ts'
import { BlockGrid } from '../src/street.ts'
import { dwelling, unit, unitCount } from '../src/units.ts'
import { approach, Rooms } from '../src/venues.ts'

const city = new Simulation(sample()), actor = new Kit(null), house = new Kit(null)
const matrix = new T.Matrix4(), point = new T.Vector3()
function doorFrame(l, u) {
  const p = street(l, u.entry, u.front)
  return new T.Matrix4().makeRotationY(lotAngle(l)).setPosition(p.x, 0, p.z).invert()
}
let frames = 0, doors = 0

// Cache the swept mesh in doorway coordinates. Keep separate horizontal
// slices along the route: using the full spread at the doorstep would
// report false hits on lights while the umbrella is already folded.
function sweep(l, person) {
  const p = { ...person, visit: undefined, home: l, ox: 0, oz: 0, y: 0.24, speed: 1.1 }
  const u = unit(l, p.id), frame = doorFrame(l, u)
  const [corner, stop] = approach(l, p.id, street(l, 5, 4.58))
  const last = local(l, stop).z - u.front
  const first = Math.min(1.98, local(l, corner).z - u.front)
  const slices = [], pose = new T.Box3()
  for (const direction of [-1, 1]) for (const distance of [2, 23, 55]) {
    p.a = lotAngle(l) - direction * Math.PI / 2
    for (let i = 0; i <= 60; i++) {
      const step = i * (first - last) / 60
      const gap = direction === 1 ? last + step : first - step
      Object.assign(p, street(l, u.entry, u.front + gap), { walk: step * 6.9 })
      actor.reset()
      pedestrian(actor, p, distance ** 2, true, step / p.speed)
      pose.makeEmpty()
      for (const { kind, mat } of actor.buckets.values()) {
        const pos = shapes[kind].attributes.position
        for (let j = 0; j < mat.length; j += 16) {
          matrix.fromArray(mat, j).premultiply(frame)
          for (let n = 0; n < pos.count; n++) {
            point.fromBufferAttribute(pos, n).applyMatrix4(matrix)
            if (point.y < 0.39) continue // the supporting step and doormat
            pose.expandByPoint(point)
            const cell = Math.floor(point.y * 25) * 80 + Math.floor(point.z * 20)
            ;(slices[cell] ??= new T.Box3()).expandByPoint(point)
          }
        }
      }
      const width = pose.max.x - pose.min.x
      if (gap >= 1.68) assert(width > 1, 'umbrella should be open on the path')
      if (gap <= 1.18) assert(width < 0.76 && pose.max.y < 1.55, 'umbrella must fit under the hood')
      frames++
    }
  }
  return slices.filter(Boolean)
}

// Trim, overhead slabs and leaves are absent from the street navigation
// grid. Check their actual triangles against the swept upper body too.
const bounds = new T.Box3(), triangle = new T.Triangle(), face = new T.Box3()
function clearMesh(l, u, slices) {
  const frame = doorFrame(l, u)
  const all = slices.reduce((box, slice) => box.union(slice), new T.Box3())
  for (const { kind, mat } of house.buckets.values()) {
    const g = shapes[kind], pos = g.attributes.position
    if (!g.boundingBox) g.computeBoundingBox()
    const read = (v, n) => v.fromBufferAttribute(pos, g.index ? g.index.getX(n) : n).applyMatrix4(matrix)
    for (let i = 0; i < mat.length; i += 16) {
      matrix.fromArray(mat, i).premultiply(frame)
      bounds.copy(g.boundingBox).applyMatrix4(matrix)
      if (!bounds.intersectsBox(all)) continue
      const nearby = slices.filter(s => s.intersectsBox(bounds))
      if (!nearby.length) continue
      for (let n = 0; n < (g.index?.count ?? pos.count); n += 3) {
        read(triangle.a, n)
        read(triangle.b, n + 1)
        read(triangle.c, n + 2)
        face.makeEmpty().expandByPoint(triangle.a).expandByPoint(triangle.b).expandByPoint(triangle.c)
        if (!face.intersectsBox(all)) continue
        for (const slice of nearby) {
          if (face.intersectsBox(slice) && slice.intersectsTriangle(triangle))
            assert.fail(`blocked porch ${l.id}/${u.j} · ${kind} at ${face.getCenter(point).toArray()}`)
        }
      }
    }
  }
}

// Tall adult fixtures, each assigned to the correct A/B/C entrance by
// the same id modulo rule used for living in a two- or three-unit row.
const poses = new Map()
for (const l of city.lots.filter(l => dwelling(l) && room(l))) {
  house.reset()
  building(house, l)
  const grid = new BlockGrid(house), count = unitCount(l)
  for (let j = 0; j < count; j++) {
    const u = unit(l, j)
    for (const side of [-1, 1]) {
      const origin = street(l, side * 5, 4.58)
      const route = [origin, ...approach(l, j, origin)]
      for (let i = 1; i < route.length; i++)
        assert(!grid.intersects(route[i - 1], route[i], 0.24, 0.105), 'blocked approach ' + l.id)
    }
    const id = (count === 3 ? [12, 97, 182] : [182, 97])[j]
    assert.equal(id % count, j)
    if (!poses.has(id)) poses.set(id, sweep(l, city.people.find(p => p.id === id)))
    clearMesh(l, u, poses.get(id))
    doors++
  }
}
assert.equal(doors, 417)

// Follow the actual mirrored home, compact row, pool and detached entries
// through the transfer to the indoor shoe change and back outdoors.
const ma = city.people.find(p => p.name === '马雨桐')
assert.equal(ma.home.id, 2057)
assert.equal(unit(ma.home, ma.id).mirror, -1)
for (const id of [2057, 24, 22, 35]) {
  const l = city.lots.find(l => l.id === id), u = unit(l, ma.id)
  const p = { ...ma, visit: undefined, at: l, home: l, hidden: true }, rooms = new Rooms()
  house.reset()
  building(house, l)
  clearMesh(l, u, sweep(l, p))
  rooms.enter(p, 1095)
  assert.equal(p.visit.phase, '进门换鞋')
  const shoes = new Set()
  for (let i = 0; i < 400 && p.visit; i++) {
    rooms.advance(p, 0.05, 1095)
    actor.reset()
    pedestrian(actor, p, 4, !p.visit, i * 0.05)
    const count = kind => (actor.buckets.get(kind)?.mat.length ?? 0) / 16
    assert.equal(count(outsole) + count(sock), 2)
    shoes.add(count(outsole))
    if (!p.visit) assert.equal(count(outsole), 2)
    else if (!p.visit.leaving && p.visit.phase !== '进门换鞋') rooms.leave(p)
  }
  assert.deepEqual(shoes, new Set([2, 1, 0]))
  assert(!p.visit && !p.hidden)
  const outside = local(l, p)
  assert(Math.abs(outside.x - u.entry) < 1e-6 && outside.z > u.front + 0.4)
}
console.log('PASS residential approaches, folded umbrellas and indoor shoe changes', { doors, frames })
