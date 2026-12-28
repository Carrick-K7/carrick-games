import { lens } from './gardenCraft.ts'
import { cafeFinish as glaze } from './cafeSurface.ts'
import { zinc } from './porchSurface.ts'
import { balcony } from './balcony.ts'
import { built, type Lot } from './city.ts'
import { lotAngle } from './curves.ts'
import { cycle, patio, planter, rack, tools } from './gardenProps.ts'
import { cream, ink, type Kit } from './kit.ts'
import type { Person, Simulation } from './simulation.ts'
import { dwelling, unit, unitCount } from './units.ts'

// A ride-on toy with a steering wheel, short wheelbase and a low seat.
function toy(k: Kit, x: number, y: number, z: number, tone: number) {
  for (const a of [-1, 1]) for (const s of [-1, 1]) {
    k.add('pole', x + a * .127, y + .057, z + s * .093, .114, .038, .114, ink, 0, 0, Math.PI / 2)
    k.add('disc',x+a*.127,y+.057,z+s*.114,.067,.009,.067,cream,glaze.paint,0,Math.PI/2)
    k.add('disc',x+a*.127,y+.057,z+s*.119,.031,.007,.031,tone,glaze.paint,0,Math.PI/2)
    k.add('lowring',x+a*.127,y+.057,z+s*.112,.091,.091,.237,0x6d7f86,zinc)
  }
  k.add('round',x,y+.107,z,.369,.102,.152,tone,glaze.paint)
  k.add('round',x+.184,y+.091,z,.038,.033,.145,cream,glaze.paint)
  k.add('round',x+.177,y+.139,z,.038,.051,.068,ink,zinc)
  for (const s of [-1,1]) {
    k.add('orb',x+.185,y+.171,z+s*.045,.029,.037,.037,cream,glaze.porcelain)
    k.add('orb',x-.182,y+.113,z+s*.051,.021,.027,.026,0xd94929,glaze.paint)
    k.add('disc',x,y+.109,z+s*.078,.063,.003,.063,cream,glaze.paint,0,Math.PI/2)
  }
  k.add('round', x - .067, y + .158, z, .113, .042, .134, 0xeab264)
  k.box(x - .147, y + .189, z, .033, .115, .125, cream)
  k.add('round', x + .114, y + .162, z, .146, .089, .141, tone)
  k.rod(x + .084, y + .2, z, x + .049, y + .264, z, .021, ink)
  k.add('pole', x + .049, y + .264, z, .108, .017, .108, 0xffcf63, 0, 0, 0, .48)
}

function scope(k: Kit, x: number, y: number, z: number, tone: number) {
  for (const [a, b] of [[-.19, .115], [.19, .115], [0, -.144]]) {
    k.rod(x + a, y + .009, z + b, x, y + .62, z, .027, 0x965936, 0, 'b')
    k.box(x + a, y + .014, z + b, .032, .028, .032, ink)
  }
  k.cyl(x, y + .627, z, .085, .136, ink,zinc)
  k.cyl(x,y+.579,z,.096,.019,0xe9a74b,glaze.brass)
  k.cyl(x,y+.647,z,.093,.028,0x66808a,zinc)
  k.rod(x,y+.614,z,x+.13,y+.528,z-.061,.016,ink,zinc)
  k.add('orb',x+.132,y+.527,z-.061,.039,.034,.034,ink,glaze.paint)
  for (const [a,b] of [[-.19,.115],[.19,.115],[0,-.144]]) {
    k.rod(x+a*.561,y+.274,z+b*.561,x,y+.223,z,.012,ink,zinc)
    k.rod(x+a*.52,y+.282,z+b*.52,x+a*.58,y+.242,z+b*.58,.042,ink,zinc)
  }
  // Aim slightly upwards, diagonally out over the railing.
  const tube = (a: number, b: number, d: number, color: number) =>
    k.rod(x - a, y + .731 + a * .28, z + a * .56, x - b, y + .731 + b * .28, z + b * .56,
      d, color, color===0xe4ad58?glaze.brass:glaze.paint, 'disc')
  tube(-.232, -.085, .063, ink)
  tube(-.158, .138, .116, tone)
  tube(-.112, -.087, .12, cream)
  tube(.101, .2, .139, ink)
  tube(.169, .193, .144, 0xe4ad58)
  tube(-.23,-.208,.07,ink)
  tube(-.218,-.211,.073,0xe4ad58)
  tube(-.148,-.139,.123,0xe4ad58)
  tube(-.031,-.014,.121,ink)
  tube(.016,.033,.121,ink)
  tube(.194,.203,.136,ink)
  const u=.201
  k.rod(x-u,y+.731+u*.28,z+u*.56,x-.215,y+.731+.215*.28,z+.215*.56,.119,0x297088,[96,4],lens)
  k.rod(x+.232,y+.666,z-.13,x+.239,y+.664,z-.134,.052,0x26566a,[96,4],lens)
}

const models = { cycle, patio, planter, rack, tools, toy, scope }
type Kind = keyof typeof models
type Item = { kind: Kind; x: number; y: number; z: number; tone: number }
const paint = [0xe0674a, 0x238880, 0x456689, 0xe7a039, 0x669243]
const petals = [0xff7457, 0xffc43d, 0xff978d, 0xe14a55, 0xcc92e4]

export function gardenPlan(l: Lot, j: number, family: Person[]): Item[] {
  if (!family.length || !dwelling(l) || !built(l)) return []
  const u = unit(l, j), deck = balcony(l, j)
  const young = family.some(p => p.age < 18)
  const flowers = family.some(p => /园艺|花艺|园丁/.test(p.job))
  const enjoys = (pattern: RegExp) => family.some(p => pattern.test(p.hobby))
  const seed = (l.seed + family.reduce((n, p) => n + p.id, 0)) >>> 0
  const tone = paint[seed % paint.length], bloom = petals[(seed >>> 3) % petals.length]
  const items: Item[] = []
  const put = (kind: Kind, x: number, y: number, z: number, color = tone) =>
    items.push({ kind, x, y, z, tone: color })
  const play = family.some(p => p.age < 5) ? 'toy' : 'cycle'
  const birds = enjoys(/观鸟/)
  const wash = enjoys(/游泳|冲浪|跑步/) || (!enjoys(/观鸟|读小说|看海|画画/) && seed % 3 === 0)

  if (deck) {
    const { x, y, z, w, kind } = deck, side = seed % 2 ? 1 : -1
    // Leave the narrow end bays clear of the projecting tree and party wall.
    const main = young ? play : birds && kind === 'row' ? 'scope' : flowers && kind === 'row' ? 'tools' : wash ? 'rack' :
      kind !== 'row' ? 'patio' : enjoys(/骑行/) ? 'cycle' : 'planter'
    put(main, x + side * (w / 2 - .55), y, z, main === 'planter' ? bloom : tone)
    if (w > 1.92 || main === 'tools')
      put(main === 'planter' ? 'tools' : 'planter', x - side * (w / 2 - .413), y, z, main === 'planter' ? tone : bloom)
    if (birds && kind !== 'row') put('scope', x, y, z + .117, 0x368d84)
    else if (flowers && w > 3 && main !== 'tools') put('tools', x, y, z + .117, 0x368d84)
  }
  if (!u.row && !u.pool) {
    const z = (u.front + 3.52) / 2 + .051
    if (!deck) {
      const main = young ? play : enjoys(/骑行/) ? 'cycle' : flowers ? 'tools' : birds ? 'scope' : wash ? 'rack' : 'patio'
      put(main, -1.79, .189, z, young ? 0xe64536 : tone)
      put('planter', -2.78, .189, z, bloom)
    } else if (flowers) put('planter', -2.19, .189, z, petals[seed % petals.length])
  } else if (!deck && u.row) {
    const x = u.x + u.mirror * u.w * .277
    const kind = young ? play : 'planter'
    put(kind, x, .17, u.front + .34, young ? 0xe64536 : bloom)
  }
  return items
}

const footprint: Record<Kind, [number, number]> = {
  toy: [.42, .248], cycle: [.704, .18], scope: [.442, .317], planter: [.66, .254],
  patio: [1.002, .436], rack: [.935, .26], tools: [.362, .203],
}

export function drawGarden(k: Kit, items: Item[]) {
  for (const { kind, x, y, z, tone } of items) {
    // The sun map omits the actor batch. A small contact patch anchors
    // moving household items on grass or painted balcony boards.
    const [width, depth] = footprint[kind], lawn = y < 1
    const grass=y<.18
    k.add('disc',x,y+.0015,z,width,.003,depth,lawn?(grass?0x9cb96c:0xa4c778):cream,
      [96,5,grass?1:0])
    if (kind === 'planter') {
      // A timber plant stand lifts the flowers above the top rail.
      for (const s of [-1, 1]) k.box(x + .224 * s, y + .117, z, .035, .234, .186, 0x925939)
      k.box(x, y + .247, z, .637, .026, .214, 0xad7044)
      planter(k, x, y + .26, z, tone)
    } else models[kind](k, x, y, z, tone)
  }
}

// Build just the visible households in the actor batch. Vacancies, moves and
// children growing up follow the live residents without a second save record.
export function gardens(k: Kit, w: Simulation, eye: {x: number; y: number; z: number},
  visible: (p: {x: number; y: number; z: number}, radius: number) => boolean, moving?: Lot | null) {
  if (eye.y > 32) return
  const nearby = new Map<Lot, Person[][]>()
  for (const l of w.lots) {
    if (!dwelling(l) || l.id === moving?.id || !built(l) ||
      (eye.x - l.x) ** 2 + (eye.z - l.z) ** 2 + (eye.y - 2) ** 2 > 30 ** 2 ||
      !visible({ x: l.x, y: 1.3, z: l.z }, 6.2)) continue
    nearby.set(l, Array.from({ length: unitCount(l) }, () => []))
  }
  if (!nearby.size) return
  for (const p of w.people) {
    const homes = p.home && nearby.get(p.home)
    if (homes) homes[p.id % homes.length].push(p)
  }
  for (const [l, homes] of nearby) {
    k.at(l.x, 0, l.z, lotAngle(l))
    homes.forEach((family, j) => drawGarden(k, gardenPlan(l, j, family)))
  }
  k.at()
}
