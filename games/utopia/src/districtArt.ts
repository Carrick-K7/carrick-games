import { Kit, cream, gold, ink, iron, labels, land, paper, sign } from './kit.ts'
import { tree, shrub } from './botany.ts'
import { bearing, near, nearest, sampleAt } from './curves.ts'
import { setback, warningPads } from './tactile.ts'
import { between, tideBridge, signalized, yieldsToMain, type Edge, type Node, type RoadNetwork } from './map.ts'
import { lamp } from './lamppost.ts'
import { guardPost, fasteners, endCap, rolledRail } from './guardrail.ts'
import { accessCovers } from './paving.ts'
import { causeway, paving, road, signalMast } from './avenues.ts'
import { overpasses } from './bridgeModels.ts'
import { raisedRoad } from './raisedArt.ts'
import { cos, pi, rand, sin, type Point } from './math.ts'
import type { Simulation } from './simulation.ts'
import { districtShore, eastWall, northWall } from './planning.ts'

const jade = 0x19767b,
  amber = 0xffc456,
  red = 0xe2533b
// Distance to the inside of the sea wall, including the four mitred corners.
export function quayInset(p: Point, stage = 0) {
  const dx = Math.min(p.x - 340, eastWall(stage) - p.x),
    dz = Math.min(p.z - northWall(stage), -404 - p.z)
  return Math.min(dx, dz, (dx + dz - 5) * Math.SQRT1_2)
}

export const inBridgeReserve = (p: Point) => near(p, tideBridge, 8) && nearest(p, tideBridge).gap < 8

function quay(k: Kit, width: number, r: () => number) {
  // Local +Z points inland. Keep the two-metre promenade between the
  // wave barrier and the planting strip open all the way around the bay.
  k.box(0, -0.72, 0, width + 0.34, 1.6, 0.96, 0xc7c2b3)
  k.box(0, 0.041, 1.62, width, 0.104, 3.21, 0xe0ccaa)
  k.box(0, 0.107, 0.65, width, 0.032, 0.091, cream)
  k.box(0, 0.11, 3.15, width, 0.05, 0.15, paper)
  k.box(0, 0.214, -0.068, width + 0.1, 0.33, 0.46, 0x9da6a2)
  k.box(0, 0.41, -0.068, width + 0.14, 0.088, 0.59, cream)
  k.box(0, -0.174, -0.48, width, 0.132, 0.084, jade)
  k.box(0, 0.796, 0, width + 0.07, 0.078, 0.071, jade)
  const spans = Math.max(2, Math.round(width / 2.18))
  for (let i = 0; i < spans; i++) {
    const x = width * (i / spans - 0.5)
    k.box(x, 0.61, 0, 0.071, 0.42, 0.071, iron)
    k.near = true
    k.box(x, 0.099, 1.91, 0.023, 0.009, 2.23, 0xb5a481)
    k.near = false
    if (i % 5 === 2) k.box(x, 0.858, 0, 0.148, 0.088, 0.135, 0xffd485, 9)
  }
  const groups = Math.floor(width / 9)
  for (let j = 0; j < groups; j++) {
    const x = width * ((j + 0.5) / groups - 0.5)
    k.add('round', x, 0.224, 3.98, 4.98, 0.448, 1.42, cream)
    k.add('round', x, 0.443, 3.98, 4.71, 0.082, 1.21, 0x89ac69, 8)
    tree(k, x, 4, 2.88 + r() * 1.32, r, 0.46, r() < 0.17)
    for (const s of [-1, 1]) shrub(k, x + s * 1.53, 4, 1.11, r, 0.46)
    if (j % 3 === 1) {
      k.box(x, 0.467, 3.1, 2.14, 0.132, 0.47, 0xae7952)
      k.box(x, 0.669, 3.33, 2.14, 0.373, 0.095, 0xd09562)
    }
    if (j % 2 === 0) {
      k.cyl(x + 3.12, 1.31, 3.53, 0.103, 2.62, iron)
      k.cyl(x + 3.12, 2.62, 3.53, 0.31, 0.394, 0xffdda2, 9)
      k.cyl(x + 3.12, 2.83, 3.53, 0.43, 0.104, jade)
    }
  }
}

function gateway(k: Kit) {
  // Two pairs of inclined pylons frame the bend. Keep stays outside the
  // handrails on both sides, including around the inside of the curve.
  const e = tideBridge
  for (const d of [e.span * 0.36, e.span * 0.64]) {
    const p = sampleAt(e, d)
    k.at(p.x, p.y, p.z, p.a)
    for (const s of [-1, 1]) {
      k.add('round', 0, 0.06, 4.84 * s, 1.34, 1.49, 0.81, jade)
      k.rod(0, 0.16, 4.87 * s, 0, 9.52, 4.48 * s, 0.436, cream, 0, 'b')
      k.rod(0, 3.31, 4.66 * s, 0, 5.78, 2.26 * s, 0.295, cream, 0, 'b')
      k.box(0, 9.59, 4.48 * s, 0.486, 0.18, 0.49, red, 9)
      k.box(0, 8.92, 4.51 * s, 0.47, 0.38, 0.47, jade)
      k.box(0, 1.12, 4.82 * s, 0.49, 0.151, 0.49, amber, 3)
    }
    k.box(0, 5.73, 0, 0.412, 0.384, 9.14, cream)
    k.box(0, 5.51, 0, 0.38, 0.094, 5.04, 0xffda87, 9)
    k.at()
    for (const s of [-1, 1]) {
      const top = sampleAt(e, d, 4.52 * s)
      for (const dir of [-1, 1])
        for (let i = 0; i < 4; i++) {
          const foot = sampleAt(e, d + dir * (5 + 2.4 * i), 4.73 * s)
          k.rod(top.x, top.y + 7.24 + 0.411 * i, top.z, foot.x, foot.y + 0.28, foot.z, 0.069, cream)
        }
    }
  }
  const p = sampleAt(e, e.span * 0.64)
  k.at(p.x, p.y, p.z, p.a)
  k.box(0, 4.91, 0, 0.152, 1.12, 5.33, paper)
  for (const s of [-1, 1]) {
    k.box(s * 0.084, 4.91, 0, 0.036, 1.025, 5.21, jade)
    sign(k, s * 0.111, 4.91, 0, 4.71, 1, jade, labels.indexOf(s < 0 ? '潮汐新城' : '白石溪'), (s * pi) / 2)
  }
}

function markings(k: Kit, yieldLine: boolean, crossing = true) {
  if (crossing)
    for (let j = -4; j <= 4; j++) k.box(3.89, 0.113, j * 0.574, 1.08, 0.025, 0.31, 0xfaf4dc, 44)
  if (!yieldLine) return
  for (let j = -2; j <= 2; j++) k.box(4.92, 0.117, -1.43 + j * 0.49, 0.135, 0.02, 0.296, cream, 44)
  k.cyl(4.92, 0.931, -3.33, 0.063, 1.54, ink)
  k.near = true
  for (const s of [-1, 1]) k.rod(4.92, 1.51, -3.33, 4.92, 1.88, -3.33 + 0.217 * s, 0.066, red)
  k.box(4.92, 1.88, -3.33, 0.066, 0.066, 0.484, red)
  k.near = false
}

// The geometry registry retains custom shapes. Share the three land meshes
// across redraws, loading an earlier city and undoing street edits.
const landMeshes: string[] = []
export function districtTerrain(k: Kit, stage = 0) {
  const shore = districtShore(stage)
  const r = rand(82911)
  k.at().add((landMeshes[stage] ??= land(shore)), 0, -0.68, 0, 1, 1.36, 1, 0xb1cd88, 8)
  for (let i = 0; i < shore.length; i++) {
    const [x, z] = shore[i],
      [X, Z] = shore[(i + 1) % shore.length]
    if (x === 340 && X === 340) {
      // Leave the bridge ramp and both pavements open.
      for (const [from, to] of [
        [z, -474.5],
        [-490, Z],
      ]) {
        k.at(x, 0, (from + to) / 2, pi / 2)
        quay(k, from - to, r)
      }
    } else {
      k.at((x + X) / 2, 0, (z + Z) / 2, Math.atan2(z - Z, X - x))
      quay(k, Math.hypot(X - x, Z - z), r)
    }
  }
  k.at()
}

const junctionRadius = 5.24
function street(k: Kit, e: Edge) {
  const length = e.span - 2 * junctionRadius
  const p = sampleAt(e, e.span / 2)
  k.at(p.x, 0, p.z, p.a)
  k.box(0, 0.028, 0, length, 0.1, 6.08, road, [7, 2])
  accessCovers(k, e, junctionRadius, e.span - junctionRadius)
  if (e.rapid) {
    const posts = Math.ceil(length / 1.72)
    for (const s of [-1, 1]) {
      k.box(0, 0.096, s * 0.089, length, 0.012, 0.082, amber)
      k.add(rolledRail,0,0,s*3.04,length,1,1,0x3c7577,[36,.392])
      for (const a of [-1,1]) endCap(k,a*(length*.5-.039),s*3.04)
      k.box(0, 0.736, s * 3.04, length, 0.062, 0.126, cream, 3)
      for (let j = 0; j <= posts; j++) {
        const x = length * (j / posts - 0.5)
        guardPost(k, 3.04 * s, j, false, x)
        fasteners(k,x,3.04*s)
      }
    }
  } else {
    const stripes = Math.max(1, Math.round(length / 2.84))
    for (let i = 0; i < stripes; i++)
      k.box(length * ((i + 0.5) / stripes - 0.5), 0.096, 0, 1.36, 0.012, 0.102, 0xffedb4, 44)
  }
  for (const s of [-1, 1]) {
    k.box(0, 0.096, 2.76 * s, length, 0.012, 0.08, cream, 44)
    k.box(0, 0.108, 4.14 * s, length, 0.234, 2.2, paving, [58, length, s])
    k.box(0, 0.125, 3.12 * s, length, 0.238, 0.16, paper, [59, length, s])
  }
  const lights = Math.ceil(length / 21)
  for (let i = 0; i < lights; i++)
    for (const s of [-1, 1]) {
      const at = sampleAt(e, junctionRadius + (length * (i + (s > 0 ? 0.27 : 0.73))) / lights)
      k.at(at.x, 0, at.z, at.a)
      lamp(k, s)
    }
}

function terminal(k: Kit) {
  // Painted return arrow at the closed end. The footpath wraps behind it.
  for (let j = 0; j < 13; j++) {
    const a = (j * pi) / 12
    k.box(-1.29 * sin(a), 0.111, -1.29 * cos(a), 0.37, 0.019, 0.14, cream, 0, a)
  }
  for (const s of [-1, 1]) {
    k.box(0.62, 0.111, 1.29 * s, 1.27, 0.019, 0.14, cream)
    k.box(1.03, 0.114, 1.29 + s * 0.21, 0.75, 0.02, 0.16, cream, 0, s * 0.62)
    k.cyl(-4.92, 0.516, s * 0.87, 0.081, 0.62, iron)
  }
  k.box(-4.92, 0.9, 0, 0.09, 0.354, 2.14, ink)
  for (let j = -2; j <= 2; j++) k.add('b', -4.868, 0.9, j * 0.39, 0.027, 0.312, 0.18, gold, 3, 0, 0.38)
}

function junction(k: Kit, n: Node, branches: Node[], network?: RoadNetwork) {
  const { x, z } = n.center
  k.at(x, 0, z)
  k.box(0, 0.028, 0, 6.08, 0.1, 6.08, road, 7)
  for (let i = 0; i < 4; i++) {
    const a = (i * pi) / 2
    const b = branches.find((v) => cos(bearing(n, v) - a) > 0.99)
    k.at(x, 0, z, a)
    k.box(4.14, 0.108, 4.14, 2.2, 0.234, 2.2, paving, [58, 2.2, 1])
    if (!b) {
      k.box(4.14, 0.108, 0, 2.2, 0.234, 6.08, paving)
      k.box(3.12, 0.125, 0, 0.16, 0.238, 6.08, paper)
      continue
    }
    k.box(4.14, 0.028, 0, 2.2, 0.1, 6.08, road, 7)
    if (branches.length === 1) terminal(k)
    else {
      markings(k, yieldsToMain(n, b, network), !n.footbridge)
      const pad=setback(n,between(n,b))
      if(pad!==undefined)warningPads(k,pad)
      if (signalized(n, network)) signalMast(k)
    }
  }
}

// Rebuild only after road edits. All mutable surfaces are instanced so
// drawing, undoing and redrawing a road does not retain custom geometries.
export function districtStreets(k: Kit, w: Simulation, showBridge = true) {
  if (showBridge) {
    causeway(k)
    gateway(k)
    const n = tideBridge.a
    k.at(n.center.x, 0, n.center.z, n.yaw)
    markings(k, true)
  }
  const { nodes, edges } = w.network
  overpasses(k, w.network)
  for (const e of edges) {
    if (e.raised) raisedRoad(k, e, w.network)
    else if (e.custom && !e.bridge) street(k, e)
  }
  let connected = false
  for (const n of nodes) {
    if (!n.custom || !n.next.length) continue
    if (n.x === tideBridge.b.x && n.z === tideBridge.b.z) connected = true
    junction(
      k,
      n,
      n.drives.map((id) => nodes[id]),
      w.network,
    )
  }
  if (!connected && showBridge) junction(k, tideBridge.b, [tideBridge.a])
  k.at()
}
