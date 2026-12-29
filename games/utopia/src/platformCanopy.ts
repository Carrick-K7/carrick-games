import * as T from 'three'
import { type Kit, cream, custom, gold, ink, labels, paper, sign, iron } from './kit.ts'
import { stations } from './map.ts'
import { pi } from './math.ts'

// The local X axis follows the track. Each sheet and rib shares the same
// parabolic section, including the edge above the airport footbridge.
const crown = (z: number) => 4.12 - 0.056 * z * z
function vault(from: number, to: number, thickness: number, segments: number) {
  const g = new T.BoxGeometry(1, thickness, to - from, 1, 1, segments).translate(0, 0, (from + to) / 2)
  const { position: p, normal: n } = g.attributes
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i)
    p.setY(i, p.getY(i) + crown(z))
    n.setZ(i, n.getZ(i) + 0.112 * z * n.getY(i))
  }
  g.normalizeNormals()
  return custom(g)
}

// Cast haunch on the original column grid. The narrow stem only flares
// above passenger head height, leaving the stair and bridge approaches open.
function support() {
  const s = new T.Shape()
  s.moveTo(3.51, 0.45)
  s.lineTo(3.51, 2.02)
  s.bezierCurveTo(3.51, 2.75, 3.14, 3.37, 2.32, crown(2.32) - 0.09)
  for (const z of [2.72, 3.12, 3.52, 3.91]) s.lineTo(z, crown(z) - 0.09)
  s.quadraticCurveTo(3.67, 2.93, 3.67, 2.24)
  s.lineTo(3.67, 0.45)
  return custom(new T.ExtrudeGeometry(s, { bevelEnabled: false, depth: 0.17, curveSegments: 6 })
    .translate(0, 0, -0.085).rotateY(-pi / 2))
}
const wing = vault(1.84, 4.4, 0.14, 6)
const skylight = vault(-1.84, 1.84, 0.083, 8)
const rib = vault(-4.4, 4.4, 0.26, 20)
const column = support()
const teal = 0x256a78, enamel = 0x164656

function railing(k: Kit, index: number, side: number) {
  // Break at the Coral Bay stair landing and at the airport footbridge.
  const spans = index === 2 && side > 0
    ? [[-11.33, -2], [2, 11.33]]
    : [[-11.33, index === 1 && side < 0 ? 9.43 : 11.33]]
  const z = side * 4.29
  for (const [start, end] of spans) {
    const x = (start + end) / 2, width = end - start
    k.box(x, 1.019, z, width, 0.058, 0.069, teal)
    k.box(x, 0.737, z, width, 0.027, 0.04, ink)
    const bays = Math.ceil(width / 1.93)
    for (let j = 0; j <= bays; j++)
      k.box(start + width * j / bays, 0.73, z, 0.049, 0.566, 0.055, teal)
  }
}

export function platformCanopy(k: Kit, index: number) {
  // The two end bays stay open over the rails. At Coral Bay the last pair
  // of bridge stays pass through this opening beside the west gable.
  k.add(skylight, 0, 0, 0, 18, 1, 1, 0x81c6d2, 21)
  for (let x = -9; x <= 9; x += 3) k.add(rib, x, 0, 0, 0.162, 1, 1, paper)
  const label = labels.indexOf(stations[index].name)
  for (const side of [-1, 1]) {
    const yaw = side === 1 ? 0 : pi
    k.add(wing, 0, 0, 0, 23, 1, 1, teal, 0, yaw)
    k.box(0, crown(1.84), side * 1.84, 23, 0.228, 0.092, cream)
    k.box(0, crown(4.4), side * 4.4, 23, 0.222, 0.09, enamel)
    k.box(0, 3.112, side * 4.393, 23, 0.063, 0.112, paper)
    k.box(0, 2.928, side * 4.396, 22.94, 0.048, 0.107, 0xffd084, 16)
    k.box(0, crown(2.18) - 0.123, side * 2.18, 22.92, 0.11, 0.11, cream, 3)
    for (let x = -9; x <= 9; x += 3) k.add(column, x, 0, 0, 1, 1, 1, cream, 0, yaw)

    // Set the lettering just inside the drip edge so that the eave does not
    // hide the top of the characters from the elevated camera.
    for (const x of [-2.64, 2.64]) k.box(x, 2.935, side * 4.28, 0.081, 0.242, 0.081, ink)
    k.add('round', 0, 2.403, side * 4.28, 6.48, 0.14, 0.982, enamel, 0, yaw, pi / 2)
    sign(k, 0, 2.403, side * 4.357, 5.26, 0.949, enamel, label, yaw)
    for (const x of [-2.932, 2.932]) k.box(x, 2.403, side * 4.36, 0.074, 0.65, 0.042, gold, 3)

    const near = k.near
    k.near = true
    railing(k, index, side)
    const metal=[0xe1b360,0xda815d,0x72b7c4][index]
    // Drainage follows the outside of the arch. The downpipes are on
    // columns away from Coral Bay's stairs and the airport passage.
    k.box(0,3.069,side*4.463,23,.096,.127,iron,49)
    k.box(0,3.143,side*4.516,23,.084,.028,metal,49)
    k.box(0,2.91,side*4.283,6.529,.047,.15,metal,49)
    k.box(0,1.895,side*4.283,6.529,.043,.152,metal,49)
    for(const signX of [-1,1]){
      k.box(signX*3.233,2.4,side*4.285,.055,1.047,.159,metal,49)
      const x=signX*6
      k.cyl(x,1.632,side*3.714,.072,2.445,0x68868b,49)
      k.rod(x,2.845,side*3.714,x,3.073,side*4.467,.071,0x68868b,49)
      for(const y of [.739,1.76,2.787])k.cyl(x,y,side*3.714,.094,.045,metal,49)
      k.box(x,2.077,side*3.45,2.5,.591,.092,metal,49)
    }
    // Each arch sits on two diagonals with a gusset and a suspended
    // strip light. The gables above the bridge guys remain open.
    for(let x=-9;x<=9;x+=3){
      k.rod(x,crown(3.38)-.116,3.38*side,x,crown(1.89)-.392,1.89*side,.066,cream,49,'b')
      k.rod(x,crown(1.89)-.393,1.89*side,x,crown(1.89)-.046,1.89*side,.061,iron,49,'b')
      k.box(x,crown(1.89)-.385,side*1.898,.153,.127,.155,metal,49)
      if(x<9)k.box(x+1.5,crown(1.89)-.392,1.899*side,2.952,.062,.078,0xffe4ac,9)
    }
    for (let x = -9; x <= 9; x += 3) {
      k.box(x, 0.587, side * 3.59, 0.219, 0.275, 0.224, enamel)
      k.box(x, 0.734, side * 3.59, 0.22, 0.04, 0.226, gold)
    }
    for (const x of [-6, 6]) {
      k.box(x, 2.087, side * 3.45, 2.46, 0.55, 0.13, ink)
      sign(k, x, 2.087, side * 3.377, 2.381, 0.498, enamel, label, pi - yaw)
    }
    k.near = near
  }
}
