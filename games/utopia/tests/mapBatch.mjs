import assert from 'node:assert/strict'
import * as T from 'three'
import { building } from '../src/architecture.ts'
import { sample } from '../src/city.ts'
import { Kit } from '../src/kit.ts'
import { MapBatch } from '../src/mapBatch.ts'
import { Simulation } from '../src/simulation.ts'
import { WindowLights } from '../src/windowLights.ts'

const material = new T.ShaderMaterial(), other = new T.ShaderMaterial()
const eye = new T.Vector3(48, 1000, -217)
const k = new Kit(material, false, true)
for (let i = 0; i < 8; i++) {
  k.at(i * 96 + 41, 2, 52, i * .31).grade(i * .03)
  k.control = ([style]) => style === 54 ? 0 : undefined
  for (let j = 0; j < 30; j++) {
    const fx = !i && !j ? 54 : 63
    k.box(j / 4, 1.4, 0, j % 10 ? .15 : 2, .7, .2, 0xd89641 + j, [fx, i, j, 1])
  }
  k.add('round', 0, .2, 1, 3, .1, 1, 0xa38b27, 7)
  k.ball(0, 3, 0, 2, 2, 2, 0x55c86d, 4)
  k.near = true
  k.box(0, 0, 0, .1, .1, .1, 0xffffff)
  k.near = false
}
k.flush()
k.detail(eye, 150)
const tiles = [...k.buckets.values()], originals = k.root.children.slice()
const boards = tiles.filter(b => b.kind === 'round')
for (const b of boards.slice(-3)) b.mesh.material = other
assert(boards.every(b => b.mesh.geometry.name === 'b'))
assert(tiles.some(b => b.mesh.count === 3 && b.cap === 30))
const before = originals.map(m => m.visible)
const camera = new T.OrthographicCamera(-25, 25, 25, -25, 1, 2000)
function clip(x, layer) {
  camera.position.set(x, 1000, 53)
  camera.lookAt(x, 0, 52)
  camera.updateMatrixWorld()
  camera.layers.set(0)
  camera.layers.enable(layer)
  k.clip(camera, layer)
  return new T.Frustum().setFromProjectionMatrix(
    new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
}
clip(41, 1)
const cache = new MapBatch(k.root, tiles)
cache.show(true)
cache.show(true)
const joined = k.root.children.slice(originals.length)
assert.equal(joined.length, 2)
assert.equal(originals.filter(m => m.visible).length, 4, 'controlled tile and three other-material tiles')
for (const batch of joined) {
  const members = tiles.filter(({ mesh, controls, kind }) =>
    before[originals.indexOf(mesh)] && !controls && mesh.material === material &&
    (mesh.geometry.name || kind) === batch.geometry.name)
  assert.equal(batch.material, material)
  assert(batch.frustumCulled && batch.layers.isEnabled(0))
  assert.equal(batch.count, members.reduce((n, { mesh }) => n + mesh.count, 0))
  assert.deepEqual(batch.geometry.index?.array, members[0].mesh.geometry.index?.array)
  for (const key of ['position', 'normal', 'uv'])
    assert.deepEqual(batch.geometry.attributes[key].array, members[0].mesh.geometry.attributes[key].array)
  for (const key of ['instanceMatrix', 'tint', 'fx']) {
    const attr = m => key === 'instanceMatrix' ? m.instanceMatrix : m.geometry.attributes[key]
    const expected = members.flatMap(({ mesh }) => Array.from(attr(mesh).array.subarray(0, mesh.count * attr(mesh).itemSize)))
    assert.deepEqual(Array.from(attr(batch).array), expected)
  }
  for (const [x, layer] of [[41, 1], [713, 2], [425, 3]]) {
    assert(clip(x, layer).intersectsObject(batch))
    assert(camera.layers.test(batch.layers))
    assert(!clip(3000, layer).intersectsObject(batch))
  }
}
cache.show(false)
cache.show(false)
assert.deepEqual(k.root.children, originals)
assert.deepEqual(originals.map(m => m.visible), before)
cache.show(true)
assert(joined.every(m => m.parent === k.root))
let released = 0
for (const batch of joined) {
  for (const resource of [batch, batch.geometry]) resource.addEventListener('dispose', () => released++)
}
material.addEventListener('dispose', () => assert.fail('shared material released'))
cache.dispose()
cache.dispose()
assert.equal(released, joined.length * 2)
assert.deepEqual(k.root.children, originals)
assert.deepEqual(originals.map(m => m.visible), before)

// Exercise the renderer's opt-in path on the sample city, including real
// switched windows and changing detail levels between reflection captures.
const world = new Simulation(sample(), 1230), lights = new WindowLights()
const town = new Kit(material, false, true)
for (const l of world.lots) if (!l.growth) lights.draw(town, l, building)
town.flush()
lights.bind(town)
lights.update(world)
const home = lights.circuits.find(c => c.lot.id === 2057 && c.unit === 1)
const lit = () => home.panes.map(({ target, index }) => target.getX(index))
const original = town.root.children.slice()
function totals() {
  const visible = town.root.children.filter(m => m.visible && m.count)
  let instances = 0, triangles = 0
  for (const m of visible) {
    instances += m.count
    triangles += m.count * (m.geometry.index ?? m.geometry.attributes.position).count / 3
  }
  return { draws: visible.length, instances, triangles }
}
town.detail(eye, 150)
const raw = totals()
town.batchOverview()
const merged = totals()
assert(merged.draws < raw.draws / 3)
assert.equal(merged.instances, raw.instances)
assert.equal(merged.triangles, raw.triangles)
const batches = town.root.children.slice(original.length)
const old = lit()
world.rooms.switch(home.lot, home.unit, world.minutes)
lights.update(world)
assert.notDeepEqual(lit(), old)
for (const { target } of home.panes)
  assert(town.root.children.some(m => m.visible && m.geometry.attributes.fx === target))
for (const dist of [0, 43, 87, 150]) {
  town.detail(eye, dist)
  town.batchOverview()
  assert.deepEqual(totals(), merged)
  assert(batches.every(m => m.parent === town.root))
}
town.detail(new T.Vector3(home.lot.x, 2, home.lot.z), 150)
town.batchOverview()
assert.deepEqual(town.root.children, original)
town.detail(eye, 150)
town.batchOverview()
assert(batches.every(m => m.parent === town.root))
town.flush()
assert.deepEqual(town.root.children, original)
town.detail(eye, 150)
town.batchOverview()
assert.deepEqual(totals(), merged)
assert(batches.every(m => !m.parent))
town.reset()
town.box(0, 0, 0, 2, 2, 2, 0xfffece)
town.flush()
town.detail(eye, 150)
town.batchOverview()
assert.deepEqual(totals(), { draws: 1, instances: 1, triangles: 12 })
console.log('PASS map batches, transformed prefixes, clipping, switching and rebuilding', { raw, merged })
