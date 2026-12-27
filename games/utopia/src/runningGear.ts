import * as T from 'three'
import { fleet } from './fleet.ts'
import { custom, gold, ink, type Kit, paper } from './kit.ts'
import { clamp, cos, pi, sin, TAU } from './math.ts'
import type { Car } from './simulation.ts'

// Keep a rendering history per vehicle. Multiple renders of the same
// instant (including paused views) must not advance the spokes.
type Axles = { x: number; z: number; a: number; distance: number; steer: number }
const previous = new WeakMap<Car, Axles>()
function axles(c: Car) {
  let p = previous.get(c)
  if (!p) {
    p = { x: c.x, z: c.z, a: c.a, distance: 0, steer: 0 }
    previous.set(c, p)
  } else if (c.x !== p.x || c.z !== p.z || c.a !== p.a) {
    const dx = c.x - p.x, dz = c.z - p.z
    const da = Math.atan2(sin(c.a - p.a), cos(c.a - p.a))
    const ds = dx * cos(c.a - da / 2) - dz * sin(c.a - da / 2)
    // Treat gaps in visibility and jumps to a parking bay as a new pose.
    if (Math.abs(ds) > .0001 && dx * dx + dz * dz < 4) {
      p.distance += ds
      p.steer = clamp(Math.atan(da * fleet[c.kind][1] * .634 / ds), -.44, .44)
    } else p.steer = 0
    p.x = c.x
    p.z = c.z
    p.a = c.a
  }
  return p
}
export const steering = (c: Car) => axles(c).steer

// Turn the tread around the axle. Grooves and rounded shoulders share
// the same section on both sides of the car.
export const tyre = custom(new T.LatheGeometry([
  [.294, -.51], [.402, -.506], [.468, -.429], [.496, -.342],
  [.5, -.173], [.478, -.147], [.5, -.12], [.5, .12],
  [.478, .147], [.5, .173], [.496, .342], [.468, .429], [.402, .506], [.294, .51],
].map(([r, z]) => new T.Vector2(r, z)), 20))

function alloy(n: number) {
  const v: number[] = [], tris: number[] = []
  for (let i = 0; i < n; i++) {
    const t = i * TAU / n
    const pt = (r: number, a: number) => v.push(r * cos(t + a), r * sin(t + a), 0)
    const j = v.length / 3
    pt(.035, -.324)
    pt(.31, .046)
    pt(.31, .192)
    pt(.035, .324)
    tris.push(j, j + 1, j + 2, j, j + 2, j + 3)
    for (let t = 0; t < 4; t++) {
      const a = t * TAU / (4 * n), b = (t + 1) * TAU / (4 * n), k = v.length / 3
      pt(.281, a)
      pt(.312, a)
      pt(.312, b)
      pt(.281, b)
      tris.push(k, k + 1, k + 2, k, k + 2, k + 3)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
  g.setIndex(tris)
  g.computeVertexNormals()
  return custom(g)
}
const split = alloy(5), turbine = alloy(8)
const black = 0x172231, silver = 0xc8d4d6, warm = 0xfff1bc, red = 0xee3c38

export function wheels(k: Kit, c: Car, r: number, close: boolean, detail: boolean) {
  const [, l, w] = fleet[c.kind], axle = l * (c.kind === 9 ? .344 : .317)
  const p = detail ? axles(c) : undefined
  const roll = p ? -p.distance / r % TAU : 0
  const rim = c.ev || c.kind === 5 ? turbine : split
  for (const j of [-1, 1]) for (const side of [-1, 1]) {
    const turn = p && j === 1 ? p.steer : 0
    const x = j * axle, z = side * w * .462
    if (!close) {
      k.add('pole', x, r, z, 2 * r, .153, 2 * r, black, 0, 0, pi / 2)
      continue
    }
    if (!detail) {
      k.add('c', x, r, z, 2 * r, .164, 2 * r, black, 0, 0, pi / 2)
      k.add('pole', x, r, z + .084 * side, 1.17 * r, .017, 1.17 * r, silver, 0, 0, pi / 2)
      continue
    }
    const dx = side * sin(turn), dz = side * cos(turn)
    k.add(tyre, x, r, z, 2 * r, .164, 2 * r, black, 0, turn, pi / 2)
    k.add('c', x, r, z, r * 1.23, .16, r * 1.23, ink, 0, turn, pi / 2)
    k.add(rim, x + .084 * dx, r, z + .084 * dz, 2 * r, 2 * r, 1, silver, 0,
      side < 0 ? turn + pi : turn, 0, side * roll)
    k.add('pole', x + .088 * dx, r, z + .088 * dz, .69 * r, .016, .69 * r, silver, 0, turn, pi / 2)
    k.add('pole', x + .099 * dx, r, z + .099 * dz, .4 * r, .009, .4 * r, black, 0, turn, pi / 2)
  }
}

export function runningLights(k: Kit, c: Car, belt: number, close: boolean, detail: boolean) {
  const [, l, w] = fleet[c.kind]
  const f = l / 2, y = belt - .158, sport = c.kind === 5
  const off = c.parking?.phase === 'park', head = off ? 0 : 9, tail = off ? 0 : c.speed < .2 ? 10 : 9
  const lens = close ? 'round' : 'b', h = sport ? .066 : .096
  for (const s of [-1, 1]) {
    const z = s * .328 * w
    k.add(lens, f + .019, y, z, .058, h, .216 * w, warm, head)
    k.add(lens, -f - .019, y, z, .052, h, .22 * w, red, tail)
    if (!close) continue
    // Surrounds sit behind the lenses and ahead of the body, clear of the bonnet.
    k.add('round', f, y, z, .071, h + .048, .254 * w, black)
    k.add('round', -f, y, z, .066, h + .036, .25 * w, black)
    k.add('round', s * (f + .007), .304, 0, .055, .139, w * .49, black)
    if (detail) k.add('round', s * (f - .029), .247, 0, .096, .044, w * .875, black)
    k.box(s * (f + .038), .312, 0, .024, .084, .258, c.kind === 1 ? gold : paper)
    if (!detail) continue
    k.box(f + .049, y - h * .19, z, .006, .012, .196 * w, silver)
    k.box(f + .045, y, z * 1.28, .016, h * .84, .028, gold, head)
    k.box(-f - .046, y + .008, z, .009, .017, .138 * w, 0xffbd80, tail)
    k.box(-f - .039, y, z * .665, .01, .036, .043, paper)
  }
  if (!detail) return
  k.add('round', f + .007, y, 0, .046, h + .027, w * .388, black)
  for (let i = -1; i <= 1; i++)
    k.box(f + .031, y + i * h * .33, 0, .008, .009, w * .352, i ? 0x637586 : silver)
  k.add('pole', f + .039, y, 0, .06, .017, .06, silver, 0, 0, 0, pi / 2)
  k.add('pole', f + .048, y, 0, .038, .008, .038, c.color, 0, 0, 0, pi / 2)
}
