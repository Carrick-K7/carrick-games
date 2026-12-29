import { LatheGeometry, Vector2 } from 'three'
import { casting } from './casting.ts'
import plate from './axleBox.json' with { type: 'json' }
import coarse from './axleBoxFar.json' with { type: 'json' }
import { custom, iron, ink, type Kit } from './kit.ts'
import { pi } from './math.ts'

function bearing(fine: boolean) {
  return casting(fine ? plate : coarse, 340, 66, 'rail-cover', bolt => {
    for (let i = 0; i < 6; i++) {
      const a = i * pi / 3, x = 132 * Math.cos(a), y = 132 * Math.sin(a)
      bolt(x, y, 8, -2, 24.2, fine ? 18 : 8)
      bolt(x, y, 17, 24, 38, 6, a)
    }
    bolt(0, 0, 23, -2, 57.1, fine ? 36 : 20)
    bolt(0, 0, 34, 57, 70, 6)
  })
}

export const bearings = [bearing(false), bearing(true)]

// Beyond eight city units the recesses are smaller than a pixel at 1080p.
// Preserve the three external diameters, boss heights and seven hex heads.
export const distantBearing = casting({position:[],normal:[],index:[]}, 340, 66, 'rail-cover', add => {
  add(0, 0, 170, 0, 34, 32)
  add(0, 0, 99, 33, 60, 24)
  add(0, 0, 52, 59, 66, 16)
  add(0, 0, 34, 65, 70, 6)
  for (let i = 0; i < 6; i++) {
    const a = i * pi / 3
    add(132 * Math.cos(a), 132 * Math.sin(a), 17, 33, 38, 6, a)
  }
})

// Keep the rolling land exactly on the two rail tops. Recess the disc on
// the outside. The pale witness mark turns behind the fixed axle box.
const tyre = custom(new LatheGeometry([
  [0, -.066], [.125, -.066], [.14, -.061], [.14, .044],
  [.138, .052], [.127, .058], [.115, .058], [.111, .052],
  [.106, .032], [.088, .026], [.081, .035], [.08, .07], [0, .07],
].map(([r,z]) => new Vector2(r,z)), 40))

export function railWheel(k: Kit, sign: number, gauge: number, roll: number, fine: boolean | 'distant') {
  const z = (d: number) => sign * (gauge + d)
  k.add(tyre, 0, .14, z(0), 1, 1, 1, 0x8b999f, 49, 0, sign * pi / 2)
  k.add('b', .121 * Math.cos(roll), .14 + .121 * Math.sin(roll), z(.0583),
    .012, .008, .002, 0xf7e6ad, 0, 0, 0, roll)
  k.add('c', 0, .14, z(.078), .181, .02, .181, ink, 50, 0, pi / 2)
  k.add(fine === 'distant' ? distantBearing : bearings[+fine], 0, .14, z(.0875), .17, .17, .033, 0x91a6ae, [49,-1], sign > 0 ? 0 : pi)
  // Rubber-metal sandwich pads between the journal housing and the frame.
  k.box(0, .219, z(.086), .31, .054, .054, 0x52616a, 49)
  for (const x of [-.127, .127]) {
    k.add('c', x, .25, z(.086), .066, .063, .066, ink, 50)
    k.add('c', x, .252, z(.086), .068, .009, .068, iron, 49)
    k.add('c', x, .28, z(.086), .075, .012, .075, 0xb3c4ca, 49)
  }
  k.box(0, .29, z(.081), .407, .021, .097, 0x475869, 49)
}

export function gangway(k: Kit, span: number) {
  // Five shallow ribs stay evenly spaced while the chord length changes
  // through the twin-track divergence. End collars overlap the fabric.
  k.add('round', 0, .935, 0, span, 1.256, 1.354, 0x1a2a35, 50)
  for (let i = -2; i <= 2; i++) {
    const rim = Math.abs(i) === 2
    k.add('round', i * span * .18, .935, 0, rim ? .053 : .03,
      rim ? 1.342 : 1.322, rim ? 1.443 : 1.424, rim ? iron : 0x384951, rim ? 49 : 50)
  }
  k.box(0, .29, 0, span, .069, 1.28, iron, 49)
}

const gasket = 0x283b47, trim = 0xb8c8cb
export function sealing(k: Kit, s: number, a: number, slide: number, cabin: boolean) {
  // Door hardware belongs to each moving leaf. Stop the seal just before
  // the meeting plane to avoid coplanar faces on closed doors.
  if (!cabin) k.add('round', a, 1.203, 1.048 * s, .214, .007, .537, 0x3e6174, 52, 0, pi/2)
  k.box(a - slide * .155, .991, 1.036 * s, .005, 1.125, .015, gasket, 50)
  k.box(a, .472, 1.037 * s, .299, .066, .009, 0x879ba1, 49)
  k.box(a, .514, 1.038 * s, .298, .008, .012, trim, 49)
  k.add('c', a + slide * .061, .838, s * 1.04, .053, .012, .053, gasket, 50, 0, pi/2)
  k.add('c', a + slide * .061, .838, s * 1.048, .037, .009, .037, 0xf8cc5a, 49, 0, pi/2)
}

export function sill(k: Kit, x: number, side: number, open: boolean) {
  k.box(x, 1.593, side * 1.025, .89, .038, .064, trim, 49)
  k.box(x, 1.575, side * 1.054, .86, .012, .015, gasket, 50)
  for (const d of [-1,1]) {
    k.box(x + d * .32, .993, side * 1.012, .023, 1.151, .006, 0x41515a, 50)
    k.box(x + d * .44, 1.588, side * 1.024, .031, .05, .069, iron, 49)
  }
  // Anti-slip grooves on the exposed side of the step.
  for (let i = -2; i <= 2; i++)
    k.box(x + i * .124, .397, side * 1.042, .109, .016, .004, iron, 49)
  if (open) {
    k.box(x, .985, side * 1.014, .502, 1.017, .004, 0x243c49, 50)
    for (const d of [-1,1]) k.box(x + d * .227, .986, side * 1.018, .015, 1.02, .006, 0xb2985e, 49)
  }
}

export function roofUnit(k: Kit, s: number) {
  const z = s * .36
  k.add('round', -.28, 1.953, z, 1.68, .139, .526, 0xb5c7cb, 49)
  for (const j of [-1,1]) {
    k.box(-.28, 1.952, z + j * .264, 1.522, .056, .009, 0x586a70, 49)
    k.box(-.28, 1.946, z + j * .27, 1.487, .009, .004, trim, 49)
  }
  for (const x of [-.777, .217]) {
    k.add('c', x, 2.026, z, .421, .016, .421, gasket, 50)
    k.add('lowring', x, 2.035, z, .406, .406, .392, trim, 49, 0, pi/2)
    k.add('c', x, 2.037, z, .084, .014, .084, iron, 49)
    for (let j = 0; j < 4; j++)
      k.box(x, 2.036, z, .398, .006, .012, 0x8ea0a3, 49, j*pi/4)
  }
  for (let j = -3; j <= 3; j++)
    k.add('b', -.28 + j * .059, 2.028, z, .036, .032, .408, iron, 49, 0, 0, -.33)
}
