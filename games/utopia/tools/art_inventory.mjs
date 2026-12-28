// Run from the game workspace using node --experimental-transform-types.
// Write to stdout only. Anonymous Kit keys are session IDs, so compare geometry
// by content, and production assets by their relative paths and full digests.
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import * as T from 'three'
import { shapes, distantCanopies, horizonCanopies, mapCanopies, Kit } from '../src/kit.ts'
import { sample } from '../src/city.ts'
import { landscape } from '../src/landscape.ts'
import { building } from '../src/architecture.ts'
import { Simulation } from '../src/simulation.ts'
import { move } from '../src/motion.ts'
import { cells } from '../src/thumbs.ts'
import palette from './palette.json' with { type: 'json' }

const hash = data => createHash('sha256').update(data).digest('hex')
const files = dir => readdirSync(dir, { recursive: true }).sort().map(n => dir + '/' + n.replaceAll('\\', '/'))
const source = files('src').filter(n => n.endsWith('.ts')).map(n => readFileSync(n, 'utf8')).join('\n').toLowerCase()
const colors = Object.values(palette).flat()
assert.equal(new Set(colors).size, 48)
for (const color of colors) assert(source.includes('0x' + color), 'Review retired swatch ' + color)
const assets = [...files('src'), ...files('public'), ...files('tools')].filter(n =>
  /\.(ptex|json|svg|jpe?g|png|webp|glb|ktx2|blend)$/.test(n))
  .map(path => {
    const data = readFileSync(path)
    return { path, bytes: data.byteLength, sha256: hash(data) }
  })
const world = new Simulation(sample(), 572)
const fixed = new Kit(new T.ShaderMaterial(), false, true)
landscape(fixed)
for (const lot of world.lots) building(fixed, lot)
const motion = new Kit(fixed.material, true)
const cam = new T.PerspectiveCamera(66, 16 / 9, .052, 2100)
const cafe = world.lots.find(l => l.id === 19)
cam.position.set(cafe.x + .205, 1.18, cafe.z + .36)
move(motion, world, cam)
const kinds = {}, effects = {}
for (const k of [fixed, motion]) for (const b of k.buckets.values()) {
  const n = b.mat.length / 16
  if (!n) continue
  const entry = kinds[b.kind] ??= { fixed: 0, moving: 0, near: 0 }
  entry[k === fixed ? 'fixed' : 'moving'] += n
  if (b.near) entry.near += n
  for (let i = 0; i < b.fx.length; i += 4) effects[b.fx[i]] = (effects[b.fx[i]] || 0) + 1
}
const meshes = Object.entries(shapes).map(([id, g]) => {
  const digest = createHash('sha256')
  for (const [name, a] of Object.entries({ ...g.attributes, index: g.index })) {
    if (a) digest.update(name + a.itemSize + a.array.constructor.name + a.normalized).update(a.array)
  }
  g.computeBoundingBox()
  return {
    id, hash: digest.digest('hex'), vertices: g.attributes.position.count,
    triangles: (g.index ?? g.attributes.position).count / 3, attributes: Object.keys(g.attributes),
    bounds: g.boundingBox.getSize(new T.Vector3()).toArray(), counts: kinds[id],
    lod: [distantCanopies, horizonCanopies, mapCanopies].map(map => map.get(id) ?? null),
  }
})
const lotCounts = {}
for (const lot of world.lots) lotCounts[lot.kind] = (lotCounts[lot.kind] || 0) + 1
const counts = {
  assets: assets.length, meshes: meshes.length, used: Object.keys(kinds).length,
  effects: Object.keys(effects).length, lots: world.lots.length, catalog: cells.length,
}
console.error(counts)
console.log(JSON.stringify({ counts, palette, assets, lotCounts, catalog: cells, effects, meshes }, null, 2))
