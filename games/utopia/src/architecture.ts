import { sailHall } from './sailShell.ts'
import { observatory, beacon, skyPot, skyWalk, lobby, crownDeck } from './skylineHardware.ts'
import { fanGuard, plantRoom } from './towerDetails.ts'
import { hotelFront, sillBox, returnRail } from './hotel.ts'
import { elevation } from './facadeSurface.ts'
import { districtModel } from './districtModels.ts'
import { themes, isSite } from './quarters.ts'
import { valleyName, inValley } from './valley.ts'
import { balcony, balustrade } from './balcony.ts'
import { villaFront } from './houseFront.ts'
import { villaEaves } from './eaves.ts'
import { terraces, courtyard, fence } from './terraces.ts'
import { lotAngle } from './curves.ts'
import { shops } from './shops.ts'
import { isCoffee, design } from './designs.ts'
import { officeFront } from './office.ts'
import { departmentStore } from './departmentStore.ts'
import { highrise, residence } from './highrise.ts'
import { library, roomFront, site } from './interiors.ts'
import { built, civic } from './city.ts'
import { civicBuilding } from './civicArt.ts'
import { Kit, cream, iron, ink, paper, glass, gold, sign } from './kit.ts'
import { rand, pick, pi, cos, sin, TAU } from './math.ts'
import { size, type Lot } from './city.ts'
import { bench, park, tree, shrub } from './landscape.ts'
const clay = 0xda6b48,
  sage = 0x159386,
  night = 0x21465e,
  aqua = 0x6ce6ed
const awnings = [0xea5636, 0xf09b2d, 0x008d81, 0x248097, 0xc03e48, 0x495d9a, 0x30756b]
const walls = [0xffe3c1, 0xf8f0d9, 0xe8a380, 0xf6d7a6, 0xd7c6b9, 0xe8dbc6, 0xfff9e9, 0xffc984]
type R = () => number
function base(k: Kit, w: number, c = 0xe3dacd) {
  k.add('round', 0, 0.094, 0, w, 0.19, w, c)
}
function roof(k: Kit, x: number, y: number, z: number, w: number, d: number, r: R) {
  k.box(x, y + 0.05, z, w, 0.15, d, 0xb4b9b1)
  for (const s of [-1, 1]) {
    k.box(x + s * (w / 2 - 0.08), y + 0.16, z, 0.16, 0.39, d, cream)
    k.box(x, y + 0.16, z + s * (d / 2 - 0.08), w, 0.39, 0.16, cream)
  }
  k.box(x - 0.2 * w, y + 0.66, z - 0.17 * d, w * 0.32, 1.22, d * 0.32, paper)
  k.box(x - 0.2 * w, y + 1.3, z - 0.17 * d, w * 0.35, 0.14, d * 0.35, iron)
  for (let i = 0; i < 2; i++) {
    k.box(x + w * 0.21, y + 0.29, z + i * 1.04 - 0.8, 1.09, 0.44, 0.89, cream)
    k.cyl(x + w * 0.21, y + 0.52, z + i * 1.04 - 0.8, 0.63, 0.055, iron)
  }
  if (r() < 0.5) {
    k.cyl(x - 0.23 * w, y + 1.9, z - 0.17 * d, 0.1, 2.1, iron)
    k.ball(x - 0.23 * w, y + 2.99, z - 0.17 * d, 0.19, 0.16, 0.19, 0xff5236, 10)
  }
}
function storefront(k: Kit, w: number, d: number, c: number, t: number, r: R) {
  k.box(0, 1.39, 0, w - 0.17, 2.42, d - 0.18, 0x3b5964, [1, 6, 1, t + 4])
  k.box(0, 0.31, 0, w, 0.28, d, iron)
  for (let s of [-1, 1]) {
    for (let a of [-1, 1]) k.box((w / 2 - 0.12) * s, 1.49, (d / 2 - 0.12) * a, 0.26, 2.68, 0.27, cream)
    k.box(0.6 * s, 1.14, d * 0.5, 0.11, 1.88, 0.12, cream)
  }
  k.box(0, 2.48, 0, w + 0.16, 0.41, d + 0.19, cream)
  k.box(0, 2.41, d * 0.5 + 0.057, w * 0.79, 0.99, 0.26, c)
  sign(k, 0, 2.4, d * 0.5 + 0.202, w * 0.732, 0.86, c, t)
  if (r() < 0.69)
    for (let j = 0; j < 12; j++) {
      const a = j % 2 ? c : paper
      k.add('b', ((j - 5.5) * w) / 12, 1.89, d * 0.5 + 0.385, w / 12 + 0.002, 0.095, 0.89, a, 0, 0, 0.27)
      k.box(((j - 5.5) * w) / 12, 1.68, d * 0.5 + 0.8, w / 12, 0.18, 0.076, a)
    }
  k.near = true
  k.box(-w * 0.39, 0.71, d * 0.5 + 0.39, 0.6, 0.9, 0.15, ink)
  k.box(-w * 0.39, 0.78, d * 0.5 + 0.48, 0.49, 0.65, 0.05, gold, 3)
  k.cyl(w * 0.405, 0.46, d * 0.5 + 0.49, 0.58, 0.51, clay)
  shrub(k, w * 0.405, d * 0.5 + 0.49, 0.78, r, 0.64)
  k.near = false
}
function terrace(k: Kit) {
  // Tables, turned porcelain and a small planter, built at street scale.
  for (const a of [-1, 1]) {
    const x = a * 1.55,
      z = 3.69
    k.cyl(x, 0.41, z, 0.074, 0.43, night)
    k.cyl(x, 0.226, z, 0.44, 0.071, night)
    k.add('disc', x, 0.598, z, 1.18, 0.084, 1.18, 0x91582d)
    k.add('disc', x, 0.644, z, 1.175, 0.027, 1.175, 0xca8851)
    k.box(x, 0.419, 2.73, 0.51, 0.11, 0.5, 0xb4743f)
    k.box(x, 0.565, 2.49, 0.51, 0.41, 0.078, 0x945938)
    for (const s of [-1, 1]) k.box(x + s * 0.204, 0.295, 2.74, 0.048, 0.26, 0.416, ink)
    k.near = true
    const t = x + 0.276
    k.add('disc', t, 0.673, z, 0.367, 0.027, 0.367, cream)
    k.add('disc', t, 0.692, z, 0.316, 0.013, 0.316, 0xe5e0d0)
    k.add('disc', t, 0.759, z, 0.201, 0.137, 0.201, paper)
    k.add('disc', t, 0.829, z, 0.175, 0.007, 0.175, 0x7a3c21)
    k.add('disc', t, 0.834, z, 0.145, 0.004, 0.145, 0xb67b4a)
    for (const s of [-1, 1]) k.add('orb', t + s * 0.018, 0.838, z, 0.053, 0.004, 0.089, cream, 0, -s * 0.57)
    k.add('ring', t + 0.108, 0.766, z, 0.108, 0.104, 0.79, cream)
    k.add('disc', x - 0.125, 0.672, z + 0.079, 0.399, 0.028, 0.399, 0xf8f4dc)
    for (let i = -3; i <= 3; i++) {
      const f = Math.abs(i) * 0.011
      k.add(
        'orb',
        x - 0.125 + i * 0.038,
        0.724 - f * 0.3,
        z + 0.04 + i * i * 0.011,
        0.087 - f,
        0.109 - f,
        0.147 - f * 0.4,
        i % 2 === 0 ? 0xe49442 : 0xcf762e,
        0,
        -i * 0.24,
      )
    }
    k.box(x - 0.41, 0.69, z - 0.121, 0.14, 0.065, 0.11, 0xe7c99d)
    k.cyl(x - 0.41, 0.769, z - 0.121, 0.114, 0.173, 0x438177)
    for (let j = 0; j < 7; j++)
      k.add(
        'orb',
        x - 0.41 + 0.042 * cos(j * 2.4),
        0.875,
        z - 0.121 + 0.042 * sin(j * 2.4),
        0.044,
        0.15,
        0.069,
        0x66983e,
        4,
        -j * 2.4,
        0,
        -0.67,
      )
    k.near = false
  }
}
function low(k: Kit, l: Lot, r: R) {
  const w = 6.23 + r() * 0.79,
    d = l.kind === 'shop' || l.kind === 'clinic' ? 4.36 : 5.43 + r() * 0.82,
    h = l.h
  const c = pick(walls, r),
    red = pick(awnings, r)
  base(k, size(l), l.kind === 'villa' ? 0xa4c778 : 0xddd7c9)
  if (l.kind === 'villa') {
    fence(k)
    if (l.seed % 5 < 2) return courtyard(k, l, r)
    const finish = inValley(l) ? themes[valleyName(l)] : null
    const tile =
      finish && l.id % 4 !== 0 ? finish.roof : pick([0xd06242, 0xa9543d, 0x637482, 0xbb643a, 0x42767d], r)
    k.box(0, 2.04, -0.45, w, 3.82, d, finish && l.id % 4 ? finish.wall : c, [54, 4, 2, l.id])
    k.add('wedge', 0, 4.67, -0.45, w + 0.63, 1.67, d + 0.63, tile)
    k.box(-1.66, 4.41, -1.33, 0.67, 1.63, 0.66, cream)
    k.box(0, 0.21, 2.75, 1.6, 0.14, 2.53, 0xece1c9)
    villaFront(k, l, w, d, tile)
    villaEaves(k, l, w, d, tile)
    // A low return beside the path keeps the play area visible from the street.
    k.add('round', 2.61, 0.52, 3.86, 2.92, 0.82, 0.68, 0x51914a, 4)
    k.add('round', -3.611, 0.52, 3.86, 0.918, 0.82, 0.68, 0x51914a, 4)
    k.add('round', -2.151, 0.328, 3.86, 2.002, 0.322, 0.527, 0x6da553, 4)
    k.box(-1.244, 0.421, 3.818, 0.181, 0.479, 0.178, cream)
    k.box(-1.244, 0.669, 3.818, 0.213, 0.04, 0.212, tile)
    tree(k, 2.64, 3.07, 2.7, r, 0.19, r() < 0.41)
    for (const side of [-1, 1]) {
      k.box(0, 2.31, -0.45 + (side * d) / 2, w + 0.14, 0.091, 0.14, cream)
      k.box((side * w) / 2, 2.31, -0.45, 0.14, 0.091, d + 0.14, cream)
    }
    const deck = balcony(l)
    if (!deck && l.id % 3 === 0) {
      for (let i = 0; i < 5; i++) k.box(1.31 + i * 0.32, 2.7, d * 0.5 - 0.22, 0.069, 0.7, 0.107, tile)
      k.box(1.94, 2.41, d * 0.5 - 0.22, 1.67, 0.12, 0.46, clay)
    }
    if (finish) {
      const town = valleyName(l)
      if (deck) balustrade(k, deck, finish.accent)
      else if (town === '晴川里') {
        for (let j = -2; j <= 2; j++) k.add('b', j * 0.94, 4.73, 1.31, 0.858, 0.09, 1.84, ink, 0, 0, 0.45)
      } else {
        for (const a of [-1, 1]) k.box(a * 2.04, 3.31, d / 2 - 0.38, 0.53, 1.23, 0.18, finish.accent)
      }
    }
    k.box(-w / 2 + 0.36, 2.68, -d * 0.5 - 0.58, 0.5, 0.45, 0.26, paper)
    return
  }
  const label = pick([2, 3, 4, 5, 6, 7], r)
  if (l.kind === 'shop') roomFront(k, l, w, 2.59, shops[design(l)].color)
  else if (l.kind === 'clinic') roomFront(k, l, w, 2.59, 0x44897c)
  else if(l.kind==='hotel')hotelFront(k,l,w,d,r)
  else storefront(k, w, d, red, label, r)
  if (l.kind === 'clinic') {
    k.box(-2.45, 1.43, d * 0.5 + 0.34, 1.31, 1.31, 0.141, 0x257674)
    for (const j of [0, 1])
      k.box(-2.45, 1.43, d * 0.5 + 0.435, j ? 0.29 : 0.942, j ? 0.942 : 0.29, 0.092, cream, 3)
  }
  if (isCoffee(l)) terrace(k)
  else if (l.kind === 'shop') {
    for (const s of [-1, 1]) {
      k.add('round', s * 2.54, 0.395, 3.37, 1.79, 0.46, 0.65, shops[design(l)].color)
      for (const j of [-1, 0, 1]) shrub(k, s * 2.54 + 0.49 * j, 3.37, 0.67, r, 0.58)
    }
  }
  const floors = Math.max(1, Math.round((h - 2.6) / 1.72)),
    fh = (h - 2.6) / floors
  k.box(0, (h + 2.6) / 2, 0, w, h - 2.6, d, c, [l.kind === 'hotel'?elevation.bedroom:2, 4, floors, l.seed])
  for (let i = 0; i < floors; i++) {
    const y = 2.63 + i * fh
    k.box(0, y, 0, w + 0.19, 0.123, d + 0.15, cream)
    if (l.kind === 'flats' || l.kind === 'hotel' || r() < 0.49) {
      for (let s of [-1, 1]) {
        const x = s * w * 0.25
        k.box(x, y + 0.03, d * 0.5 + 0.24, w * 0.44, 0.14, 0.67, paper)
        k.box(x, y + 0.36, d * 0.5 + 0.55, w * 0.44, 0.53, 0.1, l.kind === 'hotel' ? glass : 0x92b7b5, l.kind === 'hotel'?elevation.balustrade(w*.44,.53):0)
        if(l.kind==='hotel')returnRail(k,x,y+.099,d*.5+.55,w*.44,1,.537)
        else k.box(x, y + 0.65, d * 0.5 + 0.55, w * 0.44, 0.08, 0.11, cream)
        k.near = true
        const plants=r()<.4
        if(l.kind==='hotel'){
          if(plants)sillBox(k,x+.37,y,d*.5+.55,i)
        }else if (plants) {
          k.box(x + 0.37, y + 0.414, d * 0.5 + 0.569, 0.93, 0.217, 0.245, clay)
          k.box(x + 0.37, y + 0.563, d * 0.5 + 0.572, 1.017, 0.195, 0.242, 0x529158, 4)
          if (i % 2) k.box(x + 0.49, y + 0.692, d * 0.5 + 0.605, 0.442, 0.099, 0.134, 0xf29f85)
        }
        for (let b of [-1, 1]) k.box(x + b * w * 0.14, y + 0.357, d * 0.5 + 0.607, 0.051, 0.547, 0.065, paper)
        k.add('c', s * (w * 0.5 + 0.28), y + 0.48, -d * 0.28, 0.382, 0.051, 0.382, iron, 0, 0, 0, pi / 2)
        k.box(s * (w * 0.5 + 0.12), y + 0.48, -d * 0.28, 0.29, 0.51, 0.75, paper)
        k.near = false
      }
    }
  }
  if (l.kind === 'hotel') {
    for (let s of [-1, 1]) k.box(s * w * 0.451, h * 0.51, 0, 0.27, h, d + 0.56, cream)
    k.box(0.03, h * 0.55, d * 0.5 + 0.17, 0.34, h * 0.88, 0.16, gold, 3)
  }
  const rw=w+.17,rd=d+.21
  roof(k,0,h,0,rw,rd,r)
  if(l.kind==='hotel'){
    const was=k.near
    k.near=true
    plantRoom(k,-.2*rw,h+.705,-.17*rd,.32*rw,.32*rd)
    for(const z of [-.8,.24])fanGuard(k,.21*rw,h+.5475,z)
    for(let i=-3;i<=3;i++)
      k.add('chamfer',.579*i,h+.141,1.465,.56,.032,.541,0xc2b496,elevation.stone(.56,.032,.541))
    k.near=was
  }
  if (isCoffee(l)) {
    k.box(0, h + 0.97, 1.66, 4, 1.28, 0.28, red)
    sign(k, 0, h + 0.97, 1.82, 3.9, 1.2, red, 1)
  }
}
function spire(k: Kit, l: Lot, r: R) {
  base(k, 15)
  k.add('round', 0, 2.03, 0, 13.8, 3.7, 12.8, glass, [elevation.flat, 12, 2, 32])
  k.add('round', 0, 3.82, 0, 14, 0.39, 13.3, cream)
  for (let s of [-1, 1])
    for (let j = -1; j <= 1; j++) {
      shrub(k, j * 4, 5.81 * s, 1.53, r, 4)
      k.box(j * 4, 1.97, 6.35 * s, 0.36, 3.71, 0.38, cream)
    }
  const colors = [0x376e8a, 0x407b99, 0x487e9a, 0x598ba0, 0x719cb4]
  let b = 4
  for (let i = 0; i < 5; i++) {
    const w = 10.37 - 1.22 * i,
      d = 9.81 - 1.19 * i,
      h = [12, 14, 12, 10, 6][i]
    const z = -0.36 * i
    k.add('round', 0, b + h * 0.5, z, w, h, d, colors[i], [elevation.flat, 11 - i, Math.round(h / 1.5), l.seed + i])
    for (let s of [-1, 1]) {
      for (let a of [-1, 1]) {
        for (let j = 0; j < 3; j++) {
          k.rod(
            s * (w * (0.396 - j * 0.026)),
            b,
            z + a * d * 0.5,
            s * (w * (0.396 - j * 0.026) - 0.47),
            b + h,
            z + a * d * 0.5,
            0.185,
            j === 0 ? paper : 0x9fc8d3,
            j === 1 ? 15 : 0,
            'b',
          )
        }
        k.box(s * w * 0.5, b + h * 0.5, z + a * d * 0.367, 0.21, h, 0.32, paper)
      }
      k.box(s * w * 0.5, b + h * 0.5, z, 0.17, h, 0.16, aqua, 15)
    }
    for (let j = 0; j < 2; j++)
      k.add('round', 0, b + h - j * 0.49, z, w + 0.29, 0.25, d + 0.29, j ? 0x79e8e5 : paper, j ? 16 : 0)
    crownDeck(k,b+h,z,w,d)
    b += h
  }
  lobby(k,6.39)
  beacon(k,b+2.6)
  k.add('round', 0, b + 1.3, -1.4, 3.78, 2.6, 3.73, 0x6b9bb3, [elevation.flat, 5, 2, 6])
  k.cyl(0, 62, -1.4, 0.46, 5, iron)
  k.cyl(0, 65, -1.4, 0.19, 3, cream, 15)
  k.ball(0, 66.52, -1.4, 0.38, 0.39, 0.38, 0xff6334, 10)
  sign(k, 0, 3, 6.63, 5.1, 1.23, night, 3)
  for (let s of [-1, 1]) tree(k, s * 5.87, 6.5, 3.72, r)
}
function twin(k: Kit, r: R) {
  base(k, 18)
  lobby(k,6.004)
  k.add('round', 0, 1.69, 0, 16, 3.21, 12, 0x528b9d, [elevation.flat, 14, 2, 21])
  for (let j of [-1, 1]) {
    const x = j * 4.72,
      h = 36 + j * 3
    k.add('round', x, h * 0.5 + 1.71, 0, 6.14, h - 2, 9.4, 0x337683, [elevation.flat, 7, Math.round(h / 1.6), j + 16])
    for (let y = 3.5; y < h; y += 3.19) k.add('round', x, y, 0, 6.34, 0.28, 9.59, cream)
    for (let a of [-1, 1]) k.box(x + j * 2.69, h * 0.5, a * 3.7, 0.85, h, 1.08, paper)
    k.add('round', x, h + 0.79, 0, 6.57, 0.39, 9.92, cream)
    k.add('round', x, h + 0.48, 0, 6.54, 0.22, 9.85, gold, 16)
    for (let i = -1; i < 2; i++) {
      skyPot(k,x,h+.98,i*2.8)
      tree(k, x, i * 2.8, 2.1, r, h + 1.27)
    }
    for(const side of [-1,1]){
      k.box(x+side*3.087,h+1.241,0,.071,.518,9.12,0x62abae,elevation.balustrade(9.12,.518))
      k.box(x+side*3.087,h+1.507,0,.084,.052,9.128,cream,elevation.steel)
    }
  }
  for (let y of [16, 29]) {
    k.add('round', 0, y, 0, 15.94, 2.14, 10.46, 0x30637a, [elevation.flat, 17, 1, 65])
    for (let s of [-1, 1]) k.add('round', 0, y + s * 1.06, 0, 16.1, 0.32, 10.62, cream, 15)
    skyWalk(k,y)
    for (let i = 0; i < 6; i++) shrub(k, 0, -3 + i * 1.22, 1.77, r, y + 1.408)
  }
  for (let s of [-1, 1]) for (let j = -2; j < 3; j++) tree(k, j * 3.56, 7.39 * s, 2.66 + r(), r)
}

function needle(k: Kit, r: R) {
  base(k, 13)
  for (let i = 0; i < 4; i++) {
    const x = 4.9 * (i % 2 ? -1 : 1),
      z = 4.9 * (i < 2 ? 1 : -1)
    k.rod(x, 0.16, z, x * 0.09, 28, z * 0.09, 0.87, paper)
    k.rod(x, 0.16, z, x * 0.1, 12, -z * 0.1, 0.26, clay)
    tree(k, x * 0.85, z * 0.85, 3, r, 0.21, true)
  }
  k.cyl(0, 15, 0, 1.41, 30, 0xe14f37)
  for (let y = 4; y < 28; y += 2.76) k.cyl(0, y, 0, 1.62, 0.64, cream, 3)
  k.ball(0, 11, 0, 5, 4, 5, clay, 3)
  observatory(k)
  k.cyl(0, 35, 0, 1.15, 10, cream)
  for (let i = 0; i < 6; i++) k.cyl(0, 39 + i * 1.34, 0, 0.68 - 0.092 * i, 1.37, i % 2 ? clay : paper, 3)
  k.ball(0, 46.94, 0, 0.43, 0.39, 0.43, 0xff3f29, 10)
}
function garden(k: Kit, r: R) {
  base(k, 18, 0x94bf6d)
  k.add('disc', -0.61, 0.22, 0, 13, 0.19, 11, 0xecd59b)
  k.add('disc', -0.61, 0.32, 0, 12.26, 0.11, 10.2, 0x4cbbb8, 14, 0.16)
  k.add('round', 1.24, 0.54, 0, 1.5, 0.23, 13, 0xbe8358, 0, 0.38)
  for (let i = 0; i < 26; i++) {
    const a = ((i + r() * 0.64) * TAU) / 26,
      s = 7.04 + r() * 1.16
    tree(k, s * cos(a), s * sin(a), 2.38 + r() * 3.26, r, 0.19, i % 6 === 1)
    shrub(k, cos(a) * 6.51, sin(a) * 6.1, 0.72 + r(), r, 0.2)
  }
  for (let i = 0; i < 4; i++) bench(k, -4 + i * 2.46, 5.85, pi)
}
function shell(k: Kit, r: R) {
  base(k, 17)
  sailHall(k)
  for (let s of [-1, 1])
    for (let j = 0; j < 3; j++) tree(k, s * (5.63 + j * 0.92), 6.95 - j * 1.45, 2.67, r, 0.19)
}
function mall(k: Kit, r: R) {
  base(k, 15)
  departmentStore(k, r)
  roof(k, 0, 8.76, 0, 10.2, 8.98, r)
}
function wheel(k: Kit, r: R) {
  base(k, 18)
  k.cyl(0, 0.26, 0, 16.68, 0.25, 0xe7cba0)
  k.cyl(0, 0.43, 0, 13.96, 0.22, 0xdadaca)
  for (let s of [-1, 1]) {
    for (let j of [-1, 1]) k.rod(j * 4.23, 0.48, s * 3, 0, 10.18, s * 1.17, 0.48, 0xe76038)
    k.ball(0, 10.18, s * 1.19, 1.92, 1.92, 0.6, 0xfa713d, 3)
  }
  k.box(-3.43, 1.41, 4.81, 3.55, 2.22, 2.62, glass, [1, 4, 1, 21])
  k.box(-3.43, 2.6, 4.81, 3.77, 0.32, 2.94, clay)
  for (let j = -3; j <= 3; j++)
    for (let a of [-1, 1]) tree(k, j * 2.49, 7.34 * a, 2.51 + r(), r, 0.2, j === 1)
}
export function spin(k: Kit, l: Lot, t: number) {
  k.at(l.x, 0, l.z, lotAngle(l))
  const h = 10.18
  for (let j of [-1, 1]) {
    k.add('ring', 0, h, j * 0.68, 16.4, 16.4, 7, cream, 3)
    k.add('ring', 0, h, j * 0.68, 15.31, 15.31, 5, 0xff9550, 9)
  }
  for (let i = 0; i < 20; i++) {
    const a = (i * TAU) / 20 + t * 0.071,
      x = cos(a) * 8.2,
      y = h + sin(a) * 8.2
    for (let j of [-1, 1]) k.rod(0, h, j * 0.68, x, y, j * 0.68, 0.069, paper, 3, 'b')
    k.box(x, y, 0, 0.13, 0.14, 1.51, iron)
    k.add('round', x, y - 0.62, 0, 1.13, 1.19, 1.19, awnings[i % 6], 3)
    k.box(x, y - 0.52, 0, 1.16, 0.55, 1.22, 0x365471, [1, 2, 1, i])
  }
  k.at()
}
export function building(k: Kit, l: Lot) {
  const r = rand(l.seed)
  r()
  r()
  r()
  k.at(l.x, 0, l.z, lotAngle(l))
  if (!built(l)) {
    site(k, l)
    k.at()
    return
  }
  if (civic(l.kind)) {
    civicBuilding(k, l, l.kind)
    k.at()
    return
  }
  if (isSite(l.kind)) {
    districtModel(k, l.kind, r)
    k.at()
    return
  }
  switch (l.kind) {
    case 'library':
      library(k, l)
      break
    case 'spire':
      spire(k, l, r)
      break
    case 'twin':
      twin(k, r)
      break
    case 'tower':
      base(k, size(l), 0xd8d4c9)
      officeFront(k, l, r)
      highrise(k, l, r)
      break
    case 'flats':
      terraces(k, l, r)
      break
    case 'hotel':
      if (design(l) === 0) low(k, l, r)
      else {
        base(k, size(l))
        hotelFront(k,l,6.8,5.87,r)
        residence(k, l, r)
      }
      break
    case 'needle':
      needle(k, r)
      break
    case 'park':
      park(k, 0, 0, 8.69, r)
      break
    case 'garden':
      garden(k, r)
      break
    case 'shell':
      shell(k, r)
      break
    case 'wheel':
      wheel(k, r)
      break
    case 'mall':
      mall(k, r)
      break
    case 'bikes':
      base(k, 6)
      for (const side of [-1, 1]) k.box(2.26 * side, 1.67, -1.92, 0.17, 3, 0.17, ink)
      k.box(0, 2.9, -0.54, 5.26, 0.22, 3.46, sage)
      k.box(0, 2.77, -0.54, 5.18, 0.09, 3.4, cream, 3)
      k.box(0, 1.46, -2, 4.58, 2.51, 0.14, glass, [1, 5, 1, 2])
      sign(k, 0, 2.68, 1.23, 3.72, 0.76, sage, 15)
      for (let i = -2; i <= 2; i++) {
        const x = i * 0.94
        for (const v of [-0.56, 0.56]) k.add('ring', x, 0.66, 0.08 + v, 0.71, 0.71, 0.71, ink, 0, pi / 2)
        k.rod(x, 0.7, -0.48, x, 1.14, 0.43, 0.084, sage)
        k.rod(x, 0.61, 0.68, x, 1.48, 0.49, 0.074, iron)
        k.box(x, 1.49, 0.49, 0.59, 0.082, 0.083, ink)
        k.box(x, 1.26, -0.22, 0.22, 0.106, 0.31, ink)
        k.rod(x, 0.7, 0.18, x, 1.2, -0.23, 0.081, gold)
      }
      break
    default:
      low(k, l, r)
  }
  k.at()
}
