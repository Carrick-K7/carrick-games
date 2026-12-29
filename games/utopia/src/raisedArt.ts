import { pierHardware, seam } from './bridgeBearings.ts'
import { elevation as m } from './facadeSurface.ts'
import { type Kit, cream, gold, ink, iron, labels, paper, sign } from './kit.ts'
import { type Edge, type RoadNetwork } from './map.ts'
import { near, nearest, sampleAt } from './curves.ts'
import { road } from './avenues.ts'
import { pi } from './math.ts'

const steel = 0x226b75,
  concrete = 0xc6cecc,
  shoulder = 3.14

// Each ramp reuses the simulation's elevation samples. The short pitched
// slabs, markings and parapets are ordinary instances, including after undo.
function alignment(k: Kit, e: Edge, start: number, end: number) {
  const p = sampleAt(e, start),
    q = sampleAt(e, end)
  k.at((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2, p.a).grade(
    Math.atan2(q.y - p.y, end - start),
  )
  return Math.hypot(end - start, q.y - p.y)
}

function slab(k: Kit, e: Edge, start: number, end: number) {
  const length = alignment(k, e, start, end)
  k.box(0, 0.028, 0, length + 0.012, 0.1, 6.18, road, 7)
  k.box(0, -0.268, 0, length + 0.09, 0.532, 6.56, concrete)
  for (const s of [-1, 1]) {
    k.box(0, 0.098, s * 2.78, length, 0.019, 0.102, cream)
    k.box(0, 0.246, s * shoulder, length + 0.048, 0.417, 0.259, concrete)
    k.box(0, 0.492, s * shoulder, length + 0.066, 0.108, 0.26, steel)
    k.box(0, 0.835, s * shoulder, length + 0.086, 0.078, 0.118, cream, 3)
    k.box(0, -0.198, s * 3.28, length + 0.06, 0.212, 0.065, steel,m.steel)
    k.box(0,-.461,s*3.244,length+.074,.128,.118,ink,m.dark)
  }
}

function board(k: Kit, e: Edge, reverse: boolean) {
  const p = sampleAt(e, 9, 0, reverse)
  k.at(p.x, p.y, p.z, p.a)
  for (const s of [-1, 1]) {
    k.cyl(0, 2.01, s * shoulder, 0.13, 3.65, steel)
    k.cyl(0, 1.06, s * shoulder, 0.156, 0.33, gold, 3)
  }
  k.box(0, 3.75, 0, 0.149, 0.162, 6.44, steel)
  k.box(-0.118, 3.75, 1.28, 0.136, 0.79, 3.22, paper)
  k.box(-0.197, 3.75, 1.28, 0.037, 0.71, 3.13, steel)
  sign(k, -0.22, 3.75, 1.28, 2.93, 0.67, steel, labels.indexOf('潮汐高架'), -pi / 2)
  k.box(-0.133, 4.17, 1.28, 0.23, 0.06, 3.27, cream, 9)
}

export function raisedRoad(k: Kit, e: Edge, network: RoadNetwork) {
  const begin = 5.24, ramp = 30
  // Keep the central span planar. Subdivide only the two inclined ends.
  slab(k, e, ramp, e.span - ramp)
  for (let i = 0; i < 20; i++) {
    const start = begin + ((ramp - begin) * i) / 20
    const end = begin + ((ramp - begin) * (i + 1)) / 20
    slab(k, e, start, end)
    slab(k, e, e.span - end, e.span - start)
  }
  for(const d of [ramp+.081,e.span-ramp-.081]){
    const p=sampleAt(e,d)
    k.at(p.x,p.y,p.z,p.a)
    seam(k,.078,0)
  }
  const marks = Math.round((e.span - 2 * begin) / 2.84)
  for (let i = 0; i < marks; i++) {
    const d = begin + ((i + 0.5) * (e.span - 2 * begin)) / marks
    const length = alignment(k, e, d - 0.65, d + 0.65)
    k.box(0, 0.108, 0, length, 0.017, 0.109, 0xffedb4, 44)
  }
  for (let i = 0; i <= 2 * marks; i++) {
    const d = begin + (i * (e.span - 2 * begin)) / (2 * marks)
    const p = sampleAt(e, d)
    k.at(p.x, p.y, p.z, p.a)
    for (const s of [-1, 1]) {
      k.box(0, 0.645, s * shoulder, 0.079, 0.382, 0.082, steel)
      if (i % 3 === 0) k.box(0, 0.632, s * shoulder, 0.113, 0.111, 0.124, gold, 9)
    }
  }
  board(k, e, false)
  board(k, e, true)
  for (let d = 15; d < e.span - 9; d += 13) {
    const p = sampleAt(e, d)
    const side = d % 2 ? -1 : 1
    k.at(p.x, p.y, p.z, p.a)
    k.cyl(0, 1.906, side * shoulder, 0.091, 3.12, ink)
    k.box(0, 3.441, side * 2.716, 0.106, 0.105, 0.967, ink)
    k.box(0, 3.356, side * 2.468, 0.261, 0.116, 0.501, 0xffdb94, 9)
  }
  // A support must clear the complete street below, including pavements.
  for (let d = 10; d <= e.span - 10; d += 10) {
    const p = sampleAt(e, d)
    if (network.edges.some((v) => !v.raised && near(p, v, 7.5) && nearest(p, v).gap < 7.5)) continue
    k.at(p.x, 0, p.z, p.a)
    if (p.y < 1.5) continue
    k.add('round', 0, 0.158, 0, 1.81, 0.32, 2.91, iron)
    k.add('round', 0, (p.y - 0.75) / 2, 0, 1.19, p.y - 0.75, 1.76, concrete)
    k.at(p.x,p.y,p.z,p.a)
    const slope=Math.atan2(sampleAt(e,d+.5).y-sampleAt(e,d-.5).y,1)
    pierHardware(k,p.y,.534,slope,true)
    k.at(p.x,0,p.z,p.a)
    for (const s of [-1, 1]) {
      k.rod(0, Math.max(.35,p.y-2.21), s * 0.43, 0, p.y - .966, s * 2.35, 0.526, concrete, 0, 'b')
      k.box(0, p.y - 1.068, s * 2.61, 0.774, 0.062, 0.297, 0xffda9b, 9)
    }
  }
}
