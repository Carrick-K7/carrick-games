import { built, type Lot } from './city.ts'
import { design } from './designs.ts'
import { dwelling, unit } from './units.ts'
import { inValley, valleyName } from './valley.ts'
import { type Kit, cream, ink, iron } from './kit.ts'

// Both builders and props use lot-local coordinates (+z faces the street).
// The clear rectangle excludes the window sills, rails and pergola pier.
export function balcony(l: Lot, index = 0) {
  if (!dwelling(l) || !built(l)) return
  const u = unit(l, index)
  if (u.row) {
    const style = design(l)
    if (!style) return
    const h = l.h - (style === 2 ? 1.12 : 0.34)
    const y = Math.max(1.84, h / (l.h > 5.6 ? 3 : 2)) + 0.09
    // The projecting end house shares its corner with the garden tree.
    const left = u.x - u.w / 2 + (style === 2 ? 0.085 : 0.2)
    const right = u.x > 0 && u.front > 2.4 ? 3.21 : u.x + u.w / 2 - 0.2
    return surface('row', y, u.front, left, right, 0.735, 0, style === 2 ? u.x : undefined)
  }
  if (u.pool) {
    const dx = l.seed % 2 === 0 ? 0.59 : -1.07
    // The left-hand plan has the tree in front of the timber pier.
    return surface('pool', 2.56, 1.005, Math.max(-2.036, dx - 2.35), dx + 2.35, 1.166, dx > 0 ? 0.61 : 0)
  }
  if (!inValley(l)) return
  const town = valleyName(l)
  if (town === '白石溪' || town === '风铃海岸')
    return surface('villa', 2.39, u.front, -2.82, 1.18, 1.324)
}

function surface(kind: 'row' | 'pool' | 'villa', y: number, wall: number, left: number, right: number,
  depth: number, pier = 0, anchor?: number) {
  const d = depth - 0.33
  return {
    kind, y, x: (left + right + pier) / 2, z: wall + 0.19 + d / 2, w: right - left - pier - 0.244, d,
    left, right, wall, depth, anchor,
  }
}

type Balcony = NonNullable<ReturnType<typeof balcony>>

export function balustrade(k: Kit, deck: Balcony, paint: number) {
  const { kind, y, left, right, wall, depth, anchor } = deck
  const near = k.near, width = right - left, x = (left + right) / 2
  const pool = kind === 'pool', row = kind === 'row', compact = anchor !== undefined
  const back = wall + (kind === 'villa' || compact ? 0.174 : 0)
  const edge = wall + depth, front = edge - 0.063, span = width - 0.126
  const thickness = pool ? 0.045 : 0.112
  const frame = pool ? iron : kind === 'villa' ? paint : ink
  const cap = pool ? paint : compact ? 0xaa6740 : cream

  // The compact gable has a low sill. Tie the slab into the centre pier
  // between the windows. The detached balcony rests on the porch roof.
  k.box(x, y - thickness / 2, (back + edge) / 2, width, thickness, edge - back, cream)
  if (compact) k.box(anchor, y - 0.067, wall + 0.107, 0.163, 0.081, 0.233, cream)
  if (kind === 'villa')
    k.box(0, y - 0.129, wall + 0.695, 2.091, 0.046, 0.855, iron)

  // An odd number of bays leaves an open view of the central planting.
  const bays = compact ? 3 : 5
  k.box(x, y + 0.411, front, span + 0.087, 0.048, 0.075, cap)
  for (let i = 0; i <= bays; i++)
    k.box(x + (i / bays - 0.5) * span, y + 0.196, front, 0.039, 0.392, 0.041, frame)

  k.near = true
  // Anchor plates, shaped handrail nosing and a reveal under its lip.
  k.rod(x-span/2-.036,y+.419,front+.03,x+span/2+.036,y+.419,front+.03,.035,cap,[95,0])
  k.box(x,y+.39,front+.029,span+.016,.008,.015,paint,[92,4])
  for(let i=0;i<=bays;i++){
    const u=x+(i/bays-.5)*span
    k.add('round',u,y+.014,front,.088,.026,.094,frame,[92,4])
    k.box(u,y+.358,front,.053,.026,.051,paint,[92,4])
    for(const s of [-1,1])k.cyl(u+s*.031,y+.03,front+.029,.012,.008,0xb7c5c6,[92,4])
  }
  // The drip edge and a shadow under the coping catch the light.
  if (kind === 'villa') {
    const post = left + 0.262
    k.box(post, y - 0.267, wall + 0.064, 0.101, 0.317, 0.132, frame)
    k.rod(post, y - 0.39, wall + 0.119, post, y - 0.131, wall + 0.973, 0.068, frame, 0, 'b')
  }
  k.box(x, y - 0.032, edge, width + 0.006, 0.033, 0.018, pool ? paint : iron)
  k.box(x, y + 0.379, front, span + 0.051, 0.025, 0.054, frame)
  k.box(x, y + 0.077, front, span, 0.026, 0.033, frame)
  if (!pool) k.box(x, y - 0.098, edge, width - 0.027, 0.022, 0.021, paint)

  if (pool) {
    for (const h of [0.173, 0.272]) k.box(x, y + h, front, span, 0.015, 0.018, ink)
  } else {
    for (let i = 0; i < bays; i++) {
      const mid = x + ((i + 0.5) / bays - 0.5) * span
      for (const s of [-1, 1])
        k.box(mid + s * span / (6 * bays), y + 0.23, front, 0.019, 0.291, 0.021, frame)
    }
  }

  const rear = wall + 0.214, run = front - rear
  for (const s of [-1, 1]) {
    const end = x + s * span / 2
    k.box(end, y + 0.196, rear, 0.046, 0.392, 0.047, frame)
    k.box(end, y + 0.411, rear + (run - 0.075) / 2, 0.068, 0.048, run, cap)
    k.box(end, y + 0.077, rear + run / 2, 0.036, 0.026, run, frame)
    k.box(end, y + 0.031, front, 0.077, 0.062, 0.077, paint)
    const posts = row ? 2 : 4
    for (let i = 1; i <= posts; i++)
      k.box(end, y + 0.232, rear + run * i / (posts + 1), 0.022, 0.313, 0.022, frame)
  }
  k.near = near
}
