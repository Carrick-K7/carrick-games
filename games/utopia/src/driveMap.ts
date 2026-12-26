import { reclaimed } from './planning.ts'
import { localPoint, near, offset, sampleAt } from './curves.ts'
import { arcLen, lead, ramp, through } from './express.ts'
import { clamp, dist, type Point } from './math.ts'
import { garages, spaces } from './parking.ts'
import type { Simulation } from './simulation.ts'
import type { Kit } from './kit.ts'

export function driveMap(canvas: HTMLCanvasElement, w: Simulation) {
  const car = w.coupe
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const nearest = garages.reduce((a, b) => (dist(a.p, car) < dist(b.p, car) ? a : b))
  const gate = sampleAt(spaces.find((s) => s.garage === nearest)!.incoming, 0)
  const d = dist(car, gate)
  const scale = d < 19 ? 3.4 : 1.72
  const screen = (p: Point) => {
    const q = localPoint(p, car, car.a)
    return [90 + q.z * scale, 89 - q.x * scale] as const
  }
  ctx.setTransform(2, 0, 0, 2, 0, 0)
  ctx.fillStyle = '#153143'
  ctx.fillRect(0, 0, 180, 169)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  function line(points: Point[], color: string, width: number) {
    ctx!.beginPath()
    for (const p of points) ctx!.lineTo(...screen(p))
    ctx!.strokeStyle = color
    ctx!.lineWidth = width
    ctx!.stroke()
  }
  for (const e of w.network.edges) {
    if (e.walkOnly || !near(car, e, 85)) continue
    line(e.line, e.rapid || through(e.a, e.b) ? '#548984' : e.raised ? '#8f8480' : '#536676', 5.4 * scale)
  }
  for (const n of w.network.nodes) {
    if (n.fillet && near(car, n.fillet, 85)) line(n.fillet.line, '#536676', 5.4 * scale)
    if (n.rotary && dist(n.center, car) < 80) {
      ctx.beginPath()
      ctx.arc(...screen(n.center), 4.62 * scale, 0, Math.PI * 2)
      ctx.strokeStyle = '#627d90'
      ctx.lineWidth = 3.5 * scale
      ctx.stroke()
    }
  }
  for (let i = 0; i < 4; i++) {
    if (dist(car, ramp(i, lead)) > 92) continue
    line(
      Array.from({ length: 25 }, (_, j) => ramp(i, lead + (arcLen * j) / 24)),
      '#548984',
      2.6 * scale,
    )
  }
  if (car.assist) {
    const s = car.assist.slot
    const paths =
      car.assist.phase === 'back' || car.assist.phase === 'exit' ? [s.exit, s.stop] : [s.incoming, s.stop]
    for (const path of paths) line(path.line, '#65ecdd', 2.4)
  }
  for (const c of w.cars) {
    if (dist(c, car) > 75 || Math.abs(c.y - car.y) > 1.8) continue
    const [x, y] = screen(c)
    ctx.fillStyle = c.response ? '#ff775b' : '#bed5df'
    ctx.fillRect(x - 1.5, y - 1.5, 3, 3)
  }
  const [a, b] = screen(gate)
  const x = clamp(a, 12, 168),
    y = clamp(b, 12, 122)
  ctx.textAlign = 'center'
  const stage = w.era?.stage ?? 0
  if (reclaimed(car, stage)) {
    ctx.fillStyle = '#e1f8fc'
    ctx.font = 'bold 12px sans-serif'
    ctx.fillText(car.z < -584 ? '星湾里' : car.x > 540 ? '东岬港' : '潮汐新城', y < 32 && Math.abs(x - 90) < 40 ? 42 : 90, 17)
  }
  ctx.fillStyle = '#267dd0'
  ctx.fillRect(x - 9, y - 9, 18, 18)
  ctx.fillStyle = 'white'
  ctx.font = 'bold 13px sans-serif'
  ctx.fillText('P', x, y + 5)
  ctx.fillStyle = '#ffcd61'
  ctx.beginPath()
  ctx.moveTo(90, 79)
  ctx.lineTo(98, 96)
  ctx.lineTo(90, 93)
  ctx.lineTo(82, 96)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#102639'
  ctx.fillRect(0, 134, 180, 35)
  ctx.fillStyle = '#e1f8fc'
  ctx.fillText(nearest.name + '入口  ' + Math.round(d) + ' m', 90, 156)
}

// Mark the real lane where assistance can start, including the desired heading.
export function parkingPaint(k: Kit, w: Simulation) {
  const car = w.coupe
  if (!car.active) return
  const g = car.nearby
  if (!g) return
  const gate = offset(g.p, g.p.a, g.start - g.mid, 1.44)
  k.at(gate.x, 0.129, gate.z, g.p.a)
  for (let j = 0; j < 3; j++)
    for (const side of [-1, 1]) {
      k.box((j - 1) * 0.72, 0, side * 0.24, 0.63, 0.023, 0.118, 0x46eddf, 10, side * 0.77)
    }
  for (const s of spaces)
    if (s.garage === g && (!w.parking.taken.has(s) || s === car.assist?.slot)) {
      const p = sampleAt(s.stop, s.stop.span)
      k.at(p.x, 0.237, p.z, p.a)
      k.box(-1.26, 0, 0, 0.12, 0.03, 1.48, 0x46eddf, 10)
    }
  k.at()
}
