// Bake the catalog from the same models as the game, without extra WebGL
// contexts, readbacks or hundreds of canvases in the player's browser.
import * as T from 'three'
import fs from 'node:fs'
import { Kit, shapes, labels } from '../src/kit.ts'
import { cells as allImages } from '../src/thumbs.ts'
import { facilities } from '../src/landmarks.ts'
import { building, spin } from '../src/architecture.ts'
import { makeLot } from '../src/city.ts'
import { zoneLot } from '../src/growth.ts'
import { harvest } from '../src/village.ts'
import { cabins } from '../src/heights.ts'
import { amuse } from '../src/park.ts'
import { Rides } from '../src/rides.ts'
import { landscape } from '../src/landscape.ts'
import { viaduct } from '../src/viaduct.ts'
import * as shaders from '../src/shaders.ts'
const kit = () => new Kit(new T.ShaderMaterial())
const city = kit()
landscape(city)
harvest(city, 1.91, { x: 1, y: 0, z: 1 })
cabins(city, 0)
amuse(city, new Rides(), 0)
const geo = {},
  meshes = []
const cells = allImages.filter((s) => !/^works[0-3]$|^ride[0-6]$/.test(s))
if (cells.length > 56) throw Error('Expand the atlas first')
function item(id, i) {
  let k = kit()
  const f = facilities.find((f) => f.image === id && (id !== 'station' || f.name === '晴屿中央站'))
  if (id === 'junction') viaduct(k)
  else if (f) k = city
  else if (id === 'planned' || id === 'crane') {
    const l = zoneLot('office', 0, 0, 499)
    if (id === 'crane') l.growth.progress = 0.67
    building(k, l)
  } else {
    const [kind, style] = id.split('-')
    const l = { ...makeLot(kind, 0, 0, kind === 'shop' ? 19 : 17), design: +style }
    building(k, l)
    if (kind === 'wheel') spin(k, l, 0)
  }
  const packets = []
  const angle = id === 'airport' ? 1.12 : id === 'cargo' ? -0.86 : id === 'tower-2' ? 0.21 : 0.53
  const rotation = new T.Matrix4()
    .makeRotationX(id === 'bumper' ? 0.74 : id === 'junction' ? 0.77 : id === 'tower-2' ? 0.24 : 0.366)
    .multiply(new T.Matrix4().makeRotationY(-angle))
  const bounds = new T.Box3()
  for (const b of k.buckets.values()) {
    const solid = { kind: b.kind, mat: [], col: [], fx: [], show: true, static: true }
    const g = shapes[b.kind]
    if (!g.boundingBox) g.computeBoundingBox()
    for (let j = 0; j < b.mat.length / 16; j++) {
      const m = new T.Matrix4().fromArray(b.mat, 16 * j)
      if (k === city) {
        const [x, y, z] = new T.Vector3().setFromMatrixPosition(m).toArray()
        const dx = Math.abs(x - f.x),
          dz = Math.abs(z - f.z)
        const region = {
          cottage: [4.12, 3.38, 0.16],
          mill: [7.28, 4.31, 0.15],
          lift: [6.95, 6.95, 2.3],
          stall: [3.49, 3.5, 0.19],
          ponies: [8.03, 8.03, 0.145],
          bumper: [14.66, 10.47, 0.08],
        }[id]
        if (region && (dx > region[0] || dz > region[1] || y < region[2])) continue
        if (!region && id !== 'station' && b.kind.startsWith('shape') && !(id === 'airport' && x > 306 && x < 326)) continue
        if (id === 'station' && !(dx <= 11.52 && dz < 4.68 && y >= 0.98)) continue
        if (id === 'airport' && !(x >= 279 && x < 326 && Math.abs(z + 16) < 66 && y > 0.11)) continue
        if (id === 'control' && !(dx < 0.1 && dz < 0.1)) continue
        if (id === 'cargo' && !(x >= -175 && x < -141 && Math.abs(z + 31) < 22 && y > -0.95)) continue
        if (id === 'railbridge' && !(dx < 39 && dz < 3.87)) continue
        if (id === 'bridge' && !(dx < 27 && dz < 5 && y >= -2.7)) continue
      }
      m.premultiply(rotation)
      bounds.union(g.boundingBox.clone().applyMatrix4(m))
      solid.mat.push(...m.elements)
      solid.col.push(...b.col.slice(3 * j, 3 * j + 3))
      solid.fx.push(...b.fx.slice(4 * j, 4 * j + 4))
    }
    if (!solid.mat.length) continue
    if (!geo[b.kind]) {
      const flat = g.index ? g.toNonIndexed() : g
      // CAD solids use normalized Int16 normals and no texture coordinates.
      // Match the attribute conversion and default UVs of the WebGL renderer.
      const { position, normal, uv } = flat.attributes
      const normals = Array.from({ length: normal.count }, (_, i) =>
        [normal.getX(i), normal.getY(i), normal.getZ(i)]).flat()
      geo[b.kind] = [Array.from(position.array), normals, uv ? Array.from(uv.array) : Array(2 * position.count).fill(0)]
    }
    packets.push(solid)
  }
  const size = bounds.getSize(new T.Vector3()),
    center = bounds.getCenter(new T.Vector3())
  if (!size.x) throw Error(id)
  const scale = 10.82 / Math.max(size.x, size.y)
  const x = ((i % 7) - 3) * 12,
    y = (3.5 - Math.floor(i / 7)) * 12
  const root = new T.Matrix4()
    .makeTranslation(x, y, 0)
    .scale(new T.Vector3(scale, scale, scale))
    .multiply(new T.Matrix4().makeTranslation(-center.x, -center.y, -center.z))
  for (const b of packets) {
    for (let j = 0; j < b.mat.length; j += 16)
      new T.Matrix4().fromArray(b.mat, j).premultiply(root).toArray(b.mat, j)
    meshes.push(b)
  }
}
cells.forEach(item)
const cam = new T.OrthographicCamera(-42, 42, 48, -48, 0.1, 200)
cam.position.z = 46
cam.updateMatrixWorld()
const sun = new T.Vector3(-0.52, 0.68, 0.68).normalize()
const light = new T.OrthographicCamera(-54, 54, 54, -54, 0.1, 230)
light.position.copy(sun).multiplyScalar(101)
light.lookAt(0, 0, 0)
light.updateMatrixWorld()
const pv = new T.Matrix4().multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse).toArray()
const out = process.env.OUTPUT || 'shots'
fs.mkdirSync(out, { recursive: true })
fs.writeFileSync(
  out + '/catalog.json',
  JSON.stringify({
    geo,
    meshes,
    width: 2688,
    height: 3072,
    m: cam.matrixWorldInverse.toArray(),
    proj: cam.projectionMatrix.toArray(),
    pv,
    eye: cam.position.toArray(),
    sun: sun.toArray(),
    labels,
    shaders,
    hour: 12,
    t: 0,
    rain: 0,
    focus: 46,
    mirrorPV: pv,
    traffic: Array(20).fill(0),
    inside: false,
    fp: false,
  }),
)
console.log(cells.length, 'catalog images')
