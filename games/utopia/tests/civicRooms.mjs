import assert from 'node:assert/strict'
import { fresh, restoreCity, parse, snapshot } from '../src/save.ts'
import { planServices } from '../src/civicPanel.ts'
import { civicKinds } from '../src/city.ts'
import { counterService } from '../src/venues.ts'
import { room, walkable } from '../src/interiors.ts'
import { Street, BlockGrid } from '../src/street.ts'
const w = restoreCity(fresh())
w.connect(planServices(w))
w.minutes = 620
const player = new Street(w, new BlockGrid())
for (const k of civicKinds) {
  const l = w.lots.find((l) => l.kind === k)
  assert(room(l))
  player.arrive(l)
  assert.equal(player.building, l)
  assert(walkable(l, 0, 1.3))
  assert(!walkable(l, -1.77, 0.78))
  assert(!walkable(l, -0.88, -0.86))
  if (k === 'hospital') assert(!walkable(l, 2.56, -0.15))
  assert.match(w.rooms.order(l, w.minutes), /已受理/)
  w.step(4.5)
  assert(w.coupe.stamps.includes(counterService[k]))
  assert.match(w.rooms.message, /集章/)
  player.leave()
  assert.equal(player.mode, 'walk')
}
assert(w.services.state.calls.some((c) => c.kind === 'fire' && c.exercise))
const saved = snapshot(w, new Set(), 2, true)
const loaded = restoreCity(parse(JSON.stringify(saved)))
assert.deepEqual(loaded.coupe.stamps, w.coupe.stamps)
assert.equal(w.coupe.stamps.length, 4)
console.log('Civic visits passed', loaded.coupe.stamps)
