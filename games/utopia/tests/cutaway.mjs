// Exercise the same data, instances, projections and hit tests as the browser UI.
import assert from 'node:assert/strict'
import { Simulation } from '../src/simulation.ts'
import { sample } from '../src/city.ts'
import { Section } from '../src/sectionView.ts'
import { hasSection, roomsOf } from '../src/sectionRooms.ts'
import { room } from '../src/interiors.ts'
import { unitCount } from '../src/units.ts'
import { design } from '../src/designs.ts'
const w = new Simulation(sample(), 1016)
for (let step = 0; step < 90; step++) w.step(0.15)
const all = w.lots.filter(hasSection)
const live = all.filter(room)
const types = new Set(all.map((l) => l.kind))
const forms = new Map()
for (const l of all) {
  const key = l.kind + (l.kind === 'shop' || l.kind === 'flats' ? design(l) : '')
  if (!forms.has(key)) forms.set(key, l)
  assert.ok(!hasSection({ ...l, growth: { progress: 0.38 } }))
}
assert.equal(types.size, 18)
assert.ok(!w.lots.some((l) => l.kind === 'garden' && hasSection(l)))
const start = performance.now()
let cases = 0,
  views = 0,
  picks = 0
for (const l of forms.values()) {
  const view = new Section(l)
  for (let j = 0; j < unitCount(l); j++) {
    view.select(j)
    for (let f = 0; f < roomsOf(l).length; f++) {
      view.level(f)
      for (let r = 0; r < 6; r++) {
        view.turn = r % 4
        view.plan = r === 4
        view.low = r === 5
        const width = r >= 4 ? 390 : 1440,
          height = r >= 4 ? 844 : 900
        view.prepare(w, 0, width, height, true)
        for (const k of [view.model, view.peopleKit]) {
          for (const b of k.buckets.values())
            assert.ok(
              b.mat.every(Number.isFinite) && b.col.every(Number.isFinite) && b.fx.every(Number.isFinite),
            )
        }
        assert.ok(view.cam.projectionMatrix.elements.every(Number.isFinite))
        const present = [...(w.rooms.blocks.get(l.id) ?? [])].filter(({ visit: v }) =>
          v && !v.waiting && v.unit === j && (v.floor ?? 0) === f)
        if (!room(l)) assert.equal(present.length, 0)
        assert.equal(view.people.length, present.length)
        for (const person of view.people) {
          assert.ok(w.rooms.blocks.get(l.id).has(person.p))
          assert.equal(person.p.visit.unit, j)
          assert.equal(person.p.visit.floor ?? 0, f)
          assert.ok(Math.abs(person.head.x) < 1 && Math.abs(person.head.y) < 1)
          assert.ok(
            view.pick((person.head.x + 1) * 0.5 * width, (1 - person.head.y) * 0.5 * height, width, height),
          )
          picks++
        }
        views++
      }
      cases++
    }
  }
  view.dispose()
}
const cafe = new Section(w.lots.find((l) => l.id === 19))
cafe.prepare(w, 0, 1920, 1080, true)
assert.ok(cafe.people.length >= 2)
const q = cafe.people[0]
assert.equal(cafe.pick((q.head.x + 1) * 960, (1 - q.head.y) * 540, 1920, 1080), q.p)
assert.equal(cafe.pick(0, 0, 1920, 1080), null)
cafe.hot = q.p
const t = w.t
w.speed = 0
w.step(1)
assert.equal(w.t, t)
w.speed = 1
w.step(0.2)
assert.ok(w.t > t)
cafe.prepare(w, 0.2, 1920, 1080)
cafe.dispose()
console.log({
  lots: w.lots.length,
  cutaways: all.length,
  simulated: live.length,
  illustrated: all.length - live.length,
  types: types.size,
  forms: forms.size,
  cases,
  views,
  picks,
  ms: Math.round(performance.now() - start),
})
console.log('PASS all floor plans, units, corner views, plan, cutaway, live occupants and projection')
