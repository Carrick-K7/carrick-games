import { elevation as e } from './facadeSurface.ts'
import { type Kit, cream, gold, ink, iron } from './kit.ts'
import { dropBox } from './dropBox.ts'
import { finish } from './finishes.ts'

const enamel = 0x245969, frame = 0x243d4d

export function lamp(k: Kit, side: number) {
  const z = side * 3.41
  // Keep the original mast footprint and the single emissive
  // light box sampled by atmosphere.ts for both the glow and the pool.
  k.box(0, 1.55, z, .093, 3.1, .093, ink, finish.enamel)
  k.box(0, 3.067, side * 3.126, .099, .092, .65, frame, finish.enamel)
  k.box(0, 2.97, side * 2.76, .239, .15, .514, 0xffda87, 9)

  const near = k.near
  k.near = true
  // Keep the brace above open umbrellas and the pedestal below the shin.
  k.rod(0, 2.755, z, 0, 3.045, side * 3.038, .052, enamel, finish.enamel, 'b')
  k.box(0, 2.751, z, .112, .055, .112, gold, finish.enamel)
  k.add('round', 0, 3.06, side * 2.76, .306, .094, .547, enamel, e.steel)
  k.box(0, 3.115, side * 2.76, .206, .037, .401, frame, [47, 0])
  k.box(0, 3.005, side * 2.76, .272, .019, .534, cream, finish.enamel)
  k.box(0, .258, z, .206, .076, .206, frame, finish.enamel)
  k.box(0, .407, z, .143, .23, .143, enamel, [47, 1])
  k.box(0, .414, side*3.485, .085, .138, .011, iron, [47, 3])
  k.box(0, .523, z, .151, .028, .151, iron, finish.enamel)
  k.box(0, .646, z, .104, .046, .104, gold, 3)
  k.near = near
}

export function litterBin(k: Kit, side: number) {
  const near = k.near
  k.near = true
  const z = side * 4.92
  // Both drop chutes are recessed. The two front doors and overhanging
  // rain cap fits inside the old lid’s footprint, outside the footpath.
  k.add(dropBox(side), 0, .5, z, .44, .62, .42, 0x284f52, [47, 2])
  k.add('round', 0, .843, z, .50, .074, .48, frame, e.steel)
  for (const t of [-1,1])
    k.box(t*.191,.821,z,.031,.032,.451,iron,e.steel)
  k.box(0, .884, z, .405, .032, .39, iron, finish.enamel)
  k.box(0, .267, z, .445, .052, .426, frame, finish.enamel)
  for (const s of [-1, 1]) {
    const x = .099 * s * side
    const paint = s < 0 ? 0x317d93 : 0x35846d
    k.box(x, .451, side * 4.704, .183, .291, .024, paint, finish.enamel)
    k.box(x, .61, side * 4.699, .183, .018, .034, s < 0 ? 0xffce70 : 0xb6e896, 3)
    k.box(x, .764, side * 4.698, .184, .046, .036, paint, finish.enamel)
  }
  // Bottle and folded paper pictograms face the pavement on both sides.
  k.box(-.099 * side, .453, side * 4.69, .047, .072, .006, cream)
  k.box(-.099 * side, .5, side * 4.69, .022, .026, .006, cream)
  k.box(.108 * side, .449, side * 4.69, .067, .078, .006, cream)
  k.box(.091 * side, .469, side * 4.688, .067, .078, .006, 0x35846d)
  k.box(.091 * side, .469, side * 4.685, .055, .066, .005, cream)
  k.near = near
}
