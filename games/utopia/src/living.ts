import { clinicSink } from './careHardware.ts'
import { clinicCot, waitingSeat, pump, supply } from './wardObjects.ts'
import { thin } from './civicObjects.ts'
import { elevation as e } from './facadeSurface.ts'
// Local coordinates use metres / 2. A single set of full-detail, furnished
// rooms is needed at the camera. Tenancy and reservations live in the simulation.
import { type Kit, cream, iron, ink, paper, gold, sign } from './kit.ts'
import { bedFrame } from './bedroom.ts'
import { lounge } from './lounge.ts'
import { unit, unitCount, homeSeat } from './units.ts'
import { stair, stairBack, stairY } from './homeMotion.ts'
import { bookcase, wardrobe, pendant, pleated, deck, succulent, casement, nursery, slidingPanel } from './joinery.ts'
import { furnishing as finish } from './houseSurface.ts'
import { cafeFinish as glaze } from './cafeSurface.ts'
import { teacup } from './softFurnishing.ts'
import type { Lot } from './city.ts'
import type { Simulation } from './simulation.ts'
import { lotAngle } from './curves.ts'

const oak = 0xc28656,
  teak = 0x865235,
  teal = 0x397168,
  milk = 0xfff1da
export function household(
  k: Kit,
  w: Simulation,
  l: Lot,
  index: number,
  section?: { floor: number; right: boolean; rear: boolean },
) {
  const u = unit(l, index),
    s = u.mirror,
    R = u.w / 2,
    f = u.front,
    mid = f - u.depth / 2,
    family = w.people.filter((p) => p.home === l && p.id % unitCount(l) === u.j),
    kids = family.some((p) => p.age < 18),
    music = family.some(p => /音乐|爵士|唱|琴|吉他/.test(p.hobby))
  const c = [0x568785, 0xcb755a, 0x537799, 0x80a56e][(l.seed + index) % 4]
  const lit = w.rooms.light(l, u.j, w.minutes)
  if (section) k.at(-u.x, -1.84 * section.floor, -mid)
  else k.at(l.x, 0, l.z, lotAngle(l))
  const X = (a: number) => u.x + s * a
  // Paired front windows and a framed view across the actual garden.
  if (!section)
    for (const y of [0, 1.84]) {
      const width = u.w - 0.051, depth = u.depth - 0.043
      const start = stair.start, end = stairBack(11) + 0.09
      // Keep the landing intact, but leave headroom through the slab and trim.
      const cut = 0.74
      if (!y) k.box(u.x, 0.198, mid, width, 0.067, depth, 0xe2b480,finish.parquet)
      else {
        k.box(X(cut / 2), 0.198 + y, mid, width - cut, 0.067, depth, 0xe2b480,finish.parquet)
        const x = X((cut - width) / 2)
        for (const [a, b] of [[0.0215, start], [end, u.depth - 0.0215]]) {
          k.box(x, 0.198 + y, f - (a + b) / 2, cut, 0.067, b - a, 0xe2b480,finish.parquet)
        }
        const rail = X(-R + 0.737)
        for (let i = 0; i <= 4; i++) k.cyl(rail, 2.327, f - start - i * 0.47, 0.035, 0.517, ink,glaze.paint)
        k.box(rail, 2.586, f - start - 0.94, 0.063, 0.063, 1.94, teak,finish.drawer)
      }
      for (const side of [-1, 1]) {
        k.box(X((R - 0.058) * side), y + 1.12, mid, 0.086, 1.87, u.depth - 0.04, side > 0 ? 0xedd4af : milk,65)
        k.box(X((R - 0.108) * side), y + 0.294, mid, 0.045, 0.125, u.depth - 0.044, oak,finish.drawer)
        k.box(X((R - 0.137) * side), y + 1.12, f - 0.146, 0.255, 1.785, 0.186, c)
      }
      k.box(u.x, y + 1.127, f - u.depth + 0.059, u.w - 0.051, 1.84, 0.098, milk,65)
      k.box(u.x, y + 0.392, f - 0.056, u.w - 0.05, 0.326, 0.089, oak)
      k.box(u.x, y + 1.82, f - 0.073, u.w - 0.05, 0.336, 0.126, milk)
      for (const side of [-1, 1]) k.box(X(0.268 * u.w * side), y + 1.11, f - 0.038, 0.057, 1.28, 0.086, teak)
      pendant(k,u.x,y+1.547,f-1.75,c,lit)
      for (const side of [-1,1]){
        const xp=X((R-.12)*side)
        k.box(xp,y+1.986,mid,.088,.062,u.depth-.181,oak,finish.drawer)
        k.box(xp,y+.359,mid,.059,.018,u.depth-.181,teak,finish.drawer)
      }
    }
  if (!section) k.box(u.x, 3.847, mid, u.w - 0.048, 0.08, u.depth - 0.059, cream)
  if (!section?.floor) {
    if (!section) {
      if(u.row)casement(k,X((u.w<3?.28:.23)*u.w),1.123,f,u.w<3?.703:1.452,c)
      k.box(u.entry, 1.024, f - 0.097, 0.713, 1.557, 0.076, teak,finish.upright)
      k.box(u.entry, 1.258, f - 0.156, 0.442, 0.452, 0.046, 0xe8c89f)
      k.ball(u.entry + 0.25, 0.917, f - 0.181, 0.069, 0.069, 0.069, gold,glaze.brass)
    }
    lounge(k, u, homeSeat(l, index), family, c, !section || section.right)
    // Bedroom with a sliding divider, staircase and a small loft studio.
    for (const side of [-1, 1]) {
      const a = X(side * (0.405 + (R - 0.405) / 2))
      slidingPanel(k,a,f-3.506,R-.405,s*side,!!section)
    }
    bedFrame(k, X(R - 0.618), 0.231, f - 4.47, 0.934, c, s, lit, false)
    wardrobe(k,X(-R+.293),f-4.51,s)
    if(kids)nursery(k,X(-R+.293),f-4.33)
    for (let i = 1; i < stair.end; i++) {
      const y = stairY(i) - 0.0615
      k.box(X(-R + stair.x), y, f - stairBack(i), 0.559, 0.123, 0.18, oak,finish.oak)
      k.box(X(-R+stair.x),y+.048,f-stairBack(i)+.091,.556,.021,.012,teak,finish.oak)
      k.box(X(-R+stair.x),y+.039,f-stairBack(i)+.091,.555,.006,.011,0xf5d39d,finish.oak)
      for (const a of [-1,1])
        k.box(X(-R+stair.x+a*.259),y-.04,f-stairBack(i),.026,.06,.181,teak,finish.upright)
      if (i % 2 === 1) k.cyl(X(-R + 0.673), y + 0.213, f - stairBack(i), 0.03, 0.421, ink,glaze.brushed)
    }
    k.rod(X(-R + 0.673), 0.679, f - 1.37, X(-R + 0.673), 2.26, f - 3.05, 0.055, teak,glaze.spindle)
    if (!u.row) {
      k.add('round', u.entry, 0.24325, f - 0.481, 0.95, 0.0235, 0.554, 0xae653b,finish.rug(.95,.554))
      for (let j = -2; j <= 2; j++)
        k.box(u.entry + j * 0.167, 0.257, f - 0.481, 0.034, 0.012, 0.435, 0xf4d299)
      k.box(X(1.455), 0.52, f - 0.325, 1.247, 0.561, 0.366, teak,finish.drawer)
      for (const j of [-1, 1]) {
        k.box(X(1.455 + j * 0.309), 0.52, f - 0.513, 0.577, 0.491, 0.045, oak,finish.upright)
        k.ball(X(1.455 + j * 0.067), 0.571, f - 0.547, 0.048, 0.048, 0.061, gold,glaze.brass)
      }
      k.box(X(1.455), 0.801, f - 0.327, 1.298, 0.059, 0.439, oak,finish.oak)
      succulent(k, X(1.927), 0.83, f - 0.33)
      deck(k,X(1.209),f-.33,s)
      bookcase(k, X(-R + 0.301), 0.235, f - 0.55, l.id,s,0.63)
      succulent(k, X(-R + 0.31), 1.465, f - 0.618)
      k.box(X(-0.923), 0.425, f - 2.47, 0.528, 0.39, 0.94, oak)
      k.box(X(-0.923), 0.637, f - 2.47, 0.538, 0.061, 0.969, milk)
      succulent(k, X(-0.923), 0.6675, f - 2.62)
    }
  }
  if (section && !section.floor) return
  bedFrame(k, X(R - 0.677), 2.067, f - 2.74, 1.086, c, s, lit, true)
  bookcase(k, X(-R + 0.249), 2.07, f - 4.38, l.seed,s)
  k.box(u.x, 2.495, f - 4.86, 1.136, 0.062, 0.48, oak,finish.oak)
  for (const j of [-1, 1]) k.box(X(j * 0.475), 2.281, f - 4.86, 0.078, 0.426, 0.38, teak,finish.upright)
  if (music) {
    const z = f - 4.84
    k.add('round', u.x, 2.579, z, 1.041, .106, .348, ink,glaze.paint)
    for (let i = 0; i < 21; i++) {
      const x = u.x + (i - 10) * .046
      k.box(x, 2.642, z + .05, .043, .025, .211, milk,glaze.porcelain)
      if (i % 7 !== 2 && i % 7 !== 6)
        k.box(x + .023, 2.668, z + .007, .026, .027, .125, 0x28303d,finish.ebony)
    }
    k.add('round', u.x, 2.636, z - .108, .186, .022, .072, c)
    for (let i = 0; i < 4; i++)
      k.cyl(u.x - .419 + i * .061, 2.645, z - .11, .043, .025, i ? iron : gold,i?glaze.brushed:glaze.brass)
    for (let i = 0; i < 6; i++)
      k.box(u.x + .204 + i * .045, 2.635, z - .11, .031, .009, .048, 0x263347)
  } else {
    k.add('round',u.x, 2.773, f - 5.031, 0.66, 0.443, 0.073, ink,glaze.paint)
    k.add('round',u.x,2.534,f-5.012,.279,.016,.137,ink,glaze.brushed)
    k.box(u.x,2.552,f-5.034,.067,.042,.048,iron,glaze.nickel)
    k.ball(u.x+.243,2.576,f-4.994,.012,.012,.007,0x8edcc0,glaze.paint)
    k.box(u.x, 2.78, f - 4.988, 0.591, 0.349, 0.03, c, finish.screenScene)
    k.add('round',u.x,2.539,f-4.746,.509,.027,.164,paper,glaze.paint)
    for(let i=0;i<4;i++)for(let j=0;j<13;j++){
      if(i===3&&j>=4&&j<=8)continue
      k.add('round',u.x+(j-6)*.037,2.556,f-4.798+i*.035,.032,.012,.031,j===12?c:0x596369,glaze.paint)
    }
    k.add('round',u.x,2.556,f-4.693,.18,.012,.031,ink,glaze.paint)
  }
  if (!music) {
    // Keep the drink clear of the screen and keyboard on the small desk.
    const x = X(.422), z = f - 4.798
    teacup(k,x,2.526,z,milk,0x764329,.58,s,true)
  }
  // Soft wool rug, a chair, a framed horizon and a bedside reading light.
  const rug = Math.min(2.06, u.w * 0.47, u.w - 1.6)
  k.add('round', u.x, 2.0835, f - 2.78, rug, 0.024, 1.554, teal,finish.rug(rug,1.554))
  k.add('round', u.x, 2.099, f - 2.78, rug - 0.108, 0.014, 1.46, milk,finish.rug(rug-.108,1.46))
  for (const side of [-1, 1])
    for (let i = 0; i < 3; i++)
      k.box(u.x, 2.108, f - 2.78 + side * (0.427 + i * 0.087), rug - 0.18, 0.007, 0.04, i === 1 ? gold : c)
  k.add('round', u.x, 2.325, f - 4.24, 0.481, 0.074, 0.37, c,finish.seat(.481,.37))
  k.add('round', u.x, 2.513, f - 4.073, 0.479, 0.386, 0.075, c,finish.side(.479,.386))
  for (const side of [-1, 1])
    for (const r of [-1, 1]) k.cyl(X(side * 0.184), 2.183, f - 4.24 + r * 0.122, 0.036, 0.229, teak)
  if (!section || section.rear) {
    const rear = f - u.depth + 0.145
    k.box(u.x, 3.38, rear, 1.187, 0.58, 0.06, teak)
    k.box(u.x, 3.38, rear + 0.04, 1.113, 0.509, 0.03, 0xf1d2a9)
    k.ball(X(0.282), 3.453, rear + 0.071, 0.199, 0.199, 0.016, 0xe78b51)
    for (let i = 0; i < 4; i++)
      k.box(
        u.x,
        3.156 + i * 0.05,
        rear + 0.074,
        1.11,
        0.054,
        0.026,
        [0x22526b, 0x37888b, 0x67aaa8, 0xa9cfc1][i],
      )
  }
  const lx = X(R - 0.45)
  const lz = f - 1.716
  k.add('round', lx, 2.264, lz, .521, .37, .48, teak)
  for (const y of [2.176, 2.347]) {
    k.box(lx - s * .257, y, lz, .027, .154, .418, oak)
    k.cyl(lx - s * .297, y, lz, .026, .039, gold)
    k.rod(lx - s * .303, y, lz - .062, lx - s * .303, y, lz + .062, .024, gold)
  }
  k.add('round', lx, 2.459, lz, .561, .032, .508, oak)
  k.cyl(lx, 2.495, lz, .204, .04, teak)
  k.cyl(lx, 2.635, lz, .037, .252, gold,glaze.brass)
  pleated(k,lx,2.788,lz,c,lit)
  if (!u.row) {
    k.add('round', X(0.95), 2.0875, f - 2.49, 2.275, 0.032, 1.618, 0xc16b56,finish.rug(2.275,1.618))
    k.add('round', X(0.95), 2.106, f - 2.49, 2.128, 0.012, 1.492, 0xffdbad,finish.rug(2.128,1.492))
    for (let j = -4; j <= 4; j++)
      k.box(X(0.95 + j * 0.219), 2.116, f - 2.49, 0.084, 0.009, 1.387, j % 2 ? 0xe2986d : 0xf2c991)
    succulent(k, X(1.25), 2.0715, f - 4.86)
    k.box(X(-1.132), 2.261, f - 4.814, 0.617, 0.39, 0.54, teak)
    for (let i = 0; i < 2; i++) {
      k.box(X(-1.132), 2.177 + i * 0.176, f - 4.545, 0.551, 0.149, 0.02, oak)
      k.ball(X(-1.132), 2.177 + i * 0.176, f - 4.515, 0.064, 0.054, 0.056, gold)
      k.box(X(-1.123), 2.484 + i * 0.07, f - 4.824, 0.423, 0.059, 0.251, i ? cream : c, 0, 0.13 * i)
    }
  }
}
export function clinic(k: Kit, short = false) {
  k.add(thin,0,.239,-.805,3.343,.038,.309,0x415361,e.steel)
  k.box(0, 0.523, -0.805, 3.42, 0.57, 0.345, cream)
  k.add(thin,0,.811,-.805,3.5,.095,.405,teal,e.stone(3.5,.095,.405))
  pump(k,-.908,.8585,-.812,teal)
  k.box(0, 0.54, -0.63, 3.44, 0.461, 0.054, teal)
  for (const j of [-1, 1]) {
    k.box(j * 1.89, short ? 0.536 : 1.24, -1.928, 1.52, short ? 0.461 : 1.822, 0.258, cream)
    for (let r = 0; r < (short ? 1 : 5); r++) {
      k.add(thin,j * 1.89, .452+r*.341,-1.76,1.49,.034,.242,iron,e.steel)
      for (let q = 0; q < 8; q++) {
        const x = j * 1.89 - 0.616 + q * 0.173
        supply(k,x,.469+r*.341,q+r)
      }
    }
    for (let a = -1; a <= 1; a++) {
      const x = j * 1.87 + a * 0.51
      waitingSeat(k,x,teal)
    }
  }
  if (!short) sign(k, 0, 1.887, -2, 1.95, 0.504, teal, 21)
  for (const a of [0, 1]) k.box(0, 0.556, -0.583, a ? 0.103 : 0.312, a ? 0.312 : 0.103, 0.032, milk)
  k.add(thin,1.07,1.087,-.889,.601,.363,.069,ink,e.dark)
  k.add(thin,1.07,1.087,-.925,.56,.319,.009,0x5596b4,[38,1])
  k.add(thin,1.07,.87,-.889,.276,.023,.172,ink,e.dark)
  k.add(thin,1.07,1.076,-.853,.067,.046,.011,teal,e.steel)
  k.cyl(1.07, 0.955, -0.905, 0.044, 0.21, ink)
  succulent(k, -1.34, 0.86, -0.793)
  clinicCot(k,teal)
  clinicSink(k)
}
