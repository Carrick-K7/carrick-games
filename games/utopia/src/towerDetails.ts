import { elevation as e } from './facadeSurface.ts'
import { cream, gold, ink, iron, type Kit } from './kit.ts'
import { cos, pi, sin, TAU } from './math.ts'

const sides = [-1, 1]
const bronze = 0xc99862, silver = 0xc7d7d9, dark = 0x1b3646
export const roofTurn = pi * .84 + .29

// The caller is already in the lot frame. Keep the actual columns clear
// of the glazing even when the building turns to face a curved street.
export function lantern(k: Kit, h: number) {
  const near = k.near
  k.near = true
  for (let i = 0; i < 16; i++) {
    const a = TAU * i / 16, x = cos(a), z = sin(a)
    // The radiating supports meet both projecting rims of the lantern.
    k.rod(x * 3.02, h + .19, z * 2.59, x * 2.726, h + 1.65, z * 2.35,
      i % 4 ? .076 : .113, i % 4 ? cream : gold, 0, 'b')
    k.rod(x * 2.81, h + 1.76, z * 2.396, x * 1.07, h + 2.59, z * .98,
      .081, silver, e.steel, 'b')
  }
  k.near = near
  k.cyl(0, h + 2.66, 0, 1.66, .045, dark)
  k.cyl(0, h + 2.705, 0, 1.397, .05, 0x5fadbd)
}

// The returns at each setback shade the top row of windows. Only the
// broad fascia is retained at distance.
export function setback(k: Kit, y: number, width: number, depth: number) {
  k.box(0, y - .201, 0, width + .28, .212, depth + .283, 0x403e43)
  const near = k.near
  k.near = true
  for (const s of sides) {
    for (const offset of [-.15, -.258]) {
      k.box(0, y + offset, s * (depth / 2 + .172), width + .36, .036, .09, bronze,e.bronze)
      k.box(s * (width / 2 + .163), y + offset, 0, .068, .036, depth + .335, bronze,e.bronze)
    }
  }
  k.near = near
}

export function pinnacle(k: Kit, h: number) {
  const near = k.near
  k.near = true
  for (const s of sides) {
    k.rod(1.27 * s, h + .19, 0, .078 * s, h + 1.611, 0, .114, cream, 15, 'b')
    k.rod(0, h + .19, 1.27 * s, 0, h + 1.611, .078 * s, .114, cream, 15, 'b')
  }
  for (let j = 0; j < 3; j++) k.cyl(0, h + 1.616 + .227 * j, 0, .495 - .119 * j, .13, bronze)
  k.cyl(0, h + 3.323, 0, .27, .099, ink)
  k.near = near
}

export function skybridge(k: Kit, y: number) {
  const near = k.near
  k.near = true
  for (const s of sides) {
    const z = 2.045 * s
    k.box(0, y, z, 2.046, .055, .063, silver)
    for (let j = 0; j < 4; j++) {
      const x = (j - 2) * .5, rise = j % 2 ? .726 : -.726
      k.rod(x, y + rise, z, x + .5, y - rise, z, .079, cream, e.steel, 'b')
    }
  }
  k.near = near
}

// Offset the vent blades from the dark backplates, leaving a shadow gap.
export function plantRoom(k: Kit, x: number, y: number, z: number, width: number, depth: number) {
  const near = k.near
  k.near = true
  for (const s of sides) {
    k.box(x, y, z + s * (depth / 2 + .006), width * .82, .54, .038, dark)
    k.box(x + s * (width / 2 + .006), y, z, .038, .54, depth * .82, dark)
    for (let j = -2; j <= 2; j++) {
      k.add('b', x, y + j * .11, z + s * (depth / 2 + .035), width * .81, .039, .081, silver, e.steel, 0, s * .36)
      k.add('b', x + s * (width / 2 + .035), y + j * .11, z, .081, .039, depth * .81, silver, e.steel, 0, 0, -s * .36)
    }
  }
  k.near = near
}

// A pair of small fins turns with each elliptical slab. The foot of each
// fin sits on that slab's projecting edge, just outside the glass.
export function sunshade(k: Kit, a: number, width: number, y: number, height: number) {
  const near = k.near
  k.near = true
  for (const s of sides) {
    const x = s * (width / 2 + .074)
    k.box(x * cos(a), y + height * .43, -x * sin(a), .229, height * .82, .134, silver, e.steel, a)
  }
  k.near = near
}

// A continuous handrail follows the rotated top floor, with each post
// planted on the rim beyond the smaller, unrotated planted deck.
export function roofRail(k: Kit, h: number) {
  const near = k.near
  k.near = true
  const post = (a: number) => {
    const x = 3.581 * cos(a), z = 2.423 * sin(a)
    return [x * cos(roofTurn) + z * sin(roofTurn), z * cos(roofTurn) - x * sin(roofTurn)]
  }
  const count = 24
  for (let i = 0; i < count; i++) {
    const [x, z] = post(i * TAU / count), [X, Z] = post((i + 1) * TAU / count)
    k.box(x, h + .417, z, .068, .598, .068, ink)
    for (const y of [.424, .714])
      k.rod(x, h + y, z, X, h + y, Z, y > .5 ? .076 : .042, y > .5 ? cream : silver, e.steel, 'b')
  }
  k.near = near
}

// Recess the blue panes between the existing slope beams. Their elevation
// is derived from the same two roof endpoints for every growth stage.
export function skylight(k: Kit, h: number, slope: number) {
  const angle = Math.atan2(slope * .93, 6.35)
  const length = 6.14 / cos(angle), y = h - slope * .465
  for (let j = 0; j < 6; j++)
    k.add('b', 0, y + .059, j - 2.5, length, .049, .954, j % 2 ? 0x327999 : 0x3b8aa3, 0, 0, 0, angle)
  const near = k.near
  k.near = true
  for (let i = -3; i <= 3; i++)
    k.box(i, y + i * Math.tan(angle) + .128, 0, .063, .075, 6.13, silver)
  k.near = near
}

export function plantedRail(k: Kit, side: number, y: number) {
  const near = k.near
  k.near = true
  const x = side * 3.58
  k.box(x, y + .734, 0, .205, .073, 5.315, cream,e.steel)
  for (let j = -3; j <= 3; j++)
    k.box(x + side * .092, y + .45, j * .858, .072, .577, .074, bronze)
  for (const s of sides) {
    k.box(side * 2.77, y + .435, s * 2.573, 1.614, .547, .075, 0x77ada4,e.balustrade(1.614,.547))
    k.box(side * 2.77, y + .732, s * 2.573, 1.61, .073, .127, cream)
    k.box(side * 1.975, y + .45, s * 2.573, .094, .578, .093, bronze)
  }
  k.near = near
}

export function cooling(k: Kit, y: number) {
  plantRoom(k, -.58, y + .498, 0, 1.53, 1.6)
  const near = k.near
  k.near = true
  for(const side of sides) fanGuard(k,.81,y+.4775,side*.53)
  k.near = near
}

export function fanGuard(k:Kit,x:number,y:number,z:number){
  k.cyl(x,y+.0045,z,.56,.009,dark,e.dark)
  for(let j=0;j<6;j++){
    const a=j*pi/3
    k.box(x+.151*cos(a),y+.0205,z-.151*sin(a),.192,.02,.086,iron,e.dark,a+.36)
  }
  k.cyl(x,y+.04,z,.158,.047,silver,e.steel)
  for(const side of sides)k.box(x+side*.276,y+.034,z,.026,.108,.292,iron,e.steel)
  for(const off of [-.12,0,.12])
    k.box(x,y+.077,z+off,off?.578:.64,.024,.026,silver,e.steel)
}
