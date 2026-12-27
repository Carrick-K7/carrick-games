// Offline only. Material Maker exports the grayscale albedo as RGBA.
// Store the red channel once so the first frame and the offline HTML need no image request.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { PNG } from 'playwright-core/lib/utilsBundle'

const input = process.argv[2]
assert(input, 'Usage: node tools/pack_maple.mjs <board_albedo.png>')
const { width, height, data } = PNG.sync.read(readFileSync(input))
assert(width === 128 && height === 128)
const red = Buffer.alloc(width * height)
for (let i = 0; i < red.length; i++) {
  const at = 4 * i
  assert(data[at] === data[at + 1] && data[at] === data[at + 2] && data[at + 3] === 255)
  red[i] = data[at]
}
const mean = red.reduce((sum, n) => sum + n, 0) / red.length / 255
assert(red.some((value) => value !== red[0]), 'Unexpected solid colour')
const board = { size: width, average: Number(mean.toFixed(5)), red: red.toString('base64') }
writeFileSync(new URL('../src/maple.json', import.meta.url), JSON.stringify(board) + '\n')
