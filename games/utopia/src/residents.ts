import { wear } from './woven.ts'
import { cafeArm, type CafeHands } from './cafeArt.ts'
import { head } from './portrait.ts'
import { outerwear } from './wardrobe.ts'
import { handShape, inPajamas, pack, padded, pajamaColor, pajamas, wristCheck, wristwatch } from './personal.ts'
import { hobbyHands } from './socialArt.ts'
import { drawHoe, farmArm, hoePose } from './fieldTools.ts'
// Residents are small articulated figures. All shapes here are shared across the city.
// +X is forward, Y up. Walk phase comes from distance travelled, not wall-clock time.
import * as T from 'three'
import { Kit, custom, cream } from './kit.ts'
import { grip, umbrella } from './parasol.ts'
import { sin, cos, pi, rand, lerp, smooth } from './math.ts'
import type { Person } from './simulation.ts'
import { asleep, cushionTop, headRatio, homeToy, schoolBag, stature } from './childhood.ts'
import { pillowTilt, bedOrigin } from './sleepSupport.ts'
import { blanket } from './quilt.ts'
import { shoesOn, stair, stairY } from './homeMotion.ts'
import { drawFoot, uphillSole, wool } from './footwear.ts'
import { bar, platform, staffFloor } from './civicInside.ts'
import { dwelling, unit } from './units.ts'
import { localPoint, lotAngle } from './curves.ts'

export const coat = custom(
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
// Rounded shoulder and elbow caps blend into the sleeve. Keep the
// narrow cuff clear of the separate watch band and bent forearm.
const sleeve=custom(new T.LatheGeometry([
  [0,-.98],[.179,-.945],[.321,-.865],[.451,-.741],[.5,-.634],[.53,-.505],
  [.54,-.339],[.525,-.211],[.51,-.056],[.507,.094],[.493,.251],[.48,.394],
  [.474,.486],[.446,.593],[.368,.704],[.218,.812],[0,.863],
].map(([x,y])=>new T.Vector2(x,y)),24))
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
// The closed front door transfers a resident to the indoor scene at the
// doorstep. Fold on the path to this unit, then reverse on the way out.
// Derive the pose from the rendered position, including crowd displacement.
function doorGap(p: Person) {
  const l = p.home
  if (!l || !dwelling(l) || p.y > 1 || Math.abs(p.x - l.x) > 6 || Math.abs(p.z - l.z) > 6) return Infinity
  const u = unit(l, p.id)
  const q = localPoint({ x: p.x + p.ox, z: p.z + p.oz }, l, lotAngle(l))
  return q.z < u.front ? Infinity : Math.max(q.z - u.front, Math.abs(q.x - u.entry) + 0.7)
}
// One shoe carries the weight while the other passes over a riser. The same
// contact curve runs backwards on descent, including the half-strides at both ends.
function stairFoot(t: number, direction: number, s: number, height: number) {
  const parity = s === 1 ? 1 : 0
  const previous = 2 * Math.floor((t - parity) * 0.5) + parity
  const from = Math.max(previous, 0), to = Math.min(previous + 2, stair.end)
  const phase = (t - from - (from === 0 && to === 1 ? 0 : 0.5)) * (to - from === 1 ? 2 : 1)
  const lift = sin(pi * smooth(phase))
  const progress = lerp(from, to, smooth((phase - 0.26) / 0.74))
  const y = lerp(stairY(from), stairY(to), smooth(phase / 0.7))
  // The sole is a little longer than a tread. Leave its heel over the edge.
  const foot = ((progress - t) * stair.depth - 0.027) * direction / height - 0.032
  const ankle = 0.078 + (y - stairY(t)) / height + 0.075 * lift
  return { foot, ankle, knee: foot * 0.48 + 0.048 + 0.095 * lift, kneeH: lerp(0.39, ankle, 0.48) + 0.084 * lift + (height < 0.55 ? 0.02 : 0) }
}
export function pedestrian(k: Kit, p: Person, distance2: number, rain: boolean, time: number,hands?:CafeHands,
  deck?:(x:number,z:number)=>number|undefined) {
  let look = looks.get(p.id)
  if (!look || look.senior !== (p.age > 58)) {
    look = outfit(p)
    looks.set(p.id, look)
  }
  const { skin, hair, accent, bag, shoes } = look
  const young = p.age < 18, school = p.age >= 6 && p.age < 12
  const growth = stature(p.age), height = look.height * growth
  const v = p.visit, motion = v?.motion
  const asleepNow = asleep(v), lie = motion?.lie ?? (asleepNow ? 1 : 0)
  const seated = v?.seated,
    working = p.visit?.employee && p.visit.still
  const bend = motion?.bend ?? (seated ? 1 : 0)
  const homeSeat = seated && dwelling(v.l), table = homeSeat && v.seat === 0
  const lap = table && p.age < 6
  const reach = table && !lap ? motion ? smooth((motion.time - 0.88) / 0.34) : 1 : 0
  const ready = seated && bend > 0.92 && (!table || !motion || motion.turn > 0.97)
  const night = inPajamas(v)
  const cloth = night ? pajamaColor(p.id) : p.clothes,
    pants = night ? cloth : look.pants,
    jacket = night ? -1 : look.jacket,
    near = distance2 < 17 * 17,
    wet = rain && p.id % 5 !== 0,
    handSide = wet && p.route?.[0]?.umbrellaSide === -1 ? -1 : 1,
    gap = wet ? doorGap(p) : Infinity,
    fold = gap < 1.68 ? smooth((1.68 - gap) / 0.5) : 0,
    forward = gap < 1.92 ? smooth((1.92 - gap) / 0.24) : 0,
    extend = forward ? lerp((p.age < 12 ? 0.72 : 0.32) * forward, 1, smooth(fold / 0.35)) : 0,
    lower = fold ? smooth((fold - 0.7) / 0.3) : 0
  const phase = p.walk * 1.36 / Math.max(0.65, growth),
    moving = p.speed > 0.01,
    sw = moving ? sin(phase) : 0
  // Anchor the hips on the cushion. A child's legs can hang over the
  // edge without stretching the shin to the floor.
  const duvet = p.y - 0.004 + 0.37 + 0.133 / 2
  const cushion = asleepNow ? duvet : seated ? cushionTop(v) : 0
  // Step up to a tall bed before sliding inwards, especially for small children.
  const support = asleepNow && motion ? smooth((motion.time - 0.14) / 0.50)
    : young && seated && motion && (height < 0.8 || !table) ? smooth((motion.time - 0.3) / 0.62) : bend
  const liftOver = 0.228 * (motion?.brace ?? 0)
  const baseY = lerp(p.y, cushion - 0.333 * height, support) + liftOver, tuck = support * (1 - lie)
  if (asleepNow && distance2 <= 47 * 47) blanket(k, p, height, duvet, time)
  if (lie && v) {
    // Sit at the edge, bring the feet onto the duvet, then recline around
    // the hips. The final head position stays over the same pillow in each mirror.
    const ratio = headRatio(p.age), tilt = pillowTilt(height, ratio)
    const angle = p.a - v.a, pitch = (pi / 2 - tilt) * lie
    const turn = Math.atan2(sin(-pi / 2 - v.a), cos(-pi / 2 - v.a)) * smooth((lie - 0.13) / 0.54)
    const feet = bedOrigin(height, ratio, tilt) * lie
    const y = duvet + liftOver + (lerp(0.057, 0.060 + 0.39 * sin(tilt), lie) - 0.39 * cos(pitch) + 0.013 * sin(pi * lie)) * height
    k.at(p.x + feet * sin(angle), y, p.z + feet * cos(angle), p.a + turn).grade(pitch)
  } else k.at(p.x + p.ox, baseY, p.z + p.oz, p.a)
  k.base.scale(scale.set(height, height, height))
  const ratio = headRatio(p.age)
  if (distance2 > 47 * 47) {
    k.box(0, 0.522, 0, 0.223, 0.345, 0.298, cloth)
    k.ball(0.024, 0.823, 0, 0.343 * ratio, 0.344 * ratio, 0.362 * ratio, skin, 12)
    k.ball(-0.022, 0.928, 0, 0.387 * ratio, 0.218 * ratio, 0.389 * ratio, school ? 0xffcd4d : hair)
    // Keep the distant silhouette above the seat. The sleeping pose already
    // inherits its rotation from the bed frame.
    k.box(0.111 * tuck, lerp(0.194, 0.39, tuck), 0,
      lerp(0.148 + Math.abs(sw) * 0.121, 0.336, tuck), lerp(0.383, 0.11, tuck), 0.222, pants)
    if (wet) {
      const h = grip(ratio, forward, extend, lower)
      umbrella(k, h.x, h.y, handSide * h.z, cloth, false, fold, lower, forward)
    }
    return
  }
  const farmer = !young && p.farm !== undefined && !p.visit && !wet
  const tool = farmer && p.action === '松土除草' ? hoePose(time,p.id,p.speed) : undefined
  if (farmer) {
    k.cyl(0, 1.04, 0, 0.67, 0.034, 0xecc074)
    k.add('cone', 0, 1.127, 0, 0.51, 0.174, 0.51, 0xd09a4f)
    if (tool) drawHoe(k, tool, near)
  }
  const bob = moving ? 0.016 * (1 - sw * sw) : 0.003 * cos(time * 2.9 + p.id),
    y = 0.825 + bob,
    reading = near && !wet && !young && !hands && ready && v?.phase === '在家阅读',
    breath = reading ? sin(time * 1.55 + p.id) : 0,
    bookY = bob + 0.058 + 0.006 * breath + (table ? 0.11 : 0)
  k.add(coat, 0, 0.526 + bob, 0, 0.252, 0.34, 0.331, cloth, near ? wear.jacket : 0)
  k.cyl(0.012 + 0.042 * lie, 0.696 + bob, 0, 0.124, 0.122, skin, 12)
  if (young || lie) {
    frame.copy(k.base)
    // Support the head on the pillow, clear of the quilt even with long hair.
    k.base.multiply(translate.makeTranslation(0.098 * ratio * lie, y, 0))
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
  const watch = near && !v && !wet && !young && p.id % 3 === 2
  const check = watch && !moving && p.action === '等候过街'
    ? wristCheck(time, p.id) : 0
  if (check) {
    frame.copy(k.base)
    k.base.multiply(translate.makeTranslation(0, y, 0))
    k.grade(-.26 * check)
    k.base.multiply(translate.makeRotationY(.21 * check))
    k.base.multiply(translate.makeTranslation(0, -y, 0))
  }
  if (near) head(k, p, look, y, time, night)
  else {
    k.ball(0.022, y, 0, 0.338, 0.362, 0.37, skin, 12)
    k.ball(-0.016, y + 0.103, 0, 0.405, 0.215, 0.405, hair)
    const resting = asleepNow && lie > .8
    k.ball(resting ? -.091 : -.106, y + .017, 0, resting ? .209 : .223, .292, .377, hair)
    if ((look.style === 3 && !night && (young || p.farm === undefined || !!v)) || (school && !p.visit))
      k.ball(0.074, y + 0.124, 0, 0.431, 0.148, 0.428, school ? 0xffcd4d : accent)
    if (!night && [1, 4, 6].includes(look.style)) k.ball(-0.143, y + 0.15, 0, 0.192, 0.174, 0.166, hair)
    for (const s of [-1, 1])
      k.ball(.179, y - .009, .069 * s, .021, resting ? .008 : .043, resting ? .038 : .031, pupil)
  }
  if (reading) {
    k.base.copy(frame).multiply(translate.makeTranslation(0.05, 0, 0))
    homeToy(k, p.age, '在家阅读', time, bookY)
    k.base.copy(frame)
  }
  if (young || lie || check) k.base.copy(frame)
  if (night) {
    if (near) pajamas(k, bob, cloth, young)
  } else if (young) {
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
      if (near) {
        k.box(.135, .575 + bob, .062, .012, .009, .045, school ? 0x367196 : shell)
        k.add('pole', .127, .59 + bob, 0, .023, .016, .023, accent, 0, 0, 0, pi / 2)
        k.add('pole', 0, .387 + bob, 0, .246, .014, .323, shell)
      }
    }
    if (!p.visit && p.age >= 6) schoolBag(k, school, near, accent, bob - .078, padded)
    if (ready && v) {
      // Set books and toys on the table. Smaller children watch the toy
      // from the stool, keeping their hands in their lap below the tabletop.
      if (lap) k.base.multiply(translate.makeTranslation(0.22 / height - 0.205, 0, 0))
      const lift = lap ? 0.207 / height - 0.041 : table ? 0.236 / height - 0.13 : 0
      homeToy(k, p.age, v.phase, time, bob + lift)
      if (lap) k.base.copy(frame)
    }
  } else if (near) outerwear(k, p, jacket, cloth, accent, bob)
  if (!young && p.visit?.employee) {
    k.add('round', 0.116, 0.508, 0.001, 0.042, 0.318, 0.265, p.visit.l.kind === 'clinic' ? cream : 0x20756d)
    k.box(0.148, 0.572, 0.059, 0.018, 0.04, 0.078, 0xffd898)
  }
  if (!young && !p.visit && (bag === 0 || bag === 1)) {
    if (near) pack(k, bag, accent, bob, sw)
    else k.add('round', -0.146, 0.517 + bob, 0, 0.145, 0.278, 0.241, accent)
  }
  const worn = v && dwelling(v.l) ? (p.age < 2 ? 0 : shoesOn(v)) : 2
  // Ease the final strides into the shoe change. At each half-step the
  // changing foot is in the air, regardless of the incoming walk phase.
  const blend = moving && worn > 0 && worn < 2 ? smooth(Math.min(worn, 2 - worn) / 0.4) : 0
  const stride = blend ? lerp(sw, cos(pi * worn), blend) : sw
  const raise = blend ? lerp(cos(phase), -sin(pi * worn), blend) : cos(phase)
  const ramp = moving && v?.employee && platform(v.l)
  // Tuck the elbows while passing between the till and the back bar.
  const tucked = v && ramp === bar && v.z < -1.16
  for (const s of [-1, 1]) {
    const shoe = worn - (s === 1 ? 1 : 0)
    const changing = !moving && shoe > 0 && shoe < 1 ? sin(pi * smooth(shoe)) : 0
    const swing = s * sw,
      lift = moving && !motion?.stair ? Math.max(0, raise * s) : changing
    const z = 0.073 * s
    let foot = s * stride * 0.136 + 0.054 * changing, ankle = 0.078 + 0.076 * lift
    let pitch = -0.16 * lift
    let knee = foot * 0.46 + 0.053 * lift + 0.006, kneeH = 0.239 + lift * 0.028
    if (motion?.stair && motion.tread !== undefined) {
      const step = stairFoot(motion.tread, motion.stair, s, height)
      foot = step.foot
      ankle = step.ankle
      knee = step.knee
      kneeH = step.kneeH
    } else if (deck) {
      const rest=uphillSole(deck,p.x,p.z,p.a,baseY,foot,z,height,pitch)
      const offset=rest.level-.078
      ankle+=offset
      kneeH+=offset*.48
      pitch=rest.pitch
    } else if (ramp) {
      // Sample heel and toe separately. Each foot crosses the start and
      // end of the slope at a different time, also when walking back out.
      const dx = height * cos(v.a), dz = height * sin(v.a)
      // The uphill side of the outsole bears weight on a diagonal stride.
      const x = v.x + dx * foot + z * dz - .043 * Math.abs(dz)
      const heel = staffFloor(ramp, x - .044 * dx, v.z), toe = staffFloor(ramp, x + .108 * dx, v.z)
      const offset = (lerp(heel, toe, .044 / .152) + .004 - p.y) / height
      ankle += offset
      kneeH += offset * .48
      pitch += Math.atan2(toe - heel, .152 * height)
    } else if (seated || asleepNow) {
      // Shift weight between the feet during each pivot. During the bend
      // the adult heels stay at floor level while the hips move backwards.
      const step = motion ? sin(pi * smooth((motion.time - (s === 1 ? 0.04 : 0.24)) / 0.4)) : 0
      const swivel = table && motion ? sin(pi * smooth((motion.turn - (s === 1 ? 0 : 0.35)) / 0.65)) : 0
      const extension = young ? (lap ? 0.262 : 0.25) + 0.023 * sin(2.7 * time + p.id + s)
        + (table && motion ? 0.055 * sin(pi * motion.turn) : 0) : table ? 0.25 / height : 0.25
      foot = tuck * extension
      const floor = young || asleepNow ? Math.max(0, p.y - baseY) : p.y - baseY
      const heels = asleepNow && motion ? 0.37 * smooth((motion.time - 0.65) / 0.35) * Math.sqrt(1 - lie) : 0
      ankle = 0.078 + floor / height + 0.04 * step + 0.054 * swivel + heels
      knee = lerp(0.006, 0.222, Math.sqrt(tuck))
      // Even the tallest diner needs clearance under the 0.5825 table underside.
      kneeH = lerp(0.239, table ? 0.377 : 0.386, tuck) + 0.4 * heels
    }
    // Change one foot at the top of its lift while the other stays planted.
    k.rod(0, 0.39 + bob, z, knee, kneeH, z, asleepNow || homeSeat ? 0.099 : 0.114, pants, near ? wear.twill : 0)
    k.ball(knee, kneeH, z, 0.114, 0.102, 0.114, pants, near ? wear.twill : 0)
    // Split the shin at the hem. A vertical cuff over a tilted trouser leg
    // breaks through the fabric on both the walk and the change of shoes.
    const hemX = lerp(foot, knee, 0.22), hemY = lerp(ankle, kneeH, 0.22)
    k.rod(knee, kneeH, z, hemX, hemY, z, 0.107, pants, near ? wear.twill : 0)
    k.rod(hemX, hemY, z, foot, ankle, z, 0.102, wool, near ? wear.cotton : 0)
    drawFoot(k, foot, ankle, z, pitch, shoe >= 0.5, shoes, near)
    if(hands) {cafeArm(k,hands,s,skin,cloth); continue}
    if (!young && !moving && !wet && !p.visit && !tool && hobbyHands(k, p, s, bob, time, cloth, skin, near)) continue
    const hold = wet && s === handSide
    let armZ = s * (reading ? 0.19 : lap ? 0.105 : tucked ? .13 : 0.181 - 0.049 * lie), elbowZ = armZ
    let elbowY = lerp(0.494, young ? 0.333 + 0.245 / height : 0.603, reach) + bob
    let elbow = seated ? lerp(-0.017, table ? 0.064 : 0.076, bend)
      : working ? 0.076 : hold ? 0.037 : -0.066 * swing - 0.017
    let hand = -swing * 0.131 + 0.025
    let handY = 0.389 + 0.036 * sw * sw + bob
    if (check && s < 0) {
      elbow = lerp(elbow, .113, check)
      elbowY = lerp(elbowY, .48 + bob, check)
      hand = lerp(hand, .234, check)
      handY = lerp(handY, .587 + bob, check)
      armZ = lerp(armZ, -.07, check)
    }
    if (motion?.brace && v?.furniture && s * (v.furniture.x - v.furniture.standX) < 0) {
      // Brace on the foot end with the free hand while swinging across.
      const brace = motion.brace * growth * growth
      hand -= 0.158 * brace
      handY -= 0.145 * brace
      elbow -= 0.106 * brace
      elbowY -= 0.074 * brace
    }
    if (hold) {
      const h = grip(ratio, forward, extend, lower)
      hand = h.x
      handY = h.y + bob
      armZ = s * h.z
      elbow = lerp(elbow, hand * 0.48, forward)
      elbowY = lerp(elbowY, (handY + 0.601 + bob) / 2 - 0.019, forward)
      elbowZ = (armZ + s * 0.149) / 2
    }
    if (reading) {
      hand = 0.245
      handY = 0.453 + bookY
    } else if (seated) {
      const grip = lap ? 0.08 : young ? 0.202 + 0.016 * sin(time * 2 + s)
        : table ? 0.213 + 0.022 * sin(time * 3 + s) : 0.228 + 0.036 * sin(time * 3 + s)
      hand = lerp(0.025, grip, bend)
      // Keep the forearm above the fixed-height table at different heights.
      handY = lerp(lerp(0.389, 0.54, bend), 0.333 + (young ? 0.265 : 0.287) / height, reach) + bob
    } else if (working) {
      hand = 0.228 + 0.036 * sin(time * 3 + s)
      handY = 0.58 + 0.066 * sin(time * 4 + s) + bob
    }
    if (tool) {
      const {palm,joint}=farmArm(tool,s,bob)
      hand=palm.x
      handY=palm.y
      armZ=palm.z
      elbow=joint.x
      elbowY=joint.y
      elbowZ=joint.z
    }
    const shoulder = s * (tucked ? .125 : 0.151 - 0.023 * lie)
    if(near && !hold && !reading && !motion?.brace && !check && reach<.001) {
      k.rod(0, .601+bob, shoulder-s*.002, elbow, elbowY, elbowZ, .109, cloth, wear.cotton, sleeve)
    } else {
      k.ball(0, .595+bob, shoulder, .119, .133, .115, cloth, near ? wear.cotton : 0)
      k.rod(0, .601+bob, shoulder-s*.002, elbow, elbowY, elbowZ, .107, cloth, near ? wear.cotton : 0)
      k.ball(elbow, elbowY, elbowZ, .107, .108, .107, cloth, near ? wear.cotton : 0)
    }
    k.rod(elbow, elbowY, elbowZ, hand, handY, armZ, 0.093, jacket === 2 ? skin : cloth, jacket === 2 ? 12 : near ? wear.cotton : 0)
    if (near) {
      handShape(k, hand, handY, armZ, s, skin, hold || !!reading || !!tool, hold || tool ? 1 : Math.max(s < 0 ? check : 0, reach))
      if (watch && s < 0) wristwatch(k, hand, handY, armZ, elbow, elbowY, elbowZ, check)
    } else k.ball(hand, handY, armZ, 0.092, 0.101, 0.091, skin, 12)
    if (reading) {
      // The palm supports the cover while one thumb follows the text.
      const slide = s > 0 ? 0.012 * sin(time * 2.1 + p.id) : 0
      k.ball(hand + slide, bookY + 0.51, s * 0.17, 0.051, 0.033, 0.042, skin, 12)
    }
    if (near && jacket !== 2 && !(watch && s < 0))
      k.rod(
        elbow * 0.51 + hand * 0.49,
        elbowY * 0.51 + handY * 0.49,
        lerp(elbowZ, armZ, 0.49),
        elbow * 0.35 + hand * 0.65,
        elbowY * 0.35 + handY * 0.65,
        lerp(elbowZ, armZ, 0.65),
        0.096,
        shell,
      )
    if (hold) umbrella(k, hand, handY, armZ, cloth, near, fold, lower, forward)
  }
}
