import { BufferGeometry, Float32BufferAttribute } from 'three'
import { civicPair, stem, thin } from './civicObjects.ts'
import { elevation as e } from './facadeSurface.ts'
import { type Kit, custom } from './kit.ts'

// A closed, cupped blade with a raised midrib. The narrower end of each
// petal meets the same crown as the stem. Keep the centre and tips when
// reducing the number of stations so a whole flower never turns into a ball.
function blades(flowers: boolean, steps: number) {
  const v: number[] = [], index: number[] = [], uv: number[] = []
  const count = flowers ? 8 : 6
  for (let i = 0; i < count; i++) {
    const phi = i * (2 * Math.PI / count) + .067 * Math.sin(i * 4.6)
    const a = Math.cos(phi), b = Math.sin(phi)
    const reach = flowers ? .47 + .014 * (i % 3) : .455 + .057 * Math.sin(i * 6.04 + 1.9)
    const curl = flowers ? .06 * Math.cos(i * 2.97) : .19 * Math.cos(i * 3.93)
    const point = (t: number, u: number, face: number) => {
      const bell = Math.sin(Math.PI * t)
      const width = flowers ? .164 * Math.pow(bell, .51) * (.66 + .57 * t) : .112 * Math.pow(bell, .76)
      const side = u * width
      const radius = reach * t
      const h = flowers ? .095 * t * t + .055 * t : t * (.493 + curl) + .223 * bell
      const y = h + (flowers ? curl * t : 0) + bell * (.063 * Math.abs(u) + face * .032)
      v.push(a * radius - b * side, y, b * radius + a * side)
      uv.push(t, u * .5 + .5)
    }
    const first = v.length / 3
    const ring = (j: number, k: number) => first + 1 + (j - 1) * 6 + k % 6
    point(0, 0, 0)
    for (let j = 1; j < steps; j++) {
      for (const face of [1, -1]) for (const u of [-1, 0, 1]) point(j / steps, u * face, face)
      for (let m = 0; m < 6; m++) {
        const p = ring(j, m), q = ring(j, m + 1)
        if (j === 1) index.push(first, q, p)
        else index.push(p - 6, q - 6, p, q - 6, q, p)
      }
    }
    const tip = v.length / 3
    point(1, 0, 0)
    for (let j = 0; j < 6; j++) index.push(ring(steps - 1, j), ring(steps - 1, j + 1), tip)
  }
  const geo = new BufferGeometry()
    .setAttribute('position', new Float32BufferAttribute(v, 3))
    .setAttribute('uv', new Float32BufferAttribute(uv, 2))
    .setIndex(index)
  geo.computeVertexNormals()
  return custom(geo)
}
export const rosette = civicPair(blades(false, 8), blades(false, 3))
export const daisy = civicPair(blades(true, 8), blades(true, 4))
const tissue = [96, 3]
const beds = {
  hospital: [0xfffcf0, 0x9bd9ef, 0xfffcf0],
  school: [0xffae38, 0xfff2c3, 0xf97254],
  police: [0x92a6fb, 0xffecd2, 0x9b80e4],
}

export function civicBed(k: Kit, kind: keyof typeof beds, x: number) {
  const old = k.near, z = 3.12
  // Keep the original footprint and leave the path to the portal clear.
  k.box(x, .342, z, 1.97, .344, .56, 0xe3d4b9, e.stone(1.97, .344, .56))
  k.box(x, .518, z, 1.879, .022, .475, 0x644c3b)
  for (let i = -2; i <= 2; i++)
    k.add('bud', x + .354 * i, .592, z, .437, .236, .358, i % 2 ? 0x41764f : 0x558c52, tissue)
  k.near = true
  for (const s of [-1, 1]) {
    k.add(thin, x, .516, z + s * .256, 1.97, .064, .048, 0xf4ecda, e.stone(1.97, .064, .048))
    k.add(thin, x + s * .96, .516, z, .05, .064, .465, 0xf4ecda, e.stone(.05, .064, .465))
    k.add(thin, x, .228, z + s * .28, 1.845, .019, .012, 0xad7447, e.bronze)
    for (let i = 0; i < 9; i++) {
      const phase = i * 7.94 + s * 2.21 + x
      k.add(rosette, x + (i - 4) * .205 + s * .018, .518, z + s * .089,
        .326, .313 + .051 * Math.cos(phase), .316, i % 2 ? 0x668f42 : 0x438550, tissue, phase)
    }
  }
  for (let i = 0; i < 9; i++) {
    const a = i * 2.43 + x, u = x + (i - 4) * .2 + .027 * Math.sin(a)
    const v = z + .096 * Math.cos(a), top = .786 + .057 * Math.sin(a - .65)
    const w = .157 + .023 * Math.cos(a)
    k.add(stem, u, (top + .523) * .5, v, .014, top - .523, .014, 0x679742)
    k.add(daisy, u, top, v, w, w, w, beds[kind][i % 3], tissue, a * .11, .51 + .18 * Math.sin(a))
    k.add(stem, u, top + .013, v, .046, .031, .046, 0xf2b63b, tissue, a * .11, .51 + .18 * Math.sin(a))
  }
  k.near = old
}
