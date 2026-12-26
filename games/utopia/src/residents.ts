import { cafeArm, type CafeHands } from './cafeArt.ts'
import { hobbyHands } from './socialArt.ts'
import { hoe } from './islanders.ts'
// Residents are small articulated figures. All shapes here are shared across the city.
// +X is forward, Y up. Walk phase comes from distance travelled, not wall-clock time.
import * as T from 'three'
import { Kit, custom, cream, ink, iron } from './kit.ts'
import { sin, cos, pi, rand } from './math.ts'
import type { Person } from './simulation.ts'
import { asleep, cushionTop, headRatio, homeToy, schoolBag, stature } from './childhood.ts'

const coat = custom(
  new T.LatheGeometry(
    [
      [0, -0.5],
      [0.39, -0.5],
      [0.465, -0.472],
      [0.48, -0.402],
      [0.446, 0.11],
      [0.46, 0.275],
      [0.426, 0.373],
      [0.354, 0.438],
      [0.23, 0.493],
      [0, 0.5],
    ].map(([x, y]) => new T.Vector2(x, y)),
    14,
  ),
)
const face = custom(new T.SphereGeometry(0.5, 22, 15))
const frames = custom(new T.TorusGeometry(0.5, 0.038, 5, 22))
const cap = custom(new T.SphereGeometry(0.5, 16, 7, 0, pi * 2, 0, pi * 0.58))
// Shallow curved underside to make the canopy visible from a pedestrian's eye height.
const shade = custom(
  new T.LatheGeometry(
    [
      [0.482, -0.124],
      [0.44, 0.109],
      [0.31, 0.297],
      [0.158, 0.409],
      [0, 0.441],
    ]
      .reverse()
      .map(([x, y]) => new T.Vector2(x, y)),
    16,
  ),
)
const scale = new T.Vector3(),
  frame = new T.Matrix4(),
  translate = new T.Matrix4()
const shell = 0xfaf2d9,
  pupil = 0x282330,
  charcoal = 0x29344a
const skins = [0xffc89e, 0xffdab1, 0xe8af83, 0xf7bd9d, 0xd59469, 0xf4bc89]
const hairs = [0x4b3028, 0x36303d, 0x693e2e, 0x392d2b, 0x995537, 0x352937, 0x574441]
const slacks = [0x35435a, 0x495671, 0x8f6a53, 0x485a62, 0x48638a, 0x3d5467]
const accents = [0xec8258, 0x60b7ab, 0xf6bb53, 0xde5e50, 0x467c84, 0x816998, 0x84533e]
const looks = new Map<number, ReturnType<typeof outfit>>()
function outfit(p: Person) {
  const r = rand((p.id + 1) * 614657)
  const choose = (colors: number[]) => colors[Math.floor(r() * colors.length)]
  return {
    senior: p.age > 58,
    height: 0.923 + r() * 0.115,
    skin: choose(skins),
    hair: p.age > 58 && r() < 0.64 ? 0x827c79 : choose(hairs),
    style: Math.floor(r() * 7),
    pants: choose(slacks),
    accent: choose(accents),
    jacket: Math.floor(r() * 5),
    glasses: r() < 0.24,
    bag: Math.floor(r() * 4),
    shoes: r() < 0.46 ? charcoal : choose(accents),
  }
}
function head(k: Kit, p: Person, look: ReturnType<typeof outfit>, y: number, time: number) {
  const { skin, hair } = look
  const school = p.age >= 6 && p.age < 12 && !p.visit
  const style = school ? 3 : p.age < 6 ? 2 : look.style
  const accent = school ? 0xffcd4d : look.accent
  const glasses = p.age >= 6 && look.glasses && !asleep(p.visit)
  const blink = asleep(p.visit) || (time + p.id * 0.421) % (3.4 + (p.id % 6) * 0.34) < 0.113
  k.add(face, 0.024, y, 0, 0.338, 0.362, 0.37, skin, 12)
  // Sculpt the hairline independently of the face to keep the eyebrows clear.
  k.add(cap, -0.006, y + 0.047, 0, 0.391, 0.346, 0.414, hair, 0, 0, 0, 0.075)
  k.ball(-0.087, y + 0.011, 0, 0.237, 0.297, 0.377, hair)
  if (style === 1 || style === 4 || style === 6) {
    const high = style === 4
    k.ball(-0.15, y + (high ? 0.183 : 0.045), 0, 0.163, 0.171, 0.171, hair)
    k.ball(-0.129, y + (high ? 0.151 : 0.055), 0, 0.161, 0.126, 0.16, accent)
    if (!high) k.add('orb', -0.192, y - 0.074, 0, 0.127, 0.279, 0.144, hair, 0, 0, 0, -0.24)
  }
  if (style === 3) {
    k.add(cap, -0.008, y + 0.102, 0, 0.409, 0.281, 0.441, accent)
    k.ball(0.145, y + 0.088, 0, 0.289, 0.039, 0.361, accent)
    k.ball(0, y + 0.241, 0, 0.046, 0.035, 0.046, accent)
    k.ball(0.175, y + 0.156, 0, 0.018, 0.058, 0.042, shell)
  } else if (style === 2 || style === 6) {
    for (let i = -2; i <= 2; i++)
      k.ball(0.13 - 0.013 * i * i, y + 0.106 + (i % 2) * 0.01, i * 0.062, 0.121, 0.109, 0.11, hair)
  } else {
    k.add('orb', 0.123, y + 0.122, -0.055, 0.128, 0.098, 0.237, hair, 0, 0.32, 0.24)
    k.add('orb', 0.12, y + 0.119, 0.099, 0.122, 0.085, 0.137, hair, 0, -0.45, -0.31)
  }
  for (const side of [-1, 1]) {
    const z = side * 0.069
    k.ball(0.009, y - 0.023, side * 0.18, 0.066, 0.078, 0.044, skin, 12)
    k.add(
      'orb',
      0.045,
      y + 0.049,
      side * 0.171,
      0.128,
      style === 5 ? 0.241 : 0.135,
      0.055,
      hair,
      0,
      0,
      0,
      -0.19,
    )
    if (style === 5) k.ball(-0.065, y - 0.048, side * 0.15, 0.231, 0.26, 0.107, hair)
    // Eyes, light catch, eyebrow and cheek.
    k.ball(0.179, y - 0.008, z, 0.021, blink ? 0.005 : 0.043, 0.027, pupil)
    if (!blink) k.ball(0.189, y + 0.001, z - 0.004, 0.006, 0.011, 0.009, cream, 11)
    k.add('orb', 0.176, y + 0.033, z, 0.013, 0.009, 0.042, hair, 0, 0, -side * 0.105)
    k.add('orb', 0.156, y - 0.044, 0.101 * side, 0.011, 0.02, 0.043, 0xe68774, 12, side > 0 ? -0.59 : 0.59)
    if (glasses) {
      k.add(frames, 0.197, y - 0.008, z, 0.111, 0.104, 0.108, 0x493c38, 0, pi / 2)
      k.rod(0.193, y - 0.004, side * 0.123, 0.035, y + 0.005, side * 0.183, 0.009, 0x493c38)
    }
  }
  if (glasses) k.rod(0.197, y - 0.007, -0.017, 0.197, y - 0.007, 0.017, 0.009, 0x493c38)
  // Small upturned mouth and nose.
  k.ball(0.191, y - 0.037, 0, 0.021, 0.026, 0.027, skin, 12)
  for (const s of [-1, 1]) k.rod(0.182, y - 0.066, 0, 0.182, y - 0.059, 0.02 * s, 0.007, 0x933f38)
}
function umbrella(k: Kit, x: number, y: number, z: number, c: number, close: boolean) {
  k.cyl(x, y + 0.414, z, 0.017, 0.968, ink)
  if (!close) {
    k.add('cone', x, y + 0.902, z, 1.11, 0.33, 1.11, c)
    return
  }
  k.add(cap, x, y + 0.786, z, 1.067, 0.586, 1.067, c)
  k.add(shade, x, y + 0.786, z, 1.067, 0.586, 1.067, c)
  k.cyl(x, y + 1.083, z, 0.035, 0.084, ink)
  for (let j = 0; j < 8; j++) {
    const a = (j * pi) / 4
    k.rod(x, y + 0.898, z, x + 0.514 * cos(a), y + 0.714, z + 0.514 * sin(a), 0.012, iron)
    k.ball(x + 0.514 * cos(a), y + 0.714, z + 0.514 * sin(a), 0.033, 0.035, 0.033, cream)
  }
  k.rod(x, y - 0.061, z, x - 0.058, y - 0.061, z, 0.025, ink)
}
export function pedestrian(k: Kit, p: Person, distance2: number, rain: boolean, time: number,hands?:CafeHands) {
  let look = looks.get(p.id)
  if (!look || look.senior !== (p.age > 58)) {
    look = outfit(p)
    looks.set(p.id, look)
  }
  const { skin, hair, accent, pants, jacket, bag, shoes } = look
  const young = p.age < 18, school = p.age >= 6 && p.age < 12
  const growth = stature(p.age), height = look.height * growth
  const asleepNow = asleep(p.visit)
  const seated = p.visit?.seated,
    working = p.visit?.employee && p.visit.still
  const cloth = p.clothes,
    near = distance2 < 17 * 17,
    wet = rain && p.id % 5 !== 0
  const phase = p.walk * 1.36 / Math.max(0.65, growth),
    moving = p.speed > 0.01,
    sw = moving ? sin(phase) : 0
  // Anchor the hips on the cushion. A child's legs can hang over the
  // edge without stretching the shin to the floor.
  const baseY = seated ? cushionTop(p.visit!) - (0.39 - 0.057) * height : p.y
  k.at(p.x + p.ox, baseY, p.z + p.oz, p.a)
  if (asleepNow && p.visit) {
    // Rest the heels on the duvet, inclining the back towards the pillows.
    // A horizontal pose at head height leaves the legs floating in the air.
    const angle = p.a - p.visit.a,
      feet = 0.51 * height - (1 - growth) * 0.19,
      duvet = p.y - 0.004 + 0.37 + 0.133 / 2
    k.at(p.x + feet * sin(angle), duvet + 0.058 * height, p.z + feet * cos(angle), angle - pi / 2)
      .grade(pi / 2 - 0.19)
  }
  k.base.scale(scale.set(height, height, height))
  const ratio = headRatio(p.age)
  if (distance2 > 47 * 47) {
    k.box(0, 0.522, 0, 0.223, 0.345, 0.298, cloth)
    k.ball(0.024, 0.823, 0, 0.343 * ratio, 0.344 * ratio, 0.362 * ratio, skin, 12)
    k.ball(-0.022, 0.928, 0, 0.387 * ratio, 0.218 * ratio, 0.389 * ratio, school ? 0xffcd4d : hair)
    // Keep the distant silhouette above the seat. The sleeping pose already
    // inherits its rotation from the bed frame.
    if (seated) k.box(0.111, 0.39, 0, 0.336, 0.11, 0.222, pants)
    else k.box(0, 0.194, 0, 0.148 + Math.abs(sw) * 0.121, 0.383, 0.222, pants)
    if (wet) umbrella(k, 0.15, 0.501, 0.16, cloth, false)
    return
  }
  if (!young && p.farm !== undefined) {
    if (!wet) {
      k.cyl(0, 1.04, 0, 0.67, 0.034, 0xecc074)
      k.add('cone', 0, 1.127, 0, 0.51, 0.174, 0.51, 0xd09a4f)
    }
    if (p.action === '松土除草') {
      const b = hoe(time, p.id)
      k.rod(0.04, 0.71, 0.24, b.x, b.y, 0.24, 0.043, 0x86562c)
      k.box(b.x, b.y, 0.24, 0.084, 0.152, 0.21, 0x525558)
    }
  }
  const bob = moving ? 0.016 * (1 - sw * sw) : 0.003 * cos(time * 2.9 + p.id),
    y = 0.825 + bob,
    reading = near && !young && !hands && seated && p.visit?.phase === '在家阅读',
    breath = reading ? sin(time * 1.55 + p.id) : 0,
    bookY = bob + 0.058 + 0.006 * breath
  k.add(coat, 0, 0.526 + bob, 0, 0.252, 0.34, 0.331, cloth)
  k.cyl(0.012, 0.696 + bob, 0, 0.124, 0.122, skin, 12)
  if (young) {
    frame.copy(k.base)
    k.base.multiply(translate.makeTranslation(0, y, 0))
    k.base.scale(scale.set(ratio, ratio, ratio))
    k.base.multiply(translate.makeTranslation(0, -y, 0))
  }
  if (reading) {
    // Tilt around the head centre so the chin stays clear of the pages.
    frame.copy(k.base)
    k.base.multiply(translate.makeTranslation(0, y, 0))
    k.grade(-0.32 + 0.025 * breath)
    k.base.multiply(translate.makeTranslation(0, -y, 0))
  }
  if (near) head(k, p, look, y, time)
  else {
    k.ball(0.022, y, 0, 0.338, 0.362, 0.37, skin, 12)
    k.ball(-0.016, y + 0.103, 0, 0.405, 0.215, 0.405, hair)
    k.ball(-0.106, y + 0.017, 0, 0.223, 0.292, 0.377, hair)
    if (look.style === 3 || (school && !p.visit))
      k.ball(0.074, y + 0.124, 0, 0.431, 0.148, 0.428, school ? 0xffcd4d : accent)
    if ([1, 4, 6].includes(look.style)) k.ball(-0.143, y + 0.15, 0, 0.192, 0.174, 0.166, hair)
    for (const s of [-1, 1]) k.ball(0.179, y - 0.009, 0.069 * s, 0.021, 0.043, 0.031, pupil)
  }
  if (reading) {
    k.base.copy(frame).multiply(translate.makeTranslation(0.05, 0, 0))
    homeToy(k, p.age, '在家阅读', time, bookY)
    k.base.copy(frame)
  }
  if (young) {
    k.base.copy(frame)
    if (p.age < 6) {
      k.add('round', 0.094, 0.482 + bob, 0, 0.082, 0.223, 0.246, 0x448a96)
      for (const s of [-1, 1]) {
        k.rod(0.124, 0.558 + bob, s * 0.074, 0.011, 0.662 + bob, s * 0.115, 0.041, 0x448a96)
        k.ball(0.128, 0.562 + bob, s * 0.073, 0.026, 0.031, 0.031, 0xffd669)
      }
    } else {
      k.add('round', 0.109, 0.536 + bob, 0, 0.032, 0.274, 0.087, shell)
      k.cyl(0, 0.658 + bob, 0, 0.198, 0.05, school ? 0xdf5b46 : charcoal)
      k.box(0.12, 0.562 + bob, 0.062, 0.022, 0.043, 0.049, school ? shell : accent)
      if (near) k.box(0.135, 0.575 + bob, 0.062, 0.012, 0.009, 0.045, school ? 0x367196 : shell)
    }
    if (!p.visit && p.age >= 6) schoolBag(k, school, near, accent, bob)
    if (seated && p.visit) homeToy(k, p.age, p.visit.phase, time, bob)
  } else if (near) {
    k.cyl(0.009, 0.682 + bob, 0, 0.158, 0.045, jacket === 0 ? accent : shell)
    if (jacket === 0) {
      k.add('disc', 0.012, 0.642 + bob, 0, 0.253, 0.063, 0.336, accent)
      k.ball(0.102, 0.631 + bob, 0.066, 0.086, 0.071, 0.087, accent)
      k.add('round', 0.116, 0.562 + bob, 0.067, 0.041, 0.169, 0.069, accent, 0, 0, -0.19, 0.12)
      k.add('round', 0.128, 0.584 + bob, 0.015, 0.035, 0.116, 0.056, accent, 0, 0, 0.3, 0.08)
      for (const h of [0.504, 0.521]) k.box(0.146, h + bob, 0.078, 0.006, 0.009, 0.068, shell)
    } else if (jacket === 1 || jacket === 4) {
      k.add('round', 0.107, 0.525 + bob, 0, 0.021, 0.246, 0.079, shell)
      for (const s of [-1, 1])
        k.add('round', 0.108, 0.622 + bob, 0.059 * s, 0.029, 0.127, 0.035, cloth, 0, 0, s * 0.43)
      for (let i = 0; i < 3; i++) k.ball(0.123, 0.456 + i * 0.065 + bob, 0, 0.013, 0.014, 0.014, ink)
    } else if (jacket === 2) {
      k.add('round', 0.114, 0.572 + bob, -0.055, 0.017, 0.069, 0.069, accent)
      k.add('round', 0.122, 0.597 + bob, -0.055, 0.011, 0.012, 0.067, shell)
    } else {
      const stripe = [0xfff3e4, 0xefe7e6, 0xf7e7d4].includes(cloth) ? 0x56929b : shell
      for (const h of [0.435, 0.5, 0.565]) {
        const fit = 1 - (h - 0.435) * 0.31
        k.add('disc', 0, h + bob, 0, 0.245 * fit, 0.022, 0.323 * fit, stripe)
      }
    }
    k.add('c', 0, 0.368 + bob, 0, 0.222, 0.041, 0.291, jacket === 2 ? accent : cloth)
  }
  if (!young && p.visit?.employee) {
    k.add('round', 0.116, 0.508, 0.001, 0.042, 0.318, 0.265, p.visit.l.kind === 'clinic' ? cream : 0x20756d)
    k.box(0.148, 0.572, 0.059, 0.018, 0.04, 0.078, 0xffd898)
  }
  if (!young && !p.visit && (bag === 0 || bag === 1)) {
    k.add('round', -0.146, 0.517 + bob, 0, 0.145, 0.278, 0.241, accent)
    if (near) {
      k.add('round', -0.221, 0.475 + bob, 0, 0.037, 0.117, 0.19, jacket === 4 ? charcoal : accent)
      k.box(-0.244, 0.509 + bob, 0, 0.009, 0.01, 0.154, cream)
      k.box(-0.243, 0.575 + bob, 0, 0.008, 0.037, 0.062, shell)
      for (const s of [-1, 1])
        k.add('orb', 0.067, 0.586 + bob, s * 0.118, 0.058, 0.202, 0.037, accent, 0, 0, 0, -0.35)
    }
  }
  for (const s of [-1, 1]) {
    const swing = s * sw,
      lift = moving ? Math.max(0, cos(phase) * s) : 0
    const z = 0.073 * s,
      foot = seated ? 0.25 + (young ? 0.023 * sin(2.7 * time + p.id + s) : 0) : swing * 0.136,
      ankle = seated ? 0.078 + (young ? Math.max(0, p.y - baseY) : p.y - baseY) / height : 0.078 + 0.076 * lift,
      knee = seated ? 0.222 : foot * 0.46 + 0.053 * lift + 0.006,
      kneeH = seated ? 0.386 : 0.239 + lift * 0.028
    // Articulated knees, heel lift, a separate sole and a cuff.
    k.rod(0, 0.39 + bob, z, knee, kneeH, z, 0.114, pants)
    k.ball(knee, kneeH, z, 0.114, 0.102, 0.114, pants)
    k.rod(knee, kneeH, z, foot, ankle, z, 0.107, pants)
    k.add('round', foot + 0.029, ankle - 0.023, z, 0.177, 0.076, 0.114, shoes, 0, 0, 0, -0.16 * lift)
    k.add('round', foot + 0.032, ankle - 0.062, z, 0.186, 0.032, 0.121, shell, 0, 0, 0, -0.16 * lift)
    if (near) {
      k.cyl(foot, ankle + 0.013, z, 0.11, 0.05, shell)
      k.box(foot + 0.059, ankle + 0.016, z, 0.022, 0.009, 0.077, shell)
      k.box(foot + 0.092, ankle + 0.011, z, 0.013, 0.01, 0.061, shell)
    }
    if(hands) {cafeArm(k,hands,s,skin,cloth); continue}
    if (!young && !moving && !wet && !p.visit && hobbyHands(k, p, s, bob, time, cloth, skin, near)) continue
    const hold = !reading && wet && s === 1,
      armZ = s * (reading ? 0.19 : 0.181),
      elbow = working || seated ? 0.076 : hold ? 0.037 : -0.066 * swing - 0.017,
      hand = reading ? 0.245 : young && seated ? 0.202 + 0.016 * sin(time * 2 + s) : working || seated ? 0.228 + 0.036 * sin(time * 3 + s) : hold ? 0.166 : -swing * 0.131 + 0.025,
      handY = reading ? 0.453 + bookY :
        (working
          ? 0.58 + 0.066 * sin(time * 4 + s)
          : seated
            ? 0.54
            : hold
              ? 0.569
              : 0.389 + 0.036 * sw * sw) + bob
    k.ball(0, 0.595 + bob, s * 0.151, 0.119, 0.133, 0.115, cloth)
    k.rod(0, 0.601 + bob, s * 0.149, elbow, 0.494 + bob, armZ, 0.107, cloth)
    k.ball(elbow, 0.494 + bob, armZ, 0.107, 0.108, 0.107, cloth)
    k.rod(elbow, 0.494 + bob, armZ, hand, handY, armZ, 0.093, jacket === 2 ? skin : cloth)
    k.ball(hand, handY, armZ, 0.092, 0.101, 0.091, skin, 12)
    if (reading) {
      // The palm supports the cover while one thumb follows the text.
      const slide = s > 0 ? 0.012 * sin(time * 2.1 + p.id) : 0
      k.ball(hand + slide, bookY + 0.51, s * 0.17, 0.051, 0.033, 0.042, skin, 12)
    }
    if (near && jacket !== 2)
      k.rod(
        elbow * 0.51 + hand * 0.49,
        (0.494 + bob) * 0.51 + handY * 0.49,
        armZ,
        elbow * 0.35 + hand * 0.65,
        (0.494 + bob) * 0.35 + handY * 0.65,
        armZ,
        0.096,
        shell,
      )
    if (hold) umbrella(k, hand, handY, armZ, cloth, near)
  }
}
