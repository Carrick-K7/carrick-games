import { planServices } from '../src/civicPanel.ts'
import { meshData } from './meshData.mjs'
// Export the production model, camera, shadows and shader programs for headless QA.
import fs from 'node:fs'
import { labels, shapes } from '../src/kit.ts'
import { sample } from '../src/city.ts'
import { Simulation } from '../src/simulation.ts'
import { Section } from '../src/sectionView.ts'
import { roomsOf } from '../src/sectionRooms.ts'
import { isCoffee } from '../src/designs.ts'
import * as shaders from '../src/sectionShaders.ts'
fs.mkdirSync('shots', { recursive: true })
const world = new Simulation(sample(), Number(process.env.MINUTE || 1016))
if (process.argv.slice(2).some(n=>/^(hospital|police|school|fire)(-|$)/.test(n))) world.connect(planServices(world))
for (let i = 0; i < 90; i++) world.step(0.15)
const width = Number(process.env.FRAME_W || 1280),
  height = Number(process.env.FRAME_H || Math.round((width * 9) / 16))
for (const name of process.argv.slice(2)) {
  const [kind, f, j, r, wall, style] = name.split('-')
  const lots = world.lots.filter(
    (l) => roomsOf(l).length && (kind === 'cafe' || kind === 'cafe19' ? isCoffee(l) : kind === l.kind),
  )
  const l = kind === 'cafe19' ? lots.find(l => l.id === 19) : lots.sort(
    (a, b) => (world.rooms.blocks.get(b.id)?.size ?? 0) - (world.rooms.blocks.get(a.id)?.size ?? 0),
  )[0]
  if (!l) throw Error(kind)
  if (style !== undefined) l.design = Number(style)
  const v = new Section(l, Number(j || 0), Number(f || 0))
  v.turn = Number(r || 0)
  v.low = wall === 'short'
  v.plan = wall === 'top'
  v.prepare(world, 0, width, height, true)
  const geo = {},
    meshes = []
  for (const k of [v.ground, v.model, v.peopleKit])
    for (const b of k.buckets.values()) {
      if (!b.mat.length) continue
      if (!geo[b.kind]) {
        geo[b.kind] = meshData(shapes[b.kind])
      }
      meshes.push({ kind: b.kind, mat: b.mat, col: b.col, fx: b.fx, shadow: k !== v.ground })
    }
  const d = {
    geo,
    meshes,
    labels,
    shaders,
    width,
    height,
    viewMatrix: v.cam.matrixWorldInverse.toArray(),
    projectionMatrix: v.cam.projectionMatrix.toArray(),
    lightPV: v.u.lightPV.value.toArray(),
    span: v.u.span.value.toArray(),
    day: v.u.day.value,
    skyCycle: v.u.skyCycle.value.toArray(),
    lamps: v.u.lamps.value,
    roomWindow: v.u.roomWindow.value.toArray(), roomSun: v.u.roomSun.value.toArray(),
    petPatch: v.u.petPatch.value.toArray(),
    roomFrame: v.u.roomFrame.value.toArray(),
    roomExtent: v.u.roomExtent.value.toArray(),
    roomBulbs: v.u.roomBulbs.value.flatMap(light => light.toArray()),
    pixelSize: v.u.pixelSize.value,
    pixel: v.output.pixel.value.toArray(),
    perPixel: v.output.perPixel.value,
    rangeZ: v.output.rangeZ.value,
  }
  fs.writeFileSync('shots/room-' + name + '.json', JSON.stringify(d))
  console.log(
    name,
    l.id,
    v.people.length,
    meshes.reduce((s, m) => s + m.mat.length / 16, 0),
  )
  v.dispose()
}
