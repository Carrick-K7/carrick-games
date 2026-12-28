import { glazingBead, spanMounts, cornice, twinCap, roofPath } from './towerTrim.ts'
import { socket } from './diagrid.ts'
import { pitched, returnRail, skyPool } from './hotel.ts'
import { elevation } from './facadeSurface.ts'
import {
  cooling, lantern, pinnacle, plantRoom, plantedRail, roofRail, roofTurn,
  setback, skybridge, skylight, sunshade,
} from './towerDetails.ts'
import * as T from 'three'
import { custom, Kit, paper, cream, iron, gold, ink, glass } from './kit.ts'
import { design } from './designs.ts'
import type { Lot } from './city.ts'
import { tree, shrub } from './landscape.ts'
import { pi, cos, sin, pick } from './math.ts'

type RNG = () => number
const circle = custom(new T.CylinderGeometry(0.5, 0.5, 1, 112))
const bevel = new T.BoxGeometry()
const corners = bevel.getAttribute('position')
for (let i = 0; i < corners.count; i++)
  if (corners.getY(i) > 0) corners.setY(i, 0.5 + (corners.getX(i) - 0.5) * 0.93)
bevel.computeVertexNormals()
const sail = custom(bevel)
const copper = 0xc28856,
  pewter = 0x879fac,
  ice = 0x82ece5
const floorCount = (h: number) => Math.max(1, Math.round(h / 1.64))
const sides = [-1, 1]

function garden(k: Kit, x: number, y: number, z: number, r: RNG) {
  k.add('round', x, y + 0.19, z, 1.32, 0.38, 1.19, 0xe8dbc2)
  tree(k, x, z, 1.49 + r() * 0.49, r, y + 0.38, r() < 0.14)
  shrub(k, x - 0.39, z + 0.23, 0.68, r, y + 0.32)
}
function mechanical(k: Kit, y: number, x = 0, z = 0) {
  k.box(x - 0.58, y + 0.48, z, 1.53, 0.97, 1.6, 0xbfcacf)
  k.box(x - 0.58, y + 1, z, 1.61, 0.1, 1.74, cream)
  for (const s of sides) {
    k.box(x + 0.81, y + 0.21, z + s * 0.53, 0.98, 0.45, 0.82, paper)
    k.cyl(x + 0.81, y + 0.45, z + s * 0.53, 0.63, 0.055, iron)
  }
}
export function highrise(k: Kit, l: Lot, r: RNG) {
  const d = design(l),
    h = Math.max(8, l.h),
    base = 2.64,
    H = h - base,
    N = floorCount(H),
    fh = H / N
  const c = pick([0x1c637f, 0x22668d, 0x387593], r)
  if (d === 0) {
    // Elliptical curtain wall with continuous curved glazing and a lantern crown.
    const w = 6.96,
      depth = 5.93
    k.add(circle, 0, base + H * 0.5, 0, w, H, depth, c, [elevation.round, 23, N, l.seed])
    for (let j = 0; j <= N; j++) {
      const major = j % 5 === 0 || j === N
      k.add(
        circle,
        0,
        base + j * fh,
        0,
        w + (major ? 0.41 : 0.14),
        major ? 0.23 : 0.092,
        depth + (major ? 0.41 : 0.14),
        major ? paper : pewter,
        elevation.steel,
      )
      if(major)glazingBead(k,base+j*fh,w+.416,depth+.416,0)
    }
    for (let j = 0; j < 12; j++) {
      const a = (j * pi) / 6
      k.box(
        w * 0.495 * cos(a),
        base + H * 0.5,
        depth * 0.495 * sin(a),
        0.147,
        H,
        0.097,
        j % 3 ? pewter : cream,
        j % 3 ? elevation.steel : 15,
        -a,
      )
    }
    k.add(circle, 0, h + 0.85, 0, 5.41, 1.7, 4.65, 0x215675, [elevation.round, 20, 1, l.id])
    for (const y of [h + 0.14, h + 1.7]) k.add(circle, 0, y, 0, 6.14, 0.16, 5.28, gold, 16)
    k.add(circle, 0, h + 1.9, 0, 4.65, 0.31, 3.89, ink)
    k.add(circle, 0, h + 2.35, 0, 2.034, .582, 1.894, 0x214155)
    for (const j of [0, 1])
      k.add(circle, 0, h + 2.11 + j * .27, 0, 3.6 - j * .63, .16, 3.3 - j * .62, pewter)
    k.add(circle, 0, h + 2.61, 0, 2.34, .08, 2.06, pewter)
    lantern(k, h)
  } else if (d === 1) {
    // Champagne metal fins over a warm stepped office facade.
    let y = base
    for (let i = 0; i < 4; i++) {
      const w = 6.91 - 1.29 * i,
        dep = 6.29 - 1.22 * i,
        b = H * [0.57, 0.23, 0.13, 0.07][i]
      k.box(0, y + b / 2, 0, w, b, dep, 0x706557, [elevation.flat, 9 - 2 * i, floorCount(b), l.seed + i * 89])
      for (const s of sides) {
        for (let j = -3 + i; j <= 3 - i; j++) {
          const edge = Math.abs(j) === 3 - i
          k.box(
            j * 0.968,
            y + b * 0.5,
            (dep * s) / 2,
            edge ? 0.35 : 0.126,
            b + 0.37,
            0.33,
            edge ? 0xf6d49b : copper,
            elevation.bronze,
          )
          k.box((w * s) / 2, y + b * 0.5, j * 0.94, 0.32, b + 0.39, edge ? 0.29 : 0.13, edge ? cream : copper,elevation.bronze)
        }
        k.box(0, y + b * 0.5, dep * s * 0.5 + s * 0.137, 0.43, b + 0.15, 0.17, 0xf7c477, 15)
      }
      y += b
      k.box(0, y, 0, w + 0.28, 0.205, dep + 0.28, 0xeac993)
      k.box(0, y + 0.176, 0, w + 0.14, 0.15, dep + 0.14, gold, 16)
      setback(k, y, w, dep)
      cornice(k,y,w,dep)
    }
    k.add('wedge', 0, h + 0.84, 0, 2.73, 1.56, 2.73, copper, 0, pi / 4)
    k.cyl(0, h + 1.99, 0, 0.18, 2.69, gold, 16)
    k.ball(0, h + 3.46, 0, 0.23, 0.23, 0.23, 0xff7253, 10)
    pinnacle(k, h)
  } else if (d === 2) {
    // Two slender slabs, separated by a genuine open slot.
    for (const s of sides) {
      const x = s * 2.32,
        b = H * (s === 1 ? 1 : 0.85),
        z = s * 0.57
      k.box(x, base + b * 0.5, z, 2.68, b, 5.39, s > 0 ? 0x31557d : 0x4c7997, [
        elevation.flat,
        4,
        floorCount(b),
        l.seed + s * 14,
      ])
      for (const a of sides) {
        k.box(x, base + b / 2, z + a * 2.71, 2.78, b, 0.16, 0x33769c, [elevation.flat, 4, floorCount(b), l.id + s])
        k.box(x + s * 1.29, base + b / 2, z + a * 2.65, 0.24, b + 0.73, 0.36, cream)
        k.box(x - s * 1.3, base + b / 2, z + a * 2.68, 0.093, b, 0.21, ice, 16)
      }
      for (let j = 0; j < b - 0.3; j += 3.31) k.box(x, base + j, z, 2.79, 0.104, 5.69, pewter)
      k.box(x, base + b, z, 2.92, 0.37, 5.89, cream)
      k.box(x, base + b + 0.55, z, 1.86, 0.88, 4, ink)
      twinCap(k,x,base+b,z,ice)
      plantRoom(k, x, base + b + .558, z, 1.86, 4)
    }
    for (const f of [0.35, 0.76]) {
      const y = base + H * f
      k.box(0, y, 0, 2.23, 1.41, 3.94, glass, [elevation.flat, 4, 1, l.id])
      for (const a of sides) k.box(0, y + 0.78 * a, 0, 2.22, 0.15, 4.21, paper, 15)
      skybridge(k, y)
      spanMounts(k,y)
    }
  } else if (d === 3) {
    // Rotating elliptical floor plates around a stationary service core.
    const drift = (pi * 0.84) / N
    k.cyl(0, base + H / 2, 0, 3.6, H, iron)
    for (let j = 0; j < N; j++) {
      const theta = j * drift + 0.29,
        y = base + fh * j,
        w = 6.95 + 0.58 * sin((j / N) * pi * 2)
      k.add(circle, 0, y + fh * 0.5, 0, w, fh, 4.42, 0x237e85, [elevation.round, 21, 1, l.seed + j * 21], theta)
      k.add(circle, 0, y, 0, w + 0.52, 0.2, 5.05, paper, 0, theta)
      sunshade(k, theta, w, y, fh)
      glazingBead(k,y,w+.524,5.055,theta)
      if (j % 4 === 2) k.add(circle, 0, y + 0.15, 0, w + 0.34, 0.088, 4.84, ice, 16, theta)
    }
    k.add(circle, 0, h, 0, 7.5, 0.28, 5.18, cream, 0, roofTurn)
    k.add(circle, 0, h + 0.25, 0, 5.6, 0.27, 3.5, 0x409879)
    for (const s of sides) garden(k, s * 1.38, h + .385, 0, r)
    roofPath(k,h+.385,false)
    roofRail(k, h)
  } else if (d === 4) {
    // Sloping twin facets with a diagonal structural grid.
    const slope = Math.min(6, H * 0.245),
      body = H - slope,
      edge = base + body
    k.box(0, base + body / 2, 0, 6.35, body, 6.16, 0x2e5872, [elevation.flat, 8, floorCount(body), l.seed])
    k.add(sail, 0, edge + slope / 2, 0, 6.35, slope, 6.16, 0x4689a6, [elevation.flat, 8, floorCount(slope), l.seed + 834])
    const n = Math.max(2, Math.round(body / 7.4))
    for (const s of sides) {
      for (let i = 0; i < n; i++) {
        const a = base + (i * body) / n,
          b = a + body / n
        for (const dir of sides) {
          socket(k,dir*3.19,a,s)
          if(i===n-1)socket(k,dir*3.19,b,s)
          k.rod(dir * 3.15, a, s * 3.11, -dir * 3.15, b, s * 3.11, 0.199, cream,elevation.steel)
          k.rod(s * 3.21, a, dir * 3.04, s * 3.21, b, -dir * 3.04, 0.148, pewter,elevation.steel)
        }
        if(s>0)k.box(0, a, 0, 6.55, 0.16, 6.41, pewter,elevation.dark)
      }
      k.rod(-3.19, edge + slope * 0.07, s * 3.1, 3.2, h, s * 3.1, 0.24, paper, 15)
      k.rod(-3.19, edge, s * 3.1, 3.2, edge, s * 3.1, 0.168, ice, 16)
      k.rod(3.19, base, s * 3.1, 3.19, h, s * 3.1, 0.254, cream)
      k.rod(-3.19, base, s * 3.1, -3.19, edge + slope * 0.07, s * 3.1, 0.254, paper)
    }
    for (let i = -2; i <= 2; i++) k.rod(-3.16, edge + slope * 0.07 + 0.08, i, 3.16, h + 0.08, i, 0.097, iron)
    k.rod(3.18, h, -3.18, 3.18, h, 3.18, 0.24, ice, 16)
    k.ball(3.18, h + 0.18, 2.97, 0.26, 0.29, 0.26, 0xff6437, 10)
    skylight(k, h, slope)
  } else {
    // Cantilevered garden terraces with alternating planted edges.
    const floors = Math.max(2, Math.round(H / 5.97))
    for (let i = 0; i < floors; i++) {
      const s = i % 2 ? 1 : -1,
        y = base + (i * H) / floors,
        b = H / floors
      k.add('round', s * 0.78, y + b / 2, 0, 5.37, b, 5.95, 0x387f71, [elevation.flat, 6, floorCount(b), l.seed + i * 129])
      for (const side of sides) {
        k.box(s * 0.73, y + b / 2, side * 2.91, 4.62, b, 0.15, 0x357571, [elevation.flat, 6, floorCount(b), l.seed + i])
        for (let j = 0; j < 3; j++)
          k.box(s * (2.66 - 0.27 * j), y + b / 2, side * 3.02, 0.119, b, 0.21, 0xe4bd86,elevation.bronze)
      }
      k.add('round', 0, y, 0, 7.59, 0.34, 6.54, paper)
      k.add('round', 0, y - 0.218, 0, 7.41, 0.109, 6.46, 0xc99862, 15)
      for (let j = -1; j <= 1; j++) garden(k, -s * 2.81, y + 0.16, j * 1.76, r)
      k.box(-s * 3.58, y + 0.39, 0, 0.18, 0.63, 5.13, 0x77ada4,elevation.balustrade(5.13,.63))
      plantedRail(k, -s, y)
    }
    k.add('round', 0, h, 0, 7.59, 0.32, 6.53, cream)
    k.add('round', 0, h + 0.18, 0, 6.92, 0.15, 5.97, 0x78ab61)
    mechanical(k, h + 0.2)
    cooling(k, h + .2)
    for (const s of sides) garden(k, s * 2.42, h + .255, 1.87, r)
    roofPath(k,h+.255,true)
  }
}

export function residence(k: Kit, l: Lot, r: RNG) {
  const d = design(l),
    h = Math.max(l.h, 6),
    base = 2.62,
    H = h - base,
    N = floorCount(H),
    fh = H / N
  const resort = l.kind === 'hotel'
  if (d === 2) {
    const brick = pick([0xb46244, 0xc77a56, 0xc28a65], r)
    for (const s of sides) {
      const n = s < 0 ? N : N - 1,
        x = s * 1.68,
        z = -0.16 + s * 0.57,
        b = n * fh,
        y = base + b
      k.box(x, base + b * 0.5, z, 3.36, b, 5, s > 0 ? 0xf2dec0 : brick, [resort?elevation.bedroom:2, 2, n, l.seed + 31 * s])
      for (const a of sides) {
        k.box(x, base + b * 0.5, z + 2.51 * a, 0.12, b, 0.17, cream)
        k.box(x + 1.63 * s, base + b * 0.5, z + 2.44 * a, 0.225, b, 0.18, brick)
        for (let j = 0; j < n; j++) {
          k.box(x, base + j * fh, z + 2.57 * a, 3.42, 0.137, 0.31, paper)
          if (!(j % 2)) {
            k.box(x + 0.71 * s, base + j * fh, z + 2.79 * a, 1.42, 0.142, 0.57, cream)
            if(resort)returnRail(k,x+.71*s,base+j*fh+.071,z+3.01*a,1.41,a,.468)
            k.box(x + 0.71 * s, base + j * fh + 0.298, z + 3.01 * a, 1.41, 0.46, 0.068, 0x5f8a8f,resort?elevation.balustrade(1.41,.46):0)
          }
        }
      }
      k.box(x, y, z, 3.67, 0.27, 5.59, cream)
      if (resort) pitched(k,x,y,z,brick)
      else if (s > 0) garden(k, x, y + 0.17, z + 0.4, r)
      else mechanical(k, y + 0.15, x, z)
    }
  } else if ((d === 1 && resort) || d === 3) {
    // Long curved balconies and a rooftop pool or shared roof garden.
    k.add('round', 0, base + H / 2, -0.28, 6.69, H, 5.47, 0x50919c, [resort?elevation.resort:1, 6, N, l.seed])
    for (let j = 0; j < N; j++) {
      const y = base + j * fh,
        slide = 0.29 * sin(j * 0.77)
      k.add('round', slide, y, 0.19, 7.16, 0.21, 6.82, paper)
      k.add('round', slide, y + 0.28, 0.34, 6.95, 0.4, 6.3, resort ? 0x64a4ad : 0x90b9b7,resort?elevation.balustrade(6.95,.4):0)
      k.box(slide, y + 0.49, 3.48, 5.43, 0.067, 0.1, cream)
      if (j % 3 === 0) for (const s of sides) shrub(k, s * 2.23, 3.04, 0.62, r, y + 0.47)
    }
    for (const s of sides) k.box(s * 2.83, base + H / 2, -2.69, 0.64, H + 0.77, 1.54, cream)
    k.add('round', 0, h, 0, 7.69, 0.23, 6.71, cream)
    if(resort)skyPool(k,l,h)
    else k.add('round', 0, h + 0.224, 0.98, 4.12, 0.28, 2.26, 0x36bfc8, 14)
    for (const s of sides) garden(k, s * 2.9, h + (resort?.115:.14), 0.8, r)
    mechanical(k, h + (resort?.12:.16), 0, -1.7)
    if(resort){
      const frame=k.base.clone()
      k.base.multiply(new T.Matrix4().makeTranslation(0,0,-1.7))
      cooling(k,h+.12)
      k.base.copy(frame)
    }
  } else {
    // Two-storey frames, recessed loggias and an exposed stair spine.
    k.box(0, base + H * 0.5, -0.47, 6.51, H, 5.46, 0xdedabb, [2, 4, N, l.seed])
    k.box(-1.68, base + H * 0.5, -3.1, 1.29, H + 0.54, 0.85, 0x336467, [1, 2, N, l.seed + 1])
    for (let j = 0; j < N; j++) {
      const y = base + j * fh,
        s = j % 2 ? 1 : -1
      k.box(0, y, 2.85, 6.89, 0.149, 1.23, cream)
      k.box(s * 1.59, y + 0.38, 3.37, 3.18, 0.56, 0.11, 0x6caaa2)
      k.box(-s * 1.59, y + 0.39, 3.32, 3.21, 0.57, 0.37, 0xeae2ce)
      k.add('round', -s * 1.59, y + 0.84, 3.28, 3.1, 0.43, 0.52, 0x5b955e, 4)
      k.near = true
      for (let i = -1; i <= 1; i++)
        k.box(-s * 1.63 + i * 0.32, y + fh * 0.56, 2.51, 0.103, fh, 0.29, 0xb47e4b)
      k.near = false
    }
    for (let s of [-1, 0, 1]) k.box(s * 3.28, base + H * 0.5, 2.83, 0.23, H, 1.39, paper)
    k.box(0, h, 0, 6.97, 0.26, 7.31, paper)
    for (const s of sides) garden(k, 2.47 * s, h + 0.14, -1.54, r)
    mechanical(k, h + 0.18)
    for (const s of sides) k.box(2.31 * s, h + 0.93, 2.1, 0.141, 1.91, 0.19, ink)
    for (let i = -2; i <= 2; i++) k.box(0, h + 1.85, 2.1 + i * 0.59, 5.53, 0.156, 0.46, 0xb07c50)
  }
}
