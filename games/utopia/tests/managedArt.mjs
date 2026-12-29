import assert from 'node:assert/strict'
import { carPanel } from '../src/skywalk.ts'
import { Box3, Matrix4, ShaderMaterial } from 'three'
import { Kit, labels, shapes } from '../src/kit.ts'
import { createRoadNetwork, green, greenEnd, phase, nodes, signalized } from '../src/map.ts'
import { trafficSample, emptyMobility, parseMobility } from '../src/mobility.ts'
import { bridges, bridgesFor, crossOnDeck, crossOnFoot, deck, protectedRoad } from '../src/bridges.ts'
import { liftY } from '../src/stationAccess.ts'
import { bridgeCars } from '../src/bridgeModels.ts'
import { districtStreets } from '../src/districtArt.ts'
import { signals } from '../src/landscape.ts'
import { BlockGrid, Street, canWalk } from '../src/street.ts'
import { sampleAt, eastWest } from '../src/curves.ts'
import { dist } from '../src/math.ts'

const material = new ShaderMaterial()
const streets = new Kit(material, false, true)
const live = new Kit(material, true)
const blocks = new BlockGrid()
const { roads, mobility } = trafficSample()
mobility.bridges.push({ x: 390, z: -484 })
mobility.signals.push({ x: 480, z: -544, mode: 'north' })
function city(config) {
  const mobility = parseMobility(config, roads, [], [])
  const network = createRoadNetwork(roads, mobility)
  return { network, roads, mobility, lots: [], cars: [], t: 0, walker: null }
}
function build(w) {
  streets.reset()
  districtStreets(streets, w)
  blocks.overlay = new BlockGrid(streets)
  streets.flush()
  const signs = []
  for (const b of streets.buckets.values()) {
    assert(b.mat.every(Number.isFinite))
    if (b.kind !== 'plane') continue
    for (let i = 0; i < b.fx.length; i += 4) {
      const label = labels[b.fx[i + 1]]
      assert(label, 'undefined road sign')
      signs.push(label)
    }
  }
  return signs
}
const w = city(mobility)
const signs = build(w)
const count = Object.keys(shapes).length
const managed = bridgesFor(w.network).filter((b) => b.n.custom)
assert.equal(managed.length, 4)
assert.equal(new Set(managed.map((b) => b.name)).size, managed.length)
assert.equal(signs.filter((s) => s === '潮汐天桥').length, 4 * managed.length)
assert.equal(signs.filter((s) => s === '潮汐快速路').length, 2)
assert.equal(signs.filter((s) => s === '潮汐高架').length, 2)
assert.equal(bridges.length, 5, 'a custom city changed the original map')
const rapid = w.network.edges.find((e) => e.custom && e.rapid)
const raised = w.network.edges.find((e) => e.raised)
assert(rapid && raised)
const clear = (p) => canWalk(p, w, blocks)
for (let d = 0; d < rapid.span; d += 0.25) {
  assert(!clear(sampleAt(rapid, d)))
  if (d > 5.75 && d < rapid.span - 5.75)
    for (const side of [-3.94, 3.94]) assert(clear(sampleAt(rapid, d, side)), 'rapid pavement at ' + d)
}
for (const side of [-3.94, 3.94]) {
  for (let x = 383; x < 397; x += 0.15)
    assert(clear({ x, z: -484 + side }), 'mid-block crossing blocked its through pavement')
}
let trips = 0
for (const b of managed) {
  live.reset()
  bridgeCars(live, 3.4, b.n.center, w.network)
  // Measure both layers of the chamfered floor in world space. The deck
  // centre alone no longer identifies the point supporting a rider.
  const panels = live.buckets.get(carPanel)
  const geometry = shapes[carPanel]
  geometry.computeBoundingBox()
  const levels = []
  for(let i=0; i<panels.mat.length; i+=16){
    const m = new Matrix4().fromArray(panels.mat,i)
    const box = new Box3().copy(geometry.boundingBox).applyMatrix4(m)
    levels.push({x:m.elements[12],z:m.elements[14],box})
  }
  for (const lift of b.lifts) {
    assert(!clear(lift))
    const parts = levels.filter(p=>Math.hypot(p.x-lift.x,p.z-lift.z)<1e-5)
      .map(p=>p.box).sort((a,b)=>a.min.y-b.min.y)
    assert.equal(parts.length,3)
    const [base,tread,roof] = parts
    assert(Math.abs(tread.max.y-liftY(lift,3.4))<1e-5)
    assert(tread.max.x-tread.min.x>=1.35 && tread.max.z-tread.min.z>=1.35)
    assert(Math.abs(tread.min.y-base.max.y+.004)<1e-5)
    assert(Math.abs(base.min.y-liftY(lift,3.4)+.112)<1e-5)
    assert(roof.min.y-tread.max.y>1.48)
    for (const yaw of [0, Math.PI / 2]) {
      const { from, route } = crossOnFoot(b, lift, yaw)
      const end = route.at(-1)
      assert(clear(from) && clear(end))
      const resident = []
      assert(crossOnDeck(b.n.id, from, end, resident, w.network))
      assert.equal(resident[0].shaft, lift)
      assert(!crossOnDeck(b.n.id, from, end, []), 'bridge leaked into another city')
      const s = new Street(w, blocks)
      Object.assign(s, from, { yaw })
      s.scan()
      assert.equal(s.bridgeDoor, b)
      s.crossRoad(b)
      let high = 0
      for (let tick = 0; tick < 550 && s.guide; tick++) {
        w.t += 0.04
        s.step(0.04, new Set())
        high = Math.max(high, s.y)
        if (protectedRoad(s, w.network)) assert(s.y > deck + 0.8)
      }
      assert(!s.guide && dist(s, end) < 0.01 && high > deck + 0.8)
      trips++
    }
  }
}

// Lamps match the graph's amber cutoff and per-junction phase, including
// the arm of an elevated shortcut, which is absent from pedestrian routes.
let lampChecks = 0
for (const n of w.network.nodes.filter((n) => n.custom && n.timing)) {
  for (let t = 0; t < 26; t += 0.5) {
    live.reset()
    signals(live, t, (v) => v === n, w.network)
    const colors = live.buckets.get('c').col
    assert.equal(colors.length, n.drives.length * 3)
    n.drives.forEach((id, j) => {
      const axis = eastWest(n, w.network.nodes[id])
      const lit = green(n, t, axis, w.network)
      const amber = phase(n, t) > greenEnd(n, axis, w.network) - 1.15
      const color = colors.slice(j * 3, j * 3 + 3).reduce((v, c) => v * 256 + Math.round(255 * c), 0)
      assert.equal(color, lit ? (amber ? 0xffab1c : 0x14d985) : 0xf43724)
      lampChecks++
    })
  }
}
assert(lampChecks > 400)
// Original-city junctions share node identity between saves but may have
// different signal programs. Switching cities must not mutate their lights.
const oldLight = nodes.find((n) => signalized(n) && !n.footbridge && n.drives.length >= 3)
const override = createRoadNetwork([], {
  ...emptyMobility(),
  signals: [{ ...oldLight.center, mode: 'north' }],
})
function oldColors(network) {
  live.reset()
  signals(live, 6.5 - oldLight.id * 2.1, (n) => n === oldLight, network)
  return live.buckets.get('c').col.slice()
}
const original = oldColors()
assert.notDeepEqual(oldColors(override), original)
assert.deepEqual(oldColors(w.network), original)
assert(clear(sampleAt(raised, 3.94)), 'closed the zebra at the high road entrance')
assert(!clear(sampleAt(raised, 8)), 'walked into the uphill ramp')
assert(!clear(sampleAt(raised, 20)), 'walked through a supporting column')
assert(!clear(sampleAt(raised, 60)), 'rapid road below an overpass lost its protection')
for (const d of [56.06, 63.94]) assert(clear(sampleAt(raised, d)))
const ramp = new Street(w, blocks)
const entry = sampleAt(raised, 4.4)
Object.assign(ramp, entry, { yaw: entry.a - Math.PI / 2, y: 1 })
ramp.step(0.85, new Set(['KeyW']))
assert(dist(ramp, raised.a.center) <= 5.24, 'first-person movement entered a vehicle ramp')
const underpass = city({ ...mobility, rapid: [] })
build(underpass)
const below = underpass.network.edges.find((e) => e.custom && e.a.x === rapid.a.x && e.a.z === rapid.a.z && e.b.x === rapid.b.x)
assert(below)
// Walk along both actual pavements and traffic lanes. A lamp beside the
// carriageway remains a legitimate obstacle at the outer edge of the kerb.
for (let d = 50; d < 70; d += 0.14)
  for (const side of [-3.94, -1.44, 0, 1.44, 3.94])
    assert(canWalk(sampleAt(below, d, side), underpass, blocks), 'blocked road below the bridge')
const walk = new Street(underpass, blocks)
const start = sampleAt(below, 55, 3.94)
Object.assign(walk, start, { yaw: start.a - Math.PI / 2, y: 1.12 })
for (let i = 0; i < 120; i++) {
  walk.step(0.05, new Set(['KeyW']))
  assert(walk.y > 1.08 && walk.y < 1.15, 'ground-level walker climbed the road above')
}
assert(dist(walk, start) > 10)
const reset = city(emptyMobility())
assert(!build(reset).includes('潮汐天桥'))
assert.equal(bridgesFor(reset.network).length, bridges.length)
assert(canWalk(sampleAt(raised, 20), reset, blocks))
assert.equal(Object.keys(shapes).length, count, 'new geometries retained on traffic edits')
console.log('PASS editable overpasses, lifts, express barriers, signals and grade separation', { trips, lampChecks })
