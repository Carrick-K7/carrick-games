import { nodes, signalized, type Edge, type RoadNetwork } from './map.ts'
import { clamp } from './math.ts'
import type { Simulation } from './simulation.ts'
import { speedFactor } from './roadRouting.ts'

export const fixedLights = nodes.filter((n) => signalized(n)).map((n) => n.center)
export type Flow = {
  edge: Edge
  count: number
  queue: number
  pace: number
  speed: number
  score: number
}
export const trafficColor = (f: Flow) =>
  !f.count ? 0x82a5ba : f.score >= 65 ? 0xff4a37 : f.score >= 35 ? 0xffae27 : 0x0cd6a3
export const trafficDescription = (f: Flow) =>
  !f.count ? '空闲' : f.score >= 65 ? '拥堵' : f.score >= 35 ? '缓行' : '畅通'

// Sample the active lanes in simulation time. Do not classify parked vehicles,
// curbside passenger stops or deliveries as queues at a red light.
export class TrafficFlow {
  private network?: RoadNetwork
  private last = -Infinity
  readonly readings: Flow[] = []
  readonly byEdge = new Map<Edge, Flow>()
  busy?: Flow
  summary = ''
  measure(w: Simulation) {
    if (w.network !== this.network) {
      this.network = w.network
      this.last = -Infinity
      this.readings.length = 0
      this.byEdge.clear()
      for (const edge of w.network.edges) {
        if (edge.walkOnly) continue
        const reading: Flow = { edge, count: 0, queue: 0, pace: 0, speed: 0, score: 0 }
        this.readings.push(reading)
        this.byEdge.set(edge, reading)
      }
    }
    if (w.t >= this.last && w.t - this.last < 0.5) return
    const gain = w.t < this.last ? 1 : 1 - Math.exp(-(w.t - this.last) / 4)
    this.last = w.t
    for (const f of this.readings) f.count = f.queue = f.pace = f.speed = 0
    let vehicles = 0,
      queue = 0,
      busy: Flow | undefined
    for (const car of w.cars) {
      if (car.parking || car.wait > 0 || (car.delivery && w.breakfast.offroad)) continue
      const e = w.network.byKey.get(car.from.id * 1024 + car.to.id)
      const f = e && this.byEdge.get(e)
      if (!f) continue
      vehicles++
      f.count++
      f.speed += car.speed
      f.pace += clamp(car.speed / Math.max(0.1, car.limit * speedFactor(car.from, car.to)))
      if (car.speed < 0.5 && car.turn < 0) {
        f.queue++
        queue++
      }
    }
    let slow = 0
    for (const f of this.readings) {
      if (f.count) {
        f.speed /= f.count
        f.pace /= f.count
      }
      const occupied = clamp((f.count * 3 + f.queue * 5) / Math.max(20, f.edge.span))
      const instant = f.count ? 100 * (0.62 * (1 - f.pace) + 0.38 * occupied) : 0
      f.score += gain * (instant - f.score)
      if (f.count && f.score >= 65) slow++
      if (f.count && (!busy || f.score > busy.score)) busy = f
    }
    this.busy = busy
    this.summary = vehicles + ' 辆在途 · ' + queue + ' 辆排队 · ' + slow + ' 段拥堵'
  }
}
