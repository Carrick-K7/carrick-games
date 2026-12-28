import { teacup } from './softFurnishing.ts'
import { furnishing } from './houseSurface.ts'
import { cafeFinish as glaze } from './cafeSurface.ts'
import { pillowOffset } from './sleepSupport.ts'
import * as T from 'three'
import { type Kit, cream, custom, gold, paper } from './kit.ts'

const walnut = 0x794931, oak = 0xb77649, honey = 0xd5985e, linen = 0xffebc8
const exponent = .48
const round = (n: number) => Math.sign(n) * Math.pow(Math.abs(n * 2), exponent) * .5

// A pillow with squared-off corners and a narrow welt at its widest point.
function cushion(rest = false) {
  const g = new T.SphereGeometry(.5, rest ? 40 : 20, rest ? 32 : 12), p = g.getAttribute('position')
  const normals = g.getAttribute('normal'), n = new T.Vector3()
  // The analytic normal stays continuous at the poles and across the UV seam.
  const slope = (u: number) => Math.sign(u) * Math.pow(Math.abs(2 * u), 2 - exponent) / exponent
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    if (rest) {
      // Concentrate loops under the sleeper. Round() opens up the
      // near-pole rings, so a plain UV sphere misses the centre hollow.
      const a = Math.PI * (1 - g.attributes.uv.getY(i))
      const t = a - .419 * Math.sin(2*a)
      const scale = Math.sin(t) / Math.max(1e-6, Math.sin(a))
      x *= scale
      z *= scale
      y = .5 * Math.cos(t)
    }
    const px = round(x), pz = round(z)
    const hollow = rest && y > 0 ? .032 * Math.exp(-18*px*px - 22*(pz-.115)**2) : 0
    p.setXYZ(i, px, y - hollow, pz)
    n.set(slope(x) - 2*y*hollow*36*px, y*2, slope(z) - 2*y*hollow*44*(pz-.115)).normalize()
    normals.setXYZ(i, n.x, n.y, n.z)
  }
  return custom(g)
}
const panelPad = cushion()
export const pillow = cushion(true)
function piping() {
  const g = new T.TorusGeometry(.5, .014, 5, 32).rotateX(Math.PI / 2), p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z)
    p.setXYZ(i, round(x / (2 * r)) * 2 * r, p.getY(i), round(z / (2 * r)) * 2 * r)
  }
  g.computeVertexNormals()
  return custom(g)
}
export const seam = piping()
const shade = custom(new T.CylinderGeometry(.32, .5, 1, 14))

// Sweep the same folded cross section across each bed. The turn-back and
// twin woven bands share their boundary vertices with the rest of the sheet.
// Only the hanging edges ripple, keeping the sleeping surface at 0.4365.
function bedspread() {
  const hem = [
    [0, 0], [.18, 0], [.34, 0], [.41, .001], [.452, .006], [.482, .018], [.499, .045],
    [.506, .1], [.511, .163],
  ]
  const across = [...hem.slice(1).reverse().map(([u, drop]) => [-u, drop]), ...hem]
  const rows = [
    [-.292, .358], [-.292, .404], [-.28, .425], [-.257, .435], [-.16, .4365],
    [-.14, .428], [-.126, .421], [-.104, .431], [-.036, .4365], [.115, .4365],
    [.215, .4365], [.346, .4365], [.402, .4365], [.418, .4365], [.457, .4365], [.498, .4365],
    [.57, .4365], [.62, .433], [.65, .422], [.666, .4], [.672, .344], [.673, .267],
  ]
  const pos = [], main: number[] = [], border: number[] = []
  for (const [j, [z, y]] of rows.entries()) {
    for (const [i, [u, drop]] of across.entries()) {
      const waviness = Math.sin(z * 22 + u * 3) * .7 + Math.sin(z * 39 + u * 8) * .3
      const edge = Math.max(0, .4 - y) * Math.max(0, z)
      pos.push(u + .015 * drop * waviness, y - drop * (1 - 7 * edge + waviness * .048), z + edge * .033 * Math.cos(u * 27))
      if (!i || !j) continue
      const b = j * across.length + i, a = b - across.length
      const indices = j < 6 || j === 13 || j === 15 ? border : main
      indices.push(a - 1, b - 1, a, a, b - 1, b)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2))
  g.setIndex([...main, ...border])
  g.computeVertexNormals()
  return [custom(g.setIndex(main)), custom(g.clone().setIndex(border))]
}
const [spread, bands] = bedspread()

function bedside(k: Kit, x: number, y: number, z: number, c: number, side: number, lit: boolean, loft: boolean) {
  const mug = x - side * .287
  teacup(k,mug,y,z,cream,0x6b3826,.375,side,true)
  k.box(x - side * .088, y + .016, z, .178, .032, .11, c)
  k.box(x - side * .088, y + .016, z + .004, .165, .019, .11, linen)
  if (loft) return
  const lamp = x + side * .236, center = z + .006
  k.cyl(lamp, y + .016, center, .127, .032, walnut)
  k.cyl(lamp, y + .094, center, .022, .14, gold,glaze.brass)
  k.cyl(lamp, y + .135, center, .158, .017, 0xffc475, lit ? [10, 3] : 0)
  k.add(shade, lamp, y + .192, center, .162, .111, .162, lit ? 0xffad58 : 0xe8bb80, lit ? [10, 3] : 0)
  k.cyl(lamp, y + .249, center, .109, .012, honey)
  k.ball(lamp, y + .263, center, .026, .026, .026, gold)
}

export function bedFrame(k: Kit, x: number, y: number, z: number, w: number, c: number,
  mirror: number, lit: boolean, loft: boolean) {
  for (const side of [-1, 1]) {
    for (const end of [-1, 1])
      k.add('round', x + side * (w / 2 - .077), y + .057, z + end * .566, .079, .114, .078, walnut,furnishing.upright)
    const panel = x + side * w * .226
    k.add(panelPad, panel, y + .563, z - .656, w * .439, .383, .074, linen)
    for (const a of [-1, 1])
      k.ball(panel + a * w * .083, y + .601, z - .62, .026, .026, .012, honey)
    const center = x + side * w * .214
    k.add(pillow, center, y + .401, z - pillowOffset, w * .404, .168, .278, paper)
    k.add(seam, center, y + .401, z - pillowOffset, w * .404, .262, .278, c)
  }
  k.add('round', x, y + .144, z - .013, w - .029, .11, 1.31, walnut,furnishing.drawer)
  k.add('round', x, y + .182, z, w, .079, 1.317, honey,furnishing.oak)
  k.add('round', x, y + .283, z, w - .012, .158, 1.29, paper)
  k.add('round', x, y + .261, z, w - .006, .018, 1.297, linen)
  k.add('round', x, y + .438, z - .68, w + .026, .722, .054, oak,furnishing.upright)
  k.add('round', x, y + .811, z - .646, w + .042, .037, .148, honey,furnishing.oak)
  bedside(k, x, y + .8295, z - .646, c, mirror, lit, loft)
  k.add(spread, x, y, z, w, 1, 1, c)
  k.add(bands, x, y, z, w, 1, 1, linen)
}
