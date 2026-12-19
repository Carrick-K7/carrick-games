import * as T from 'three'
import { Kit, custom, cream, gold } from './kit.ts'
import { TAU, pi, sin, cos, clamp, rand } from './math.ts'

// Units, heading and animation clock are shared with street pedestrians.
// A toy poodle is about 35 cm at the shoulder and 55 cm at the top of its coat.
export type PetAction =
  | 'idle' | 'walk' | 'run' | 'sit' | 'sleep' | 'eat'
  | 'bark' | 'jump' | 'carry' | 'pet'

const apricot = 0xd68a4e, biscuit = 0xe6a568, honey = 0xefba7e, milk = 0xffdbac
const ear = 0xb36539, chestnut = 0x854129, coffee = 0x462925, nose = 0x291f27
const black = 0x1e1820, candy = 0xf67f89, sea = 0x208882, darkSea = 0x196367
const sides = [-1, 1]
const turn = new T.Matrix4(), frame = new T.Matrix4(), root = new T.Matrix4()
const pom = custom(new T.SphereGeometry(0.5, 10, 7))

// The coat is a continuous surface. Displace it along three scales of curls,
// then differentiate on the sphere so split UVs do not leave hard seams.
function fleece(n: number, waves: number) {
  const g = new T.SphereGeometry(.5, n * 2, n)
  const p = g.getAttribute('position'), normal = g.getAttribute('normal')
  const up = new T.Vector3(0, 1, 0), side = new T.Vector3(1, 0, 0)
  const v = new T.Vector3(), dx = new T.Vector3(), dy = new T.Vector3()
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), d = new T.Vector3()
  function coat(dir: T.Vector3) {
    dir.normalize()
    const x = dir.x, y = dir.y, z = dir.z
    const u = waves * (x + .58 * z) + 1.35 * cos(8 * y - 5 * z)
    const v = waves * (y - .45 * z) + 1.3 * sin(7 * z + 3 * x)
    const w = waves * (z - .48 * x) + 1.16 * sin(9 * x + y)
    const fold = cos(u + .91 * sin(v)) + cos(v + .82 * sin(w)) + cos(w + .98 * sin(u))
    const ripple = sin(1.87 * u - .48 * v) * cos(1.78 * w + .78 * u)
    return dir.multiplyScalar(.5 + .0094 * fold + .004 * ripple + .006 * sin(7*x + 3*y + 5*z))
  }
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize()
    dx.crossVectors(Math.abs(v.y) < .94 ? up : side, v).setLength(.006)
    dy.crossVectors(v, dx)
    coat(a.copy(v).add(dx)).sub(coat(b.copy(v).sub(dx)))
    coat(c.copy(v).add(dy)).sub(coat(d.copy(v).sub(dy)))
    a.cross(c).normalize().lerp(v, .29).normalize()
    coat(v)
    p.setXYZ(i, v.x, v.y, v.z)
    normal.setXYZ(i, a.x, a.y, a.z)
  }
  return custom(g)
}
const wool = fleece(31, 17.9), tousled = fleece(16, 9.6)
const thread = custom(new T.TorusGeometry(.5, .031, 6, 36))

// A small stitched ball, also used verbatim between the dog's jaws.
export const ballRadius = .034
function ball(k: Kit, t: number) {
  k.ball(0, 0, 0, .068, .068, .068, 0xf37843)
  for (const s of sides) {
    k.add(thread, 0, 0, s*.013, .0635, .0635, .055, cream, 0, 0, 0, t)
  }
  k.add(pom, .033*cos(t), .033*sin(t), 0, .01, .01, .011, 0xffca72)
}
export function toyBall(k: Kit, x: number, y: number, z: number, t = 0) {
  k.at(x, y, z, .41)
  ball(k, t)
  k.at()
}

// A thrown ball lands twice, makes one short skip and rolls to the target.
// Both ends and the velocity along the lane are continuous at the contacts.
export function throwPoint(x: number, z: number, tx: number, tz: number, y: number, u: number) {
  u = clamp(u)
  const f = u * (1.8 - .8 * u)
  let h = 0
  if (u < .58) {
    const v = u / .58
    h = (1 - v) * (.408 + 1.557*v)
  } else if (u < .813) {
    const v = (u - .58) / .233
    h = v * (1 - v) * .251
  } else if (u < .924) {
    const v = (u - .813) / .111
    h = v * (1 - v) * .057
  }
  return { x: x + f*(tx - x), y: y + ballRadius + h, z: z + f*(tz - z) }
}

// Rear legs bend forward at the stifle and back at the hock. During stance
// feet travel exactly the inverse of the dog's forward motion.
function leg(
  k: Kit, s: number, fore: boolean, hipX: number, hipY: number,
  gait: number, walking: boolean, running: boolean, sit: boolean,
  lying: boolean, leap: number, jumpArc: number, detail: boolean,
) {
  const baseZ = (fore ? .043 : .046) * s
  let x = hipX + (fore ? .011 : -.011), y = .019 + leap
  const z = baseZ + (fore ? .002 : .004) * s
  let pawTilt = 0
  if (lying) x = fore ? .151 : -.011
  else if (sit) x = fore ? .078 : -.022
  else if (walking || running) {
    const phase = gait / TAU + (fore === (s === 1) ? 0 : .5)
    const u = phase - Math.floor(phase), duty = running ? .344 : .54
    const stride = running ? .43 : .28
    if (u < duty) x += (duty * .5 - u) * stride
    else {
      const f = (u - duty) / (1 - duty)
      x += stride * duty * (f - .5 - .128*sin(f * TAU))
      y += (running ? .065 : .034) * sin(pi*f) ** 2
      pawTilt = -.49*sin(TAU*f)
    }
  } else if (jumpArc > 0) {
    x += (fore ? .027 : -.064) * jumpArc
    y += (fore ? .042 : .017) * jumpArc
    pawTilt = (fore ? -.46 : -.83) * jumpArc
  }
  const dx = x - hipX, dy = y - hipY
  const kneeX = hipX + dx*.47 + (fore ? -.014 : .031)
  const kneeY = hipY + dy*.50 + (sit && !fore ? .021 : 0)
  const kneeZ = baseZ + (sit && !fore ? .014 : .003) * s
  const thigh = fore ? .053 : .073
  k.rod(hipX, hipY, baseZ, kneeX, kneeY, kneeZ, thigh, apricot)
  k.add(detail ? tousled : 'orb', (hipX+kneeX)*.5, (hipY+kneeY)*.5, kneeZ,
    thigh*1.13, Math.hypot(kneeX-hipX, kneeY-hipY) + .047, thigh*1.06, apricot,
    0, 0, 0, Math.atan2(kneeX-hipX, hipY-kneeY))
  k.rod(kneeX, kneeY, kneeZ, x, y, z, .039, biscuit)
  k.add(detail ? tousled : 'orb', (x+kneeX)*.5, (y+kneeY)*.5, z,
    .049, Math.hypot(x-kneeX, y-kneeY) + .034, .049, biscuit, 0, 0, 0, Math.atan2(x-kneeX, kneeY-y))
  k.add(detail ? tousled : 'orb', x + .005, y+.003, z, .067, .043, .051, honey, 0, 0, 0, pawTilt)
  if (detail) for (let j = -1; j <= 1; j++) {
    k.add(pom, x+.027-.003*j*j, y+.022*sin(pawTilt)-.002, z+j*.012, .024, .025, .017, milk)
  }
}

function tail(k: Kit, t: number, x: number, y: number, excitement: number, sleep: boolean, detail: boolean) {
  const wag = sin(t*(5.6+8.3*excitement)) * (.31+.49*excitement)
  const tipX = x - (sleep ? .043 : .047*cos(wag))
  const tipY = y + (sleep ? -.022 : .051 + .014*cos(2*wag))
  const tipZ = sleep ? .083 : .133*sin(wag)
  const bendX = x-.04, bendY = (y+tipY)*.5, bendZ = tipZ*.44
  k.rod(x, y, 0, bendX, bendY, bendZ, .027, apricot)
  k.rod(bendX, bendY, bendZ, tipX, tipY, tipZ, .028, apricot)
  k.add(pom, bendX, bendY, bendZ, .033, .033, .033, biscuit)
  k.add(detail ? tousled : 'orb', tipX, tipY, tipZ, .068, .075, .067, honey, 0, wag, .32*wag)
  if (detail) for (let j = 0; j < 7; j++) {
    const a = TAU*j/7
    k.add(pom, tipX + .023*cos(a), tipY + .016*sin(3*a), tipZ + .024*sin(a),
      .028, .039, .027, j%3 ? honey : milk, 0, a, 0, -.54)
  }
}


function face(
  k: Kit, t: number, blink: number, mouth: number, pant: number, flop: number,
  carry: boolean, eating: boolean, detail: boolean,
) {
  const coat = detail ? wool : 'orb', curl = detail ? tousled : 'orb'
  k.add(coat, -.005,.006,0, .165,.158,.164, biscuit)
  k.add(curl, .009,.053,0, .138,.076,.141, honey)
  for (const s of sides) {
    // Pendulous ears lag the body with a slight asymmetry at every bound.
    const swing = flop + .05*sin(4.6*t + s*.82)
    const ex = -.027 - .033*sin(swing)
    const ey = .027 - .042*cos(swing)
    const ez = (.077 + .022*Math.abs(swing)) * s
    k.add(curl, -.019,.026,.068*s, .079,.085,.055, ear)
    k.add(coat, ex,ey,ez, .093,.128,.062, ear, 0, -.05*s, -.22*s, -swing)
    k.add(curl, ex+.011,ey-.022,ez+.008*s, .072,.092,.058, 0xc47540, 0, .18*s, -.22*s, -swing)
    if (detail) {
      for (let j=0; j<8; j++) {
        const angle = j*TAU/8
        const q = .034*cos(angle), r = .041*sin(angle)
        k.add(pom, ex+.006+q*cos(swing)+r*sin(swing), ey-.009+r*cos(swing)-q*sin(swing), ez+.013*s,
          .034,.046,.033, j%3 ? 0xc47540 : ear, 0, .1*s, -.25*s, -swing+.22*sin(6*angle))
      }
      // Small tufts soften the brow and the transition between the ears.
      for (let j=0; j<5; j++) {
        const a = .21 + j*.247
        k.add(curl, .038+.017*cos(a), .045+.013*cos(a), s*.054*sin(a),
          .035,.042,.036, j%2 ? honey : biscuit, 0, .34*s, .24*s, -.27)
      }
    }
    const open = 1 - blink, z = .033*s
    k.add(pom, .059,.002,z, .028,.029,.031, chestnut, 0, .14*s)
    if (open > .13) {
      k.ball(.066,.003,z, .024,.028*open,.026, coffee)
      k.ball(.071,.004,z-.001*s, .022,.023*open,.023, black)
      k.ball(.0804,.008*open,z-.0045, .0066,.0076*open,.0073, 0xfffbed, 10)
      if (detail) k.add(pom, .081,.0004,z+.004, .0033,.003*open,.0034, 0xbdcbde)
    }
    if (blink > .13) {
      k.add(pom, .066,.004,z, .019,.029*blink,.034, biscuit)
      k.add(pom, .076,.004,z, .0038,.004,.024, coffee, 0, .2*s)
      k.add(pom, .074,.002,z+.011*s, .003,.0032,.009, coffee, 0, .21*s, .47*s)
    }
    k.add(curl, .061,.023,z+.002*s, .024,.014,.032, honey, 0, .26*s, .15*s)
    k.add(curl, .056,-.023,s*.043, .049,.046,.049, honey)
  }
  const jawY = -.041 - .016*mouth
  k.add(curl, .066,jawY,0, .058,.027,.061, honey)
  k.ball(.081,-.034-.008*mouth,0, .041,.009+.027*mouth,.054, coffee)
  if (carry) {
    frame.copy(k.base)
    k.base.multiply(turn.makeTranslation(.108,-.047,0))
    ball(k, .13*sin(t*7))
    k.base.copy(frame)
  } else if (mouth > .14) {
    const len = (.02 + mouth*.021 + pant*.007) * (eating ? 1.31 : 1)
    k.add('orb', .092,-.035-mouth*.013,0, len,.011,.028, candy, 0, 0, 0, -.32)
    if (detail) k.rod(.096,-.030-mouth*.013,0, .091+len*.43,-.034-mouth*.013,0, .0016, 0xc2495c, 0, 'pole')
  }
  for (const s of sides) {
    k.add(curl, .079,-.019,.017*s, .053,.045,.053, milk)
    if (detail) for (let j=0; j<3; j++) {
      k.add(pom, .100-j*.002, -.022+.005*cos(j*2), s*(.025+j*.004),
        .003,.0035,.0036, 0xb07447)
    }
  }
  // A rounded triangular nose with nostrils, wet glint and short philtrum.
  k.ball(.103,-.009,0, .025,.019,.034, nose)
  k.add(pom, .106,-.014,0,.015,.018,.021, nose)
  k.add(pom, .114,-.005,0, .005,.004,.014, 0x918189)
  for (const s of sides) k.add(pom, .113,-.009,s*.008,.004,.006,.007, black)
  if (detail) k.rod(.105,-.019,0,.104,-.031,0,.0026, coffee, 0, 'pole')
}

export const barkDuration = .56
function voice(u: number) {
  if (u < 0 || u > 1) return 0
  return Math.min(1, u*7.5) * (1-u*u)**2
}
function barkEnvelope(time: number) {
  return voice(time/.206) + voice((time-.277)/.231)
}

// phase is distance * TAU / stride when walking or running. Jump and bark
// accept normalized elapsed time instead. Passing no phase is valid for previews.
export function teddy(
  k: Kit, x: number, y: number, z: number, a: number, t: number,
  action: PetAction = 'idle', phase?: number, look = 0, detail = true,
) {
  const walking = action === 'walk', carry = action === 'carry', running = action === 'run' || carry
  const sleeping = action === 'sleep', sitting = action === 'sit', pet = action === 'pet'
  const eating = action === 'eat', barking = action === 'bark'
  const gait = phase ?? t*(walking ? 10.8 : 17)
  const arc = action === 'jump' ? sin(pi * clamp(phase ?? ((t/.76)%1))) : 0
  const leap = arc * .142
  const woof = barking ? barkEnvelope(barkDuration * clamp(phase ?? (t/barkDuration)%1)) : 0
  const breath = .0032*sin(t*(sleeping ? 2.4 : 4.1))
  const bob = running ? .009*cos(2*gait+.86) : walking ? .0036*cos(2*gait+.49) : 0
  const alert = barking || running || pet ? 1 : sleeping ? 0 : walking ? .65 : .36
  const lift = leap + bob + breath + .008*woof
  const hipX = sitting ? -.052 : -.068, shoulderX = sitting ? .035 : .063
  const hipY = (sleeping ? .07 : sitting ? .069 : .139) + lift
  const shoulderY = (sleeping ? .071 : eating ? .125 : sitting ? .153 : .143) + lift + .031*arc
  const rise = Math.atan2(shoulderY - hipY, shoulderX - hipX)
  const coat = detail ? wool : 'orb', curl = detail ? tousled : 'orb'
  k.at(x, y, z, a)
  root.copy(k.base)
  for (const s of sides) for (const fore of [false,true]) {
    leg(k, s, fore, fore ? shoulderX : hipX, fore ? shoulderY : hipY,
      gait, walking, running, sitting, sleeping, leap, arc, detail)
  }
  const centreX = (hipX+shoulderX)*.5, centreY = (hipY+shoulderY)*.5
  k.add(coat, centreX,centreY,0, .248,.132+breath,.132, apricot, 0, 0, 0, rise)
  k.add(curl, hipX,hipY,0, .136,.126,.139, apricot)
  k.add(curl, shoulderX,shoulderY,0, .131,.134,.136, biscuit)
  k.add(curl, shoulderX+.033,shoulderY-.011,0, .078,.107,.103, honey, 0, 0, 0, -.31)
  tail(k, t, hipX-.042, hipY+(sleeping ? .012 : .027), alert, sleeping, detail)

  const headX = sleeping ? .116 : eating ? .14 : sitting ? .063 : .105 + .009*arc
  const headY = sleeping ? .088+breath*.32 : eating ? .136+.008*sin(t*10.6) :
    shoulderY + (sitting ? .083 : .075) + .009*woof + .006*arc + .003*sin(t*3.3)
  const neckX = (shoulderX+headX)*.5, neckY = (shoulderY+headY)*.5
  k.add(curl, neckX,neckY,0, .114,.137,.117, honey)
  const collarPitch = Math.atan2(shoulderX-headX, headY-shoulderY)
  k.add('c', neckX,neckY,0, .136,.021,.136, sea, 0, 0, 0, collarPitch)
  k.add('c', neckX-.008*sin(collarPitch),neckY+.008*cos(collarPitch),0,
    .137,.004,.137, darkSea, 0, 0, 0, collarPitch)
  if (!sleeping && !eating) {
    const cx = neckX+.067*cos(collarPitch), cy = neckY+.067*sin(collarPitch)
    k.add('c', cx,cy-.011,0, .031,.007,.031, gold, 0, 0, 0, pi*.5)
    k.add(pom, cx+.003,cy-.012,0,.004,.011,.012, chestnut)
    for (let j=-1;j<=1;j++) k.add(pom, cx+.004,cy-.004-j*j*.002,j*.006,.003,.004,.004,chestnut)
  }
  const nod = eating ? -.71+.061*sin(t*10.6) : sleeping ? -.146 : pet ? .22+.11*sin(t*5) :
    .062 + .227*woof + .079*arc + (running ? .037*sin(2*gait) : .032*sin(2.7*t))
  const yaw = sleeping ? .59 : eating ? .044*cos(t*4.4) : clamp(look,-1.14,1.14) + .058*sin(t*1.89)
  const tilt = sleeping ? -.106 : pet ? .19*cos(3.4*t) : .054*sin(3*t) + .143*woof
  k.base.copy(root).multiply(turn.makeTranslation(headX,headY,0))
    .multiply(turn.makeRotationY(yaw)).multiply(turn.makeRotationZ(nod)).multiply(turn.makeRotationX(tilt))
  const blink = sleeping || pet ? 1 : clamp((cos(t*2.02+.66) - .988)*116)
  const pant = .5+.5*sin(t*9.23)
  const mouth = sleeping ? 0 : carry ? 1 : eating ? .33+.58*pant : barking ? .06+.94*woof :
    pet ? .58 : running ? .6+.32*pant : .11+.38*pant
  const flop = running ? .55+.32*sin(gait*2-.5) : walking ? .22+.19*sin(gait) : .12+.46*arc+.21*woof
  face(k, t, blink, mouth, pant, flop, carry, eating, detail)
  k.at()
}


// Plush oval bed with a low step-in at the front, contrast welt and quilting.
function cushionRim() {
  const g = new T.TorusGeometry(.5, .083, 14, 64).rotateX(-pi/2)
  const p = g.getAttribute('position')
  for (let j=0; j<p.count; j++) {
    const x = p.getX(j), z = p.getZ(j)
    const full = 1-.66*Math.pow(Math.max(0, x / Math.hypot(x,z)), 6)
    p.setXYZ(j, x*.518, .048+.036*full+p.getY(j)*.662*full, z*.394)
  }
  g.computeVertexNormals()
  return custom(g)
}
const bolster = cushionRim()
export function petBed(k: Kit, x: number, y: number, z: number, a = 0) {
  k.at(x,y,z,a)
  k.add('disc', 0,.024,0,.585,.045,.446,darkSea)
  k.ball(0,.034,0,.564,.042,.421,0xf8d49b)
  k.add(bolster, 0,0,0, 1,1,1, sea)
  k.add(thread, 0,.041,0, .567,.431,.118, 0x64bcb1, 0, 0, -pi*.5)
  for (let j = 0; j < 56; j++) {
    const angle = TAU*j/56, u = cos(angle), v = sin(angle)
    const full = 1-.66*Math.pow(Math.max(0,u),6)
    const yaw = Math.atan2(.197*u, -.259*v)
    k.add(pom, .259*u, .048+.091*full, -.197*v, .015,.0033,.0037, cream, 0, yaw)
  }
  // Felt bone tucked into the back corner and a woven brand tab.
  for (const side of sides) {
    k.add(pom,-.142,.065,-.033*side,.049,.041,.038,cream)
    k.add(pom,-.114,.065,-.033*side,.049,.041,.038,cream)
  }
  k.add('round',-.128,.065,0,.038,.028,.069,cream)
  k.add('round', .036,.074,.228,.075,.037,.006,0xf4a85e)
  k.add(pom, .036,.071,.232,.022,.015,.004,cream)
  for (let j=-1;j<=1;j++) k.add(pom,.036+.01*j,.081-.004*j*j,.232,.007,.008,.004,cream)
  k.at()
}

const ceramic = custom(new T.LatheGeometry([
  [0,.006],[.061,.006],[.068,.007],[.071,.012],[.069,.028],[.066,.044],
  [.063,.048],[.058,.048],[.055,.046],[.053,.026],[.046,.017],[.032,.014],[0,.014],
].map(([r,h])=>new T.Vector2(r,h)), 38))

// Coordinates mark the food bowl. Its matching water dish is to local +Z.
export function petBowl(k: Kit, x: number, y: number, z: number, a = 0, food = 1) {
  const r = rand(17565)
  food = clamp(food)
  k.at(x,y,z,a)
  k.add('round', 0,.004,.0825,.197,.008,.362,0xddae75)
  k.add('round', 0,.008,.0825,.182,.004,.347,0xf4cc97)
  for (const d of [0,.165]) {
    k.add(ceramic,0,.004,d,1,1,1,d ? sea : 0xe77d55)
    k.add(thread,0,.05,d,.123,.123,.071,cream,0,0,pi*.5)
    k.cyl(0,.021,d,.092,.009,cream)
    for (const s of sides) {
      k.add(pom,.069*s,.024,d,.004,.013,.021,cream)
      for(let j=-1;j<=1;j++)k.add(pom,.068*s,.036-j*j*.003,d+.009*j,.005,.007,.007,cream)
    }
  }
  k.cyl(0,.033,.165,.106,.018,0x79bfcc)
  k.add(thread,.013,.042,.171,.038,.039,.017,0xb0ede4,0,0,pi*.5)
  k.add(pom,-.021,.042,.141,.03,.002,.009,0xe2fcf3,0,.61)
  if (food > 0) {
    const top = .025 + .024*food
    k.cyl(0,top-.004,0,.102,.008,0x995735)
    for (let j=0;j<36;j++) {
      const radius = .047*Math.sqrt(j/36), theta = j*2.4
      k.add(pom, radius*cos(theta),top+.011*food*(1-j/36)+r()*.003,radius*sin(theta),
        .018,.011,.015, [chestnut,0xb46f37,0xc88b4a,0x8f4826][j%4],0,theta,0,r()*.72)
    }
  }
  k.at()
}

// Two short yaps rendered offline into a mono source. A pitch sweep, breath,
// and two moving vocal resonances avoid the pure tone of a UI notification.
const voices = new WeakMap<BaseAudioContext, AudioBuffer>()
function barkBuffer(ctx: BaseAudioContext) {
  const sr = ctx.sampleRate, result = ctx.createBuffer(1, Math.ceil(barkDuration*sr), sr)
  const data = result.getChannelData(0), random = rand(731)
  let peak = .001
  for (const [start,duration,fundamental] of [[0,.206,435],[.277,.231,386]]) {
    let phase = 0, last = 0, rasp = 0
    for (let n=0; n<duration*sr; n++) {
      const t = n/sr, u = t/duration, gain = voice(u)
      const noise = 2*random()-1
      rasp += .23*(noise-rasp)
      const f = fundamental*(.75+.48*gain+.063*sin(201*t)+.06*rasp)
      phase += TAU*f/sr
      const pitch = phase+.19*sin(.51*phase)
      let v = 0
      for (let i=1;i<=9;i++) {
        const freq = f*i
        const vowel = .64*Math.exp(-(((freq-820-390*gain)/345)**2))
        const ring = .23*Math.exp(-(((freq-2330-290*gain)/460)**2))
        v += (.37/i+vowel+ring)*sin(i*pitch+.077*i*i)
      }
      const breath = (.225*(1-gain)+.077)*rasp + (.07*(1-u)**8)*noise
      last += .47*(Math.tanh(v*.85)+breath-last)
      const sample = gain*last
      data[Math.round(start*sr)+n] = sample
      peak = Math.max(peak,Math.abs(sample))
    }
  }
  for (let i=0;i<data.length;i++) data[i] /= peak
  voices.set(ctx,result)
  return result
}
export function bark(ctx: BaseAudioContext, output: AudioNode = ctx.destination, gain = .08) {
  if (ctx.state === 'closed' || gain <= 0) return
  const source = ctx.createBufferSource(), level = ctx.createGain()
  source.buffer = voices.get(ctx) ?? barkBuffer(ctx)
  level.gain.value = clamp(gain)
  source.connect(level).connect(output)
  source.onended = () => { source.disconnect(); level.disconnect() }
  source.start()
}
