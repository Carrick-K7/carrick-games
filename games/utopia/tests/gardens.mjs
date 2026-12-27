import assert from 'node:assert/strict'
import { Box3, Matrix4 } from 'three'
import { built } from '../src/city.ts'
import { balcony } from '../src/balcony.ts'
import { drawGarden, gardenPlan, gardens } from '../src/gardens.ts'
import { Kit, shapes } from '../src/kit.ts'
import { encode, fresh, parse, restoreCity, snapshot } from '../src/save.ts'
import { dwelling, unit, unitCount } from '../src/units.ts'

const w = restoreCity(fresh())
const family = (world, l, j) => world.people.filter(p => p.home === l && p.id % unitCount(l) === j)
const plan = (world, id, j = 0) => {
  const l = world.lots.find(lot => lot.id === id)
  return gardenPlan(l, j, family(world, l, j))
}
const kinds = items => items.map(i => i.kind)
const k = new Kit(null), matrix = new Matrix4()
function bounds(item) {
  k.reset()
  drawGarden(k, [item])
  const box = new Box3()
  for (const { kind, mat } of k.buckets.values()) {
    const geometry = shapes[kind]
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    for (let i = 0; i < mat.length; i += 16)
      box.union(geometry.boundingBox.clone().applyMatrix4(matrix.fromArray(mat, i)))
  }
  return box
}

let units = 0, vacant = 0, decks = 0, total = 0
for (const l of w.lots.filter(l => dwelling(l) && built(l))) for (let j = 0; j < unitCount(l); j++) {
  const u = unit(l, j), d = balcony(l, j)
  const residents = family(w, l, j)
  const items = gardenPlan(l, j, residents)
  assert.equal(items.length > 0, residents.length > 0)
  assert.deepEqual(items, gardenPlan(l, j, residents.slice().reverse()))
  if (!residents.length) vacant++
  if (d) decks++
  units++
  assert.deepEqual(gardenPlan({ ...l, growth: { progress: .8 } }, j, [w.people[0]]), [])
  // Exercise both childhood sizes even in vacant units. Bounds are measured
  // from the instanced meshes, including tripod feet, wheels and handlebars.
  for (const list of [items, ...[0, 9].map(age => gardenPlan(l, j, [{ ...w.people[0], age }]))]) {
    const placed = []
    for (const item of list) {
      const b = bounds(item), id = l.id + '/' + j + ' ' + item.kind
      assert(Math.abs(b.min.y - item.y) < .005, id)
      if (item.y > 1) {
        assert(d && d.y === item.y, id)
        assert(b.min.x > d.x - d.w / 2 && b.max.x < d.x + d.w / 2, id)
        assert(b.min.z > d.z - d.d / 2 && b.max.z < d.z + d.d / 2, id)
      } else {
        assert(b.max.x < u.entry - .72 || b.min.x > u.entry + .72, id)
        assert(b.min.z > u.front + .183 && b.max.z < (u.row ? 3.325 : 3.52), id)
      }
      assert(!placed.some(other => b.intersectsBox(other)), id)
      placed.push(b)
      total++
    }
  }
}
assert.deepEqual([units, vacant, decks], [417, 138, 283])
assert.deepEqual(plan(w, 2057), [])
assert.deepEqual(kinds(plan(w, 2057, 1)), ['scope', 'planter'])
assert(kinds(plan(w, 26, 1)).includes('rack'))
assert(kinds(plan(w, 63)).includes('tools'))
assert(kinds(plan(w, 72)).includes('patio'))

const house = w.lots.find(l => l.id === 2057)
const rendered = (eye, moving, show = true) => {
  k.reset()
  gardens(k, { lots: [house], people: w.people }, { ...house, y: eye }, () => show, moving)
  return [...k.buckets.values()].some(b => b.mat.length)
}
assert(rendered(2))
assert(!rendered(2, house))
assert(!rendered(2, null, false))
assert(!rendered(60))
w.life.meet(w, w.life.featured(w))
w.life.advance(w, 4)
const child = w.people.find(p => p.age === 0)
const id = child.home.id, j = child.id % unitCount(child.home)
const newHome = plan(w, id, j)
assert(kinds(newHome).includes('toy'))
w.stable = true
const saved = restoreCity(parse(encode(snapshot(w, new Set(), 2, true))))
assert(saved.stable)
assert.deepEqual(plan(saved, id, j), newHome)
child.age = 6
assert(kinds(plan(w, id, j)).includes('cycle'))
child.age = 18
assert(!kinds(plan(w, id, j)).includes('toy'))
console.log({ units, vacant, decks, total, childHome: id })
