import assert from 'node:assert/strict'
import { fresh, restoreCity, parse, snapshot } from '../src/save.ts'
import { sampleAt } from '../src/curves.ts'
import { spaces } from '../src/parking.ts'
import { finishes } from '../src/coupe.ts'

const reload = (w) => restoreCity(parse(JSON.stringify(snapshot(w, new Set(), 2, true))))
let w = restoreCity(fresh())
assert.equal(w.coupe.owned, false)
assert(w.coupe.garage(w, 0))
w.coupe.active = true
w.coupe.color = finishes[2]
const bay = w.coupe.bay
const slot = spaces[bay]
assert(w.parking.taken.has(slot))
w = reload(w)
const car = w.coupe
assert.equal(car.bay, bay)
assert.equal(car.color, finishes[2])
assert.equal(car.active, false)
assert(w.parking.taken.has(slot))
car.active = true
assert.equal(car.park(w), '自动出库')
assert(!w.parking.taken.has(slot))
assert(w.parking.active.has(slot.garage))
const phases = new Set()
for (let i = 0; i < 600 && car.assist; i++) {
  phases.add(car.assist.phase)
  w.step(0.05)
}
assert.equal(car.assist, undefined, car.message)
assert.deepEqual([...phases], ['back', 'exit'])
assert.equal(car.bay, -1)
assert(car.distance > 1)
const distance = car.distance
const heading = car.a
car.gas = 1
car.wheel = 0.45
w.step(0.4)
assert(car.speed > 0, car.message)
assert(car.distance > distance)
assert(car.steer > 0)
assert.notEqual(car.a, heading)
car.gas = 0
car.wheel = 0
car.handbrake = true
w.step(0.3)
assert(car.braking)
assert.equal(car.speed, 0)

// A short reverse within the bay releases the space until manual parking confirms it.
const manual = restoreCity(fresh())
const driver = manual.coupe
assert(driver.garage(manual, 0))
driver.active = true
const original = driver.bay
driver.gas = -1
manual.step(0.35)
assert(driver.speed < 0, driver.message)
assert.equal(driver.bay, -1)
assert(!manual.parking.taken.has(spaces[original]))
driver.handbrake = true
driver.gas = 0
manual.step(0.2)
assert.equal(driver.speed, 0)
assert.match(driver.park(manual), /泊车完成/)
assert.equal(driver.bay, original)
assert.equal(driver.parks, 1)
assert(manual.parking.taken.has(spaces[original]))
assert(!manual.parking.active.has(spaces[original].garage))
assert.deepEqual(reload(manual).coupe.save(), driver.save())

// Start at the lane marker and verify that cancelling releases the reserved bay.
const arrival = restoreCity(fresh())
const visitor = arrival.coupe
Object.assign(visitor, sampleAt(slot.incoming, 0), { owned: true, active: true })
assert.equal(visitor.park(arrival), '自动入库')
const reserved = visitor.assist.slot
assert(arrival.parking.taken.has(reserved))
assert.match(visitor.park(arrival), /手动驾驶/)
assert(!arrival.parking.taken.has(reserved))
assert(!arrival.parking.active.has(reserved.garage))
assert.equal(visitor.park(arrival), '自动入库')
const entry = new Set()
for (let i = 0; i < 600 && visitor.assist; i++) {
  entry.add(visitor.assist.phase)
  arrival.step(0.05)
}
assert.equal(visitor.assist, undefined, visitor.message)
assert.deepEqual([...entry], ['in', 'park'])
assert.equal(visitor.parks, 1)
assert.equal(spaces[visitor.bay], reserved)
assert(arrival.parking.taken.has(reserved))
assert(!arrival.parking.active.has(reserved.garage))
console.log('Coupe garage, assisted parking, steering, braking and manual parking passed')

// A departing resident already holds the aisle. The player's request gets
// the next turn, waits for the through lane, then exits parallel to traffic.
const busy = restoreCity(fresh())
busy.step(16)
const queued = busy.coupe
assert(queued.garage(busy, 0))
queued.active = true
assert.match(queued.park(busy), /排队/)
busy.step(40)
assert.equal(queued.bay, -1)
assert.equal(queued.queued, false)
assert(!queued.assist)
assert.equal(queued.a, slot.garage.p.a)
queued.active = false
busy.step(16)
assert(queued.bay >= 0)
assert(busy.parking.taken.has(spaces[queued.bay]))
