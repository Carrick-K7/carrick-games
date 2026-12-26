import assert from 'node:assert/strict'
import { mock } from 'node:test'
import { Simulation } from '../src/simulation.ts'
import { sample } from '../src/city.ts'
import { clockRate, rand } from '../src/math.ts'
import { snapshot, parse, restoreCity } from '../src/save.ts'
import { unitCount } from '../src/units.ts'

let w = new Simulation(sample(), 0)
const weather = mock.method(Math, 'random', rand(8171))
let social = w.social
const founders = w.people.length
assert.equal(founders, 536)
const initialPairs = new Map(social.buddies)
const home = new Map(w.people.map((p) => [p.id, p.home.id]))
let rain = 0,
  changed = 0,
  indoorMeetings = 0,
  total = 0,
  weekend = 0,
  reunions = 0,
  journeys = 0,
  baristas = 0
const resume = process.argv.includes('--resume')
const meetings = new Set()
for (let day = 1; day <= 7; day++) {
  const calendar = new Set()
  for (let m = 0; m < 1440; m++) {
    w.step(1 / clockRate)
    if (m === 5) {
      assert.equal(social.day, day)
      assert.equal(w.breakfast.day, day)
      for (const e of social.events) {
        for (const p of [e.a, e.b].filter(Boolean)) {
          assert(!calendar.has(p.id))
          calendar.add(p.id)
          if (day < 6) assert(!p.gate)
          if (p === w.breakfast.guest) assert(e.start >= 578)
          if (day >= 6 && p.gate) weekend++
        }
      }
    }
    if (m % 5 === 0) {
      for (const p of w.people) {
        if (p.cab || p.ride || p === w.trip.owner) {
          assert(!p.at && !p.visit && !w.rooms.visitors.has(p))
          if (p.cab) assert(!p.ride && p !== w.trip.owner)
          if (p.ride) journeys++
        }
        if (p.visit) {
          assert.equal(p.at, p.visit.l)
          if (p === w.breakfast.worker && p.visit.employee) baristas++
        }
        const kin = social.family.get(p.id) ?? []
        for (const id of kin) {
          const q = w.profiles[id]
          const sameDoor = q.home === p.home && p.id % unitCount(p.home) === q.id % unitCount(q.home)
          assert(sameDoor || w.life.kin(p.id).includes(id))
          if (w.life.household(w, p.id).includes(id)) assert(sameDoor)
          assert.notEqual(social.buddies.get(p.id), id)
        }
      }
    }
    if (m === 1138) {
      const data = JSON.stringify(snapshot(w, new Set(), 2, true))
      const resumed = restoreCity(parse(data))
      assert.deepEqual(resumed.social.snapshot(), social.snapshot(), 'calendar after reload')
      assert.deepEqual(resumed.social.family, social.family)
      const births = w.life.events.filter((e) => e.kind === 'birth').length
      assert.equal(resumed.people.length, founders + births)
      assert.equal(new Set(resumed.people.map((p) => p.id)).size, founders + births)
      assert.deepEqual(resumed.life.snapshot(), w.life.snapshot())
      assert.equal(resumed.life.quarter, day - 1)
      console.log('snapshot', day, data.length)
      if (resume) {
        w = resumed
        social = w.social
      }
    }
    if (m === 1400) {
      const events = social.events,
        pairs = events.filter((e) => e.b),
        wet = events.filter((e) => e.wet),
        met = pairs.filter((e) => e.met)
      for (const e of met) {
        const key = [e.a.id, e.b.id].sort().join(':')
        if (meetings.has(key)) reunions++
        meetings.add(key)
        for (const [p, q] of [
          [e.a, e.b],
          [e.b, e.a],
        ]) {
          const notes = social.memories.get(p.id)
          assert.equal(
            notes.filter((n) => n[0] === day && n[2] === e.l.id && n[3] === q.id && n[5] === 1).length,
            1,
          )
          assert(notes.length <= 8)
        }
      }
      assert(events.every((e) => !e.deferred || !e.met))
      total += met.length
      rain += wet.length
      changed += wet.filter((e) => !e.deferred).length
      indoorMeetings += met.filter((e) => e.wet && ['shop', 'library'].includes(e.l.kind)).length
      console.log('day', day, {
        pairs: pairs.length,
        met: met.length,
        wet: wet.length,
        solo: events.length - pairs.length,
      })
      assert(met.length > 0)
    }
  }
}
weather.mock.restore()
for (const [p, q] of initialPairs)
  if (w.profiles[p].home.id === home.get(p) && w.profiles[q].home.id === home.get(q))
    assert.equal(social.buddies.get(p), q)
assert(total > 0 && rain > 0 && changed > 0 && weekend > 0 && journeys > 0 && baristas > 0 && reunions > 0)
console.log('PASS seven full days of appointments, commutes and daily reloads', {
  resume,
  total,
  rain,
  changed,
  indoorMeetings,
  weekend,
  journeys,
  baristas,
  reunions,
})
