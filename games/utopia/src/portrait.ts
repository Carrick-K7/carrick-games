import * as T from 'three'
import { asleep } from './childhood.ts'
import { type Kit, cream, custom } from './kit.ts'
import { cos, pi, sin, smooth } from './math.ts'
import type { Person } from './simulation.ts'

type Look = { skin: number; hair: number; accent: number; style: number; glasses: boolean; senior: boolean; bag?: number }
const face = custom(new T.SphereGeometry(.5, 22, 15))
const rims = custom(new T.TorusGeometry(.5, .038, 5, 22))
const dot = custom(new T.SphereGeometry(.5, 10, 7))
const crown = custom(new T.SphereGeometry(.5, 16, 7, 0, pi * 2, 0, pi * .58))
const coffee = 0x493c38, pupil = 0x292438

// Sweep from the crown to the hairline. The front edge clears the eyebrows,
// the temples reach the ears and the rear curves down to the nape.
function hairline() {
  const g = new T.SphereGeometry(.5, 24, 10, 0, 2 * pi, 0, 2.7)
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const a = 2 * pi * g.attributes.uv.getX(i), u = -cos(a)
    const end = 1.77 - .65 * u + .25 * (1 - smooth((u + .8) / .6))
    const b = end * (1 - g.attributes.uv.getY(i))
    pos.setXYZ(i, u * sin(b) / 2, cos(b) / 2, sin(a) * sin(b) / 2)
  }
  g.computeVertexNormals()
  return custom(g)
}
const scalp = hairline()

function haircut(k: Kit, y: number, style: number, look: Look, accent: number, inBed: boolean, tied: boolean) {
  const c = look.hair
  const shine = c + 0x190f09
  k.add(scalp, -.007, y + .015, 0, .391, .409, .412, c)
  if (style === 1 || style === 4 || style === 6) {
    // A high bun, a soft ponytail or two short loops. Let the hair down
    // against the pillow instead of resting on the hair clasp.
    if (style === 4 && !inBed) {
      k.add('orb', -.142, y + .171, 0, .17, .183, .177, c)
      k.add('orb', -.123, y + .132, 0, .186, .044, .181, accent, 0, 0, 0, .53)
      k.add(dot, -.176, y + .208, .044, .078, .081, .064, shine)
    } else if (style === 6 && !inBed) {
      for (const s of [-1, 1]) {
        k.add('orb', -.157, y + .027, s * .121, .14, .151, .125, c)
        k.add(dot, -.137, y + .04, s * .136, .103, .042, .112, accent, 0, 0, 0, .55)
      }
    } else {
      k.add('orb', -.163, y + .024, 0, .14, .145, .169, c)
      if (!inBed) {
        // Turn the ends under to clear a rucksack when walking.
        const drop = tied ? .047 : .087
        k.add('orb', -.191, y - drop, 0, .121, tied ? .181 : .27, .148, c, 0, 0, 0, -.21)
        k.add(dot, -.225, y - drop, .047, .051, tied ? .118 : .183, .038, shine, 0, 0, 0, -.23)
        k.add('orb', -.191, y - .009, 0, .142, .038, .157, accent)
        k.add(dot, -.194, y - .007, .077, .026, .026, .019, cream)
      }
    }
  }
  if (style === 3 && !inBed) {
    k.add(crown, -.008, y + .102, 0, .409, .281, .441, accent)
    k.add('orb', .145, y + .094, 0, .289, .036, .361, accent)
    k.add(dot, -.008, y + .241, 0, .046, .032, .046, accent)
    k.add(dot, .181, y + .152, 0, .012, .051, .06, cream, 0, 0, 0, .45)
    k.add(dot, .188, y + .154, 0, .009, .024, .032, accent, 0, 0, 0, .45)
    for (const s of [-1, 1]) k.add(dot, .015, y + .165, s * .195, .023, .023, .013, coffee)
  } else if (style === 2 || style === 6) {
    for (let i = -2; i <= 2; i++) {
      const h = y + .127 + .01 * sin(2 * i)
      k.add('orb', .129 - .012 * i * i, h, i * .062, .116, .113, .106, c)
      if (i % 2 === 0) k.add(dot, .166 - .013 * i * i, h + .026, i * .072, .031, .038, .045, shine)
    }
  } else {
    const sweep = style === 5 || style === 0 ? -1 : 1
    k.add('orb', .12, y + .132, -.045 * sweep, .129, .109, .249, c, 0, .29 * sweep, .23)
    k.add('orb', .118, y + .121, .099 * sweep, .129, .093, .145, c, 0, -.46 * sweep, -.28)
    k.add(dot, .168, y + .143, -.043 * sweep, .036, .028, .152, shine, 0, .26 * sweep, .23)
    if (style === 5 && !inBed) {
      for (const h of [.062, .082]) k.add(dot, .104, y + h, .159, .064, .013, .016, accent, 0, .63, -.23)
    }
  }
}

export function head(k: Kit, p: Person, look: Look, y: number, time: number, night = asleep(p.visit)) {
  const { skin, hair, senior } = look
  const infant = p.age < 6, school = !infant && p.age < 12 && !p.visit
  // Field workers tuck up their hair under the wide straw hat.
  const field = p.age >= 18 && p.farm !== undefined && !p.visit
  const style = school ? 3 : infant ? 2 : field && look.style === 3 ? 0 : field && look.style === 4 ? 1 : look.style
  const resting = asleep(p.visit) && (p.visit?.motion?.lie ?? 1) > .8
  const glasses = !infant && look.glasses && !night
  k.add(face, .024, y, 0, .338, .362, .37, skin, 12)
  const tied = !p.visit && (p.age < 18 || look.bag === 0 || look.bag === 1)
  haircut(k, y, style, look, school ? 0xffcd4d : look.accent, night, tied)

  // Tiny shifts of gaze follow the activity. The blink closes over the eye
  // highlight and holds shut while asleep, independent of the clock speed.
  const phase = (time + p.id * .421) % (3.4 + (p.id % 6) * .34)
  const open = resting ? 0 : smooth((Math.abs(phase - .094) - .03) / .064)
  const reading = /阅读|读绘本|写作业|读书/.test(p.action)
  const waiting = /等候过街|候车|等待车辆/.test(p.action)
  const happy = /小聚|茶聚|演奏|野餐|用餐|故事|布偶/.test(p.action)
  const gaze = (waiting ? .009 : .003) * sin(1.87 * time + p.id)
  const smile = resting || reading ? 0 : (happy ? 1 : .5) * (.7 + .3 * cos(2.1 * time + p.id))
  const brow = (waiting ? .006 : 0) + .003 * smile
  for (const s of [-1, 1]) {
    const z = .069 * s
    k.add(dot, .012, y - .023, s * .181, .061, .077, .048, skin, 12)
    k.add(dot, .022, y - .022, s * .198, .03, .043, .014, 0xd5846a, 12)
    k.add('orb', .051, y + .056, s * .171, .119, style === 5 ? .216 : .125, .059, hair, 0, 0, 0, -.19)
    if (style === 5)
      k.add('orb', -.073, y - .05, s * .146, .213, .241, .112, hair, 0, 0, .067 * s)
    if (senior)
      k.add(dot, .073, y + .037, s * .184, .042, .08, .025, 0xc2b4a2, 0, 0, 0, .33)

    const h = y - .008 - (reading ? .006 : 0)
    const height = (infant ? .055 : senior ? .039 : .047) - smile * .005
    const x = .179 - gaze * s * .34
    if (open > .07) {
      k.add('orb', x, h, z + gaze, .022, open * height, infant ? .034 : .03, pupil, 0, -.33 * s)
      if (open > .48)
        k.add(dot, x + .01, h + .009 * open, z + gaze - .004, .008, .012 * open, .01, cream, 11)
    } else {
      for (const a of [-1, 1])
        k.rod(.181, h - .004, z, .18 - s * a * .006, h, z + a * .017, .006, pupil, 0, 'pole')
    }
    k.add(dot, glasses ? .169 : .176, y + (glasses ? .055 : .034) + brow, z, .012, senior ? .012 : .009, .045, hair, 0, -.4 * s, -.14 * s)
    k.add(dot, .156, y - .044, .101 * s, .012, infant ? .026 : .019, .042, 0xe68774, 12, -.59 * s)
    if (glasses) {
      k.add(rims, .197, y - .008, z, .111, .104, .108, coffee, 0, pi / 2)
      k.rod(.197, y - .007, s * .123, .021, y - .002, s * .19, .009, coffee, 0, 'pole')
      k.add(dot, .197, y - .007, s * .123, .013, .013, .013, 0xc89964)
    }
    k.rod(.182, y - .066, 0, .182, y - .063 + smile * .009, (.017 + smile * .009) * s, .007, 0x913e3c, 0, 'pole')
  }
  if (glasses) k.rod(.197, y - .007, -.017, .197, y - .007, .017, .009, coffee, 0, 'pole')
  k.add(dot, .191, y - .037, 0, .021, .026, .027, skin, 12)
}
