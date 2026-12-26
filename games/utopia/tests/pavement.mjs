import assert from 'node:assert/strict'
import { offset, sampleAt } from '../src/curves.ts'
import { IX, IZ, arcLen, deckY, lead, ramp, rampLen } from '../src/express.ts'
import { DriveSurface } from '../src/freeRoad.ts'
import { createRoadNetwork } from '../src/map.ts'
import { garages, spaces } from '../src/parking.ts'

const network = createRoadNetwork()
const surface = new DriveSurface(network)
const road = 0.108
assert.equal(spaces.length, 50)
for (const s of spaces) {
  const bay = { ...sampleAt(s.stop, s.stop.span), y: 0.213 }
  const label = s.garage.name + '停车场'
  const hit = surface.footprint(bay)
  assert.equal(hit?.name, label, label + s.slot)
  assert.ok(Math.abs(hit.y - bay.y) < 1e-6)
  for (const path of [s.incoming, s.stop, s.exit]) {
    for (let i = 0; i <= 60; i++) {
      const pose = sampleAt(path, (path.span * i) / 60)
      assert.ok(surface.footprint({ ...pose, y: road }), label + s.slot + ' at ' + i)
    }
  }
}

for (const { p } of garages) {
  assert.ok(surface.footprint({ ...p, y: road }))
  const curb = offset(p, p.a, 0, 2.75)
  assert.ok(surface.ground(curb, road))
  assert.equal(surface.footprint({ ...curb, a: p.a, y: road }), undefined)
  assert.equal(surface.ground(offset(p, p.a, 0, 4), road), undefined)
}

const crossing = { x: IX, z: IZ }
for (const [a, y] of [[0, road + deckY(0)], [Math.PI / 2, road]]) {
  assert.equal(surface.footprint({ ...crossing, a, y })?.y, y)
}
assert.equal(surface.ground(crossing, road + deckY(0) / 2), undefined)
for (let i = 0; i < 4; i++) {
  for (let j = 0; j <= 200; j++) {
    const d = (rampLen * j) / 200
    const pose = ramp(i, d)
    const y = road + pose.y
    const hit = surface.footprint({ ...pose, y })
    assert.ok(hit, 'ramp ' + i + ' at ' + j)
    if (d >= lead && d <= lead + arcLen) assert.ok(Math.abs(hit.y - y) < 0.04)
  }
}

const rotaries = network.nodes.filter((n) => n.rotary)
assert.ok(rotaries.length)
for (const { center } of rotaries) {
  assert.equal(surface.ground(center, road), undefined)
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16
    const pose = { ...offset(center, a, 0, 4.6), a, y: road }
    assert.equal(surface.footprint(pose)?.name, '环岛')
  }
}
