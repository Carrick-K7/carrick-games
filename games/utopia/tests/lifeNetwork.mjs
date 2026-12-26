import assert from 'node:assert/strict'
import { sample } from '../src/city.ts'
import { Simulation } from '../src/simulation.ts'
import { routine } from '../src/routines.ts'
import { socialPage } from '../src/social.ts'
import { parse, restoreCity, snapshot } from '../src/save.ts'

const city = new Simulation(sample(), 480, 0)
const data = city.life.snapshot()
const rider = city.people.find((p) => city.fleet.eligible(city, p))
const ride = city.hail(rider)
assert(rider && ride)
const truck = city.breakfast.truck
const guest = city.breakfast.guest
const commuter = city.people.find((p) => p.gate && p !== rider)
const previous = commuter.home
const home = city.life.homes(city, commuter.id).find((l) => l.z > -150)
assert(home)
city.life.move(city, commuter.id, home.id)
assert.equal(commuter.home, home)
assert(!commuter.gate && !commuter.ride && commuter.visit?.l !== previous)
assert.equal(rider.cab, ride)
assert.equal(ride.ev.order.p, rider)
assert.equal(city.breakfast.truck, truck)
assert.equal(city.breakfast.guest, guest)
city.resettle([rider.id])
assert(!rider.cab && !ride.ev.order)

const w = new Simulation(sample(), 480, 0)
const first = w.life.featured(w)
const partner = w.life.suitor(w, first)
w.life.meet(w, first)
assert.match(socialPage(w, first), /<i>恋人<\/i>/)
w.social.day = 5
w.setTime(1439.998)
w.setTime(2)
w.setTime(1439.998)
w.locked = true
w.step(0.07)
assert.equal(w.life.quarter, 0)
w.locked = false
w.step(0.07)
assert.equal(w.life.quarter, 1)
const date = w.social.calendar.get(first)
assert(date?.b && date === w.social.calendar.get(partner.id))
assert(!date.met)
w.setTime(date.end - 1)
w.step(0.06)
assert(date.met)
assert(w.social.memories.get(first).some((r) => r[3] === partner.id && r[5] === 1))
assert(w.social.memories.get(partner.id).some((r) => r[3] === first && r[5] === 1))
w.setTime(1439.998)
w.step(0.07)
assert.equal(w.life.quarter, 2)
assert(w.life.events.some((e) => e.kind === 'reunion' && e.ids.includes(first)))
w.setTime(0)
w.life.advance(w, 2)
const baby = w.profiles[w.life.children(first)[0]]
assert(baby && w.people.includes(baby))
assert.equal(baby.age, 0)
assert(baby.home === partner.home && baby.hidden && !baby.route.length && baby.visit?.l === baby.home)
assert.equal(w.schedule(baby).place, baby.home)
const loaded = restoreCity(parse(JSON.stringify(snapshot(w, new Set(), 2, false))))
const newborn = loaded.profiles[baby.id]
assert(newborn.hidden && newborn.visit?.l === newborn.home)
console.log('PASS household moves preserve other bookings, paired dates, real midnight and newborn residence')

// A three-person family in a small city exercises missing addresses, school
// changes and whole-household relocation without spare housing elsewhere.
data.quarter = 24
data.rows[0][1] = 1
data.rows[1][1] = 0
data.rows[0][3] = data.rows[1][3] = 1
const id = data.rows.length
data.rows.push([0, -1, 0, 0, 1, 0, -1, -1, 0, 1])
const site = (...ids) => sample().filter((l) => ids.includes(l.id))
const u = new Simulation(site(2198, 64001, 2235), 0, 0, undefined, undefined, [], undefined, data)
const p = u.profiles[id]
const family = [u.profiles[0], u.profiles[1], p]
const together = () => family.every((f) => f.home === p.home && u.people.includes(f))
assert(together() && p.school?.kind === 'campus')
assert.match(socialPage(u, 0), /<i>配偶<\/i>/)
assert.match(socialPage(u, 0), /<i>子女<\/i>/)
assert.match(socialPage(u, id), /<i>父母<\/i>/)
assert.match(socialPage(u, id), /<i>同住<\/i>/)
assert.equal(p.work, p.home)
assert.equal(p.job, '小学生')
assert(!p.gate && !u.social.calendar.has(id) && !u.social.buddies.has(id) && !u.drivers.owners.has(id))
assert.equal(routine(p, 600, false, 6).place, p.home)
const walkTo = (l) => {
  let walked = false
  for (let i = 0; i < 5000 && p.at !== l; i++) {
    u.t += 0.075
    u.walk(p, 0.075)
    if (!p.hidden && p.route.length) {
      walked = true
      assert(!u.hail(p) && !p.cab)
    }
  }
  assert(walked && p.at === l && p.hidden)
}
u.minutes = 495
walkTo(p.school)
assert.equal(p.action, '上课中')
u.minutes = 990
walkTo(p.home)
assert.equal(p.visit.l, p.home)
u.setTime(720)
u.connect(site(608, 575))
assert(together() && p.home.id === 608 && p.school.kind === 'library')
assert(p.at === p.school && p.visit?.l === p.school && !p.visit.employee)
const library = p.school
const small = site(608)[0]
small.h = 3
u.connect([small, library])
assert(family.every((f) => !f.home && !f.visit && !u.people.includes(f)))
assert.deepEqual(u.social.family.get(id), [0, 1])
u.connect(site(22, 5))
assert(together() && p.school.kind === 'shell' && p.at === p.school)
u.connect(site(22))
assert(!p.school && p.at === p.home && p.visit?.l === p.home)
u.connect(site(608, 575))
u.life.advance(u, 24)
assert.equal(p.job, '中学生')
assert.equal(p.age, 12)
assert(p.school && p.work === p.home)
u.life.advance(u, 24)
assert.equal(p.age, 18)
assert(!p.school && p.work === u.jobs[0] && p.job === '图书管理员')
assert(u.social.family.get(id).includes(0))
console.log('PASS child walk to class, return, read, wait for housing, relocate, study at home and graduate')
