import { teddy, petBed, petBowl, toyBall, throwPoint } from './companion.ts'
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
  const y = 0.261
  petBed(k, pillow.x, y, pillow.z, heading(-pi / 2))
  const food = dog.phase === 'food' ? 1 : dog.phase === 'eat' ? 1 - clamp(dog.age / 3.8) : 0
  petBowl(k, dish.x, 0.236, dish.z, heading(0), food)
  if (dog.phase !== 'carry') {
    const start = point({ ...play, back: play.back - 0.225 })
    if (dog.phase === 'ball' || dog.phase === 'pickup') {
      const dest = point(fetch)
      const time = dog.phase === 'ball' ? dog.age / 0.98 : 1
      const p = throwPoint(start.x, start.z, dest.x, dest.z, y, time)
      toyBall(k, p.x, p.y, p.z, Math.min(time, 1) * 16)
    } else toyBall(k, start.x, 0.27, start.z)
  }
  const lift = 0.054 * clamp(1 - Math.hypot(dog.back - bed.back, dog.x - bed.x) / 0.32)
  teddy(k, spot.x, y + lift, spot.z, heading(dog.a), dog.age, dog.action, dog.animation, 0, true)
}
