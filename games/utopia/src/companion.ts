import { animal } from './companionSurface.ts'
import { furnishing } from './houseSurface.ts'
import { cafeFinish as glaze } from './cafeSurface.ts'
import { lathe } from './pottery.ts'
import { barkDuration } from './pets.ts'
import * as T from 'three'
import { Kit, custom, cream, gold } from './kit.ts'
import { TAU, pi, sin, cos, clamp, rand } from './math.ts'

// Units, heading and animation clock are shared with street pedestrians.
// A toy poodle is about 35 cm at the shoulder and 55 cm at the top of its coat.
export type PetAction = 'idle' | 'walk' | 'run' | 'sit' | 'sleep' | 'eat' | 'bark' | 'jump' | 'carry' | 'pet'

const apricot = 0xd68a4e,
  biscuit = 0xe6a568,
  honey = 0xefba7e,
  milk = 0xffdbac
const ear = 0xb36539,
  chestnut = 0x854129,
  coffee = 0x462925,
  nose = 0x291f27
const black = 0x1e1820,
  candy = 0xf67f89,
  sea = 0x208882,
  darkSea = 0x196367
const sides = [-1, 1]
const turn = new T.Matrix4(),
  frame = new T.Matrix4(),
  root = new T.Matrix4()
const pom = custom(new T.SphereGeometry(0.5, 10, 7))

// The coat is a continuous surface. Displace it along three scales of curls,
// then differentiate on the sphere so split UVs do not leave hard seams.
function fleece(n: number, waves: number) {
  const g = new T.SphereGeometry(0.5, n * 2, n)
  const p = g.getAttribute('position'),
    normal = g.getAttribute('normal')
  const up = new T.Vector3(0, 1, 0),
    side = new T.Vector3(1, 0, 0)
  const v = new T.Vector3(),
    dx = new T.Vector3(),
    dy = new T.Vector3()
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3(),
    d = new T.Vector3()
  function coat(dir: T.Vector3) {
    dir.normalize()
    const x = dir.x,
      y = dir.y,
      z = dir.z
    const u = waves * (x + 0.58 * z) + 1.35 * cos(8 * y - 5 * z)
    const v = waves * (y - 0.45 * z) + 1.3 * sin(7 * z + 3 * x)
    const w = waves * (z - 0.48 * x) + 1.16 * sin(9 * x + y)
    const fold = cos(u + 0.91 * sin(v)) + cos(v + 0.82 * sin(w)) + cos(w + 0.98 * sin(u))
    const ripple = sin(1.87 * u - 0.48 * v) * cos(1.78 * w + 0.78 * u)
    return dir.multiplyScalar(0.5 + 0.0094 * fold + 0.004 * ripple + 0.006 * sin(7 * x + 3 * y + 5 * z))
  }
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize()
    dx.crossVectors(Math.abs(v.y) < 0.94 ? up : side, v).setLength(0.006)
    dy.crossVectors(v, dx)
    coat(a.copy(v).add(dx)).sub(coat(b.copy(v).sub(dx)))
    coat(c.copy(v).add(dy)).sub(coat(d.copy(v).sub(dy)))
    a.cross(c).normalize().lerp(v, 0.43).normalize()
    coat(v)
    p.setXYZ(i, v.x, v.y, v.z)
    normal.setXYZ(i, a.x, a.y, a.z)
  }
  return custom(g)
}
const wool = fleece(58, 17.9),
  tousled = fleece(32, 9.6)
const fluff = fleece(16, 5.8)
const thread = custom(new T.TorusGeometry(0.5, 0.031, 6, 36))

// A small stitched ball, also used verbatim between the dog's jaws.
export const ballRadius = 0.034
function ball(k: Kit, t: number) {
  k.ball(0, 0, 0, 0.068, 0.068, 0.068, 0xf37843, furnishing.rug(.064,.064))
  for (const s of sides) {
    k.add(thread, 0, 0, s * 0.013, 0.0635, 0.0635, 0.055, cream, furnishing.edge, 0, 0, t)
  }
  k.add(pom, 0.033 * cos(t), 0.033 * sin(t), 0, 0.01, 0.01, 0.011, 0xffca72)
}
export function toyBall(k: Kit, x: number, y: number, z: number, t = 0) {
  k.at(x, y, z, 0.41)
  ball(k, t)
  k.at()
}

// A thrown ball lands twice, makes one short skip and rolls to the target.
// Both ends and the velocity along the lane are continuous at the contacts.
export function throwPoint(x: number, z: number, tx: number, tz: number, y: number, u: number) {
  u = clamp(u)
  const f = u * (1.8 - 0.8 * u)
  let h = 0
  if (u < 0.58) {
    const v = u / 0.58
    h = (1 - v) * (0.408 + 1.557 * v)
  } else if (u < 0.813) {
    const v = (u - 0.58) / 0.233
    h = v * (1 - v) * 0.251
  } else if (u < 0.924) {
    const v = (u - 0.813) / 0.111
    h = v * (1 - v) * 0.057
  }
  return { x: x + f * (tx - x), y: y + ballRadius + h, z: z + f * (tz - z) }
}

type RestHeight = (x: number, z: number) => number
// Rear legs bend forward at the stifle and back at the hock. During stance
// feet travel exactly the inverse of the dog's forward motion.
function leg(
  k: Kit,
  s: number,
  fore: boolean,
  hipX: number,
  hipY: number,
  gait: number,
  walking: boolean,
  running: boolean,
  sit: boolean,
  lying: boolean,
  leap: number,
  jumpArc: number,
  detail: boolean,
  ground?: RestHeight,
) {
  const baseZ = (fore ? 0.043 : 0.046) * s
  let x = hipX + (fore ? 0.011 : -0.011),
    y = 0.019 + leap
  const z = baseZ + (fore ? 0.002 : 0.004) * s
  let pawTilt = 0
  if (lying) x = fore ? 0.151 : -0.011
  else if (sit) x = fore ? 0.078 : -0.022
  else if (walking || running) {
    const phase = gait / TAU + (fore === (s === 1) ? 0 : 0.5)
    const u = phase - Math.floor(phase),
      duty = running ? 0.344 : 0.54
    const stride = running ? 0.43 : 0.28
    if (u < duty) x += (duty * 0.5 - u) * stride
    else {
      const f = (u - duty) / (1 - duty)
      x += stride * duty * (f - 0.5 - 0.128 * sin(f * TAU))
      y += (running ? 0.065 : 0.034) * sin(pi * f) ** 2
      pawTilt = -0.49 * sin(TAU * f)
    }
  } else if (jumpArc > 0) {
    x += (fore ? 0.027 : -0.064) * jumpArc
    y += (fore ? 0.042 : 0.017) * jumpArc
    pawTilt = (fore ? -0.46 : -0.83) * jumpArc
  }
  if (ground) y += ground(x + 0.005, z)
  const dx = x - hipX,
    dy = y - hipY
  const kneeX = hipX + dx * 0.47 + (fore ? -0.014 : 0.031)
  const kneeY = hipY + dy * 0.5 + (sit && !fore ? 0.021 : 0)
  const kneeZ = baseZ + (sit && !fore ? 0.014 : 0.003) * s
  const thigh = fore ? 0.053 : 0.073
  k.rod(hipX, hipY, baseZ, kneeX, kneeY, kneeZ, thigh, apricot)
  k.add(
    detail ? tousled : 'orb',
    (hipX + kneeX) * 0.5,
    (hipY + kneeY) * 0.5,
    kneeZ,
    thigh * 1.13,
    Math.hypot(kneeX - hipX, kneeY - hipY) + 0.047,
    thigh * 1.06,
    apricot,
    animal.tuft,
    0,
    0,
    Math.atan2(kneeX - hipX, hipY - kneeY),
  )
  k.rod(kneeX, kneeY, kneeZ, x, y, z, 0.039, biscuit)
  k.add(
    detail ? tousled : 'orb',
    (x + kneeX) * 0.5,
    (y + kneeY) * 0.5,
    z,
    0.049,
    Math.hypot(x - kneeX, y - kneeY) + 0.034,
    0.049,
    biscuit,
    animal.tuft,
    0,
    0,
    Math.atan2(x - kneeX, kneeY - y),
  )
  k.add(detail ? tousled : 'orb', x + 0.005, y + 0.003, z, 0.067, 0.043, 0.051, honey, animal.tuft, 0, 0, pawTilt)
  if (detail)
    for (let j = -1; j <= 1; j++) {
      k.add(
        fluff,
        x + 0.027 - 0.003 * j * j,
        y + 0.022 * sin(pawTilt) - 0.002,
        z + j * 0.012,
        0.024,
        0.025,
        0.017,
        0xf5c690,animal.tuft,
      )
    }
}

function tail(k: Kit, t: number, x: number, y: number, excitement: number, sleep: boolean, detail: boolean) {
  const wag = sin(t * (5.6 + 8.3 * excitement)) * (0.31 + 0.49 * excitement)
  const tipX = x - (sleep ? 0.043 : 0.047 * cos(wag))
  const tipY = y + (sleep ? -0.022 : 0.051 + 0.014 * cos(2 * wag))
  const tipZ = sleep ? 0.083 : 0.133 * sin(wag)
  const bendX = x - 0.04,
    bendY = (y + tipY) * 0.5,
    bendZ = tipZ * 0.44
  k.rod(x, y, 0, bendX, bendY, bendZ, 0.027, apricot)
  k.rod(bendX, bendY, bendZ, tipX, tipY, tipZ, 0.028, apricot)
  k.add(pom, bendX, bendY, bendZ, 0.033, 0.033, 0.033, biscuit, animal.tuft)
  k.add(detail ? tousled : 'orb', tipX, tipY, tipZ, 0.068, 0.075, 0.067, honey, animal.tuft, wag, 0.32 * wag)
  if (detail)
    for (let j = 0; j < 7; j++) {
      const a = (TAU * j) / 7
      k.add(
        fluff,
        tipX + 0.023 * cos(a),
        tipY + 0.016 * sin(3 * a),
        tipZ + 0.024 * sin(a),
        0.028,
        0.039,
        0.027,
        j % 3 ? honey : 0xf8c78c,
        animal.tuft,
        a,
        0,
        -0.54,
      )
    }
}

function face(
  k: Kit,
  t: number,
  blink: number,
  mouth: number,
  pant: number,
  flop: number,
  carry: boolean,
  eating: boolean,
  detail: boolean,
) {
  const coat = detail ? wool : 'orb',
    curl = detail ? tousled : 'orb'
  k.add(coat, -0.005, 0.006, 0, 0.165, 0.158, 0.164, biscuit, animal.curl)
  k.add(curl, 0.009, 0.053, 0, 0.138, 0.076, 0.141, honey, animal.tuft)
  for (const s of sides) {
    // Pendulous ears lag the body with a slight asymmetry at every bound.
    const swing = flop + 0.05 * sin(4.6 * t + s * 0.82)
    const ex = -0.027 - 0.033 * sin(swing)
    const ey = 0.027 - 0.042 * cos(swing)
    const ez = (0.077 + 0.022 * Math.abs(swing)) * s
    k.add(curl, -0.019, 0.026, 0.068 * s, 0.079, 0.085, 0.055, ear, animal.tuft)
    k.add(coat, ex, ey, ez, 0.093, 0.128, 0.062, ear, animal.curl, -0.05 * s, -0.22 * s, -swing)
    k.add(
      curl,
      ex + 0.011,
      ey - 0.022,
      ez + 0.008 * s,
      0.072,
      0.092,
      0.058,
      0xc47540,
      animal.tuft,
      0.18 * s,
      -0.22 * s,
      -swing,
    )
    if (detail) {
      for (let j = 0; j < 8; j++) {
        const angle = (j * TAU) / 8
        const q = 0.034 * cos(angle),
          r = 0.041 * sin(angle)
        k.add(
          fluff,
          ex + 0.006 + q * cos(swing) + r * sin(swing),
          ey - 0.009 + r * cos(swing) - q * sin(swing),
          ez + 0.013 * s,
          0.034,
          0.046,
          0.033,
          j % 3 ? 0xc47540 : ear,
          animal.tuft,
          0.1 * s,
          -0.25 * s,
          -swing + 0.22 * sin(6 * angle),
        )
      }
      // Small tufts soften the brow and the transition between the ears.
      for (let j = 0; j < 5; j++) {
        const a = 0.21 + j * 0.247
        k.add(
          curl,
          0.038 + 0.017 * cos(a),
          0.045 + 0.013 * cos(a),
          s * 0.054 * sin(a),
          0.035,
          0.042,
          0.036,
          j % 2 ? honey : biscuit,
          animal.tuft,
          0.34 * s,
          0.24 * s,
          -0.27,
        )
      }
    }
    const open = 1 - blink,
      z = 0.033 * s
    k.add(pom, 0.059, 0.002, z, 0.028, 0.029, 0.031, chestnut, 0, 0.14 * s)
    if (open > 0.13) {
      k.ball(0.066, 0.003, z, 0.024, 0.028 * open, 0.026, coffee, animal.eye)
      k.ball(0.071, 0.004, z - 0.001 * s, 0.022, 0.023 * open, 0.023, black, animal.eye)
      k.ball(0.0804, 0.008 * open, z - 0.0045, 0.0066, 0.0076 * open, 0.0073, 0xfffbed, 10)
      if (detail) k.add(pom, 0.081, 0.0004, z + 0.004, 0.0033, 0.003 * open, 0.0034, 0xbdcbde)
    }
    if (blink > 0.13) {
      k.add(pom, 0.066, 0.004, z, 0.019, 0.029 * blink, 0.034, biscuit)
      k.add(pom, 0.076, 0.004, z, 0.0038, 0.004, 0.024, coffee, 0, 0.2 * s)
      k.add(pom, 0.074, 0.002, z + 0.011 * s, 0.003, 0.0032, 0.009, coffee, 0, 0.21 * s, 0.47 * s)
    }
    k.add(curl, 0.061, 0.023, z + 0.002 * s, 0.024, 0.014, 0.032, honey, animal.tuft, 0.26 * s, 0.15 * s)
    k.add(curl, 0.056, -0.023, s * 0.043, 0.049, 0.046, 0.049, honey, animal.tuft)
  }
  const jawY = -0.041 - 0.016 * mouth
  k.add(curl, 0.066, jawY, 0, 0.058, 0.027, 0.061, honey, animal.tuft)
  k.ball(0.081, -0.034 - 0.008 * mouth, 0, 0.041, 0.009 + 0.027 * mouth, 0.054, coffee)
  if (carry) {
    frame.copy(k.base)
    k.base.multiply(turn.makeTranslation(0.108, -0.047, 0))
    ball(k, 0.13 * sin(t * 7))
    k.base.copy(frame)
  } else if (mouth > 0.14) {
    const len = (0.02 + mouth * 0.021 + pant * 0.007) * (eating ? 1.31 : 1)
    k.add('orb', 0.092, -0.035 - mouth * 0.013, 0, len, 0.011, 0.028, candy, 0, 0, 0, -0.32)
    if (detail)
      k.rod(
        0.096,
        -0.03 - mouth * 0.013,
        0,
        0.091 + len * 0.43,
        -0.034 - mouth * 0.013,
        0,
        0.0016,
        0xc2495c,
        0,
        'pole',
      )
  }
  for (const s of sides) {
    k.add(curl, 0.079, -0.019, 0.017 * s, 0.053, 0.045, 0.053, milk, animal.tuft)
    if (detail)
      for (let j = 0; j < 3; j++) {
        k.add(
          pom,
          0.1 - j * 0.002,
          -0.022 + 0.005 * cos(j * 2),
          s * (0.025 + j * 0.004),
          0.003,
          0.0035,
          0.0036,
          0xb07447,
        )
      }
  }
  // A rounded triangular nose with nostrils, wet glint and short philtrum.
  k.ball(0.103, -0.009, 0, 0.025, 0.019, 0.034, nose, animal.nose)
  k.add(pom, 0.106, -0.014, 0, 0.015, 0.018, 0.021, nose, animal.nose)
  k.add(pom, 0.114, -0.005, 0, 0.005, 0.004, 0.014, 0x918189)
  for (const s of sides) k.add(pom, 0.113, -0.009, s * 0.008, 0.004, 0.006, 0.007, black)
  if (detail) k.rod(0.105, -0.019, 0, 0.104, -0.031, 0, 0.0026, coffee, 0, 'pole')
}

function voice(u: number) {
  if (u < 0 || u > 1) return 0
  return Math.min(1, u * 7.5) * (1 - u * u) ** 2
}
function barkEnvelope(time: number) {
  return voice(time / 0.206) + voice((time - 0.277) / 0.231)
}

// phase is distance * TAU / stride when walking or running. Jump and bark
// accept normalized elapsed time instead. Passing no phase is valid for previews.
export function teddy(
  k: Kit,
  x: number,
  y: number,
  z: number,
  a: number,
  t: number,
  action: PetAction = 'idle',
  phase?: number,
  look = 0,
  detail = true,
  ground?: RestHeight,
) {
  const walking = action === 'walk',
    carry = action === 'carry',
    running = action === 'run' || carry
  const sleeping = action === 'sleep',
    sitting = action === 'sit',
    pet = action === 'pet'
  const eating = action === 'eat',
    barking = action === 'bark'
  const gait = phase ?? t * (walking ? 10.8 : 17)
  const arc = action === 'jump' ? sin(pi * clamp(phase ?? (t / 0.76) % 1)) : 0
  const leap = arc * 0.142
  const woof = barking ? barkEnvelope(barkDuration * clamp(phase ?? (t / barkDuration) % 1)) : 0
  const breath = 0.0032 * sin(t * (sleeping ? 2.4 : 4.1))
  const bob = running ? 0.009 * cos(2 * gait + 0.86) : walking ? 0.0036 * cos(2 * gait + 0.49) : 0
  const alert = barking || running || pet ? 1 : sleeping ? 0 : walking ? 0.65 : 0.36
  const lift = leap + bob + breath + 0.008 * woof
  const hipX = sitting ? -0.052 : -0.068,
    shoulderX = sitting ? 0.035 : 0.063
  const hipY = (sleeping ? 0.07 : sitting ? 0.069 : 0.139) + lift
  const shoulderY = (sleeping ? 0.071 : eating ? 0.125 : sitting ? 0.153 : 0.143) + lift + 0.031 * arc
  const rise = Math.atan2(shoulderY - hipY, shoulderX - hipX)
  const coat = detail ? wool : 'orb',
    curl = detail ? tousled : 'orb'
  k.at(x, y, z, a)
  root.copy(k.base)
  for (const s of sides)
    for (const fore of [false, true]) {
      leg(
        k,
        s,
        fore,
        fore ? shoulderX : hipX,
        fore ? shoulderY : hipY,
        gait,
        walking,
        running,
        sitting,
        sleeping,
        leap,
        arc,
        detail,
        ground,
      )
    }
  const centreX = (hipX + shoulderX) * 0.5,
    centreY = (hipY + shoulderY) * 0.5
  k.add(coat, centreX, centreY, 0, 0.248, 0.132 + breath, 0.132, apricot, animal.curl, 0, 0, rise)
  k.add(curl, hipX, hipY, 0, 0.136, 0.126, 0.139, apricot, animal.tuft)
  k.add(curl, shoulderX, shoulderY, 0, 0.131, 0.134, 0.136, biscuit, animal.tuft)
  k.add(curl, shoulderX + 0.033, shoulderY - 0.011, 0, 0.078, 0.107, 0.103, honey, animal.tuft, 0, 0, -0.31)
  tail(k, t, hipX - 0.042, hipY + (sleeping ? 0.012 : 0.027), alert, sleeping, detail)

  const headX = sleeping ? 0.116 : eating ? 0.14 : sitting ? 0.063 : 0.105 + 0.009 * arc
  const headY = sleeping
    ? 0.088 + breath * 0.32
    : eating
      ? 0.136 + 0.008 * sin(t * 10.6)
      : shoulderY + (sitting ? 0.083 : 0.075) + 0.009 * woof + 0.006 * arc + 0.003 * sin(t * 3.3)
  const neckX = (shoulderX + headX) * 0.5,
    neckY = (shoulderY + headY) * 0.5
  k.add(curl, neckX, neckY, 0, 0.114, 0.137, 0.117, honey, animal.tuft)
  const collarPitch = Math.atan2(shoulderX - headX, headY - shoulderY)
  k.add('c', neckX, neckY, 0, 0.136, 0.021, 0.136, sea, furnishing.edge, 0, 0, collarPitch)
  k.add(
    'c',
    neckX - 0.008 * sin(collarPitch),
    neckY + 0.008 * cos(collarPitch),
    0,
    0.137,
    0.004,
    0.137,
    darkSea,
    0,
    0,
    0,
    collarPitch,
  )
  if (!sleeping && !eating) {
    const cx = neckX + 0.067 * cos(collarPitch),
      cy = neckY + 0.067 * sin(collarPitch)
    k.add('disc',cx,cy-.011,0,.031,.007,.031,gold,animal.tag,0,0,pi*.5)
    k.add(thread,cx+.0035,cy-.011,0,.028,.028,.028,cream,animal.tag,pi*.5)
    k.add(thread,cx,cy+.006,0,.012,.012,.032,gold,animal.tag)
    k.add(pom,cx+.004,cy,0,.003,.004,.004,chestnut)
    k.add(pom, cx + 0.003, cy - 0.012, 0, 0.004, 0.011, 0.012, chestnut)
    for (let j = -1; j <= 1; j++)
      k.add(pom, cx + 0.004, cy - 0.004 - j * j * 0.002, j * 0.006, 0.003, 0.004, 0.004, chestnut)
  }
  const nod = eating
    ? -0.71 + 0.061 * sin(t * 10.6)
    : sleeping
      ? -0.146
      : pet
        ? 0.22 + 0.11 * sin(t * 5)
        : 0.062 + 0.227 * woof + 0.079 * arc + (running ? 0.037 * sin(2 * gait) : 0.032 * sin(2.7 * t))
  const yaw = sleeping
    ? 0.59
    : eating
      ? 0.044 * cos(t * 4.4)
      : clamp(look, -1.14, 1.14) + 0.058 * sin(t * 1.89)
  const tilt = sleeping ? -0.106 : pet ? 0.19 * cos(3.4 * t) : 0.054 * sin(3 * t) + 0.143 * woof
  k.base
    .copy(root)
    .multiply(turn.makeTranslation(headX, headY, 0))
    .multiply(turn.makeRotationY(yaw))
    .multiply(turn.makeRotationZ(nod))
    .multiply(turn.makeRotationX(tilt))
  const blink = sleeping || pet ? 1 : clamp((cos(t * 2.02 + 0.66) - 0.988) * 116)
  const pant = 0.5 + 0.5 * sin(t * 9.23)
  const mouth = sleeping
    ? 0
    : carry
      ? 1
      : eating
        ? 0.33 + 0.58 * pant
        : barking
          ? 0.06 + 0.94 * woof
          : pet
            ? 0.58
            : running
              ? 0.6 + 0.32 * pant
              : 0.11 + 0.38 * pant
  const flop = running
    ? 0.55 + 0.32 * sin(gait * 2 - 0.5)
    : walking
      ? 0.22 + 0.19 * sin(gait)
      : 0.12 + 0.46 * arc + 0.21 * woof
  face(k, t, blink, mouth, pant, flop, carry, eating, detail)
  k.at()
}

// Plush oval bed with a low step-in at the front, contrast welt and quilting.
function cushionRim() {
  const g = new T.TorusGeometry(0.5, 0.083, 14, 64).rotateX(-pi / 2)
  const p = g.getAttribute('position')
  for (let j = 0; j < p.count; j++) {
    const x = p.getX(j),
      z = p.getZ(j)
    const full = 1 - 0.66 * Math.pow(Math.max(0, x / Math.hypot(x, z)), 6)
    p.setXYZ(j, x * 0.518, 0.048 + 0.036 * full + p.getY(j) * 0.662 * full, z * 0.394)
  }
  g.computeVertexNormals()
  return custom(g)
}
const bolster = cushionRim()
export function petBed(k: Kit, x: number, y: number, z: number, a = 0) {
  k.at(x, y, z, a)
  k.add('disc', 0, 0.02325, 0, 0.585, 0.0465, 0.446, darkSea,furnishing.seat(.585,.446))
  k.ball(0, 0.034, 0, 0.564, 0.042, 0.421, 0xf8d49b,furnishing.seat(.564,.421))
  k.add(bolster, 0, 0, 0, 1, 1, 1, sea, furnishing.seat(1,1))
  k.add(thread, 0, 0.041, 0, 0.567, 0.431, 0.118, 0x64bcb1, 0, 0, -pi * 0.5)
  for (let j = 0; j < 56; j++) {
    const angle = (TAU * j) / 56,
      u = cos(angle),
      v = sin(angle)
    const full = 1 - 0.66 * Math.pow(Math.max(0, u), 6)
    const yaw = Math.atan2(0.197 * u, -0.259 * v)
    k.add(pom, 0.259 * u, 0.048 + 0.091 * full, -0.197 * v, 0.015, 0.0033, 0.0037, cream, 0, yaw)
  }
  // Felt bone tucked into the back corner and a woven brand tab.
  for (const side of sides) {
    k.add(pom, -0.142, 0.065, -0.033 * side, 0.049, 0.041, 0.038, cream)
    k.add(pom, -0.114, 0.065, -0.033 * side, 0.049, 0.041, 0.038, cream)
  }
  k.add('round', -0.128, 0.065, 0, 0.038, 0.028, 0.069, cream)
  k.add('round', 0.036, 0.074, 0.228, 0.075, 0.037, 0.006, 0xf4a85e)
  k.add(pom, 0.036, 0.071, 0.232, 0.022, 0.015, 0.004, cream)
  for (let j = -1; j <= 1; j++)
    k.add(pom, 0.036 + 0.01 * j, 0.081 - 0.004 * j * j, 0.232, 0.007, 0.008, 0.004, cream)
  k.at()
}

const ceramic=lathe([
  [0,.006],[.061,.006],[.068,.007],[.071,.012],[.069,.028],[.066,.044],
  [.064,.047],[.062,.048],[.058,.048],[.055,.046],[.053,.026],[.046,.017],
  [.032,.014],[0,.014],
],48)

// Coordinates mark the food bowl. Its matching water dish is to local +Z.
export function petBowl(k: Kit, x: number, y: number, z: number, a = 0, food = 1) {
  const r = rand(17565)
  food = clamp(food)
  k.at(x, y, z, a)
  k.add('round', 0, 0.004, 0.0825, 0.197, 0.008, 0.362, 0xddae75,furnishing.rug(.197,.362))
  k.add('round', 0, 0.008, 0.0825, 0.182, 0.004, 0.347, 0xf4cc97,furnishing.rug(.182,.347))
  for (const d of [0, 0.165]) {
    k.add(ceramic, 0, 0.004, d, 1, 1, 1, d ? sea : 0xe77d55,glaze.porcelain)
    k.add(thread, 0, 0.05, d, 0.123, 0.123, 0.071, cream, 0, 0, pi * 0.5)
    k.cyl(0, 0.021, d, 0.092, 0.009, cream)
    for (const s of sides) {
      k.add(pom, 0.069 * s, 0.024, d, 0.004, 0.013, 0.021, cream)
      for (let j = -1; j <= 1; j++)
        k.add(pom, 0.068 * s, 0.036 - j * j * 0.003, d + 0.009 * j, 0.005, 0.007, 0.007, cream)
    }
  }
  k.cyl(0, 0.033, 0.165, 0.106, 0.018, 0x79bfcc,animal.water)
  k.add(thread, 0.013, 0.042, 0.171, 0.038, 0.039, 0.017, 0xb0ede4, 0, 0, pi * 0.5)
  k.add(pom, -0.021, 0.042, 0.141, 0.03, 0.002, 0.009, 0xe2fcf3, 0, 0.61)
  if (food > 0) {
    const top = 0.025 + 0.024 * food
    k.cyl(0, top - 0.004, 0, 0.102, 0.008, 0x995735)
    for (let j = 0; j < 36; j++) {
      const radius = 0.047 * Math.sqrt(j / 36),
        theta = j * 2.4
      k.add(
        pom,
        radius * cos(theta),
        top + 0.011 * food * (1 - j / 36) + r() * 0.003,
        radius * sin(theta),
        0.018,
        0.011,
        0.015,
        [chestnut, 0xb46f37, 0xc88b4a, 0x8f4826][j % 4],
        0,
        theta,
        0,
        r() * 0.72,
      )
    }
  }
  k.at()
}

// Two short yaps rendered offline into a mono source. A pitch sweep, breath,
// and two moving vocal resonances avoid the pure tone of a UI notification.
const voices = new WeakMap<BaseAudioContext, AudioBuffer>()
function barkBuffer(ctx: BaseAudioContext) {
  const sr = ctx.sampleRate,
    result = ctx.createBuffer(1, Math.ceil(barkDuration * sr), sr)
  const data = result.getChannelData(0),
    random = rand(731)
  let peak = 0.001
  for (const [start, duration, fundamental] of [
    [0, 0.206, 435],
    [0.277, 0.231, 386],
  ]) {
    let phase = 0,
      last = 0,
      rasp = 0
    for (let n = 0; n < duration * sr; n++) {
      const t = n / sr,
        u = t / duration,
        gain = voice(u)
      const noise = 2 * random() - 1
      rasp += 0.23 * (noise - rasp)
      const f = fundamental * (0.75 + 0.48 * gain + 0.063 * sin(201 * t) + 0.06 * rasp)
      phase += (TAU * f) / sr
      const pitch = phase + 0.19 * sin(0.51 * phase)
      let v = 0
      for (let i = 1; i <= 9; i++) {
        const freq = f * i
        const vowel = 0.64 * Math.exp(-(((freq - 820 - 390 * gain) / 345) ** 2))
        const ring = 0.23 * Math.exp(-(((freq - 2330 - 290 * gain) / 460) ** 2))
        v += (0.37 / i + vowel + ring) * sin(i * pitch + 0.077 * i * i)
      }
      const breath = (0.225 * (1 - gain) + 0.077) * rasp + 0.07 * (1 - u) ** 8 * noise
      last += 0.47 * (Math.tanh(v * 0.85) + breath - last)
      const sample = gain * last
      data[Math.round(start * sr) + n] = sample
      peak = Math.max(peak, Math.abs(sample))
    }
  }
  for (let i = 0; i < data.length; i++) data[i] /= peak
  voices.set(ctx, result)
  return result
}
export function bark(ctx: BaseAudioContext, output: AudioNode = ctx.destination, gain = 0.08) {
  if (ctx.state === 'closed' || gain <= 0) return
  const source = ctx.createBufferSource(),
    level = ctx.createGain()
  source.buffer = voices.get(ctx) ?? barkBuffer(ctx)
  level.gain.value = clamp(gain)
  source.connect(level).connect(output)
  source.onended = () => {
    source.disconnect()
    level.disconnect()
  }
  source.start()
}
