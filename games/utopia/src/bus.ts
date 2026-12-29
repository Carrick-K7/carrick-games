import { busInterior } from './busInterior.ts'
import { enamelPaint, smokedGlass } from './vehicleSurface.ts'
import { fleet } from './fleet.ts'
import { type Kit, cream, gold, iron, labels, paper, sign } from './kit.ts'
import { pi } from './math.ts'
import type { Car } from './simulation.ts'

const frame = 0x192d40, pane = 0x28475d, blue = 0x1e477b, silver = 0xc3d2d4, inkBlue = 0x365169
const coast = labels.indexOf('海岸环线'), north = labels.indexOf('北郊快线')
const tour = labels.indexOf('港湾观光线'), airport = labels.indexOf('A1 空港快线')

// The vehicle's +Z side faces the platform. Fit the door leaves between
// the axles or ahead of the front tyre, never on top of a wheel.
function doors(k: Kit, x: number, w: number, top: number, z: number) {
  k.box(x, (top + .258) / 2, z - .006, w, top - .258, .062, frame)
  for (const s of [-1, 1]) {
    const leaf = x + s * w * .235
    k.box(leaf, (top + .517) / 2, z + .027, w * .398, top - .612, .009, 0x447084, 21)
    k.box(leaf, .407, z + .027, w * .398, .174, .009, inkBlue)
    k.box(x + s * .028, .729, z + .034, .011, .251, .01, gold)
  }
  k.box(x, .26, z + .015, w, .029, .054, silver)
  k.box(x, top - .025, z + .026, w * .84, .013, .016, cream, 3)
}

// Local coordinates follow the tilted chassis. The shared floor and lamps
// belong to the whole fleet, including vehicles rendered at medium range.
export function busBody(k: Kit, c: Car, close: boolean, detail=false) {
  const [, length, width] = fleet[c.kind]
  const marker = c.parking?.phase === 'park' ? 0 : 9
  const front = length * .5, z = width * .5
  const deck = c.kind === 11, mini = c.kind === 13
  const roof = deck ? 1.96 : mini ? 1.28 : 1.48
  const lip = deck ? 1.235 : roof - .091
  const shell = close ? 'round' : 'b'
  // Use one reflective pane for each deck. Physical mullions split the
  // panes without drawing a row of tiny building windows on the windscreen.
  if(detail)busInterior(k,c,length,width,lip,deck)
  else k.add(shell, 0, (lip + .752) / 2, 0, length - .028, lip - .692, width - .024, pane, smokedGlass)
  k.add(shell, 0, .717, 0, length + .008, .052, width + .006, frame)
  k.add(shell, 0, .644, 0, length + .012, .094, width + .011, deck ? gold : paper)
  if (deck) {
    k.add(shell, 0, 1.286, 0, length, .132, width, c.color, enamelPaint)
    if(!detail)k.add(shell, 0, 1.627, 0, length - .028, .57, width - .024, pane, smokedGlass)
  }
  k.add(shell, 0, roof - .065, 0, length - .008, .087, width - .006, c.shuttle ? gold : frame)
  k.add(shell, 0, roof, 0, length, .125, width, cream, enamelPaint)
  k.add(shell, -length * .18, roof + .092, 0, length * .32, .103, width * .64, silver, 49)

  if (c.shuttle) {
    // Leave the front and rear boarding doors free of the side lettering.
    for (const s of [-1, 1]) {
      const x = s > 0 ? .315 : 0, w = s > 0 ? 1.49 : 1.74
      k.box(x, .489, s * (z + .003), w + .061, .206, .028, blue)
      sign(k, x, .489, s * (z + .02), w, .196, blue, airport, s > 0 ? 0 : pi)
    }
  }
  if (close || c.shuttle) {
    const y = deck ? 1.28 : roof - .184
    const label = c.shuttle ? labels.indexOf('A1') : deck ? tour : mini ? north : coast
    const h = mini ? .166 : .185
    k.box(front - .008, y, 0, .073, h, width * .704, frame)
    k.add('plane', front + .031, y, 0, c.shuttle ? .32 : width * .635, h * .85,
      1, frame, [5, label, labels.length, c.shuttle ? .42 : 1], pi / 2)
    for (const s of [-1, 1])
      k.box(front + .028, y, s * width * .329, .009, .019, .024, gold, marker)
  }
  if (!close) return

  // Keep the driver's side window and the occupied passenger window clear.
  if(!detail)for (const f of mini ? [-.253, .008, .243] : [-.239, -.016, .168, .322])
    k.box(f * length, (lip + .741) / 2, 0, .037, lip - .685, width - .003, frame)
  if (deck) {
    if(!detail)for (let i = -2; i <= 2; i++) k.box(i * .69, 1.615, 0, .034, .563, width - .003, 0x411f2a)
    k.add('round', 0, 1.313, 0, length + .005, .024, width + .005, gold)
  }
  if (mini) doors(k, .393, .57, lip, z)
  else {
    doors(k, -.19 * length, .489, lip, z)
    doors(k, .416 * length, .32, lip, z)
  }

  for (const s of [-1, 1]) {
    // A pair of resting wipers follow the windscreen sill.
    const p = s * .243
    k.rod(front - .007, .745, p - .134, front - .007, .816, p + .044, .016, frame, 0, 'b')
    k.box(front - .003, .82, p, .018, .016, .294, frame)
    k.rod(front - .193, lip - .052, s * (z - .041),
      front - .102, lip - .089, s * (z + .038), .025, frame, 0, 'b')
    k.add('round', front - .1, lip - .169, s * (z + .038), .062, .163, .076, frame)
    k.box(front - .132, lip - .168, s * (z + .038), .006, .128, .056, silver)
    // Twin ventilators are recessed into the rooftop equipment cover.
    const x = -.18 * length + s * length * .071
    k.cyl(x, roof + .144, 0, .319, .015, inkBlue)
    k.add('pole', x, roof + .153, 0, .25, .009, .25, iron)
    k.box(-front + .003, .795, s * .388, .028, .065, .064, 0xd94234, marker)
  }
  for (let j = 0; j < 3; j++)
    k.box(-front - .007, .415 + j * .05, 0, .019, .022, width * .468, frame)
}
