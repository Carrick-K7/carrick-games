import { type Kit, cream, ink, iron } from './kit.ts'

const enamel = 0x215564, amber = 0xffc456

// On curved roads the frame follows each post. The editable district uses
// one frame for its entire straight barrier and supplies a local X offset.
export function guardPost(k: Kit, z: number, index: number, bridge: boolean, offset?: number) {
  const x = offset ?? 0, s = Math.sign(z), marked = index % 3 === 1
  // These three uprights provide the original BlockGrid footprints. Keep
  // all the fittings short so they never create extra navigation obstacles.
  if (bridge) k.box(x, 0.43, z, 0.084, 0.51, 0.084, iron)
  else if (offset !== undefined) k.box(x, 0.438, z, 0.093, 0.621, 0.112, iron)
  else k.box(x, 0.435, z, 0.096, 0.626, 0.088, iron)
  if (!bridge && marked) k.box(x, 0.61, z - s * 0.067, 0.167, 0.122, 0.041, amber, 3)

  // Reuse the street's instanced boxes for the flared steel shoes and
  // collars. Leave the continuous rails and the reflector rhythm at distance.
  const near = k.near
  k.near = true
  k.box(x, 0.242, z, 0.176, 0.043, 0.143, ink)
  for (const d of [-1, 1])
    k.add('b', x + d * 0.05, 0.294, z, 0.042, 0.092, 0.109, enamel, 0, 0, 0, d * 0.4)
  if (bridge) {
    k.box(x, 0.426, z, 0.148, 0.081, 0.127, enamel)
    k.box(x, 0.665, z, 0.146, 0.144, 0.148, enamel)
    // A warm inset faces the promenade at every third joint.
    if (marked) {
      k.box(x, 0.664, z - s * 0.076, 0.089, 0.095, 0.016, ink)
      k.box(x, 0.664, z - s * 0.086, 0.063, 0.069, 0.009, amber, 3)
    } else k.box(x, 0.665, z - s * 0.074, 0.074, 0.024, 0.017, cream)
  } else {
    // The district's solid cap is taller than the original ribbon.
    const top = offset === undefined ? 0.741 : 0.767
    k.box(x, top - 0.019, z, 0.141, 0.069, 0.148, enamel)
    k.box(x, 0.457, z, 0.134, 0.062, 0.135, ink)
    if (marked) {
      k.box(x, 0.61, z - s * 0.063, 0.208, 0.154, 0.031, ink)
      k.add('b', x, 0.61, z - s * 0.089, 0.027, 0.116, 0.006, cream, 3, 0, 0, s * 0.49)
    }
  }
  k.near = near
}
