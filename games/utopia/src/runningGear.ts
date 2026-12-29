import { transitPane } from './transitGlass.ts'
import { roadWheel } from './alloy.ts'
import * as T from 'three'
import { fleet } from './fleet.ts'
import { custom, gold, type Kit, paper } from './kit.ts'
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
].map(([r, z]) => new T.Vector2(r, z)), 48))

const black = 0x172231, silver = 0xc8d4d6, warm = 0xfff1bc, red = 0xee3c38

export function wheels(k: Kit, c: Car, r: number, close: boolean, detail: boolean, fine = true) {
  const [, l, w] = fleet[c.kind], axle = l * (c.kind === 9 ? .344 : .317)
  const p = detail ? axles(c) : undefined
  const roll = p ? -p.distance / r % TAU : 0
  const swept = !!c.ev || c.kind === 5 || c.kind === 6 || c.kind === 12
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
    k.add(tyre, x, r, z, 2*r, .164, 2*r, black, [50, roll, -1], turn, pi/2)
    roadWheel(k,x,z,r,.164,side,turn,roll,swept,fine,c.color)
  }
}

// Revolved rather than painted rings. The polished lip rises around a
// recessed, flared reflector. Its axis points forward (+X after -pi/2).
const recess=(points:number[][])=>custom(new T.LatheGeometry(
  points.map(([r,h])=>new T.Vector2(r,h)),72))
export const bezel=recess([[.334,0],[.421,0],[.429,.012],[.429,.129],[.422,.157],
  [.406,.166],[.381,.166],[.369,.159],[.364,.143],[.36,.069],[.334,0]])
export const bowl=recess([[.141,.012],[.339,.015],[.368,.113],[.366,.129],[.346,.128],
  [.321,.097],[.273,.064],[.198,.044],[.141,.041],[.141,.012]])
export function runningLights(k: Kit, c: Car, belt: number, close: boolean, detail: boolean) {
  const [, l, w] = fleet[c.kind]
  const f = l / 2, y = belt - .158, sport = c.kind === 5
  const off = c.parking?.phase === 'park', head = off ? 0 : 9, tail = off ? 0 : c.speed < .2 ? 10 : 9
  const lens = close ? 'round' : 'b', h = sport ? .066 : .096
  for (const s of [-1, 1]) {
    const z = s * .328 * w
    k.add(lens, f + .019, y, z, .058, h, .216 * w, detail?0x243644:warm, detail?0:head)
    k.add(lens, -f - .019, y, z, .052, h, .22 * w, red, tail)
    if (!close) continue
    // Surrounds sit behind the lenses and ahead of the body, clear of the bonnet.
    k.add('round', f, y, z, .071, h + .048, .254 * w, black)
    k.add('round', -f, y, z, .066, h + .036, .25 * w, black)
    k.add('round', s * (f + .007), .304, 0, .055, .139, w * .49, black)
    if (detail) k.add('round', s * (f - .029), .247, 0, .096, .044, w * .875, black)
    k.box(s * (f + .038), .312, 0, .024, .084, .258, c.kind === 1 ? gold : paper)
    if (!detail) continue
    for(const d of [-1,1]){
      const u=z+d*w*.048
      k.add(bezel,f+.045,y,u,h,h,h,0xbdd1d4,49,0,0,-pi/2)
      k.add(bowl,f+.045,y,u,h,h,h,0x8298a7,49,0,0,-pi/2)
      k.add('disc',f+.045+h*.06,y,u,h*.337,.004,h*.337,warm,head,0,0,pi/2)
      k.add('disc',f+.045+h*.086,y,u,h*.219,.004,h*.219,0xfffbd8,head,0,0,pi/2)
      k.add(transitPane,f+.045+h*.174,y,u,h*.852,h*.852,1,0x91bbcd,[0,2],pi/2)
    }
    k.add('round',f+.049,y-h*.514,z,.01,.006,.188*w,warm,head)
    k.box(f + .045, y, z + s*.109*w, .016, h * .84, .019*w, gold, head)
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
