import { sin, cos, type Point } from './math.ts'
// The two banks of the North River. Logical addresses are stable, even
// where the centres of streets bend around woods and follow the shore.
export const northZ = (z: number) => -240 + (z + 240) * 0.9057
export const banks = [
  [
    [-344, -351],
    [-339, -448],
    [-355, -508],
    [-349, -566],
    [-328, -608],
    [-282, -625],
    [-201, -633],
    [-164, -617],
    [-111, -625],
    [-38, -620],
    [21, -638],
    [49, -594],
    [39, -538],
    [56, -480],
    [49, -435],
    [34, -393],
    [49, -325],
    [37, -280],
    [4, -248],
    [-54, -239],
    [-99, -244],
    [-139, -232],
    [-171, -249],
    [-211, -263],
    [-272, -248],
    [-314, -268],
  ],
  [
    [81, -255],
    [80, -319],
    [64, -392],
    [77, -440],
    [89, -492],
    [71, -546],
    [78, -610],
    [123, -629],
    [177, -610],
    [230, -629],
    [276, -612],
    [306, -573],
    [317, -520],
    [301, -461],
    [322, -396],
    [312, -356],
    [327, -307],
    [302, -266],
    [245, -245],
    [217, -260],
    [183, -253],
    [127, -238],
  ],
].map((poly) => poly.map(([x, z]) => [x, northZ(z)]))
export const valleyName = (p: Point) =>
  p.x < -200
    ? '杉谷西麓'
    : p.x < 61
      ? p.z < -458
        ? '枫林台地'
        : '晴川里'
      : p.z < -448
        ? '白石溪'
        : '风铃海岸'
export const inValley = (p: Point) => p.z < -224
const xs = [-330, -270, -210, -150, -90, -30, 20, 99, 159, 219, 279]
const zs = [-275, -330, -380, -430, -484, -536, -586]
const grid = [
  '.##########',
  '###########',
  '##.###.##.#',
  '###########',
  '####.######',
  '###########',
  '.###.##..##',
]
// 'h' joins the next block to the east, 'v' the next block to the north.
// Short missing links leave quiet courtyards, offset junctions and crescents.
const gaps = new Set('h31 h51 h04 h23 h36 h14 v30 v80 v61 v12 v53 v34 v84 v25 v75'.split(' '))
const squares = new Set(['41', '33', '84', '55'])
const xProfile = [-310, -260, -207, -148, -90, -30, 13, 109, 159, 218, 277]
const zProfile = [-282, -332, -384, -433, -484, -536, -582]
export function crossroads(i: number, j: number) {
  let x = xProfile[i] + sin(i * 1.44 + j * 0.98) * 12 + cos(j * 1.62 + i * 0.7) * 6,
    z = zProfile[j] + cos(j * 0.6 + i * 1.21) * 11 + sin(i + j) * 5,
    yaw = sin(i * 0.89 + j * 0.93) * 0.34
  if (i === 6) x -= 4
  if (i === 7) x += 8
  if (j === 0 && i === 6) {
    x = 5
    z = -282
    yaw = 0.1
  }
  if (j === 0 && i === 7) {
    x = 147
    z = -271
  }
  if (j === 0 && i === 8) x = 188
  if (j === 0 && i === 9) x = 230
  if (j === 0 && i === 1) z = -289
  // The neighbourhood squares front on level tangent sections.
  if (
    (j === 1 && (i === 4 || i === 5)) ||
    (j === 3 && (i === 1 || i === 2)) ||
    (j === 4 && (i === 8 || i === 9)) ||
    (j === 5 && (i === 4 || i === 5))
  ) {
    x = xProfile[i]
    z = zProfile[j]
    yaw = 0
  }
  if (j === 0 && i === 5) {
    x = -36
    z = -282
    yaw = -0.04
  }
  if (j === 4 && i === 7) x = 113
  if (j === 5 && i === 7) x = 116
  if (j === 5 && i === 6) x = 16
  if (j === 4 && i === 5) x = -37
  if (j === 6 && i === 6) z = -594
  if (j === 6 && i === 1) x = -261
  return { x: xs[i], z: zs[j], center: { x, z: northZ(z) }, yaw, rotary: squares.has('' + i + j) }
}
export function valleyGrid() {
  const coords = [] as ReturnType<typeof crossroads>[]
  const paths = [] as number[][]
  const exists = (i: number, j: number) => grid[j]?.[i] === '#'
  for (let j = 0; j < zs.length; j++)
    for (let i = 0; i < xs.length; i++) {
      if (!exists(i, j)) continue
      coords.push(crossroads(i, j))
      for (const dir of ['h', 'v']) {
        const a = dir === 'h' ? i + 1 : i,
          b = dir === 'v' ? j + 1 : j
        if (!exists(a, b) || gaps.has(dir + i + j)) continue
        const bridge = i === 6 && dir === 'h'
        if (bridge && ![1, 3, 5].includes(j)) continue
        paths.push([xs[i], zs[j], xs[a], zs[b], +bridge])
      }
    }
  paths.push([-90, -196, -90, zs[0], 1], [-30, -196, -30, zs[0], 1], [99, -166, 99, zs[0], 1])
  return { coords, paths }
}
