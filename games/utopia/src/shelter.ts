import { elevation } from './facadeSurface.ts'
import { thin } from './civicObjects.ts'
import { furnishing } from './houseSurface.ts'
import { finish } from './finishes.ts'
import { BoxGeometry } from 'three'
import { type Kit, custom, distantCanopies, forestGroups, cream, gold, ink } from './kit.ts'
import { pi } from './math.ts'

// The roof, soffit and recessed light share a shallow arch. Keep the crown
// and the two supports aligned when switching to the distant silhouette.
function arch(divisions: number) {
  const shell = new BoxGeometry(1, 1, 1, divisions)
  const p = shell.attributes.position
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 1.3 * (1 - 4 * p.getX(i) ** 2))
  shell.computeVertexNormals()
  return custom(shell)
}
const canopy = arch(12), teal = 0x187474, frame = 0x204754
distantCanopies.set(canopy, arch(4))
// Use the same spatial tiles as roadside trees. One city-wide bounding
// sphere would keep every roof at full detail even from the opposite shore.
forestGroups.add(canopy)

// The lightbox faces the street on both pavements. Its diagram is pictorial,
// with no invented destination, timetable or line number.
function lightbox(k: Kit, s: number) {
  const x = -0.751
  k.box(x, 1.169, s * 5.117, 0.625, 1.236, 0.087, frame, elevation.dark)
  k.box(x, 1.169, s * 5.063, 0.562, 1.174, 0.026, cream, 15)
  k.box(x, 1.513, s * 5.046, 0.562, 0.486, 0.018, teal, 21)
  const near = k.near
  k.near = true
  k.add('round', x, 1.525, s * 5.026, 0.291, 0.031, 0.287, cream, 21, 0, pi / 2)
  k.box(x, 1.544, s * 5.002, 0.225, 0.104, 0.019, frame)
  for (const a of [-1, 1]) {
    k.box(x + a * 0.09, 1.369, s * 5.026, 0.058, 0.064, 0.023, ink)
    k.box(x + a * 0.092, 1.437, s * 5.001, 0.048, 0.032, 0.023, gold, 3)
  }
  k.box(x - 0.093, 1.133, s * 5.041, 0.034, 0.134, 0.024, teal)
  k.add('b', x, 0.973, s * 5.041, 0.276, 0.034, 0.024, teal, 0, 0, 0, -pi / 4)
  k.box(x + 0.093, 0.793, s * 5.041, 0.034, 0.172, 0.024, teal)
  for (const [dx, y] of [[-0.093, 1.191], [-0.093, 1.066], [0.093, 0.88], [0.093, 0.708]]) {
    k.add('c', x + dx, y, s * 5.022, 0.078, 0.018, 0.078, frame, 0, 0, pi / 2)
    k.add('c', x + dx, y, s * 5.010, 0.045, 0.016, 0.045, gold, 3, 0, pi / 2)
  }
  k.near = near
}

export function shelter(k: Kit, s: number) {
  // Local Z follows the pavement normal. Keep all low solids beyond the
  // outer walking line (4.141) plus 0.255 shoulder clearance. The shorter
  // left end also leaves space for the bin on tight bends. An open
  // umbrella reaches 4.97 laterally and 2.015 high at the outer lane.
  k.add(canopy, 0, 2.268, s * 4.641, 3.358, 0.13, 1.253, teal, finish.enamel)
  k.add(canopy, 0, 2.218, s * 4.641, 3.309, 0.13, 1.193, cream, finish.enamel)
  k.add(canopy, 0, 2.196, s * 4.09, 3.02, 0.114, 0.057, 0xffda99, 16)
  k.box(0.105, 1.262, s * 5.19, 2.44, 1.88, 0.072, 0x5c929d, [1, 3, 1, 17])
  for (const x of [-1.115, 1.325]) {
    k.box(x, 1.227, s * 5.165, 0.105, 2.018, 0.12, frame, elevation.dark)
    k.box(x, 2.235, s * 4.717, 0.108, 0.083, 0.99, frame, elevation.dark)
  }
  lightbox(k, s)
  // Solid plinth so that BlockGrid reserves the seat even at low detail.
  k.box(0.417, 0.372, s * 4.928, 1.574, 0.32, 0.273, frame, elevation.dark)
  k.box(0.417, 0.536, s * 4.927, 1.63, 0.026, 0.316, 0x985432, furnishing.oak)
  const near = k.near
  k.near = true
  for (const x of [-1.115, 1.325]) {
    k.rod(x, 2.061, s * 5.152, x, 2.235, s * 4.33, 0.058, cream, elevation.steel)
    k.box(x, 0.288, s * 5.165, 0.141, 0.138, 0.146, teal, finish.enamel)
  }
  for (const i of [-1, 0, 1])
    k.add(thin, 0.417, 0.565, s * (4.927 + i * 0.11), 1.641, 0.045, 0.097, i ? 0xd58c4e : 0xe9ac6c, furnishing.oak)
  for (const y of [0.719, 0.836]) k.add(thin, 0.417, y, s * 5.118, 1.641, 0.094, 0.084, 0xc47e47, furnishing.drawer)
  k.near = near
}
