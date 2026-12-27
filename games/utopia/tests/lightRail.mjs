import assert from 'node:assert/strict'
import * as T from 'three'
import { Kit, labels, shapes } from '../src/kit.ts'
import { express } from '../src/lightRail.ts'
import { riverRail } from '../src/riverRail.ts'
import { edges, segmentDist, stations } from '../src/map.ts'
import { railY, stops, trainPoint } from '../src/northLine.ts'
import { widthAt } from '../src/stationAccess.ts'

const k = new Kit(null, true)
const loop = { id: 0, station: 0, speed: 0, hold: 3, d: stations[0].d, y: 5.36 }
const material = new T.MeshBasicMaterial()
function render(t, near) {
  k.reset()
  express(k, t, near)
  const parts = []
  let triangles = 0
  for (const { mat, fx, col, kind } of k.buckets.values()) {
    const g = shapes[kind]
    assert(mat.every(Number.isFinite))
    for (let j = 0; j < mat.length; j += 16) {
      const mesh = new T.Mesh(g, material)
      mesh.matrixWorld.fromArray(mat, j)
      triangles += (g.index?.count ?? g.attributes.position.count) / 3
      const center = new T.Vector3().setFromMatrixPosition(mesh.matrixWorld)
      parts.push({ mesh, center, kind, effect: fx[j / 4], label: labels[fx[j / 4 + 1]], rgb: col.slice(j * 3 / 16, j * 3 / 16 + 3) })
    }
  }
  assert(parts.length < (near ? 380 : 50))
  assert(triangles < (near ? 13000 : 3100))
  return parts
}

const vertex = new T.Vector3()
function scan(part, fn) {
  const position = part.mesh.geometry.attributes.position
  for (let i = 0; i < position.count; i++)
    fn(vertex.fromBufferAttribute(position, i).applyMatrix4(part.mesh.matrixWorld))
}
const along = (p, a) => (p.x - a.x) * Math.cos(a.a) - (p.z - a.z) * Math.sin(a.a)

// Both gables, platforms and the Coral Bay stay cables are outside the
// original train envelope. Test in world space at all eight station sites.
const arrivals = stations.map((s, station) => ({ ...loop, station, d: s.d }))
for (const north of [-1, 1]) for (const [station, s] of stops.entries()) {
  if (station === 0 && north < 0 || station === stops.length - 1 && north > 0) continue
  arrivals.push({ id: 3, station, d: s.z, y: railY, hold: 2, speed: 0, north })
}
for (const t of arrivals) {
  const p = trainPoint(t), stop = stops[t.station], ground = t.north ? t.y + .045 : t.y - .01
  for (const near of [true, false]) {
    const parts = render(t, near)
    const heads = parts.filter(part => part.effect === 10)
    assert.equal(heads.length, 4)
    for (const { center, rgb } of heads) {
      const front = along(center, p) > 0
      assert.equal(rgb[1] > .65, front, 'headlights must face the direction of travel')
    }
    let contacts = 0
    for (const part of parts) {
      let lowest = Infinity
      scan(part, v => {
        lowest = Math.min(lowest, v.y)
        assert(v.y >= ground - 1e-5 && v.y < ground + 2.27)
        if (t.north) {
          assert(Math.abs(v.x - stop.x) < widthAt(t.station) - 2.63 / 2, 'north platform')
          assert(Math.abs(v.z - stop.z) < 12)
        } else {
          assert(Math.abs(along(v, p)) < 11.4)
          assert(Math.abs((v.x - p.x) * Math.sin(p.a) + (v.z - p.z) * Math.cos(p.a)) < 1.34)
        }
      })
      if (Math.abs(lowest - ground) < 1e-5) contacts++
    }
    if (!near) continue
    assert.equal(contacts, 20, 'four rolling surfaces per car must meet the rails')
    const boards = parts.filter(part => part.effect === 5)
    assert.equal(boards.length, 2)
    const meshes = parts.map(p => p.mesh)
    for (const board of boards) {
      assert.equal(board.label, t.north ? stops[t.north > 0 ? stops.length - 1 : 0].name : stations[t.station].name)
      const eye = new T.Vector3(0, 0, 4).applyMatrix4(board.mesh.matrixWorld)
      const aim = board.center.clone().sub(eye)
      const ray = new T.Raycaster(eye, aim.normalize())
      assert(ray.intersectObjects(meshes, false)[0]?.object === board.mesh, 'cab board obscured')
    }
    // Sight through both sliding leaves at every real boarding position.
    // At a two-track stop the opposite, track-facing doors stay closed.
    for (let i = -2; i <= 2; i++) {
      const a = trainPoint(t, i * 4.46)
      const local = new T.Matrix4().makeRotationY(a.a).setPosition(a.x, t.y, a.z)
      for (const s of [-1, 1]) for (const x of [-.87, .87]) {
        const eye = new T.Vector3(x + .094, .518, 1.25 * s).applyMatrix4(local)
        const aim = new T.Vector3(x + .094, .518, 0).applyMatrix4(local)
        const hit = new T.Raycaster(eye, aim.sub(eye).normalize()).intersectObjects(meshes, false)[0]
        assert(hit)
        const open = !t.north || s < 0 || t.station === 0 || t.station === stops.length - 1
        assert.equal(hit.distance > .225, open, 'sliding doors face the boarding side')
      }
    }
  }
}

// Sweep the approach and departure. The track used to cut diagonally
// through both platforms at Egret Island even with a stationary train.
const egret = stops[3]
for (const north of [-1, 1]) for (let dz = -23; dz <= 23; dz++) {
  const t = { id: 3, station: 3, d: egret.z + dz, y: railY, hold: 0, speed: 6, north }
  for (const part of render(t, true)) scan(part, v => {
    if (Math.abs(v.z - egret.z) <= 12) assert(Math.abs(v.x - egret.x) < widthAt(3) - 2.63 / 2)
  })
}

// Check actual pier centres rather than sampling the nominal centreline.
const bridge = new Kit(null)
riverRail(bridge)
let piers = 0
for (const b of bridge.buckets.values()) {
  if (b.kind !== 'round') continue
  for (let i = 0; i < b.mat.length; i += 16) {
    const [x, y, z] = b.mat.slice(i + 12, i + 15)
    if (Math.abs(y - (railY - 6.55)) > .001 || z <= -265 || z >= -104) continue
    assert(edges.every(e => segmentDist({ x, z }, e.a, e.b) >= 6.1), 'viaduct pier in roadway')
    piers++
  }
}
assert.equal(piers, 10, 'missing pier on station approach')

for (const t of [{ ...loop, hold: 0 }, { ...loop, speed: 3 }])
  assert(!render(t, true).some(p => p.effect === 16), 'boarding light left on while moving')

// A gangway bridges adjacent cars, but their bodies must not pass the
// intervening track normal even on the tightest turn of the elevated loop.
for (const d of [352, 358, 360, 365, 370, 375, 381, 390]) {
  const t = { ...loop, d, hold: 0, speed: 8 }
  const parts = render(t, true)
  for (let i = -2; i <= 2; i++) {
    const car = trainPoint(t, i * 4.46)
    const first = trainPoint(t, (i - .5) * 4.46)
    const last = trainPoint(t, (i + .5) * 4.46)
    for (const part of parts) {
      if (Math.abs(along(part.center, car)) > 2.17) continue
      scan(part, v => {
        if (i > -2) assert(along(v, first) > 0, 'rear overlaps preceding car')
        if (i < 2) assert(along(v, last) < 0, 'nose overlaps following car')
      })
    }
  }
}
console.log('PASS loop and river trains, station clearance, piers, wheel contact, cab signs, sliding doors and bend clearance')
