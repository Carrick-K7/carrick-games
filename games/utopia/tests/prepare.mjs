import { reefArt } from '../src/oceanArt.ts'
import { coastTexture, waterGrid } from '../src/water.ts'
// Measures CPU scene setup, simulation and dynamic mesh preparation. No GPU or display timing.
import * as T from 'three'
import { Kit } from '../src/kit.ts'
import { landscape } from '../src/landscape.ts'
import { building } from '../src/architecture.ts'
import { CameraRig } from '../src/camera.ts'
import { Simulation } from '../src/simulation.ts'
import { sample } from '../src/city.ts'
import { move } from '../src/motion.ts'
import { BlockGrid } from '../src/street.ts'
globalThis.innerWidth = 1920
globalThis.innerHeight = 1080
const mat = new T.ShaderMaterial(),
  map = new Kit(mat, false, true),
  city = new Kit(mat, false, true),
  live = new Kit(mat, true),
  growing = new Kit(mat, false, true)
const start = performance.now()
const water = waterGrid(),
  bank = coastTexture()
const rig = new CameraRig(new T.PerspectiveCamera(39, 16 / 9, 0.16, 2100))
const w = new Simulation(sample())
landscape(map)
rig.blocks = new BlockGrid(map)
for (const l of w.lots) building(l.growth ? growing : city, l)
city.flush()
growing.flush()
rig.update(0, w, true)
move(live, w, rig.cam, null)
const buildTime = performance.now() - start
let revision = w.revision
function frame() {
  const t = performance.now()
  w.step(1 / 60)
  if (w.revision !== revision) {
    growing.reset()
    for (const l of w.lots) if (l.growth) building(growing, l)
    growing.flush()
    revision = w.revision
  }
  rig.update(1 / 60, w)
  if (rig.cam.position.y < -1) reef.detail(rig.cam.position, 150)
  if (!rig.cam.userData.closedRoom) for (const kit of [map, city, growing]) kit.detail(rig.cam.position, 150)
  move(live, w, rig.cam, rig.street)
  return performance.now() - t
}
const reef = new Kit(mat, false, true)
const cameras = {}
for (const view of [
  'bay',
  'north',
  'walk',
  'cafe',
  'portrait',
  'airport',
  'runway',
  'islet',
  'farm',
  'summit',
  'park',
  'bird',
  'valley',
  'rows',
  'villas',
  'villaRoom',
  'library',
  'clinic',
  'assembly',
  'parkSouth',
  'machine',
  'dive',
  'terminal',
]) {
  if (view === 'assembly' || view === 'parkSouth' || view === 'machine' || view === 'dive') {
    rig.stop()
    if (view === 'assembly') rig.goal = { x: 394, y: 1.4, z: -359, d: 56, pitch: 0.6, yaw: 0.43 }
    if (view === 'parkSouth') rig.goal = { x: 153, y: 4, z: 153, d: 203, pitch: 0.71, yaw: 0.29 }
    if (view === 'machine') rig.startActivity('robot', w)
    if (view === 'dive') {
      reefArt(reef)
      reef.flush()
      rig.startActivity('dive', w)
    }
  }
  if (view === 'terminal') rig.explore(w).terminal()
  if (['library', 'villaRoom', 'clinic'].includes(view))
    rig.explore(w).arrive(w.lots.find((l) => l.kind === (view === 'villaRoom' ? 'villa' : view)))
  if (view === 'farm') rig.fly(16)
  if (view === 'summit') rig.startActivity('lift', w)
  if (view === 'park') rig.startActivity('bumper', w)
  if (view === 'bird') rig.fly(22)
  if (view === 'valley') rig.fly(26)
  if (view === 'rows') rig.fly(27)
  if (view === 'villas') rig.fly(28)
  if (view === 'airport') rig.fly(5)
  if (view === 'runway') {
    rig.stop()
    rig.airwatch = true
  }
  if (view === 'islet') rig.fly(13)
  if (view === 'portrait') rig.portrait(w.people[23], w.weather)
  if (view === 'north') rig.fly(6)
  if (view === 'walk') rig.explore(w).walk({ x: -37, z: 41 })
  if (view === 'cafe') rig.explore(w).arrive(w.lots.find((l) => l.id === 19))
  rig.update(0, w, true)
  for (let i = 0; i < 90; i++) frame()
  const ms = Array.from({ length: 360 }, frame).sort((a, b) => a - b)
  const dyn = Array.from(live.buckets.values()).reduce((s, b) => s + (b.mesh?.count ?? 0), 0)
  const proj = new T.Matrix4().multiplyMatrices(rig.cam.projectionMatrix, rig.cam.matrixWorldInverse)
  const frustum = new T.Frustum().setFromProjectionMatrix(proj)
  let batches = 0,
    faces = 0
  for (const kit of rig.cam.position.y < -1
    ? [reef, live]
    : rig.cam.userData.closedRoom
      ? [live]
      : [map, city, growing, live])
    for (const { mesh } of kit.buckets.values()) {
      if (!mesh || !mesh.count || !mesh.visible || (mesh.frustumCulled && !frustum.intersectsObject(mesh)))
        continue
      batches++
      faces += (mesh.count * (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count)) / 3
    }
  cameras[view] = {
    batches,
    faces,
    medianMs: +ms[180].toFixed(3),
    p95Ms: +ms[341].toFixed(3),
    dynamicParts: dyn,
  }
}
globalThis.gc?.()
const mem = process.memoryUsage()
const mb = (n) => +(n / 1048576).toFixed(1)
console.log(
  JSON.stringify(
    {
      node: process.version,
      waterTriangles: water.index.count / 3,
      shoreDataKiB: bank.image.data.length / 1024,
      sceneSetupMs: +buildTime.toFixed(1),
      heapUsedMiB: mb(mem.heapUsed),
      typedArraysMiB: mb(mem.arrayBuffers),
      cameras,
    },
    null,
    2,
  ),
)
