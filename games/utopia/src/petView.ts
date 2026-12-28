import { boards, pile } from './rug.ts'
import { teddy, petBed, petBowl, toyBall, ballRadius, throwPoint } from './companion.ts'
import { bed, bowl, fetch, play, type Dog } from './pets.ts'
import { unit } from './units.ts'
import type { Kit } from './kit.ts'
import { pi, clamp } from './math.ts'
import { street } from './interiors.ts'
import { lotAngle } from './curves.ts'

export function petScene(k: Kit, dog: Dog, cut?: { cx: number; cz: number }) {
  const l = dog.owner.home!,
    u = unit(l, dog.owner.id)
  const angle = cut ? 0 : lotAngle(l)
  const heading = (a: number) => angle + (u.mirror < 0 ? pi - a : a)
  const point = (p: { x: number; back: number }) => {
    const x = u.x + u.mirror * p.x,
      z = u.front - p.back
    return cut ? { x: x - cut.cx, z: z - cut.cz } : street(l, x, z)
  }
  const pillow = point(bed),
    dish = point(bowl),
    spot = point(dog)
  const y = pile(u.w, bed.x, bed.back)
  petBed(k, pillow.x, y, pillow.z, heading(-pi / 2))
  const food = dog.phase === 'food' ? 1 : dog.phase === 'eat' ? 1 - clamp(dog.age / 3.8) : 0
  // The water bowl is towards the front window even in the mirrored unit.
  petBowl(k, dish.x, boards, dish.z, angle, food)
  if (dog.phase !== 'carry') {
    const start = point({ ...play, back: play.back - 0.225 })
    if (dog.phase === 'ball' || dog.phase === 'pickup') {
      const dest = point(fetch)
      const time = dog.phase === 'ball' ? dog.age / 0.98 : 1
      const p = throwPoint(start.x, start.z, dest.x, dest.z, pile(u.w,fetch.x,fetch.back), time)
      toyBall(k, p.x, p.y, p.z, Math.min(time, 1) * 16)
    } else toyBall(k, start.x, boards + ballRadius, start.z)
  }
  const ca = Math.cos(dog.a), sa = Math.sin(dog.a)
  const ground = (right:number, back:number) => {
    const dist = Math.hypot((right-bed.x)/.192,(back-bed.back)/.254)
    const r = clamp((1.22 - dist) / .56)
    return pile(u.w,right,back) + .054*r*r*(3-2*r)
  }
  const base = ground(dog.x,dog.back)
  // The paws cross pile, binding, wood and bed at different times.
  const paw = (x:number,z:number) => ground(
    dog.x + ca*x + u.mirror*sa*z, dog.back + sa*x - u.mirror*ca*z
  ) - base
  teddy(k, spot.x, base, spot.z, heading(dog.a), dog.age, dog.action, dog.animation, 0, true, paw)
}
