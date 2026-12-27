import { BufferGeometry, Float32BufferAttribute, TorusGeometry } from 'three'
import { type Kit, cream, custom, ink, iron } from './kit.ts'
import { cos, pi, sin } from './math.ts'

// Four alternate panels. A second instance, turned by one rib, completes
// the dome. The underside faces the walker and shares the scalloped rim.
function panels() {
  const points: number[] = [], indices: number[] = []
  for (const facing of [1, -1]) for (let panel = 0; panel < 4; panel++) {
    const start = points.length / 3
    for (let row = 0; row <= 5; row++) for (let i = 0; i <= 4; i++) {
      const t = row / 5, v = i / 4, bow = sin(v * pi)
      const a = (panel * 2 + v) * pi / 4
      const r = sin(t * 1.38) / sin(1.38) * (1 - .046 * bow * t)
      const y = 1 - t * t + .072 * t * bow
      points.push(r * cos(a), y, r * sin(a))
      if (!row || !i) continue
      const p = start + row * 5 + i
      if (facing > 0) {
        if (row > 1) indices.push(p - 6, p - 5, p - 1)
        indices.push(p - 1, p - 5, p)
      } else {
        if (row > 1) indices.push(p - 6, p - 1, p - 5)
        indices.push(p - 1, p, p - 5)
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(points, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return custom(g)
}
const fabric = panels()
const hook = custom(new TorusGeometry(.032, .011, 6, 10, pi).rotateX(pi))

export function grip(ratio: number, forward: number, extend: number, lower: number) {
  // Carry the shaft outside the wearer's ear, allowing for children's
  // larger heads. Lift the runner before the ribs swing down.
  const out = extend - lower, lift = forward - lower
  return {
    x: .126 + .126 * lift - .024 * lower,
    y: .569 + (.052 + .33 * (ratio - 1)) * lift - .254 * lower,
    z: .238 + .165 * (ratio - 1) + .191 * out + .072 * lower,
  }
}

export function umbrella(k: Kit, x: number, y: number, z: number, c: number, close: boolean, fold: number, lower: number, forward: number) {
  // Keep the ribs the same length as they swing down against the shaft.
  // Take up the grip lift before the porch, then shorten the lower section
  // once the fabric has cleared the head.
  // Match both silhouettes to the outer walking lane under the bus shelter.
  // Include the rib caps when measuring the turning radius.
  const span = 1 - .914 * fold, radius = .517 * span
  const drop = fold ? Math.sqrt(.184 ** 2 + .517 ** 2 - radius ** 2) : .184
  const pole = .898 - .052 * forward - .29 * lower
  const rim = y + pole - drop, height = .181 + drop
  k.cyl(x, y + (pole + .111) / 2, z, .017, pole + .251, ink)
  if (!close) {
    k.add('cone', x, rim + height / 2, z, 1.064 * span, height, 1.064 * span, c)
    return
  }
  const light = c + (((0xffffff - c) & 0xfcfcfc) >> 2)
  k.add(fabric, x, rim, z, radius, height, radius, c)
  k.add(fabric, x, rim, z, radius, height, radius, light, 0, pi / 4)
  k.cyl(x, rim + height + .004, z, .036, .084, ink)
  for (let j = 0; j < 8; j++) {
    const a = j * pi / 4
    const tx = x + radius * cos(a), tz = z + radius * sin(a)
    k.rod(x, y + pole, z, tx, rim, tz, .011, iron, 0, 'pole')
    k.add('soft', tx, rim, tz, .03, .032, .03, cream)
  }
  k.cyl(x, y + .014, z, .023, .165, 0x92532d)
  k.cyl(x, y + .094, z, .03, .017, 0xe3ad57)
  k.add(hook, x + .032, y - .067, z, 1, 1, 1, 0x92532d)
  k.add('soft', x + .064, y - .067, z, .024, .024, .024, 0xe3ad57)
}
