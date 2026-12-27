import assert from 'node:assert/strict'
import * as T from 'three'
import { Kit, shapes } from '../src/kit.ts'
import { head } from '../src/portrait.ts'
import { inPajamas, pajamaColor } from '../src/personal.ts'
import { pedestrian } from '../src/residents.ts'
import { Rooms } from '../src/venues.ts'
import { street } from '../src/interiors.ts'
import { entrance } from '../src/units.ts'

const home = { kind: 'villa', seed: 7, id: 1, x: 0, z: 0, turn: 0 }
const resident = { id: 367, age: 30, x: 0, y: 0, z: 0, a: 0, ox: 0, oz: 0,
  walk: 0, speed: 1, action: '步行', clothes: 1, at: home, home }
const k = new Kit(null)

// Inspect rendered instances in body space, preserving head size and posture
// while removing the resident's position, height and overall rotation.
function draw(render) {
  k.reset()
  render()
  const undo = k.base.clone().invert()
  const parts = []
  for (const { kind, mat, col, fx } of k.buckets.values()) {
    for (let i = 0; i < mat.length / 16; i++) {
      const matrix = new T.Matrix4().fromArray(mat, i * 16).premultiply(undo)
      const center = new T.Vector3().setFromMatrixPosition(matrix)
      const size = new T.Vector3().setFromMatrixScale(matrix)
      const color = col.slice(i * 3, i * 3 + 3).reduce((n, c) => n * 256 + Math.round(c * 255), 0)
      parts.push({ kind, shape: shapes[kind], matrix, center, size, color, effect: fx[i * 4] })
    }
  }
  return parts
}
const figure = (p, rain = false) => draw(() => pedestrian(k, p, 1, rain, 2.4))
const portrait = (style, time = 2.4) => draw(() => head(k, { ...resident, id: 0 },
  { style, skin: 1, hair: 2, accent: 3, glasses: true, senior: false }, 0, time))
const rims = parts => parts.filter(p => p.shape instanceof T.TorusGeometry && p.shape.parameters.arc === Math.PI * 2)
const brim = parts => parts.some(p => p.kind === 'orb' && p.center.x > .1 && p.size.z > p.size.y * 4)
const box = ({ shape, matrix }) => {
  if (!shape.boundingBox) shape.computeBoundingBox()
  return shape.boundingBox.clone().applyMatrix4(matrix)
}

function *vertices(parts) {
  const v = new T.Vector3()
  for (const { shape, matrix } of parts) {
    const positions = shape.attributes.position
    for (let i = 0; i < positions.count; i++)
      yield v.fromBufferAttribute(positions, i).applyMatrix4(matrix)
  }
}

// Compare side profiles in horizontal slices, independent of mesh density.
const silhouettes = new Set()
for (let style = 0; style < 7; style++) {
  const parts = portrait(style)
  const slices = []
  for (const v of vertices(parts)) {
    const height = Math.floor((v.y + .5) * 20)
    slices[height] ??= new T.Box3()
    slices[height].expandByPoint(v)
  }
  silhouettes.add(slices.map(b => [b.min.x, b.max.x, b.max.z].map(n => n.toFixed(3))).join())
  assert.equal(brim(parts), style === 3)
  assert.equal(rims(parts).length, 2)
}
assert.equal(silhouettes.size, 7)
const eyesOpen = parts => parts.some(p => p.effect === 11)
const blink = Array.from({ length: 101 }, (_, i) => eyesOpen(portrait(0, i / 20)))
const closed = blink.indexOf(false)
assert(closed > 0 && blink.includes(true, closed), 'expected open, blink, open')

// The same resident should keep their nightwear throughout the bed transfer
// and dress again on the way out. Use the actual walking and sleeping poses.
const rooms = new Rooms()
const wearer = { ...resident, id: 31 } // cap and glasses
function checkOutfit(night, awake = true) {
  const parts = figure(wearer)
  assert.equal(inPajamas(wearer.visit), night)
  assert.equal(brim(parts), !night)
  assert.equal(rims(parts).length, night ? 0 : 2)
  assert.equal(eyesOpen(parts), awake)
  const top = parts.find(p => p.shape instanceof T.LatheGeometry)
  assert.equal(top.color, night ? pajamaColor(wearer.id) : wearer.clothes)
}
function advanceUntil(ready) {
  for (let i = 0; i < 500 && wearer.visit && !ready(wearer.visit); i++)
    rooms.advance(wearer, .05, wearer.visit.leaving ? 415 : 1365)
  assert(ready(wearer.visit), 'missing change of outfit or pose')
}
rooms.enter(wearer, 1365)
checkOutfit(false)
advanceUntil(v => v && inPajamas(v) && !v.still)
checkOutfit(true)
advanceUntil(v => v?.still && !v.motion)
checkOutfit(true, false)
rooms.leave(wearer)
advanceUntil(v => v?.phase === '准备出门')
checkOutfit(true)
advanceUntil(v => v && !inPajamas(v))
checkOutfit(false)
advanceUntil(v => !v)
checkOutfit(false)

// Ma Yutong's ponytail and both school bag sizes. Use only head vertices
// directly over the bag so the chin in front of it cannot mask a collision.
const door = entrance(home)
for (const age of [3, 8, 13, 30]) {
  const walker = { ...resident, age }
  const dry = figure(walker)
  const headParts = dry.filter(p => p.shape instanceof T.SphereGeometry && p.center.y > .66)
  if (age >= 6) {
    const bag = dry.find(p => p.center.x < -.08 && p.center.y < .6 && p.size.y > .2 && p.size.z > .18)
    assert(bag, 'missing backpack')
    const { min, max } = box(bag)
    let bottom = Infinity
    for (const v of vertices(headParts))
      if (v.x > min.x && v.x < max.x && v.z > min.z && v.z < max.z) bottom = Math.min(bottom, v.y)
    assert(Number.isFinite(bottom) && bottom > max.y, 'backpack overlaps head or hair at age ' + age)
  }

  // The pole must remain inside the palm and clear of the ears and cap
  // as the umbrella closes. Use the same stride with and without rain.
  const outside = Math.max(...headParts.map(p => box(p).max.z))
  assert(outside > 0)
  let previous = Infinity
  for (const gap of [2.5, 1.5, 1.35, .6]) {
    const wet = figure({ ...walker, ...street(home, door.x, door.z + gap) }, true)
    const shaft = wet.find(p => p.kind === 'c' && p.size.y > .6)
    const palm = wet.find(p => p.kind === 'orb' && p.effect === 12 && p.center.z > .1)
    const cloth = wet.find(p => p.shape.type === 'BufferGeometry' && p.center.z > .2)
    assert(shaft && palm && cloth)
    assert(box(shaft).containsPoint(palm.center), 'umbrella slipped out of hand')
    assert(box(shaft).min.z > outside, 'umbrella touches head at age ' + age)
    assert(cloth.size.x > 0 && cloth.size.x < previous, 'canopy failed to fold at the door')
    if (gap === .6) assert(box(cloth).min.z > outside, 'folded cloth touches head')
    previous = cloth.size.x
  }
}
// The canopy briefly sweeps below the bill of the school cap. Check the
// tips and cloth in the cap's local ellipsoid throughout that movement.
for (const age of [7, 17]) {
  for (let i = 0; i <= 20; i++) {
    const q = { ...resident, id: 31, age, ...street(home, door.x, door.z + 1.33 + i * .01) }
    const parts = figure(q, true)
    const bill = parts.find(p => p.kind === 'orb' && p.center.x > .1 && p.size.z > 4 * p.size.y)
    assert(bill)
    const crown = parts.filter(p => p.shape instanceof T.SphereGeometry && p.center.y > .8 &&
      p.shape.parameters.thetaLength < Math.PI).sort((a, b) => b.size.z - a.size.z)[0]
    assert(crown)
    const edges = parts.filter(p => (p.shape.type === 'BufferGeometry' && p.center.z > .2) ||
      (p.kind === 'soft' && p.center.y > .75))
    assert(edges.length > 0)
    const tri = new T.Triangle(), origin = new T.Vector3(), nearest = new T.Vector3()
    for (const cap of [crown, bill]) for (const { shape, matrix } of edges) {
      const { index, attributes: { position } } = shape
      const local = cap.matrix.clone().invert().multiply(matrix)
      const read = (v, j) => v.fromBufferAttribute(position, index?.getX(j) ?? j).applyMatrix4(local)
      for (let j = 0; j < (index?.count ?? position.count); j += 3) {
        read(tri.a, j)
        read(tri.b, j + 1)
        read(tri.c, j + 2)
        tri.closestPointToPoint(origin, nearest)
        assert(nearest.length() > .5, 'folding umbrella hits cap at age ' + age)
      }
    }
  }
}

// A swinging or raised arm must still pass through the centre of the band.
const person = { ...resident, id: 20 }
const poses = []
for (const waiting of [false, true]) {
  person.speed = waiting ? 0 : 1
  person.action = waiting ? '等候过街' : '步行'
  for (let i = 0; i < 60; i++) {
    person.walk = i / 10
    const parts = draw(() => pedestrian(k, person, 1, false, i / 10))
    const band = parts.find(p => p.kind === 'pole' && p.center.z < -.06 && p.size.x > .09 &&
      p.size.x < .11 && p.size.y < .03)
    assert(band, 'missing watch')
    const axis = new T.Vector3().setFromMatrixColumn(band.matrix, 1).normalize()
    assert(parts.some(p => {
      if (p.kind !== 'c' || Math.abs(p.size.x - band.size.x) > .015) return false
      const local = band.center.clone().applyMatrix4(p.matrix.clone().invert())
      return Math.hypot(local.x, local.z) < .001 && Math.abs(local.y) < .3 &&
        Math.abs(axis.dot(new T.Vector3().setFromMatrixColumn(p.matrix, 1).normalize())) > .999
    }), 'watch detached from forearm')
    if (waiting) poses.push(band.center.y)
  }
}
assert(Math.max(...poses) - Math.min(...poses) > .09, 'wrist did not lift and lower')
console.log('PASS hairstyles, blink, nightwear, glasses, backpacks, folding umbrellas and watch')
