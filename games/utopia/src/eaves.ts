import { standingSeams, flue, roofDuct, ridge as ridgeCap } from './flashing.ts'
import { hipTiles, gableTiles } from './roofTiles.ts'
import type { Lot } from './city.ts'
import { type Kit, cream, ink, iron } from './kit.ts'

// A recessed roof deck retains the original roof colour. Raise a narrow
// parapet around it with an overhanging metal coping on all four faces.
function parapet(k: Kit, x: number, y: number, z: number, w: number, d: number, tile: number) {
  for (const s of [-1, 1]) {
    k.box(x, y + 0.05, z + s * (d / 2 - 0.066), w - 0.036, 0.13, 0.095, cream)
    k.box(x, y + 0.132, z + s * (d / 2 - 0.066), w, 0.044, 0.132, tile)
    k.box(x + s * (w / 2 - 0.066), y + 0.05, z, 0.095, 0.13, d - 0.227, cream)
    k.box(x + s * (w / 2 - 0.066), y + 0.132, z, 0.132, 0.044, d - 0.264, tile)
  }
}

// Put the hopper up against the cornice. Tight straps and a short angled
// shoe at the foot distinguish the drain from a vertical window mullion.
function leader(k: Kit, x: number, y: number, wall: number, side: number) {
  const z = wall + side * 0.061
  k.box(x, y - 0.059, z + side * 0.034, 0.148, 0.128, 0.156, ink)
  k.box(x, y + 0.007, z + side * 0.034, 0.168, 0.033, 0.173, iron)
  k.cyl(x, (y + 0.206) / 2, z, 0.074, y - 0.432, iron)
  for (const h of [0.49, y * 0.51, y - 0.31])
    k.box(x, h, z - side * 0.009, 0.097, 0.043, 0.121, ink)
  k.rod(x, 0.344, z, x, 0.263, z + side * 0.089, 0.079, iron)
}

export function rowEaves(k: Kit, x: number, w: number, z: number, h: number, flat: boolean, tile: number) {
  const near = k.near
  k.near = true
  if (flat) {
    parapet(k, x, h + 0.28, z, w - 0.008, 5.586, tile)
    standingSeams(k,x,h+.315,z,w-.23,5.21,x-.41,z-.63,1.14,.86,tile)
    for(const s of [-1,1]){
      k.box(x-.41+s*.529,h+.498,z-.63,.032,.047,.794,iron,[92,4])
      for(const t of [-1,1]) k.cyl(x-.41+s*.529,h+.525,z-.63+t*.342,.028,.014,ink,[92,4])
    }
    // Cap the existing low vent with a louvred hood.
    k.box(x - 0.41, h + 0.456, z - 0.63, 1.19, 0.043, 0.902, ink)
    for (let i = -2; i <= 2; i++)
      k.add('b', x - 0.41, h + 0.498, z - 0.63 + i * 0.148, 0.979, 0.041, 0.131, iron, 0, 0, 0.32)
    // Keep to the slim strip at the end of the facade outside the balcony.
    const side = Math.sign(x)
    const pipe = x + side * (w / 2 - 0.088)
    k.box(x, h - 0.027, z + 2.78, w - 0.025, 0.068, 0.117, tile)
    k.box(pipe, h + 0.139, z + 2.796, 0.097, 0.363, 0.087, iron)
    leader(k, pipe, h - 0.058, z + 2.7, 1)
  } else {
    // The gable rises by 1.058 over 49% of the frontage. Seat each
    // course just into the sloping face so it cannot float at either end.
    const run = w * 0.49, rise = 1.058
    for (const s of [-1, 1]) {
      const pitch = -s * Math.atan2(rise, run)
      k.add('b', x + s * run / 2, h + 0.53, z + 2.897, Math.hypot(run, rise) + 0.049, 0.126, 0.081,
        cream, 0, 0, 0, pitch)
      gableTiles(k,x,h,z,s,run,rise,tile)
      // The outer two houses collect water from the shared valleys too.
      if (x !== 0) k.box(x + s * run, h - 0.072, z, 0.126, 0.096, 5.78, ink)
    }
    if (x !== 0) leader(k, x + Math.sign(x) * (w / 2 - 0.077), h - 0.11, z - 2.7, -1)
    ridgeCap(k,x, h + 1.117, z - 2.935, x, h + 1.117, z - 1.7, 0.167, tile)
    ridgeCap(k,x, h + 1.117, z - 1.16, x, h + 1.117, z + 2.935, 0.167, tile)
    // Bring the existing stack above the new ridge cap.
    k.box(x, h + 1.118, z - 1.43, 0.368, 0.376, 0.57, cream)
    k.box(x, h + 1.32, z - 1.43, 0.472, 0.085, 0.673, tile)
    flue(k,x,h+1.3625,z-1.43,.472,0xb85d43)
    for (const s of [-1,1]) {
      const slope=rise/run
      k.add('b',x+s*.205,h+1.171-.205*slope,z-1.43,.212*Math.hypot(1,slope),.044,.681,
        iron,[92,4],0,0,-s*Math.atan(slope))
    }
  }
  k.near = near
}

// The hipped roof uses Kit's four-sided cone, with corner radius 0.706.
export function villaEaves(k: Kit, l: Lot, w: number, d: number, tile: number) {
  const near = k.near
  k.near = true
  const radius = 0.706 * Math.SQRT1_2
  const a = (w + 0.63) * radius, b = (d + 0.63) * radius, z = -0.45
  const eave = 3.835, ridge = eave + 1.67
  k.add(hipTiles,0,4.67,z,w+.63,1.67,d+.63,tile,[93,0,2,l.seed%29])
  for (const s of [-1, 1]) {
    k.box(0, eave - 0.046, z + s * (b - 0.148), a * 2, 0.098, 0.353, cream)
    k.box(s * (a - 0.148), eave - 0.046, z, 0.353, 0.098, 2 * b - 0.649, cream)
    k.box(0, eave - 0.021, z + s * (b + 0.04), 2 * a + 0.176, 0.085, 0.096, ink)
    k.box(s * (a + 0.04), eave - 0.021, z, 0.096, 0.085, 2 * b - 0.016, ink)
    for (const t of [-1, 1]) ridgeCap(k,0, ridge, z, s * a, eave, z + t * b, 0.122, tile)

  }
  const pipe = (l.seed % 2 ? 1 : -1) * (w / 2 - 0.113)
  k.rod(pipe, eave - 0.025, z - b - 0.043, pipe, eave - 0.223, z - d / 2 - 0.094, 0.096, iron)
  leader(k, pipe, eave - 0.224, z - d / 2, -1)
  k.box(-1.66, 5.253, -1.33, 0.772, 0.091, 0.758, tile)
  flue(k,-1.66,5.2985,-1.33,.772,0xb85d43)
  k.near = near
}

export function poolEaves(k: Kit, l: Lot) {
  const near = k.near
  k.near = true
  const x = l.seed % 2 === 0 ? 0.59 : -1.07
  parapet(k, x, 4.815, -1.04, 5.124, 4.876, 0x516365)
  standingSeams(k,x,4.883,-1.04,4.82,4.52,x+.96,-2.28,.86,.77,0x626b6c)
  roofDuct(k,x+.96,-2.28)
  // The extension sits above the pool and pergola. Drop the drain at
  // the aligned rear walls, leaving the entire upper terrace unobstructed.
  const pipe = x - 2.257
  k.box(pipe, 4.727, -3.429, 0.108, 0.423, 0.153, iron)
  k.box(pipe, 4.395, -3.325, 0.086, 0.378, 0.093, ink)
  leader(k, pipe, 4.541, -3.335, -1)
  k.near = near
}
