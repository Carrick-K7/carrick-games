import { built, civic, type Lot } from './city.ts'
import { dist } from './math.ts'
import type { Simulation, Car } from './simulation.ts'
import { fleet } from './fleet.ts'
import { address } from './routines.ts'
import { routing } from './roadRouting.ts'
import {
  newServices,
  rescueKinds,
  reports,
  operations,
  serves,
  vehicleName,
  nearestStation,
  type Rescue,
  type Call,
  type CivicState,
} from './civic.ts'

// Long-wheelbase vehicles from the existing stream, never a taxi, bus, parked
// household car, freight vehicle or the breakfast truck. No spawning in traffic.
const crews: Record<Rescue, number[]> = { health: [9, 37, 105], fire: [21, 65, 149], police: [49, 121, 177] }
export class Services {
  state = newServices()
  private stations: Record<Rescue, Lot[]> = { health: [], fire: [], police: [] }
  private byId = new Map<number, Lot>()
  private retry = 0
  private enabled = false
  private active = new Map<number, Call>()
  current(c: Car) {
    return this.active.get(c.id)
  }
  snapshot() {
    return structuredClone(this.state)
  }
  load(w: Simulation, data?: CivicState) {
    this.state = data ? structuredClone(data) : newServices()
    this.connect(w)
  }
  connect(w: Simulation) {
    this.byId = new Map(w.lots.map((l) => [l.id, l]))
    this.enabled = w.lots.some((l) => civic(l.kind) && built(l))
    for (const id of this.active.keys()) {
      const car = w.cars[id]
      if (car) car.dest = '继续巡行'
    }
    this.active.clear()
    for (const kind of rescueKinds) {
      const sites = (this.stations[kind] = w.lots.filter((l) => serves(l, kind)))
      const wanted = sites.length > 0 && (this.enabled || this.state.calls.some((c) => c.kind === kind))
      for (const id of crews[kind]) {
        const c = w.cars[id]
        if (!c || c.kind !== 12) continue
        const r = w.drivers.book[id]
        if (wanted && c !== w.driver && !c.parking && !r?.order && c !== w.trip.car) {
          if (r?.owner) {
            w.drivers.owners.delete(r.owner.id)
            r.owner = undefined
          }
          if (r) r.viaRamp = false
          c.response = kind
          c.name = vehicleName[kind] + ' ' + (101 + c.id)
        } else if (c.response) {
          c.response = undefined
          c.name = fleet[c.kind][0] + ' ' + (101 + c.id)
        }
      }
    }
    for (const call of [...this.state.calls]) {
      const site = this.byId.get(call.lot),
        base = this.byId.get(call.station),
        car = w.cars[call.car]
      if (!site) {
        this.finish(w, call, false)
        continue
      }
      if (!car || car.response !== call.kind || !base || !serves(base, call.kind)) {
        this.unassign(call)
        continue
      }
      this.active.set(call.car, call)
      const goal = call.stage === 3 ? base : site
      const node = w.gateOf(goal)
      // A road edit can change the closest junction. Keep the case open and
      // approach it again instead of treating the new location as already reached.
      if (call.stage === 2 && (car.to !== node || car.turn >= 0)) call.stage = 1
      this.route(w, car, goal, call)
      if (call.stage === 2) {
        car.action = operations[call.kind]
        car.speed = 0
      }
    }
    this.retry = 0
  }
  private unassign(call: Call) {
    this.active.delete(call.car)
    call.car = call.station = -1
    call.stage = 0
    call.remaining = 0
  }
  private route(w: Simulation, c: Car, l: Lot, call: Call) {
    c.goal = w.gateOf(l)
    if (c.turn < 0) c.next = w.route(c)
    c.dest =
      (call.stage === 3 ? (call.kind === 'health' ? '送医' : '归队') : reports[call.kind]) + ' · ' + address(l)
  }
  private distance(w: Simulation, c: Car, site: Lot) {
    const target = w.gateOf(site)
    const from = c.turn < 0 ? c.to : c.next
    const paths = routing(w.network)
    return dist(c, from.center) + paths.routes[from.id][target.id] + dist(target.center, site)
  }
  private dispatch(w: Simulation, call: Call) {
    const kind = call.kind
    const site = this.byId.get(call.lot)
    if (!site) return false
    const capacity = w.money.funded('services')
    const other = this.state.calls.filter((a) => a !== call && a.kind === kind && a.car >= 0)
    if (other.length >= (capacity >= 120 ? 3 : capacity >= 70 ? 2 : 1)) return false
    const stations = this.stations[kind].filter(
      (l) => other.filter((a) => a.station === l.id).length < (l.kind === 'hospital' ? 2 : 1),
    )
    const { best } = nearestStation(w, site, stations, kind)
    if (!best) return false
    const car = crews[kind]
      .map((id) => w.cars[id])
      .filter((c) => c?.response === kind && !this.active.has(c.id) && w.driver !== c)
      .sort((a, b) => this.distance(w, a, site) - this.distance(w, b, site))[0]
    if (!car || !Number.isFinite(this.distance(w, car, site))) return false
    call.car = car.id
    call.station = best.id
    call.stage = 1
    this.active.set(car.id, call)
    this.route(w, car, site, call)
    return true
  }
  open(w: Simulation, kind: Rescue, exercise = true, lot?: number) {
    if (!rescueKinds.includes(kind) || this.state.calls.length >= 6) return
    const candidates = w.lots.filter(
      (l) =>
        built(l) &&
        !civic(l.kind) &&
        !this.state.calls.some((c) => c.lot === l.id) &&
        (lot === undefined ? w.homes.includes(l) || w.jobs.includes(l) : l.id === lot) &&
        w.gateOf(l).drives.length,
    )
    if (!candidates.length) return
    const id = this.state.next++
    let site = candidates[(id * 107 + w.life.quarter * 17) % candidates.length]
    if (exercise && lot === undefined) {
      let best = Infinity
      for (const location of candidates) {
        const station = nearestStation(w, location, this.stations[kind], kind)
        if (!station.best) continue
        for (const i of crews[kind]) {
          const c = w.cars[i]
          if (c === w.driver || this.active.has(i) || c.parking) continue
          const travel = this.distance(w, c, location)
          const score =
            Math.abs(travel - 48) +
            station.distance * 0.9 +
            (w.gateOf(location) === w.gateOf(station.best) ? 500 : 0) +
            (kind === 'health' && !w.homes.includes(location) ? 80 : 0)
          if (score < best) {
            best = score
            site = location
          }
        }
      }
    }
    const resident = w.people.find((p) => p.home === site || p.work === site)?.id ?? -1
    const call: Call = {
      no: id,
      kind,
      lot: site.id,
      resident,
      station: -1,
      car: -1,
      age: 0,
      stage: 0,
      remaining: 0,
      exercise,
    }
    this.state.calls.push(call)
    if (!this.enabled) this.connect(w)
    this.dispatch(w, call)
    return call
  }
  private finish(w: Simulation, call: Call, ok: boolean) {
    if (w.cars[call.car]?.response && this.current(w.cars[call.car]) === call)
      w.cars[call.car].dest = '继续巡行'
    this.active.delete(call.car)
    const data = this.state
    data.calls = data.calls.filter((a) => a !== call)
    const elapsed = Math.round(call.age)
    // Buildings remain intact. The actual resident or firm bears a limited
    // loss when an incident is not contained. Exercises never cost a household.
    let expense = 0
    if (!call.exercise) {
      if (!ok) data.lost++
      else data.total++
      if (!w.stable) {
        const severity = ok ? Math.min(0.5, Math.max(0, (elapsed - 90) / 500)) : 1
        const account = w.money.firms.get(call.lot) ?? w.money.account(call.resident)
        expense = Math.max(
          0,
          Math.min(account.cash, Math.round(severity * { fire: 3000, health: 1200, police: 800 }[call.kind])),
        )
        account.cash -= expense
        data.costs += expense
      }
    }
    data.history.unshift({
      no: call.no,
      lot: call.lot,
      kind: call.kind,
      ok,
      elapsed,
      exercise: call.exercise,
      expense,
    })
    if (data.history.length > 20) data.history.pop()
  }
  arrive(w: Simulation, c: Car) {
    const call = this.current(c)
    if (!call) return false
    const site = this.byId.get(call.lot),
      base = this.byId.get(call.station)
    if (!site || !base) {
      this.unassign(call)
      return false
    }
    if (call.stage === 3) {
      this.finish(w, call, true)
      return false
    }
    if (call.stage === 1) {
      call.stage = 2
      const coverage = nearestStation(w, site, [base], call.kind)
      call.remaining =
        (({ health: 5, fire: 9, police: 6 }[call.kind] + (coverage.covered ? 0 : 6)) * 100) /
        Math.max(35, w.money.funded('services'))
    }
    c.action = operations[call.kind]
    c.speed = 0
    return true
  }
  tick(w: Simulation, dt: number) {
    const data = this.state
    if (this.enabled && data.automatic && (data.timer -= dt) <= 0) {
      data.timer = 175 + ((data.next * 37) % 86)
      this.open(w, rescueKinds[(data.next - 1) % 3], false)
    }
    if (!data.calls.length) return
    this.retry -= dt
    for (let i = data.calls.length - 1; i >= 0; i--) {
      const call = data.calls[i]
      call.age += dt
      if (call.age > 420) {
        this.finish(w, call, false)
        continue
      }
      if (call.stage === 0 && this.retry <= 0) this.dispatch(w, call)
      if (call.stage === 2) {
        call.remaining = Math.max(0, call.remaining - dt)
        if (call.remaining > 0) continue
        const c = w.cars[call.car],
          base = this.byId.get(call.station)!
        call.stage = 3
        if (c.to === w.gateOf(base)) this.finish(w, call, true)
        else this.route(w, c, base, call)
      }
    }
    if (this.retry <= 0) this.retry = 2
  }
}
