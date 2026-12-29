import { pierHardware, rampShoe, seam } from './bridgeBearings.ts'
import { elevation as m } from './facadeSurface.ts'
import * as T from 'three'
import { Kit, custom, cream, paper, ink, iron, gold, sign } from './kit.ts'
import { IX, IZ, deckY, lead, arcLen, ramp, world } from './express.ts'
import { rand, pi } from './math.ts'
import { tree, shrub } from './landscape.ts'
const cement = 0xbbc5c3,
  asphalt = 0x505c6b,
  stripe = 0xf7daa0,
  teal = 0x237981
// One welded ribbon per deck. The two edges share their tangents between spans,
// including along the outside of a rising bend.
function ribbon(
  k: Kit,
  count: number,
  half: number,
  path: (j: number) => { x: number; y: number; z: number; a: number },
) {
  const vertices: number[] = [],
    uv: number[] = [],
    tri: number[] = []
  for (let j = 0; j <= count; j++) {
    const { x, y, z, a } = path(j)
    for (const side of [-1, 1]) {
      vertices.push(x + side * half * Math.sin(a), y, z + side * half * Math.cos(a))
      uv.push(j / count, (1 + side) * 0.5)
    }
    const n = 2 * j
    if (j) tri.push(n - 2, n - 1, n, n - 1, n + 1, n)
  }
  const mesh = new T.BufferGeometry()
  mesh.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  mesh.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  mesh.setIndex(tri)
  mesh.computeVertexNormals()
  k.at().add(custom(mesh), 0, 0, 0, 1, 1, 1, asphalt, 7)
}
export function viaduct(k: Kit) {
  for (let i = 0; i < 2; i++)
    ribbon(k, 114, 3.06, (j) => ({
      ...world(i, j - 57, 0),
      y: 0.078 + (i ? 0 : deckY(j - 57)),
      a: (-i * pi) / 2,
    }))
  // Two continuous carriageways. The southbound avenue remains at grade below the viaduct.
  for (let i = 0; i < 2; i++)
    for (let t = -57; t < 57; t++) {
      const a = world(i, t + 0.5, 0),
        y = i ? 0 : deckY(t),
        u = i ? 0 : deckY(t + 1),
        slope = Math.atan(u - y)
      k.at(a.x, (y + u) / 2, a.z, (-i * pi) / 2)
      const part = (h: number, z: number, w: number, v: number, c: number, fx = 0) =>
        k.add('b', 0, h, z, 1.028, v, w, c, fx, 0, 0, slope)
      if (!i) {
        part(-0.34, 0, 6.42, 0.63, cement)
        for(const s of [-1,1]){
          k.add('b',0,-.29,s*3.205,1.035,.176,.049,teal,m.steel,0,0,slope)
          k.add('b',0,-.593,s*3.123,1.041,.135,.226,ink,m.dark,0,0,slope)
        }
        if(Math.abs(t)===13||Math.abs(t)===38)seam(k,.078,slope)
      }
      part(0.006, 0, 6.12, 0.096, asphalt, 7)
      part(0.091, 0, 0.11, 0.017, stripe)
      if (t % 3 === 0) part(0.1, 0.16, 0.054, 0.011, cream)
      for (const j of [-1, 1]) {
        const split = [17, 40]
        if (Math.abs(t) < split[0] || Math.abs(t) > split[1]) {
          part(0.096, j * 2.67, 0.09, 0.021, paper)
          if (!i || Math.abs(t) < 17) {
            part(0.25, j * 3.04, 0.27, 0.36, cement)
            part(0.526, j * 3.04, 0.11, 0.114, cream)
            if (t % 3 === 0) k.box(0, 0.455, j * 3.04, 0.09, 0.19, 0.09, iron)
            if (t % 5 === 0) k.box(0, 0.46, j * 2.94, 0.28, 0.085, 0.062, gold, 9)
          }
        } else if (t % 3 === 0) part(0.096, j * 2.67, 0.12, 0.02, paper)
      }
      if (i === 0 && [8, 19, 30, 41].includes(Math.abs(t))) {
        const h = (y + u) / 2
        k.add('round', 0, -0.45 - h * 0.5, 0, 1.22, h, 2.18, cement)
        if(h>1.85)pierHardware(k,h,.655,slope)
        else k.box(0, -.83, 0, 1.72, .49, 5.64, iron,m.steel)
        k.box(0, -h + 0.19, 0, 1.87, 0.38, 3.13, cement)
      }
    }
  // Curved slip roads with open merge areas and structural supports.
  for (let i = 0; i < 4; i++) {
    const count = 50,
      step = arcLen / count
    ribbon(k, count, 1.465, (j) => {
      const p = ramp(i, lead + step * j)
      return { ...p, y: p.y + 0.077 + Math.max(0, 1 - Math.min(j, count - j) / 9) * 0.009 }
    })
    for (let j = 0; j < count; j++) {
      const d = lead + step * j,
        a = ramp(i, d),
        b = ramp(i, d + step),
        p = ramp(i, d + step * 0.5)
      const slope = Math.atan2(b.y - a.y, step),
        y = (a.y + b.y) / 2,
        end = Math.min(j, count - j - 1)
      k.at(p.x, y, p.z, p.a)
      const rib = (u: number, z: number, h: number, w: number, c: number, f = 0) =>
        k.add('b', 0, u, z, step * 1.065, h, w, c, f, 0, 0, slope)
      if (end >= 3){
        rib(-.26,0,.5,3.01,cement)
        for(const s of [-1,1])k.add('b',0,-.294,s*1.503,step*1.09,.134,.037,teal,m.steel,0,0,slope)
      }
      rib(-0.056, 0, 0.144, 2.93, asphalt, 7)
      for (const s of [-1, 1]) {
        if (s < 0 && end < 16) continue
        rib(0.106, s * 1.21, 0.015, 0.08, paper)
        rib(0.194, s * 1.47, 0.23, 0.14, cement)
        rib(0.445, s * 1.47, 0.09, 0.09, cream)
        if (j % 2 === 0) k.box(0, 0.345, s * 1.47, 0.07, 0.21, 0.08, iron)
        if (j % 5 === 0) k.box(0, 0.419, s * 1.39, 0.22, 0.087, 0.05, 0xffbd62, 9)
        if (s === 1 && (j === 14 || j === 34)) {
          k.cyl(0, 1.75, 1.48, 0.078, 3.39, iron)
          k.box(0, 3.42, 0.97, 0.098, 0.08, 1.095, iron)
          k.box(0, 3.337, 0.493, 0.326, 0.115, 0.38, cream, 9)
        }
      }
      if (j % 9 === 4 && y > 0.6 && end > 9) {
        k.cyl(0, -y / 2 - 0.18, 0, 0.87, y, cement)
        rampShoe(k,y,slope)
      }
      if (j % 16 === 8)
        for (const s of [-1, 1])
          k.add('b', 0, 0.104, s * 0.195, 0.68, 0.019, 0.1, cream, 0, s * 0.54, 0, slope)
    }
    const a = world(i, -45, 0)
    k.at(a.x, i % 2 ? 0 : deckY(-45), a.z, (-i * pi) / 2)
    for (const s of [-1, 1]) k.cyl(0, 2.22, 3.13 * s, 0.12, 4.46, iron)
    k.box(0, 4.27, 0, 0.17, 0.17, 6.41, ink)
    k.box(-0.09, 3.85, 0, 0.12, 1.21, 5.6, cream)
    k.box(-0.16, 3.85, 0, 0.05, 1.11, 5.49, teal)
    sign(k, -0.2, 3.85, 0, 5.38, 1.08, teal, 16 + i, -pi / 2)
    for (let n of [-51, -12, 11, 50]) {
      if (i % 2 === 1 && Math.abs(n) < 15) continue
      const p = world(i, n, 3.02)
      k.at(p.x, i % 2 ? 0 : deckY(n), p.z, (-i * pi) / 2)
      k.cyl(0, 1.98, 0, 0.094, 3.94, iron)
      k.box(0, 3.92, -0.52, 0.11, 0.13, 1.16, ink)
      k.box(0, 3.825, -1.03, 0.27, 0.15, 0.5, cream, 9)
    }
  }
  k.at()
  // Informal groves in the loop quadrants. Leave the two sight lines clear.
  const r = rand(4289)
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      for (let j = 0; j < 190; j++) {
        const a = 5 + r() * 27,
          b = 5 + r() * 27,
          sep = Math.abs(Math.hypot(a - 32, b - 32) - 30.56)
        if (sep < 3.34 || (a > 23 && b > 23)) continue
        const X = IX + x * a,
          Z = IZ + z * b
        if (j % 3 === 1) tree(k, X, Z, 1.5 + r() * 2.04, r, 0, j % 11 === 1)
        else shrub(k, X, Z, 0.7 + r() * 1.27, r)
      }
      k.add('disc', IX + x * 22, 0.032, IZ + z * 22, 23, 0.046, 22, 0x91bc76, 8)
    }
  k.at()
}
