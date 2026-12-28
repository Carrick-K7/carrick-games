import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PNG } from 'playwright-core/lib/utilsBundle'
import { cityViews } from './cityViews.mjs'
import { meshData } from './meshData.mjs'
import { shapes, distantCanopies } from '../src/kit.ts'
import { medallion } from '../src/storefront.ts'
import { roomFrag } from '../src/sectionShaders.ts'
import { frag } from '../src/shaders.ts'
import { surfaceShader } from '../src/surface.ts'
import { mapleShader } from '../src/maple.ts'

assert.equal(new Set(cityViews.map(s => s.id)).size, 24)
for (const code of [roomFrag, frag]) {
  assert(code.includes(surfaceShader) && code.includes(mapleShader))
  assert.match(code, /mapleCoat\(P,Q,n,eye,/)
}
const { width, height, data } = PNG.sync.read(readFileSync(new URL('../src/mapleSurface.png', import.meta.url)))
assert.deepEqual([width, height], [2048, 1024])
for (const channel of [0, 1, 2]) {
  let sum = 0, squares = 0, low = 255, high = 0
  let dx = 0, dy = 0, seamX = 0, seamY = 0
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4 + channel, n = data[i]
    low = Math.min(low, n)
    high = Math.max(high, n)
    sum += n
    squares += n * n
    if (x > 0) dx += Math.abs(n - data[i - 4])
    else seamX += Math.abs(n - data[i + 4 * (width - 1)])
    if (y > 0) dy += Math.abs(n - data[i - 4 * width])
    else seamY += Math.abs(n - data[i + 4 * width * (height - 1)])
  }
  const mean = sum / (width * height)
  const sigma = Math.sqrt(squares / (width * height) - mean * mean)
  if (channel === 0) {
    assert(low >= 81 && high <= 151 && Math.abs(mean - 111) < 1 && sigma > 7)
  } else {
    assert(Math.abs(mean - 128) < .02 && sigma > 1 && low > 0 && high < 255)
  }
  // A wrap must not be more conspicuous than the fibres inside the tile.
  assert(seamX < 1.35 * dx / (width - 1) && seamY < 1.35 * dy / (height - 1))
}
const far = shapes[distantCanopies.get(medallion)]
assert(far.index.count < shapes[medallion].index.count)
for (const mesh of [shapes[medallion], far]) {
  const [points, normals, tex] = meshData(mesh)
  assert.equal(points.length, mesh.index.count * 3)
  assert(tex.length === 2 * mesh.index.count && tex.every(x => x === 0))
  for (let i = 0; i < normals.length; i += 3)
    assert(Math.abs(Math.hypot(normals[i], normals[i + 1], normals[i + 2]) - 1) < .0001)
}
console.log('PASS surface encoding, continuity, shared coat, brass LOD and normalized CAD exports')
