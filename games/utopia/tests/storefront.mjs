import assert from 'node:assert/strict'
import * as T from 'three'
import { building } from '../src/architecture.ts'
import { makeLot, sample } from '../src/city.ts'
import { design } from '../src/designs.ts'
import { room, roomFront, street } from '../src/interiors.ts'
import { Kit, labels, shapes } from '../src/kit.ts'
import { pedestrian } from '../src/residents.ts'
import { shops } from '../src/shops.ts'
import { BlockGrid } from '../src/street.ts'
import { awning, medallion } from '../src/storefront.ts'
import { approach } from '../src/venues.ts'

// The brass casting has a through bore and two drilled tabs. Check shared
// edges by position so that a crease can still have two separate normals.
{
  const { index, attributes: { position, normal } } = shapes[medallion]
  const edges = new Map()
  const vertex = (attr, i) => new T.Vector3().fromBufferAttribute(attr, index.getX(i))
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map(j => vertex(position, i + j))
    const outward = vertex(normal, i).add(vertex(normal, i + 1)).add(vertex(normal, i + 2))
    assert(b.clone().sub(a).cross(c.clone().sub(a)).dot(outward) > 0)
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      const key = [u.toArray().join(), v.toArray().join()].sort().join('/')
      edges.set(key, (edges.get(key) ?? 0) + 1)
    }
  }
  assert([...edges.values()].every(n => n === 2))
  const frame = new T.Mesh(shapes[medallion], new T.MeshBasicMaterial({ side: T.DoubleSide }))
  const through = (y, z) => new T.Raycaster(new T.Vector3(1, y, z), new T.Vector3(-1, 0, 0)).intersectObject(frame)
  assert.equal(through(0, 0).length, 0)
  for (const side of [-1, 1]) {
    assert.equal(through(0.3155, side * 0.118).length, 0)
    assert(through(0.3155, side * 0.137).length >= 2)
  }
}

// A tall adult carries the umbrella to one side. Its rim crosses the
// doorway before the feet reach the last waypoint. Sweep the actual
// close and distant meshes in both directions along the centre line.
const actor = new Kit(null), umbrella = new T.Box3()
const point = new T.Vector3(), transform = new T.Matrix4()
for (const distance of [2, 23]) for (const direction of [-1, 1]) {
  for (let i = 0; i <= 56; i++) {
    actor.reset()
    const offset = (direction === 1 ? 56 - i : i) * (4.53 - 2.36) / 56
    const walker = {
      id: 182, age: 40, clothes: 0x237944, x: 0, y: 0.24, z: 2.36 + offset, ox: 0, oz: 0,
      a: direction * Math.PI / 2, speed: 0.97, walk: i * 0.28,
    }
    pedestrian(actor, walker, distance ** 2, true, i * 0.04)
    for (const { kind, mat } of actor.buckets.values()) {
      const pos = shapes[kind].attributes.position
      for (let j = 0; j < mat.length; j += 16) {
        transform.fromArray(mat, j)
        for (let n = 0; n < pos.count; n++) {
          point.fromBufferAttribute(pos, n).applyMatrix4(transform)
          if (point.y > 1.4) umbrella.expandByPoint(point)
        }
      }
    }
  }
}
assert(umbrella.min.z < 2.18 && umbrella.max.y > 1.95 && umbrella.min.x < -0.7 && umbrella.max.x > 0.7)

// BlockGrid skips custom geometry and overhangs. Check their triangles.
const passage = [
  umbrella,
  new T.Box3(new T.Vector3(-0.81, 0.25, 2.05), new T.Vector3(0.81, 2.03, 4.53)),
  // The indoor aisle narrows beyond the door, beside the cafe umbrella stand.
  new T.Box3(new T.Vector3(-0.56, 0.25, 1.66), new T.Vector3(0.56, 1.53, 2.05)),
]
function checkClearance(g, matrix, bounds, label) {
  const pos = g.attributes.position
  const vertex = (v, i) => v.fromBufferAttribute(pos, g.index ? g.index.getX(i) : i).applyMatrix4(matrix)
  for (const box of passage) {
    if (!box.intersectsBox(bounds)) continue
    const face = new T.Triangle()
    for (let i = 0; i < (g.index?.count ?? pos.count); i += 3) {
      vertex(face.a, i)
      vertex(face.b, i + 1)
      vertex(face.c, i + 2)
      if (box.intersectsTriangle(face))
        assert.fail(`blocked entrance ${label} at ${bounds.getCenter(new T.Vector3()).toArray()}`)
    }
  }
}

// Compare the two raised motifs from opposite ends of the street. In the
// circular field, rotation reverses both the depth and horizontal offsets.
function emblem(kit, origin) {
  const sides = [[], []]
  for (const b of kit.buckets.values()) {
    for (let i = 0; i < b.mat.length; i += 16) {
      const matrix = new T.Matrix4().fromArray(b.mat, i)
      const { x, y, z } = new T.Vector3().setFromMatrixPosition(matrix).sub(origin)
      if (Math.abs(x) < 0.01 || Math.abs(x) > 0.12 || Math.hypot(y, z) > 0.25) continue
      const scale = new T.Vector3().setFromMatrixScale(matrix)
      const shape = [Math.abs(x), y, z * Math.sign(x), ...scale].map(v => Math.round(v * 1000))
      sides[Number(x > 0)].push([b.kind, ...shape].join())
    }
  }
  assert(sides[0].length && sides[1].length, 'missing relief')
  assert.deepEqual(sides[0].sort(), sides[1].sort(), 'unmatched sides of hanging sign')
  return sides[0].join('/')
}

const material = new T.ShaderMaterial()
const types = new Set()
for (const lot of sample().filter(l => l.kind === 'shop' && room(l))) {
  types.add(design(lot))
  const kit = new Kit(material)
  building(kit, lot)
  const blocks = new BlockGrid(kit)
  // Both customers and the breakfast courier use this path, including
  // the turn into the gap between the terrace tables or planters.
  for (const side of [-1, 1]) {
    const start = street(lot, side * 5, 4.58)
    const path = [start, ...approach(lot, 0, start)]
    for (let i = 1; i < path.length; i++)
      assert(!blocks.intersects(path[i - 1], path[i], 0.24, 0.105), 'blocked shop ' + lot.id)
  }
}
assert.equal(types.size, 9)

// The same player-built lot can switch trades. Check both ends of the
// generated width range, without assuming a particular property ID.
const motifs = new Set()
for (const [style, shop] of shops.entries()) {
  const lot = { ...makeLot('shop', 0, 0, 3019), design: style }
  const section = new Kit(material)
  roomFront(section, lot, 6.4, 2.52, shop.color, { rear: true, left: false, right: true })
  for (const b of section.buckets.values()) assert(b.kind !== medallion && b.kind !== awning)
  let expected
  for (const width of [6.23, 7.02]) {
    const kit = new Kit(material, false, true)
    roomFront(kit, lot, width, 2.59, shop.color)
    assert(!kit.near)
    kit.flush()
    const sides = new Set()
    let front, badge
    for (const b of kit.buckets.values()) {
      const g = shapes[b.kind]
      if (!g.boundingBox) g.computeBoundingBox()
      for (let i = 0; i < b.mesh.count; i++) {
        const matrix = new T.Matrix4().fromArray(b.mat, i * 16)
        const box = g.boundingBox.clone().applyMatrix4(matrix)
        const center = box.getCenter(new T.Vector3())
        checkClearance(g, matrix, box, shop.name + ' ' + b.kind)
        if (b.kind === awning) sides.add(Math.sign(center.x))
        if (b.kind === 'plane' && b.fx[4 * i] === 5 && center.z > 2.18 && matrix.elements[10] > 0.9) {
          assert.equal(labels[b.fx[4 * i + 1]], shop.name)
          assert(box.min.y >= 2.03 && box.min.x < 0 && box.max.x > 0)
          front = b.mesh
        }
        if (b.kind === medallion) {
          const size = box.getSize(new T.Vector3())
          assert(center.x > width / 2 - 0.5 && center.z > 2.9 && box.min.y > 1.3)
          assert(size.x < size.y / 2 && size.y > 0.3 && Math.abs(size.y - size.z) < 0.08)
          badge = b.mesh
          const motif = emblem(kit, new T.Vector3().setFromMatrixPosition(matrix))
          expected ??= motif
          assert.equal(motif, expected, 'sign changed with shop width')
        }
      }
    }
    assert.deepEqual(sides, new Set([-1, 1]), shop.name)
    assert(front && badge, shop.name)
    const eye = new T.Vector3(0, 1.12, 6.5)
    kit.detail(eye, 43)
    assert(front.visible && badge.visible)
    kit.detail(new T.Vector3(0, 160, 160), 150)
    assert(front.visible && !badge.visible)
    kit.detail(eye, 150)
    assert(front.visible && badge.visible)
    kit.detail(eye, 0)
    assert(front.visible && !badge.visible)
  }
  motifs.add(expected)
}
assert.equal(motifs.size, shops.length, 'one distinct two-sided motif per trade')
console.log('PASS nine shopfronts, trade changes, awnings, signs, umbrellas, approach, cutaway and distance')
