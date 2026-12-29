import type { Kit } from './kit.ts'

// The road is at .078. Seat the castings in the asphalt and keep even
// the raised ribs below the .102 tyre and pedestrian contact plane.
const recess = 0x1c303d, rim = 0x82979e, plate = 0x354b59, rib = 0x68818a

export function manhole(k: Kit, side: number) {
  const near = k.near, z = side * 2.1
  k.near = true
  k.cyl(0, .077, z, .484, .018, recess)
  k.cyl(0, .085, z, .452, .012, rim, [45, 2])
  k.cyl(0, .09, z, .411, .012, plate, [45, 1])
  // Twin wave relief, flanked by recessed slots for a lifting key.
  for (const s of [-1, 1]) {
    k.box(s * .158, .095, z, .026, .011, .063, recess)
    k.box(0, .095, z + s * .155, .043, .011, .015, rib, [45, 2])
    for (let i = 0; i < 4; i++)
      k.box((i - 1.5) * .06, .095, z + s * .038, .071, .011, .019, rib, [45, 2], i % 2 ? -.49 : .49)
  }
  k.near = near
}

export function grate(k: Kit, side: number) {
  const near = k.near, z = side * 2.92
  k.near = true
  // Leave a strip of asphalt between the frame, edge line and kerb.
  k.box(0, .077, z, .56, .018, .18, recess)
  for (const s of [-1, 1]) {
    k.box(0, .09, z + s * .07, .536, .016, .018, rib, [45, 2])
    k.box(s * .258, .09, z, .02, .016, .122, rib, [45, 2])
  }
  for (let i = -3; i <= 3; i++) k.box(i * .064, .091, z, .024, .019, .133, rim, [45, 2])
  k.box(0, .09, z, .496, .016, .016, rib, [45, 2])
  k.near = near
}
