import { Matrix4, TorusGeometry } from 'three'
import { custom, type Kit } from './kit.ts'
import { clamp, cos, pi, sin } from './math.ts'

// Driver coordinates: +X faces the road, +Z points to the right. Both
// interiors share the same instrument binnacle, viewed from the same eye.
const leather = 0x142333, trim = 0x30485b, steel = 0xb8cdd0
const face = 0x10212e, mint = 0x73ecd8, amber = 0xffae56
const rim = custom(new TorusGeometry(.099, .009, 9, 56))
const frame = new Matrix4(), transform = new Matrix4()

// Conventional seven-segment ordering from the top clockwise, then middle.
const digits = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f]
const segmentRows = [2, 1, -1, -2, -1, 1, 0]
function speedometer(k: Kit, speed: number, color: number) {
  const value = Math.round(Math.abs(speed))
  const count = value < 10 ? 1 : value < 100 ? 2 : 3
  for (let i = 0; i < count; i++) {
    const mask = digits[Math.floor(value / 10 ** i) % 10]
    const z = (.5 * (count - 1) - i) * .016
    for (let j = 0; j < 7; j++) {
      if (!(mask & (1 << j))) continue
      const line = j % 3 === 0
      const x = line ? 0 : j < 3 ? .006 : -.006
      const y = segmentRows[j] * .0065
      k.box(.355, -.157 + y, z + x, .002, line ? .0024 : .0102, line ? .0102 : .0024, color, 11)
    }
  }
}

function dial(k: Kit, z: number, value: number, accent: number) {
  const y = -.17
  for (const [x, diameter, color] of [[.374, .082, trim], [.369, .077, steel], [.364, .073, face]]) {
    k.add('disc', x, y, z, diameter, .006, diameter, color, 0, 0, 0, pi / 2)
  }
  for (let i = 0; i <= 12; i++) {
    const a = (i - 6) * .376
    const major = i % 3 === 0
    k.add('b', .359, y + .03 * cos(a), z + .03 * sin(a), .002,
      major ? .008 : .004, major ? .0026 : .0016, i > 9 ? amber : accent, 11, 0, a)
  }
  const a = (clamp(value) - .5) * 4.512
  k.add('b', .356, y + .013 * cos(a), z + .013 * sin(a), .0028, .031, .0026, amber, 11, 0, a)
  k.add('pole', .354, y, z, .009, .004, .009, steel, 0, 0, 0, pi / 2)
}

function steeringWheel(k: Kit, angle: number, paint: number) {
  frame.copy(k.base)
  k.base.multiply(transform.makeTranslation(.253, -.175, 0))
  k.grade(-.19)
  // Rotate the rim marker, hub, spokes and thumb controls as a single part.
  // Soften the last part of the travel to leave the speed readout clear
  // between the spokes at full steering lock.
  k.base.multiply(transform.makeRotationX(-.76 * Math.tanh(angle * 3.4)))
  k.add(rim, 0, 0, 0, 1, 1, 1, leather, 0, pi / 2)
  k.add('pole', 0, .099, 0, .0205, .012, .0205, amber, 0, 0, pi / 2)
  for (const s of [-1, 1]) {
    k.rod(.005, .005, s * .018, 0, .016, s * .093, .021, trim, 0, 'b')
    k.rod(-.006, -.001, s * .027, -.007, .008, s * .086, .004, steel, 0, 'b')
    k.add('round', -.007, .012, s * .061, .011, .006, .023, leather, 0, 0, 0, pi / 2)
    k.box(-.011, .012, s * .061, .002, .002, .009, mint, 11)
    if (s === 1) k.box(-.011, .012, s * .061, .002, .008, .002, mint, 11)
    k.rod(.004, -.019, s * .022, 0, -.092, s * .012, .013, steel, 0, 'b')
  }
  k.add('pole', .045, 0, 0, .035, .093, .035, leather, 0, 0, 0, pi / 2)
  k.add('round', -.005, 0, 0, .06, .025, .083, trim, 0, 0, 0, pi / 2)
  k.add('round', -.017, 0, 0, .05, .01, .073, leather, 0, 0, 0, pi / 2)
  k.add('c', -.023, 0, 0, .024, .004, .024, steel, 0, 0, 0, pi / 2)
  k.add('c', -.026, 0, 0, .018, .003, .018, paint, 0, 0, 0, pi / 2)
  k.base.copy(frame)
}

export function instruments(k: Kit, color: number, kmh: number, turn: number, pedal: number,
  brake: boolean, assisted: boolean, sport: boolean) {
  // The binnacle is behind the wheel and slightly proud of the dashboard.
  const accent = sport ? mint : 0x9dd8ff
  k.add('round', .413, -.181, 0, .118, .083, .226, leather, 0, 0, 0, pi / 2)
  k.add('round', .373, -.163, 0, .088, .019, .213, face, 0, 0, 0, pi / 2)
  k.add('round', .394, -.121, 0, .082, .008, .215, trim)
  k.box(.353, -.124, 0, .003, .003, .191, sport ? color : steel)
  dial(k, -.061, Math.abs(kmh) / (sport ? 60 : 120), accent)
  dial(k, .061, Math.abs(pedal), accent)
  speedometer(k, kmh, kmh < 0 ? amber : accent)
  k.box(.357, -.18, 0, .005, .004, .04, trim)
  if (brake) k.box(.354, -.18, 0, .003, .005, .04, 0xff5033, 10)
  if (assisted) k.box(.355, -.134, 0, .003, .003, .019, mint, 10)
  steeringWheel(k, turn, color)
}

// The vent blades and side glass sit well outside the centre of the screen.
export function vents(k: Kit, z: number) {
  k.add('round', .353, -.205, z, .051, .025, .108, steel, 0, 0, 0, pi / 2)
  k.add('round', .342, -.205, z, .044, .009, .101, face, 0, 0, 0, pi / 2)
  for (let i = -1; i <= 1; i++) k.box(.337, -.205 + .01 * i, z, .007, .003, .092, trim)
  k.box(.333, -.205, z, .006, .006, .021, steel)
}

export function mirror(k: Kit, side: number, pillarX: number, z: number, color: number) {
  k.rod(pillarX, -.178, z, .529, -.114, z + side * .075, .019, leather)
  const x = .542, y = -.108, out = z + side * .11
  k.add('round', x, y, out, .078, .052, .125, color, 0, 0, 0, pi / 2)
  k.add('round', x - .027, y, out, .07, .008, .117, leather, 0, 0, 0, pi / 2)
  k.add('round', x - .032, y, out, .06, .004, .104, 0x9bbdcc, 0, 0, 0, pi / 2)
  k.box(x - .035, y - .013, out, .002, .028, .1, 0x61858e)
}
