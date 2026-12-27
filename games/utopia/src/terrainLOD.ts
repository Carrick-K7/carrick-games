import { BufferGeometry, type PlaneGeometry } from 'three'
import { custom, mapCanopies } from './kit.ts'

// The paths always sample the original height field. On the map, remove
// alternate samples only where the new surface is within a fraction of a
// pixel at the transition. Keep steep gullies and the complete perimeter.
export function terrain(grid: PlaneGeometry) {
  const { widthSegments: w, heightSegments: h } = grid.parameters
  const full = custom(grid), far = new BufferGeometry()
  for (const [key, a] of Object.entries(grid.attributes)) far.setAttribute(key, a)
  const index: number[] = [], row = w + 1, p = grid.attributes.position
  const keep = (i: number, step: number) =>
    Math.abs(p.getY(i) - .5 * (p.getY(i - step) + p.getY(i + step))) > .18
  const edge = (a: number, b: number, middle: number, split: boolean) => {
    if (split) index.push(a, (a + b) / 2, middle, (a + b) / 2, b, middle)
    else index.push(a, b, middle)
  }
  for (let z = 0; z < h; z += 2) {
    for (let x = 0; x < w; x += 2) {
      const a = z * row + x
      if (x + 2 > w || z + 2 > h) {
        // Retain the last strip of an odd grid at its original resolution.
        for (let j = z; j < Math.min(h, z + 2); j++)
          for (let i = x; i < Math.min(w, x + 2); i++) {
            const k = j * row + i
            index.push(k, k + row, k + 1, k + row, k + row + 1, k + 1)
          }
        continue
      }
      // Neighbours make the same decision on a common edge. Subdivide
      // only that side of the fan, so no T-junctions open up on a slope.
      const b = a + 2 * row, c = b + 2, d = a + 2, center = a + row + 1
      const left = !x || keep(a + row, row), bottom = z + 3 >= h || keep(b + 1, 1)
      const right = x + 3 >= w || keep(d + row, row), top = !z || keep(a + 1, 1)
      if (!left && !bottom && !right && !top && !keep(center, row - 1)) {
        index.push(a, b, d, b, c, d)
      } else {
        edge(a, b, center, left)
        edge(b, c, center, bottom)
        edge(c, d, center, right)
        edge(d, a, center, top)
      }
    }
  }
  far.setIndex(index)
  mapCanopies.set(full, custom(far))
  return full
}
