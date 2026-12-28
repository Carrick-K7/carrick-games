import { boards } from './rug.ts'
import { cafeFinish } from './cafeSurface.ts'
import { Kit, cream, gold, ink, iron, labels, paper, sign } from './kit.ts'
import { finish } from './finishes.ts'
import { civicInside } from './civicInside.ts'
import { built, civic, type Lot, type Kind } from './city.ts'
import { unit, dwelling } from './units.ts'
import { room, roomFront } from './interiors.ts'
import { household } from './living.ts'
import { stair, stairBack } from './homeMotion.ts'
import { salesFloor } from './departmentStore.ts'
import { design, titleOf } from './designs.ts'
import { rand, pi, sin, cos } from './math.ts'
import type { Simulation } from './simulation.ts'

const jade = 0x276b68,
  oak = 0xc38352,
  wood = 0x855138,
  leaf = 0x488a5a,
  clay = 0xbf583b,
  oat = 0xffefcf
const stock: Partial<Record<Kind, string[]>> = {
  villa: ['起居层', '卧室与书房'],
  flats: ['起居层', '卧室与书房'],
  library: ['借阅大厅'],
  clinic: ['接诊室'],
  hospital: ['急诊接待厅'],
  fire: ['消防值班室'],
  police: ['警务接待厅'],
  school: ['社区教室'],
  shop: ['营业厅'],
  tower: ['接待大堂', '办公层', '会议室'],
  twin: ['花园大堂', '办公层', '空中会客厅'],
  spire: ['接待大堂', '办公层', '董事会议室'],
  hotel: ['酒店大堂', '海景客房'],
  mall: ['百货卖场', '休息区'],
  shell: ['艺术展厅'],
  needle: ['观景厅'],
  campus: ['阶梯教室', '研讨室'],
  market: ['沿街茶楼'],
  lab: ['研发室', '研讨室'],
  lake: ['湖畔客厅'],
  marina: ['帆船会所'],
  depot: ['分拣仓库', '调度室'],
}
export const roomsOf = (l: Lot) => (built(l) ? (stock[l.kind] ?? []) : [])
export const hasSection = (l: Lot) => roomsOf(l).length > 0
export type Layout = { width: number; depth: number; cx: number; cz: number; height: number }
export function layout(l: Lot, j: number): Layout {
  const u = unit(l, j)
  if (dwelling(l)) return { width: u.w, depth: u.depth, cx: u.x, cz: u.front - u.depth * 0.5, height: 1.84 }
  if (l.kind === 'library') return { width: 13.5, depth: 11.6, cx: 0, cz: 0, height: 3.05 }
  const r = rand(l.seed)
  r()
  r()
  r()
  if (civic(l.kind)) return { width: 7.8, depth: 4.36, cx: 0, cz: 0, height: 2.38 }
  if (room(l)) return { width: 6.23 + r() * 0.79, depth: 4.36, cx: 0, cz: 0, height: 2.52 }
  const [width, depth] =
    l.kind === 'hotel'
      ? [7.4, 6.6]
      : l.kind === 'market'
        ? [6.9, 5.4]
        : l.kind === 'lake'
          ? [6, 4.9]
          : l.kind === 'depot'
            ? [11.7, 8.8]
            : [9.4, 7.5]
  return { width, depth, cx: 0, cz: 0, height: 2.78 }
}
function plant(k: Kit, x: number, z: number, h = 1, y = 0.23) {
  k.cyl(x, y + 0.157 * h, z, 0.41 * h, 0.31 * h, clay)
  k.cyl(x, y + 0.297 * h, z, 0.455 * h, 0.077 * h, 0xfbcb94)
  k.cyl(x, y + 0.342 * h, z, 0.39 * h, 0.018 * h, wood)
  for (let j = 0; j < 10; j++) {
    const a = j * 2.4
    k.add(
      'orb',
      x + sin(a) * 0.133 * h,
      y + (0.485 + 0.033 * j) * h,
      z + cos(a) * 0.133 * h,
      0.165 * h,
      0.15 * h,
      (0.49 + j * 0.027) * h,
      [leaf, 0x97ba69, 0x397355][j % 3],
      0,
      a,
      -0.82,
    )
  }
}
function art(k: Kit, x: number, y: number, z: number, w: number, h: number, theme: number) {
  k.box(x, y, z, w, 0.01 + h, 0.067, wood, finish.rail)
  k.box(x, y, z + 0.039, w - 0.065, h - 0.065, 0.025, cream)
  k.box(x, y, z + 0.056, w * 0.835, h * 0.79, 0.023, [0xa1d6d1, 0xffc480, 0x83acba][theme % 3])
  k.ball(x - w * 0.166, y + h * 0.123, z + 0.078, h * 0.31, h * 0.31, 0.02, theme === 1 ? paper : 0xffd476)
  for (let i = 0; i < 4; i++) {
    k.ball(
      x + w * (i % 2 ? -0.14 : 0.145),
      y - h * (0.09 + i * 0.073),
      z + 0.086 + i * 0.008,
      w * 0.516,
      h * (0.383 - i * 0.059),
      0.024,
      [0x6b9997, 0x42928a, 0x2a6b74, 0x16455b][i],
    )
  }
}
function sofa(k: Kit, x: number, z: number, w: number, c = jade) {
  k.add('round', x, 0.417, z, w, 0.32, 0.927, wood)
  k.add('round', x, 0.775, z - 0.362, w, 0.756, 0.262, c)
  for (const i of [-1, 1]) {
    k.add('round', x + i * (w / 2 - 0.096), 0.645, z, 0.196, 0.454, 0.91, c)
    k.add('round', x + i * (w * 0.25 - 0.054), 0.588, z + 0.085, w * 0.49 - 0.2, 0.205, 0.75, c)
    k.add(
      'round',
      x + i * (w * 0.299),
      0.861,
      z - 0.129,
      0.46,
      0.42,
      0.154,
      i > 0 ? 0xffba58 : cream,
      0,
      0.086,
      0.183,
      -i * 0.163,
    )
  }
}
function desk(k: Kit, x: number, z: number, w: number, d: number, h: number) {
  for (const i of [-1, 1])
    for (const t of [-1, 1])
      k.cyl(x + i * (w * 0.5 - 0.093), 0.22 + h * 0.5, z + t * (d / 2 - 0.076), 0.051, h, ink)
  k.add('round', x, 0.22 + h, z, w, 0.082, d, oak, finish.top)
}
function chair(k: Kit, x: number, z: number, dir: number, c = jade) {
  k.add('round', x, 0.472, z, 0.482, 0.149, 0.446, c)
  k.add('round', x, 0.733, z + dir * 0.203, 0.49, 0.476, 0.078, c)
  for (let i of [-1, 1]) for (let j of [-1, 1]) k.cyl(x + i * 0.175, 0.341, z + j * 0.14, 0.041, 0.225, wood)
}
function taskChair(k: Kit, x: number, z: number, dir: number, c: number) {
  k.cyl(x, .361, z, .086, .214, ink)
  for (let a = 0; a < 2; a++) {
    k.box(x, .275, z, .506, .042, .059, ink, finish.enamel, a*pi/2)
    for (const s of [-1, 1]) k.cyl(x + s*a*.224, .241, z + s*(1-a)*.224, .068, .046, ink)
  }
  k.add('round', x, .491, z, .482, .108, .426, c)
  k.add('round', x, .778, z + dir*.192, .474, .093, .48, c, 0, 0, pi/2 + dir*.104)
  k.box(x, .679, z + dir*.238, .117, .392, .061, ink, finish.enamel)
  for (const s of [-1, 1]) {
    k.box(x + s*.241, .556, z, .04, .181, .055, ink, finish.enamel)
    k.add('round', x + s*.241, .652, z, .067, .033, .241, ink)
  }
}
function monitor(k: Kit, x: number, z: number, dir: number) {
  k.add('round', x, .815, z, .286, .03, .164, ink)
  k.box(x, .959, z, .081, .279, .053, iron, finish.enamel)
  k.box(x, 1.144, z, .679, .387, .067, ink, finish.enamel)
  k.box(x, 1.144, z + dir*.038, .623, .321, .013, dir > 0 ? 0x396c82 : jade, 3)
  for (let i = 0; i < 5; i++)
    k.box(x - .221 + i*.064, 1.05 + i*.019, z + dir*.045, .043, .066 + .039*i, .009, i < 4 ? cream : gold)
  for (let i = 0; i < 3; i++)
    k.box(x + .156, 1.233 - i*.046, z + dir*.045, .185 - i*.032, .017, .009, paper)
  k.add('round', x, .813, z + dir*.367, .425, .026, .148, ink)
  k.ball(x + .312*dir, .817, z + dir*.359, .087, .048, .124, iron)
}
function meeting(k: Kit) {
  desk(k, 0, 0, 4.8, 1.44, .58)
  k.add('round', 0, .849, 0, 4.44, .018, .26, wood, finish.top)
  for (const s of [-1, 1]) {
    k.cyl(s*.884, .897, 0, .247, .082, ink)
    k.cyl(s*.884, .94, 0, .145, .014, 0x65b3bc, 3)
    for (let i = -2; i <= 2; i++) {
      const x = i*.926, z = s*.434
      taskChair(k, x, s*1.079, s, jade)
      k.box(x, .851, z, .407, .021, .301, ink)
      if ((i + s) % 2 === 0) {
        k.add('b', x, 1.002, s*.278, .407, .307, .022, iron, 0, 0, -s*.16)
        k.add('b', x, 1.002, s*.296, .367, .268, .013, 0x366979, 3, 0, -s*.16)
      } else k.box(x, .867, z, .372, .012, .277, paper)
      k.cyl(x + .317, .918, z, .116, .155, cream)
      k.cyl(x + .317, .996, z, .092, .004, wood)
    }
  }
}
function briefing(k: Kit, z: number) {
  k.box(0, 1.796, z, 3.927, 1.963, .116, ink, finish.enamel)
  k.box(0, 1.796, z+.062, 3.773, 1.811, .016, 0x245462, 3)
  for (let i = 0; i < 8; i++) {
    const h = .271 + .117*i + .17*sin(2*i)
    k.box(-1.464+i*.271, 1.209+h/2, z+.081, .192, h, .026, i < 7 ? 0x83cabc : gold)
  }
  for (let i = 0; i < 5; i++)
    k.box(1.135, 2.27-i*.212, z+.081, 1.051-i*.108, i === 0 ? .132 : .054, .026, i === 0 ? gold : paper)
}
function office(k: Kit, research: boolean) {
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      const x = i * 1.986,
        z = j * 1.47
      desk(k, x, z, 2.67, 0.872, 0.539)
      k.add('round', x, .963, z - j*.383, 2.597, .347, .071, research ? iron : 0x529791)
      for (const a of [-1, 1]) {
        k.add('round', x + a*.914, .639, z, .478, .232, .666, wood)
        k.box(x + a*.914, .639, z + j*.331, .421, .192, .046, oak, finish.rail)
        k.box(x + a*.914, .651, z + j*.363, .161, .027, .032, ink, finish.enamel)
        monitor(k, x + a * 0.658, z - j * 0.177, j)
        taskChair(k, x + a * 0.658, z + j * 0.672, j, research ? 0x397587 : jade)
      }
      plant(k, x, z, 0.47, 0.806)
      k.box(x + 1.165, 0.838, z, 0.176, 0.07, 0.221, clay)
    }
  if (research) {
    for (let i = -1; i <= 1; i++) {
      k.add('round', i * 1.19, 0.731, -3.144, 1.097, 0.988, 0.63, 0x35576b)
      for (let j = 0; j < 4; j++) k.box(i * 1.19, 0.469 + j * 0.2, -2.821, 0.917, 0.065, 0.036, 0x74eedc, 3)
    }
  } else sofa(k, 0, -3, 2.33, 0xd2815b)
}
function lounge(k: Kit, f: number) {
  k.add('round', 0, 0.24, 0.24, 4.59, 0.028, 3.27, 0xd69d71)
  k.add('round', 0, 0.257, 0.24, 4.37, 0.019, 3.033, 0xf3dbb4)
  sofa(k, 0, -0.76, 3.57, f % 2 ? clay : jade)
  for (const i of [-1, 1]) {
    chair(k, i * 1.22, 1.25, 1, clay)
    plant(k, i * 1.88, -1.28, 0.88)
  }
  desk(k, 0, 0.379, 1.8, 0.821, 0.343)
  plant(k, 0.522, 0.379, 0.518, 0.616)
  k.box(-0.444, 0.634, 0.375, 0.486, 0.043, 0.322, jade, 0, 0.2)
}
function example(k: Kit, l: Lot, f: number, m: Layout, back: boolean) {
  const t = l.kind
  if (t === 'depot' && f === 0) {
    for (const s of [-1, 1])
      for (let i = -1; i <= 1; i++) {
        const x = s * 3.64,
          z = i * 2.49
        for (let j = 0; j <= 2; j++) {
          k.box(x, 0.28 + j * 0.81, z, 2.64, 0.107, 1.78, 0x395768, finish.enamel)
          for (let h = -1; h <= 1; h++) {
            k.box(x + h * 0.82, 0.66 + j * 0.81, z, 0.78, 0.639, 1.43, (h + i + j) % 3 ? 0xe0a766 : 0x67a197)
            k.box(x + h * 0.82, 0.656 + j * 0.81, z + 0.723, 0.39, 0.163, 0.029, cream)
            k.box(x + h * 0.82, 0.99 + j * 0.81, z, 0.108, 0.016, 1.43, wood)
          }
        }
        for (const u of [-1, 1])
          for (const v of [-1, 1]) k.box(x + u * 1.3, 1.418, z + v * 0.859, 0.08, 2.4, 0.08, gold, finish.enamel)
      }
    for (let i = -4; i < 5; i++) k.box(0, 0.23, i * 0.91, 0.098, 0.011, 0.514, gold)
  } else if (t === 'mall' && f === 0) {
    salesFloor(k)
  } else if (t === 'campus' && f === 0) {
    for (let i = -1; i <= 1; i++)
      for (let s of [-1, 1]) {
        const z = 1.108 + i * 1.46,
          x = s * 1.981
        desk(k, x, z, 3.11, 0.671, 0.541)
        for (let j = -1; j <= 1; j++) {
          chair(k, x + j * 0.924, z + 0.579, 1)
          k.box(x + j * 0.924, 0.815, z, 0.416, 0.028, 0.319, oat, 0, j * 0.19)
        }
      }
    desk(k, -1.65, -2.175, 2.41, 0.741, 0.62)
    if (back) {
      k.box(0, 1.725, -3.631, 6.437, 1.46, 0.116, wood, finish.rail)
      k.box(0, 1.725, -3.561, 6.26, 1.28, 0.065, jade)
      for (let j = 0; j < 6; j++)
        k.box(-1.445, 2.21 - j * 0.17, -3.519, 1.936 + (j % 3) * 0.41, 0.028, 0.009, cream)
      k.add('ring', 1.42, 1.73, -3.504, 1.65, 0.861, 1, cream)
    }
  } else if (t === 'hotel' && f === 1) {
    for (let i of [-1, 1]) {
      let x = 1.379 * i
      k.add('round', x, 0.46, -1.438, 2.078, 0.53, 2.94, wood)
      k.add('round', x, 0.759, -1.385, 2.036, 0.398, 2.901, paper)
      k.add('round', x, 0.941, -0.862, 2.089, 0.163, 1.882, 0x659390)
      k.add('round', x, 1.024, -0.335, 2.098, 0.047, 0.322, oat)
      for (let j of [-1, 1]) k.add('round', x + j * 0.49, 1.02, -2.31, 0.848, 0.248, 0.546, cream)
    }
    desk(k, 0, -2.55, 0.604, 0.651, 0.494)
    k.cyl(0, 1.01, -2.55, 0.37, 0.42, gold, 10)
    sofa(k, -1.342, 1.37, 2.12)
    desk(k, 1.47, 2.23, 2.073, 0.8, 0.53)
    chair(k, 1.203, 1.592, -1)
  } else if (t === 'shell') {
    if (back) for (let j = -1; j <= 1; j++) art(k, j * 2.71, 1.738, -3.596, 2.061, 1.389, j + 1)
    for (let j = -1; j <= 1; j++) {
      k.box(j * 2.458, 0.607, 0.141, 0.954, 0.76, 0.944, cream)
      k.add('ring', j * 2.458, 1.639, 0.141, 1.24, 1.423, 6.78, gold, 0, j * 0.51)
      k.ball(j * 2.458, 1.307, 0.141, 0.51, 0.51, 0.51, [jade, clay, iron][j + 1])
    }
  } else if (t === 'market') {
    for (const s of [-1, 1])
      for (let j of [-1, 1]) {
        const x = 1.692 * s,
          z = j * 1.029
        k.cyl(x, 0.483, z, 0.144, 0.56, wood)
        k.cyl(x, 0.781, z, 1.18, 0.088, oak)
        for (const a of [-1, 1]) {
          chair(k, x + a * 0.837, z, 1, clay)
          k.cyl(x + a * 0.32, 0.911, z, 0.15, 0.17, cream)
        }
        k.ball(x, 0.966, z, 0.323, 0.32, 0.32, jade)
      }
  } else if (t === 'lab' || t === 'depot' || (f === 1 && ['tower', 'twin', 'spire'].includes(t))) {
    if (f === 1 && t === 'lab') meeting(k)
    else office(k, t === 'lab')
  } else if ((f === 2 && t !== 'twin') || t === 'campus') meeting(k)
  else {
    lounge(k, f + l.id)
    if (['spire', 'tower', 'twin', 'hotel'].includes(t) && !f) {
      k.add('round', 0, 0.671, -2.706, 4.93, 0.871, 0.821, wood)
      k.add('round', 0, 1.126, -2.706, 5.09, 0.091, 0.951, cream)
      for (let i = -15; i <= 15; i++) k.box(i * 0.152, 0.701, -2.287, 0.071, 0.73, 0.055, oak, finish.stile)
      plant(k, -1.79, -2.668, 0.677, 1.18)
      k.box(1.22, 1.245, -2.706, .093, .155, .071, iron, finish.enamel)
      k.box(1.22, 1.452, -2.706, .658, .357, .091, ink, finish.enamel)
      k.box(1.22, 1.452, -2.755, .588, .289, .011, jade, 3)
      k.cyl(-.711, 1.197, -2.584, .227, .053, ink)
      k.ball(-.711, 1.222, -2.584, .196, .181, .196, gold)
      k.cyl(-.711, 1.322, -2.584, .065, .031, wood)
      k.add('round', .192, 1.194, -2.56, .574, .046, .365, jade)
      k.box(.192, 1.222, -2.56, .518, .014, .33, paper)
    }
    if (t === 'marina' || t === 'needle')
      for (let s of [-1, 1]) {
        k.cyl(s * 3.04, 0.912, -0.912, 0.078, 1.367, iron)
        k.add('c', s * 3.04, 1.6, -0.898, 0.284, 0.776, 0.284, ink, 0, 0.62, 1.387)
      }
  }
  if (back && t === 'tower' && f === 0) {
    k.box(0, 2.071, -m.depth/2 + .161, 3.793, .72, .166, jade)
    sign(k, 0, 2.071, -m.depth/2 + .252, 3.487, .612, jade, labels.indexOf(titleOf(l)))
  } else if (back && (t === 'tower' || t === 'spire') && f === 2) briefing(k, -m.depth/2 + .159)
  else if (!['campus', 'shell'].includes(t) && back) art(k, 0, 1.93, -m.depth / 2 + 0.159, 2.032, 1.153, l.id % 3)
  for (const s of [-1, 1]) plant(k, s * (m.width / 2 - 0.569), m.depth / 2 - 0.623, 1.231)
}

// Coordinates are local to the selected dwelling or room. Rotate each wall
// inward so the same joinery can be used on any of the four edges.
export function furnish(
  k: Kit,
  w: Simulation,
  l: Lot,
  j: number,
  floor: number,
  quarter: number,
  low: boolean,
) {
  const m = layout(l, j),
    W = m.width,
    D = m.depth,
    H = m.height,
    u = unit(l, j),
    home = dwelling(l),
    lib = l.kind === 'library'
  const angle = (pi / 2) * quarter + 0.647,
    face = (i: number) => !low && cos(angle - (i * pi) / 2) < 0
  k.reset()
  k.at()
  k.add('round', 0, -0.203, 0, W + 0.369, 0.18, D + 0.369, 0x245657)
  k.add('round', 0, -0.062, 0, W + 0.404, 0.122, D + 0.404, oak)
  k.add('round', 0, 0.108, 0, W + 0.376, 0.218, D + 0.376, cream)
  const cafe = l.kind === 'shop' && !design(l)
  k.box(0, home ? (boards + .206) / 2 : 0.212, 0, W, home ? boards - .206 : 0.012, D, home ? 0xe4b483 : lib ? 0xd29963 : cafe ? 0xdcaa6d : 0xe5bc91,
    cafe ? [50, cafeFinish.floor, W, D] : home ? [50,97] : 50)
  for (let i = 0; i < 4; i++) {
    const full = face(i),
      h = full ? H : 0.185,
      span = i % 2 ? D : W,
      d = (i % 2 ? W : D) / 2
    const a = ((i - 2) * pi) / 2
    k.at(-sin(a) * d, 0, -cos(a) * d, a)
    const tone = i === 2 && (l.kind === 'shop' || l.kind === 'campus') ? jade : i % 2 ? 0xf8eddc : 0xf4ddba
    k.box(0, 0.21 + h / 2, 0, span + 0.143, h, 0.161, tone, full ? finish.plaster : 0)
    k.box(0, 0.21 + h, 0.001, span + 0.178, 0.063, 0.188, full ? wood : oak, finish.rail)
    k.box(0, 0.274, 0.091, span, 0.113, 0.044, wood, finish.rail)
    if (!full) continue
    const opaque = i === 2 || (i === 0 && home && !floor)
    if (!opaque && (!lib || i === 0)) {
      const n = Math.max(1, Math.floor(span / 2.12)),
        step = (span - 0.45) / n
      const wh = h * 0.62
      for (let a = 0; a < n; a++) {
        const x = step * (a - (n - 1) * 0.5),
          y = 0.25 + h * 0.54
        k.box(x, y, 0.098, step - 0.13, wh, 0.082, wood, finish.rail)
        k.box(x, y, 0.145, step - 0.226, wh - 0.096, 0.036, 0xd8efee, [51, (l.seed % 181) + a, i])
        k.box(x, y, 0.18, 0.046, wh, 0.052, cream, finish.stile)
        k.box(x, y + wh * 0.19, 0.181, step - 0.16, 0.043, 0.047, cream, finish.rail)
        k.box(x, y - wh * 0.499, 0.174, step - 0.041, 0.081, 0.272, oak, finish.rail)
      }
    } else if (i === 0 && home) {
      const x = -(u.entry - u.x)
      k.box(x, 1.025, 0.101, 0.843, 1.64, 0.077, wood, finish.stile)
      k.box(x, 1.025, 0.149, 0.701, 1.497, 0.046, oak, finish.stile)
      k.box(x, 1.311, 0.19, 0.521, 0.454, 0.045, 0xbdede5)
      k.ball(x + 0.27, 0.964, 0.213, 0.083, 0.078, 0.109, gold)
    }
    if (i === 2 && home && !floor && W > 4) art(k, 0, 1.417, 0.1, 1.563, 0.837, 1)
  }
  k.at()
  if (home) {
    household(k, w, l, j, { floor, right: face(u.mirror > 0 ? 1 : 3), rear: face(2) })
    k.at()
    if (!floor && W > 4) plant(k, -u.mirror * (W / 2 - 0.849), -D / 2 + 0.672, 1.1)
    if (floor) {
      // Guard around the stairwell and the descending tread visible from the landing.
      const x = -u.mirror * (W / 2 - stair.x),
        z = D / 2 - stairBack(stair.end / 2)
      k.box(x, 0.236, z, 0.617, 0.03, 1.852, wood)
      for (let b = 1; b < stair.end; b++)
        k.box(x, 0.257, D / 2 - stairBack(b), 0.559, 0.021, stair.depth - 0.012, 0x8d5b35 + b * 0x060503)
      for (let i = -2; i <= 2; i++) k.cyl(x + u.mirror * 0.316, 0.493, z + i * 0.443, 0.043, 0.509, iron)
      k.box(x + u.mirror * 0.316, 0.76, z, 0.078, 0.062, 1.886, wood)
    }
  } else if (civic(l.kind)) {
    civicInside(k, l.kind, !face(2))
  } else if (room(l)) {
    roomFront(k, l, W, H, jade, { rear: face(2), left: face(3), right: face(1) })
    if (l.kind === 'shop' && design(l) === 0) {
      for (const i of [-1, 1]) plant(k, i * (W / 2 - 0.371), 0.454, 0.832)
    }
  } else example(k, l, floor, m, face(2))
  k.at()
  k.flush()
  return m
}
