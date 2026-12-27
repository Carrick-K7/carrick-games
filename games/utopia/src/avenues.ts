import { forestClearance } from './quarters.ts'
import { garageAt, parkingReserve } from './parking.ts'
import { gates, gateLayout } from './stationAccess.ts'
import * as T from 'three'
import { Kit, custom, iron, paper, cream, gold, ink } from './kit.ts'
import { tree, grass, shrub } from './botany.ts'
import { edges, nodes, east, inside, tideBridge, type Edge, type Node } from './map.ts'
import { through } from './express.ts'
import {
  margin,
  localPoint,
  offset,
  sampleAt,
  moon,
  measured,
  cubic,
  near,
  nearest,
  toGrid,
  type Path,
} from './curves.ts'
import { cos, sin, pi, TAU, rand, dist, type Point } from './math.ts'

export const paving = 0xe2ddcd,
  concrete = 0xc4cfcf,
  road = 0x596676
// Join the cross-sections of a street into ribbons. One bucket per finish keeps
// the curved curb, white lines and bridge fascias from becoming separate draws.
class Ribbons {
  private shapes: [string, number, number][] = []
  buckets = new Map<string, { color: number; fx: number; vertices: number[]; uv: number[]; tri: number[] }>()
  strip(
    e: Path,
    l: number,
    r: number,
    y: number,
    h: number,
    color: number,
    fx = 0,
    from = 3,
    to = e.span - 3,
  ) {
    if (this.shapes.length) return
    const key = color + '-' + fx
    if (!this.buckets.has(key)) this.buckets.set(key, { color, fx, vertices: [], uv: [], tri: [] })
    const { vertices, uv, tri } = this.buckets.get(key)!
    const length = to - from
    const steps =
      ('bridge' in e && e.bridge) ||
      Math.abs(e.line[0].a - e.line.at(-1)!.a) > 0.01 ||
      (e.minX !== e.maxX && e.minZ !== e.maxZ)
        ? Math.ceil(length / 0.74)
        : 1
    for (let j = 0; j <= steps; j++) {
      const d = from + (j / steps) * length,
        p = sampleAt(e, d)
      const n = vertices.length / 3
      vertices.push(
        p.x + l * sin(p.a),
        p.y + y,
        p.z + l * cos(p.a),
        p.x + r * sin(p.a),
        p.y + h,
        p.z + r * cos(p.a),
      )
      uv.push(d, 0, d, 1)
      if (j) tri.push(n - 2, n - 1, n, n - 1, n + 1, n)
    }
  }
  flush(k: Kit) {
    for (const { vertices, uv, tri, color, fx } of this.buckets.values()) {
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      g.setIndex(tri)
      g.computeVertexNormals()
      this.shapes.push([custom(g), color, fx])
    }
    this.buckets.clear()
    for (const [shape, color, fx] of this.shapes) k.at().add(shape, 0, 0, 0, 1, 1, 1, color, fx)
  }
}
export function signalMast(k: Kit) {
  k.box(4.94, 0.117, -1.43, 0.13, 0.02, 2.62, paper)
  k.cyl(3.29, 0.95, -3.31, 0.058, 1.86, ink)
  k.box(3.29, 1.85, -3.31, 0.14, 0.47, 0.195, 0x263442)
  k.near = true
  k.cyl(3.29, 0.31, -3.31, 0.119, 0.275, iron)
  for (let j = -1; j < 2; j++) {
    k.add('c', 3.37, 1.85 + j * 0.142, -3.31, 0.116, 0.03, 0.116, 0x15212a, 0, 0, 0, pi / 2)
    k.box(3.39, 1.917 + j * 0.142, -3.31, 0.11, 0.017, 0.157, ink)
  }
  k.near = false
}
export function lamp(k: Kit, side: number) {
  k.box(0, 1.55, side * 3.41, 0.093, 3.1, 0.093, ink)
  k.box(0, 3.07, side * 3.1, 0.13, 0.11, 0.77, ink)
  k.box(0, 2.97, side * 2.76, 0.29, 0.15, 0.55, 0xffda87, 9)
}
function follow(k: Kit, e: Edge, d: number) {
  const p = sampleAt(e, d)
  k.at(p.x, p.y, p.z, p.a)
  return p
}
function promenade(k: Kit, m: Ribbons, e: Edge, r: () => number) {
  m.strip(e, -5.24, 5.24, 0.224, 0.224, 0xeadfca)
  for (const s of [-1, 1]) {
    m.strip(e, s * 2.63 - 0.06, s * 2.63 + 0.06, 0.24, 0.24, 0xc3aa89)
    follow(k, e, s === 1 ? 7 : e.span - 7)
    lamp(k, s)
    for (const col of [-1, 0, 1]) k.cyl(0, 0.52, col * 1.53, 0.19, 0.62, iron)
  }
  for (let i = 6; i < e.span - 4; i += 1.8) {
    follow(k, e, i)
    k.box(0, 0.23, 0, 0.044, 0.016, 10.1, 0xcbbfa9)
  }
  for (let i = 8; i < e.span - 6; i += 4.7) {
    follow(k, e, i)
    k.add('round', 0, 0.38, 0, 3.88, 0.35, 3, 0xf2f0df)
    k.add('round', 0, 0.56, 0, 3.54, 0.09, 2.68, 0x90b666, 8)
    tree(k, 0, 0, 3.3 + 1.5 * r(), r, 0.58, true)
    for (const s of [-1, 1]) {
      shrub(k, 1.14 * s, 0.28, 0.96, r, 0.6)
      grass(k, 0.51 * s, 0.6, -0.43, 0.79, 0.4, i)
      k.box(0, 0.55, s * 1.53, 1.96, 0.18, 0.45, 0xb78158)
    }
  }
}
function deck(k: Kit, m: Ribbons, e: Edge) {
  const scenic = moon(e.a, e.b)
  m.strip(e, 4.53, -4.53, -0.68, -0.68, iron)
  for (const s of [-1, 1]) {
    const edge = 4.53 * s
    m.strip(e, edge, edge, s > 0 ? 0.22 : -0.68, s > 0 ? -0.68 : 0.22, concrete)
    m.strip(
      e,
      edge + 0.02 * s,
      edge + 0.02 * s,
      s > 0 ? -0.05 : -0.26,
      s > 0 ? -0.26 : -0.05,
      scenic ? 0x348b93 : iron,
    )
    // The station lifts open onto the bridge. End both rails and posts beside
    // each lift instead of running them across the entrance.
    let from = e === tideBridge ? 5.24 : 4,
      to = e.span - from
    for (const gate of gates) {
      if (gate.id !== e.a.id && gate.id !== e.b.id) continue
      const { lift } = gateLayout(gate)
      const { d, gap } = nearest(lift, e)
      const q = sampleAt(e, d)
      if (Math.abs(gap - 4.53) > 0.6 || s * localPoint(lift, q, q.a).z < 0) continue
      if (gate.id === e.a.id) from = d + 0.89
      else to = d - 0.89
    }
    m.strip(e, edge - 0.066, edge + 0.066, 0.73, 0.73, cream, 3, from, to)
    m.strip(e, edge, edge, s > 0 ? 0.73 : 0.61, s > 0 ? 0.61 : 0.73, cream, 3, from, to)
    m.strip(e, edge - 0.05 * s, edge - 0.05 * s, s > 0 ? 0.61 : 0.73, s > 0 ? 0.73 : 0.61, cream, 3, from, to)
    m.strip(e, edge - 0.05, edge + 0.05, 0.45, 0.45, iron, 0, from, to)
    for (let j = from; j <= to; j += 1.45) {
      follow(k, e, j)
      k.box(0, 0.43, edge, 0.084, 0.51, 0.084, iron)
    }
    for (let i = 8; i < e.span - 6; i += 11) {
      follow(k, e, i)
      lamp(k, s)
    }
  }
  for (let i = 11; i < e.span - 7; i += 11.5) {
    const p = follow(k, e, i)
    if (Math.abs(p.x - 30) < 5.6 || (scenic && p.z < 61)) continue
    const h = p.y + 2
    k.add('round', 0, -1.48 - h / 2, 0, 1.32, h, 2.5, concrete)
    for (const s of [-1, 1]) k.rod(0, -2.5, s * 0.51, 0, -0.65, 3.56 * s, 0.84, concrete, 0, 'b')
    k.box(0, -0.79, 0, 1.52, 0.43, 8.44, concrete)
    k.add('round', 0, -h + 0.64, 0, 2.28, 0.61, 3.68, iron)
  }
}
function streets(k: Kit, m: Ribbons, r: () => number, links: Edge[]) {
  for (const e of links) {
    const { a, b, span, bridge } = e
    if (through(a, b)) continue
    if (e.walkOnly) {
      promenade(k, m, e, r)
      continue
    }
    const start = margin(a),
      end = span - margin(b)
    const tail = e === tideBridge ? 5.24 : b.fillet ? 5.74 : 3
    m.strip(e, -3.08, 3.08, 0.078, 0.078, road, 7, a.fillet ? 5.74 : 3, span - tail)
    if (e.rapid) {
      for (const side of [-1, 1]) {
        const z = 3.04 * side
        m.strip(e, z - 0.042, z + 0.042, 0.74, 0.74, cream, 3, 5.27, span - 5.27)
        m.strip(e, z, z, 0.45, 0.74, 0x286766, 0, 5.27, span - 5.27)
        m.strip(e, z, z, 0.74, 0.45, 0x286766, 0, 5.27, span - 5.27)
        for (let d = 5.4; d < span - 5.3; d += 1.72) {
          follow(k, e, d)
          k.box(0, 0.435, z, 0.096, 0.626, 0.088, iron)
        }
      }
    }
    const count = Math.max(1, Math.round((end - start) / 2.84))
    for (let j = 0; j < count; j++) {
      const d = start + ((j + 0.5) * (end - start)) / count
      m.strip(e, -0.051, 0.051, 0.102, 0.102, 0xffedb4, 0, d - 0.69, d + 0.69)
    }
    for (const s of [-1, 1]) {
      const side = (u: number, v: number, y: number, color: number, from = 3, to = span - 3) =>
        m.strip(e, s < 0 ? -v : u, s < 0 ? -u : v, y, y, color, 0, from, to)
      const outer = bridge ? 4.53 : 5.24
      const curbFrom = a.fillet ? 5.74 : a.rotary ? 5.6 : e === tideBridge ? 5.24 : 3.025,
        curbTo = span - (b.fillet ? 5.74 : b.rotary ? 5.6 : e === tideBridge ? 5.24 : 3.025)
      const g = garageAt(e)
      const kerbs =
        g && s === (g.reverse ? -1 : 1)
          ? [
              [curbFrom, g.start - 0.46],
              [g.start + 3.14, g.finish - 3.14],
              [g.finish + 0.46, curbTo],
            ]
          : [[curbFrom, curbTo]]
      for (const [begin, finish] of kerbs) {
        if (finish <= begin) continue
        side(3.04, outer, 0.225, paving, begin, finish)
        side(3.04, 3.2, 0.244, paper, begin, finish)
        m.strip(e, 3.04 * s, 3.04 * s, s > 0 ? 0.03 : 0.24, s > 0 ? 0.24 : 0.03, paper, 0, begin, finish)
        m.strip(e, outer * s, outer * s, s > 0 ? 0.23 : 0, s > 0 ? 0 : 0.23, paving, 0, begin, finish)
      }
      side(2.72, 2.8, 0.102, cream, start - 0.6, end + 0.6)
      if (bridge) continue
      const sites = Math.max(2, Math.round((end - start) / 7) + 1)
      for (let i = 0; i < sites; i++) {
        const d = start + 1.7 + (i * (end - start - 3.4)) / (sites - 1)
        if ((a.x === 183 && s === -1) || (a.x === 69 && a.z === 44 && s === 1 && b.x === 99 && d > 21))
          continue
        const p = follow(k, e, d)
        if (g && s === (g.reverse ? -1 : 1)) continue
        if (Math.abs(p.z + 87) < 3.1 && p.x > -130 && p.x < 138) continue
        const curb = offset(p, p.a, 0, 4.71 * s)
        if (forestClearance(curb.x, curb.z)) continue
        if (curb.x > 8.41 && curb.x < 13.89 && curb.z > -22.3 && curb.z < 2.35) continue
        if (i === 1 && r() < 0.2) {
          k.box(0, 0.31, s * 4.66, 3.34, 0.18, 1.12, iron)
          k.box(0, 1.17, s * 5, 3.1, 1.73, 0.13, 0x5f9da0)
          k.box(0, 2.12, s * 4.65, 3.37, 0.24, 1.29, 0x2c7779)
          k.box(0, 1.993, s * 4.031, 3.131, 0.059, 0.066, 0xffdfa2, 3)
          // Keep the lit post in the shelter, behind the through footpath.
          k.box(-1.37, 1.25, s * 4.81, 0.16, 1.41, 0.16, gold, 3)
          k.box(0, 0.49, 4.62 * s, 1.94, 0.16, 0.49, 0xb2754c)
        } else {
          k.box(0, 0.29, 4.72 * s, 1.34, 0.19, 1.01, 0xb6bc99)
          grass(k, 0, 0.372, 4.71 * s, 0.86, 0.28, d)
          tree(k, 0, 4.71 * s, 2.18 + r() * 1.7, r, 0.34, r() < 0.055)
        }
      }
      if (g && s === (g.reverse ? -1 : 1)) continue
      const n = Math.ceil((end - start) / 21)
      for (let i = 0; i < n; i++) {
        follow(k, e, start + ((i + (s > 0 ? 0.27 : 0.73)) * (end - start)) / n)
        lamp(k, s)
      }
      k.near = true
      for (let d = start; d < end; d += 1.55) {
        follow(k, e, d)
        k.box(0, 0.237, s * 4.23, 0.025, 0.012, 2, 0xb5b3a9)
      }
      follow(k, e, start + 4.91)
      k.box(0, 0.5, s * 4.92, 0.44, 0.62, 0.42, 0x356359)
      k.box(0, 0.85, s * 4.92, 0.5, 0.1, 0.48, iron)
      k.near = false
    }
    if (bridge) deck(k, m, e)
  }
}

// An older city may still have a home at the bridgehead. The curved
// geometry is shared across edits and can be hidden without replacing it.
const crossing = new Ribbons()
export function causeway(k: Kit) {
  streets(k, crossing, rand(118), [tideBridge])
  crossing.flush(k)
}

export function avenues(k: Kit, r: () => number) {
  const m = new Ribbons()
  streets(k, m, r, edges)
  for (const n of nodes) {
    const f = n.fillet
    if (!f) continue
    const strip = (u: number, v: number, y: number, color: number, h = y, fx = 0) =>
      m.strip(f, u, v, y, h, color, fx, 2.9, f.span - 2.9)
    strip(-3.08, 3.08, 0.078, road, 0.078, 7)
    for (const side of [-1, 1]) {
      strip(side * 4.14 - 1.1, side * 4.14 + 1.1, 0.225, paving)
      strip(side * 3.12 - 0.08, side * 3.12 + 0.08, 0.244, paper)
      strip(side * 3.04, side * 3.04, side > 0 ? 0.03 : 0.24, paper, side > 0 ? 0.24 : 0.03)
      strip(side * 2.76 - 0.04, side * 2.76 + 0.04, 0.102, cream)
    }
    for (const d of [4.4, 7.4, 10.4]) m.strip(f, -0.05, 0.05, 0.104, 0.104, 0xffedb4, 0, d - 0.69, d + 0.69)
  }
  greenways(k, m)
  m.flush(k)
}
export function island(k: Kit, n: Node, r: () => number) {
  k.add('disc', 0, 0.014, 0, 16.04, 0.064, 16.04, paving)
  for (let i = 0; i < 4; i++) {
    k.at(n.center.x, 0, n.center.z, n.yaw + (i * pi) / 2)
    for (let j = 0; j < 11; j++) {
      const t = pi / 4 + (j - 5) * 0.064
      k.box(cos(t) * 7.24, 0.138, sin(t) * 7.24, 1.52, 0.196, 0.51, paving, 0, -t)
      k.box(cos(t) * 6.51, 0.214, sin(t) * 6.51, 0.158, 0.083, 0.444, paper, 0, -t)
    }
  }
  k.at(n.center.x, 0, n.center.z, n.yaw)
  k.add('disc', 0, 0.044, 0, 12.98, 0.11, 12.98, road, 7)
  k.add('disc', 0, 0.19, 0, 5.68, 0.29, 5.68, paper)
  k.add('disc', 0, 0.35, 0, 5.26, 0.12, 5.26, 0x91b363, 8)
  for (let i = 0; i < 24; i++) {
    const t = (TAU * i) / 24
    k.box(cos(t) * 3.13, 0.118, sin(t) * 3.13, 0.069, 0.021, 0.48, cream, 0, -t)
    if (i % 2 === 0) shrub(k, 2.08 * cos(t), 2.08 * sin(t), 0.83, r, 0.41)
  }
  k.add('disc', 0, 0.56, 0, 3.4, 0.4, 3.4, concrete)
  k.add('disc', 0, 0.78, 0, 3.04, 0.095, 3.04, 0x55b9bf)
  for (let i = 0; i < 3; i++) {
    const t = (TAU * i) / 3
    k.at(n.center.x, 0, n.center.z, t)
    k.add('b', 0.47, 2.02, 0, 0.38, 2.94 - i * 0.42, 0.42, i === 1 ? gold : 0x30888e, 0, pi / 6, 0, -0.34)
    k.box(0.47, 1.04, -0.42, 0.24, 0.26, 0.24, cream, 9)
  }
}

// The wedges between the diagonal district and the rail line are outside
// editable blocks. Short orchard paths link the sidewalks across each lawn.
function greenways(k: Kit, m: Ribbons) {
  const r = rand(319)
  const paths: Path[] = []
  for (const [x, z, u, v, X, Z, U, V] of [
    [71.5, -114, 81, -121, 80, -96, 93, -101],
    [100, -104, 110, -110, 112, -92, 121, -98],
    [130, -109, 145, -120, 146, -143, 165, -145],
    [58, -110, 65, -119, 54, -160, 78, -166],
  ]) {
    const path = measured(
      Array.from({ length: 84 }, (_, i) =>
        cubic({ x, z }, { x: u, z: v }, { x: X, z: Z }, { x: U, z: V }, i / 83),
      ),
    )
    paths.push(path)
    m.strip(path, -1.23, 1.23, 0.046, 0.046, 0xf3e3c8, 0, 0, path.span)
    m.strip(path, -0.99, 0.99, 0.064, 0.064, 0xd7b18a, 0, 0, path.span)
    for (let d = 5; d < path.span - 3; d += 6.25) {
      const p = sampleAt(path, d)
      k.at(p.x, 0, p.z, p.a)
      k.cyl(0, 0.48, -1.16, 0.12, 0.93, iron)
      k.cyl(0, 0.99, -1.16, 0.21, 0.18, cream, 9)
      if (d > 8 && r() < 0.54) {
        k.box(0, 0.34, 1.52, 1.94, 0.22, 0.47, 0xb68a5e)
        k.box(0, 0.64, 1.76, 1.94, 0.42, 0.114, 0xc09068)
      }
    }
  }
  k.at()
  const woods: Point[] = []
  for (let j = 0; j < 1900; j++) {
    const p = { x: 56 + r() * 113, z: -93 - r() * 118 }
    const g = toGrid(p)
    if (g.x >= 63 && g.x <= 136 && g.z >= -171 && g.z <= -89) continue
    if (
      !inside(p, east) ||
      parkingReserve(p, 1.7) ||
      edges.some((e) => near(p, e, 6.9) && nearest(p, e).gap < 6.9) ||
      paths.some((e) => nearest(p, e).gap < 2.73) ||
      woods.some((q) => dist(q, p) < 2.35)
    )
      continue
    if (sin(p.x * 0.37) + sin(p.z * 0.43) + cos(p.x * 0.16 + p.z * 0.23) < -0.23) continue
    const { x, z } = p
    woods.push(p)
    if (r() > 0.22) tree(k, x, z, 2.22 + 2.89 * r(), r, 0.025, r() < 0.08)
    else shrub(k, x, z, 1.18 + r(), r)
    grass(k, x + 0.07, 0.034, z + 0.52, 1.42, 0.46, j)
  }
}
