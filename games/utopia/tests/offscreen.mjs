import { planServices } from '../src/civicPanel.ts'
import { LocalShade } from '../src/localShade.ts'
import { roomDaylight, roomUniforms, setRoomLights, petPatch } from '../src/roomLight.ts'
import { wetProjection } from '../src/wetStreet.ts'
import { meshData } from './meshData.mjs'
import { endianness } from 'node:os'

// Use the same float32 inputs as WebGL. Expanding every scalar to decimal
// JSON can exceed V8's single-string limit on a fully populated reef.
const nativeLE = endianness() === 'LE'
function packed(values) {
  const f = new Float32Array(values)
  for (let i = 0; i < f.length; i++) {
    if (!Number.isFinite(f[i])) throw Error('Invalid offscreen attribute at ' + i)
    if (f[i] === 0) f[i] = 0 // Match JSON's unsigned zero.
  }
  const bytes = Buffer.from(f.buffer)
  return (nativeLE ? bytes : bytes.swap32()).toString('base64')
}
// Headless geometry / shader regression input. This does not require a browser or DOM.
import { reefArt } from '../src/oceanArt.ts'
import { flightAt } from '../src/flights.ts'
import { coastTexture, waterGrid, reflectCamera, wakeTrack } from '../src/water.ts'
import fs from 'node:fs'
import * as T from 'three'
import { bedCamera, bedView } from '../src/refraction.ts'
import { Kit, shapes, labels, bedLayer } from '../src/kit.ts'
import { sample } from '../src/city.ts'
import { landscape } from '../src/landscape.ts'
import { building } from '../src/architecture.ts'
import { Simulation } from '../src/simulation.ts'
import { through } from '../src/express.ts'
import { move } from '../src/motion.ts'
import { BlockGrid } from '../src/street.ts'
import { CameraRig } from '../src/camera.ts'
import * as shaders from '../src/shaders.ts'
const t0 = performance.now()
const w = new Simulation(sample()),
  stat = new Kit(new T.ShaderMaterial(), false, true),
  dyn = new Kit(stat.material, true)
if (process.argv.slice(2).some(n=>/^inside-(6400[789]|64010)$/.test(n))) w.connect(planServices(w))
landscape(stat)
const blocks = new BlockGrid(stat)
for (const l of w.lots) building(stat, l)
stat.flush()
const width = Number(process.env.FRAME_W || 1152),
  height = Math.round(width * 0.5625)
const rig = new CameraRig(new T.PerspectiveCamera(39, width / height, 0.16, 2100))
rig.blocks = blocks
globalThis.innerHeight = height
globalThis.innerWidth = width
const cam = rig.cam
const dir = process.env.OUTPUT || 'shots'
fs.mkdirSync(dir, { recursive: true })
const coast = coastTexture()
fs.writeFileSync(dir + '/coast.raw', coast.image.data)
const water = waterGrid().toNonIndexed()
fs.writeFileSync(dir + '/water.raw', new Uint8Array(water.getAttribute('position').array.buffer))
let reef
function record(name, hour = 15.13) {
  cam.updateMatrixWorld()
  move(dyn, w, cam, rig.street)
  const diving=cam.position.y< -1&&w.rides.mode==='dive'
  const fixed=diving?reef:stat
  fixed.detail(cam.position,150)
  const fr = new T.Frustum().setFromProjectionMatrix(
    new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
  )
  const mirror = cam.clone(),
    mirrorPV = reflectCamera(cam, mirror).toArray()
  const bed=bedCamera(), field=new T.Vector4(), bedParams=new T.Vector4()
  bedView(cam,bed,field,bedParams,2048)
  const bedFrustum=new T.Frustum().setFromProjectionMatrix(
    new T.Matrix4().multiplyMatrices(bed.projectionMatrix,bed.matrixWorldInverse))
  const mirrorFrustum = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().fromArray(mirrorPV))
  const m = cam.matrixWorldInverse.toArray(),
    proj = cam.projectionMatrix.toArray(),
    eye = cam.position.toArray()
  const sun = new T.Vector3(
    Math.cos(((hour - 6) * Math.PI) / 12),
    Math.max(0.18, Math.sin(((hour - 6) * Math.PI) / 12) * 1.4 + 0.22),
    Math.sin(((hour - 6) * Math.PI) / 12 + 0.83) * 0.52 + 0.55,
  ).normalize()
  const l = new T.OrthographicCamera(-600, 600, 510, -510, 1, 1540)
  l.position.copy(sun).multiplyScalar(741)
  l.position.x += 48
  l.position.z -= 217
  l.lookAt(48, 0, -217)
  l.updateMatrixWorld()
  const pv = new T.Matrix4().multiplyMatrices(l.projectionMatrix, l.matrixWorldInverse).toArray()
  const kinds = new Set()
  const meshes = []
  let n = 0
  for (const k of [fixed, dyn])
    for (const b of k.buckets.values()) {
      if (!b.mesh || b.mesh.count === 0 || !b.mesh.visible) continue
      const show = k === dyn || (!cam.userData.closedRoom && fr.intersectsObject(b.mesh))
      if (show) n += b.mesh.count
      // Only LOD replacements carry a shape key as their name. Detailed
      // castings can have a descriptive name shared by several meshes.
      const renderedKind = b.mesh.geometry === b.full ? b.kind : b.mesh.geometry.name
      kinds.add(renderedKind)
      meshes.push({
        kind: renderedKind,
        mat: packed(b.mat.slice(0, b.mesh.count * 16)),
        col: packed(b.col.slice(0, b.mesh.count * 3)),
        fx: packed(b.fx.slice(0, b.mesh.count * 4)),
        show,
        below: k===dyn?b.mesh.layers.isEnabled(bedLayer):bedFrustum.intersectsObject(b.mesh),
        reflect: !b.near && (k === dyn || mirrorFrustum.intersectsObject(b.mesh)),
        static: k === fixed,
        leaf: k === dyn && k.swaying.includes(b) && b.mesh.material.side === T.DoubleSide,
      })
    }
  const geo = {}
  for (const id of kinds) {
    geo[id] = meshData(shapes[id]).map(packed)
  }
  const indoor = rig.street?.building || w.rooms.watching?.visit?.l
  const unit = rig.street?.unit ?? w.rooms.watching?.visit?.unit ?? 0
  const lamps = roomUniforms()
  setRoomLights(lamps, indoor, unit)
  petPatch(lamps.petPatch.value, indoor && !rig.street?.upstairs && !w.rooms.watching?.visit?.floor
    ? w.pets.at(indoor,unit) : undefined)
  roomDaylight(lamps, hour*60, [0,.36,.67,1,.18][w.weather])
  const shade = new LocalShade()
  shade.resize(2,4096)
  shade.aim(cam,sun,lamps.roomFrame.value,lamps.roomExtent.value,lamps.roomWindow.value,
    hour>6&&hour<18 ? 1 : 0,true,!!cam.userData.closedRoom,diving)
  const up = new T.Vector3(), lens = new T.Vector2()
  wetProjection(cam, up, lens)
  const file = process.env.OUTPUT || 'shots'
  fs.mkdirSync(file, { recursive: true })
  fs.writeFileSync(
    file + '/' + name + '.json',
    JSON.stringify({
      width,
      mirrorPV, mirrorClip:[mirror.near,mirror.far],
      field:field.toArray(),bedParams:bedParams.toArray(),
      bedEye:bed.position.toArray(),bedView:bed.matrixWorldInverse.toArray(),bedProj:bed.projectionMatrix.toArray(),
      reflectionEye: mirror.position.toArray(),
      wetUp: up.toArray(), wetLens: lens.toArray(),
      diving, contactParams: shade.params.toArray(), contactPV: shade.projection.toArray(), enclosed: !!cam.userData.closedRoom,
      petPatch: lamps.petPatch.value.toArray(),
      roomWindow: lamps.roomWindow.value.toArray(), roomSun: lamps.roomSun.value.toArray(),
      roomFrame: lamps.roomFrame.value.toArray(), roomExtent: lamps.roomExtent.value.toArray(),
      roomBulbs: lamps.roomBulbs.value.flatMap(lamp => lamp.toArray()),
      terrace: indoor ? (w.rooms.light(indoor, unit, w.minutes) ? 2 : 3)
        : rig.street?.hall || (w.trip.owner === rig.following && w.trip.indoor) ? 2 : rig.seat ? 1 : 0,
      reflectionView: mirror.matrixWorldInverse.toArray(),
      jets: [0, 1].flatMap((i) => {
        const f = flightAt(w.t, i)
        return [f.x, f.z, f.y, f.yaw]
      }),
      traffic: wakeTrack(w.t).flatMap((v) => v.toArray()),
      t: w.t,
      rain: [0, 0.36, 0.67, 1, 0.18][w.weather],
      height,
      labels,
      eye,
      m,
      proj,
      pv,
      sun: sun.toArray(),
      geo,
      meshes,
      hour,
      shaders,
      inside: !!rig.street?.building || !!w.rooms.watching || !!rig.street?.hall || w.trip.indoor,
      fp: !!rig.street || !!w.rooms.watching,
      focus: rig.now.d,
      nearClip: cam.near,
    }),
  )
  console.log(name, n, 'visible parts')
}
const list = process.argv.slice(2)
for (const name of list) {
  rig.reset()
  rig.update(0, w, true)
  if (name.endsWith('plan')) rig.goal = { x: -2, z: -56, y: 0, d: 471, pitch: 1.552, yaw: 0 }
  if (name.endsWith('sweep')) rig.goal = { x: 21, z: 37, y: 4, d: 166, pitch: 0.615, yaw: 0.229 }
  if (name.endsWith('eastend')) rig.goal = { x: 91, z: -107, y: 4, d: 198, pitch: 0.878, yaw: 0.17 }
  if (name.endsWith('round')) rig.goal = { x: -90, z: -16, y: 1, d: 37, pitch: 0.95, yaw: 0.526 }
  if (name.endsWith('grove')) rig.goal = { x: -101, z: 13, y: 2, d: 76, pitch: 0.72, yaw: 0.62 }
  if (name === 'moon' || name === 'moonlight' || name === 'golden') rig.fly(14)
  if (name === 'rotary') rig.fly(15)
  if (name === 'turning') rig.goal = { x: -106, y: 1, z: 29, d: 74, pitch: 1.16, yaw: 0.32 }
  if (name === 'boardwalk') rig.goal = { x: -90, y: 2, z: 30, d: 35, pitch: 0.79, yaw: 1.12 }
  if (name === 'coastdrive') rig.explore(w).drive(w.cars[6])
  if (name === 'interchange') rig.fly(6)
  if (['cbd', 'dusk', 'citynight', 'midnight', 'bluehour'].includes(name)) rig.fly(9)
  if (name === 'sunset') rig.fly(10)
  if (name === 'inlet') rig.fly(11)
  if (name === 'forest') rig.goal = { x: -195, z: 20, y: 5, d: 59, pitch: 0.31, yaw: 0.74 }
  if (name === 'beach') rig.goal = { x: 85, z: 80, y: 1.6, d: 17, pitch: 0.14, yaw: -1.2 }
  if (name === 'waterfront') rig.goal = { x: 99, z: -42, y: 3, d: 54, pitch: 0.25, yaw: 1.39 }
  if (name === 'boulevard') rig.goal = { x: -44, z: 36.7, y: 2.1, d: 14, pitch: 0.099, yaw: 0.12 }
  if (name.startsWith('inside-')) rig.explore(w).arrive(w.lots.find((l) => l.id === +name.split('-')[1]))
  if (name.startsWith('lot-')) {
    const lot = w.lots.find((l) => l.id === Number(name.split('-')[1]))
    rig.focus(lot)
    rig.frameLot(lot, w.lots)
  }
  if (name === 'homes') rig.goal = { x: 89, y: 9, z: -53, yaw: -0.52, pitch: 0.31, d: 63 }
  if (name === 'ferry' || name === 'after' || name === 'drizzle' || name === 'port')
    rig.goal = { x: -32, y: 6, z: 62, yaw: 0.31, pitch: 0.145, d: 66 }
  if (name === 'sand') rig.goal = { x: 101, y: 0, z: 85, yaw: -0.64, pitch: 0.48, d: 42 }
  if (name === 'street') rig.fly(2)
  if (name === 'wake' || name === 'wake2')
    rig.goal = { x: -32, y: 0.1, z: 120, yaw: 1.04, pitch: 0.48, d: 30 }
  if (name === 'shore') rig.goal = { x: 12, y: 6, z: -3, yaw: 1.41, pitch: 0.2, d: 70 }
  w.weather = name === 'drizzle' ? 3 : name.startsWith('rain-') ? 2 : 0
  w.t = name === 'wake2' ? 1.6 : 0
  if (name === 'alps') rig.goal = { x: -20, y: 46, z: -258, d: 345, pitch: 0.25, yaw: -0.11 }
  if (name === 'mount') rig.goal = { x: -184, y: 19, z: -110, d: 134, pitch: 0.58, yaw: 0.85 }
  if (name === 'gondola') rig.goal = { x: -171.5, y: 36, z: -98, d: 29, pitch: 0.17, yaw: -0.27 }
  if (name === 'farm') rig.goal = { x: -309, y: 2, z: 0, d: 128, pitch: 0.69, yaw: 0.55 }
  if (name === 'windmill') rig.goal = { x: -271, y: 4, z: -7, d: 38, pitch: 0.28, yaw: 0.68 }
  if (name === 'play') rig.goal = { x: 104, y: 1, z: 99, d: 98, pitch: 0.73, yaw: 0.24 }
  if (name === 'pony') rig.goal = { x: 79, y: 3, z: 103, d: 29, pitch: 0.28, yaw: 0.43 }
  if (name === 'bump') rig.goal = { x: 115, y: 0, z: 102, d: 39, pitch: 1.13, yaw: 0 }
  if (name === 'atlasview') rig.goal = { x: 63, y: 0, z: -56, d: 794, pitch: 1.51, yaw: 0 }
  if (name === 'max') rig.goal = { x: 73, y: 1, z: -63, d: 794, pitch: 0.53, yaw: 0.23 }
  if (name === 'central' || name === 'centralSun' || name === 'centralClose') {
    w.setTime(481)
    for (let i = 0; i < 200; i++) {
      w.step(0.2)
      if (w.trains.some((t) => t.north && t.station === 4 && t.hold > 0 && t.hold < 1.76)) break
    }
    rig.goal =
      name === 'centralClose'
        ? { x: 16.9, y: 5.71, z: -14.85, d: 36.3, pitch: 0.394, yaw: -0.958 }
        : { x: 18.86, y: 4.02, z: -16, d: 41.2, pitch: 0.25, yaw: -0.84 }
  }
  if (name === 'escalator' || name === 'stationElevator' || name === 'stationHall') {
    const v = rig.explore(w)
    v.rideStation({ id: 20, station: 4 }, true, name === 'stationElevator')
    for (let i = 0; i < 1520 && v.guide; i++) {
      w.t += 1 / 45
      v.step(1 / 45, new Set())
      if (
        (name === 'stationElevator' && v.guide?.body.action === '等候直梯') ||
        (name === 'stationHall' && v.y < 8.56) ||
        (name === 'escalator' && v.y < 7.73)
      )
        break
    }
  }
  if (name === 'centralEast') rig.goal = { x: 20.5, y: 6.05, z: -16, d: 36, pitch: 0.31, yaw: 1.2 }
  if (name === 'sakura') rig.goal = { x: -29.8, z: -58.4, y: 3.3, d: 8, pitch: 0.041, yaw: -1.19 }
  if (name === 'blossoms') rig.goal = { x: 43.35, z: -77, y: 2.19, d: 9, pitch: 0.097, yaw: 0.53 }
  if (name === 'mapleLeaves') rig.goal = { x: 48.6, z: -477.7, y: 4.34, d: 10.93, pitch: 0.012, yaw: 2.631 }
  if (name === 'mapleGrove') rig.goal = { x: 41, z: -467, y: 3.35, d: 35, pitch: 0.493, yaw: -0.1 }
  if (name === 'centralExit') rig.goal = { x: 11, y: 3.1, z: -19, d: 16, pitch: 0.085, yaw: -0.26 }
  if (name === 'centralPlan') rig.goal = { x: 18, y: 1, z: -16, d: 62, pitch: 1.54, yaw: 0 }
  if (name === 'northExit') rig.goal = { x: 60, y: 6.5, z: -324, d: 59, pitch: 0.41, yaw: -0.77 }
  if (name === 'airportstation') rig.goal = { x: 264, y: 4, z: -16, d: 61, pitch: 0.42, yaw: -0.78 }
  if (name === 'four') rig.goal = { x: 398, y: 0, z: -5, d: 397, pitch: 1.15, yaw: 1.54 }
  if (name === 'airport') rig.fly(5)
  if (name === 'islet') rig.fly(13)
  if (['apron', 'nightport'].includes(name)) rig.fly(12)
  if (name === 'airbridge') rig.goal = { x: 207, y: 3, z: 8, d: 85, pitch: 0.4, yaw: -0.96 }
  if (name === 'tarmac') rig.goal = { x: 315, y: 2, z: -4, d: 17, pitch: 0.158, yaw: -0.655 }
  if (name === 'terminal') rig.goal = { x: 284, y: 3, z: -16, d: 32, pitch: 0.176, yaw: -0.925 }
  if (name === 'takeoff' || name === 'landing' || name.startsWith('air-')) {
    w.t = name === 'takeoff' ? 5.15 : name === 'landing' ? 74.45 : +name.slice(4)
    rig.airwatch = true
  }
  if (/^(face|rain|side)-/.test(name)) {
    const actor = w.people[+name.split('-')[1]]
    rig.portrait(actor, w.weather)
    if (name.startsWith('side-')) rig.offset = Math.PI + 1.99
  }
  if (name === 'new') rig.fly(7)
  if (name === 'library') rig.fly(8)
  if (name === 'books' || name === 'read') rig.explore(w).arrive(w.lots.find((l) => l.kind === 'library'))
  if (name === 'cafe' || name === 'sit') rig.explore(w).arrive(w.lots.find((l) => l.id === 19))
  if (name === 'sit' || name === 'read') rig.street.sit()
  if (name === 'driver')
    rig.explore(w).drive(w.cars.find((c) => through(c.from, c.to) && c.from.x === -120) || w.cars[0])
  if (name === 'ramp') rig.explore(w).drive(w.cars[2])
  if (name === 'walk') rig.explore(w).walk({ x: -37, z: 41 })
  if (name === 'night') rig.fly(6)
  if (name === 'world') rig.fly(22)
  if (name === 'transfer') {
    for (let j = 0; j < 80 && !w.trains[1].hold; j++) w.step(0.1)
    rig.goal = { x: 264, y: 4.6, z: -16, d: 55, pitch: 0.32, yaw: -0.91 }
  }
  if (name === 'lookout') rig.goal = { x: 96, y: 1, z: -40, d: 794, pitch: 0.617, yaw: 0.044 }
  if (name === 'range') rig.goal = { x: -14, y: 15, z: -104, d: 362, pitch: 0.325, yaw: 0.067 }
  if (name === 'tide') rig.goal = { x: 96, y: 6, z: 100, d: 81, pitch: 0.243, yaw: 0.19 }
  if (name === 'orchard') rig.goal = { x: -302, y: 2, z: 15, d: 65, pitch: 0.45, yaw: 0.54 }
  if (name === 'harbor') rig.fly(23)
  if (name === 'outbound') {
    w.t = 20
    rig.goal = { x: 389, y: 67, z: -395, d: 124, pitch: 0.24, yaw: -0.46 }
  }
  if (name === 'sunpark') rig.fly(19)
  if (name === 'farmer') {
    const p = w.people.find((p) => p.farm === 1)
    rig.focus(p)
    rig.goal.d = 6
  }
  if (name.startsWith('play-')) {
    const mode = name.split('-')[1]
    if (mode === 'lift') w.t = 9
    rig.startActivity(mode, w)
    if (mode === 'climb') w.rides.distance = Number(name.split('-')[2])
    if (mode === 'lift') w.rides.cabin = 0
  }
  if (name.startsWith('rope-')) {
    w.t = +name.split('-')[1]
    rig.startActivity('lift', w)
    w.rides.cabin = 0
  }
  const quarter = w.lots.find((l) => l.kind === name)
  if (quarter)
    rig.goal = {
      x: quarter.x,
      z: quarter.z,
      y: 3,
      d: name === 'lake' ? 48 : 45,
      pitch: name === 'lake' ? 0.72 : 0.59,
      yaw: (quarter.axis ?? (name === 'depot' ? 1.57 : 0)) + 0.44,
    }
  if (name === 'line') rig.goal = { x: 21, z: -16, y: 9.5, d: 64, pitch: 0.34, yaw: 1.02 }
  if (name === 'riverline') rig.goal = { x: 60, z: -421, y: 9.5, d: 68, pitch: 0.37, yaw: 1.02 }
  if (name === 'rush') {
    w.setTime(450)
    for (let i = 0; i < 35; i++) w.step(0.2)
    rig.goal = { x: 21, z: -30, y: 10, d: 58, pitch: 0.275, yaw: 1.31 }
  }
  if (name === 'oldtown') {
    const l = w.lots.find((l) => l.kind === 'market')
    w.setTime(615)
    rig.goal = { x: l.x, z: l.z, y: 2.5, d: 23, pitch: 0.16, yaw: l.axis + 0.042 }
  }
  if (name === 'utopia') {
    w.setTime(1044)
    for (let i = 0; i < 49; i++) w.step(0.2)
    rig.goal = { x: 60, z: -437, y: 10, d: 60, pitch: 0.276, yaw: 0.94 }
  }
  if (name === 'north') rig.fly(26)
  if (name === 'ravine') rig.goal = { x: 52, z: -372, y: 1.5, d: 176, pitch: 0.47, yaw: -0.17 }
  if (name === 'brook') rig.goal = { x: 117, z: -285, y: 2, d: 90, pitch: 0.54, yaw: -0.71 }
  if (name === 'maples') rig.goal = { x: -149, z: -420, y: 1, d: 89, pitch: 0.61, yaw: 0.62 }
  if (['villaIn', 'loft', 'rowIn', 'clinic', 'rowB', 'dinner'].includes(name)) {
    const l = w.lots.find(
      (l) =>
        l.kind === (name === 'clinic' ? 'clinic' : name.startsWith('row') ? 'flats' : 'villa') && !l.growth,
    )
    const v = rig.explore(w)
    v.arrive(l, name === 'rowB' ? 1 : 0)
    if (name === 'loft') v.stairs()
    if (name === 'dinner') v.sit()
  }
  if (name === 'hall') rig.explore(w).terminal()
  if (name === 'shipgate' || name === 'stationwait' || name === 'triphall') {
    if (!w.trip.owner) w.trip.start(w)
    const phase = name === 'shipgate' ? 'gate' : name === 'stationwait' ? 'wait' : 'bridge'
    for (let j = 0; j < 1900 && w.trip.phase !== phase; j++) w.step(0.25)
    if (w.trip.phase !== phase) throw new Error('transfer missed')
    if (phase === 'bridge') w.step(10)
    rig.focus(w.trip.owner)
  }
  if (name === 'barista') rig.focus(w.people.find((p) => p.job === '咖啡师'))
  if (name === 'cafeRain') {
    w.weather = 3
    rig.explore(w).arrive(w.lots.find((l) => l.id === 19))
    rig.street.sit()
  }
  const v1 = {
    works: [424, 2, -327, 204, 0.846, -0.4],
    assembly: [394, 1.4, -359, 56, 0.6, 0.43],
    machine: [394, 1.1, -348, 8, 0.33, 0.51],
    lounge: [476, 1, -292, 24, 0.49, 0.53],
    spa: [474.2, 0.9, -293, 4.41, 0.25, 0.43],
    pier: [153, 4, 153, 203, 0.71, 0.29],
    coaster: [191, 8, 122, 72, 0.37, -0.38],
    wheel: [101, 10, 160, 56, 0.21, 0.53],
    south: [144, 3, 153, 271, 0.88, 0.03],
    charge: [-58, 1, -322, 23, 0.4, 0.32],
  }[name]
  if (['dive', 'ski', 'surf', 'swing', 'ship', 'pilot'].includes(name)) {
    rig.startActivity(name === 'pilot' ? 'coaster' : name, w)
    if (name === 'pilot') w.t = 13
    for (let s = 0; s < 40; s++) {
      w.t += 0.04
      rig.update(0.04, w, true)
    }
    if(name==='dive'&&!reef){
      reef=new Kit(stat.material,false,true)
      reefArt(reef)
      reef.flush()
    }
  }
  if (name === 'nightFloor') rig.goal = { x: 390, y: 1.5, z: -358, d: 35, pitch: 0.43, yaw: 0.46 }
  if (name === 'baywide') rig.goal = { x: 159, z: 136, y: 7, d: 172, pitch: 0.46, yaw: 0.52 }
  if (name === 'hangar') rig.goal = { x: 393, y: 1.4, z: -359, d: 48, pitch: 0.49, yaw: 0.4 }
  if (name === 'link') rig.goal = { x: 310, y: 0, z: -323, d: 93, pitch: 1.04, yaw: -0.11 }
  if (name === 'worker') {
    w.supply.state.time = 155
    w.supply.state.productionTime = 155
    rig.goal = { x: 391, y: 1, z: -348.48, d: 5.6, pitch: 0.25, yaw: 1.21 }
  }
  if (name === 'eveningPark') rig.goal = { x: 151, z: 139, y: 7, d: 148, pitch: 0.45, yaw: 0.345 }
  if (name === 'docking') {
    const car = w.fleet.cabs[0]
    rig.goal = { x: car.x, y: 0.85, z: car.z, d: 6.3, pitch: 0.42, yaw: car.a + 0.28 }
  }
  if (name === 'drive') rig.focus(w.cars[0])
  if (v1) {
    const [x, y, z, d, pitch, yaw] = v1
    rig.goal = { x, y, z, d, pitch, yaw }
  }
  if (name === 'rows') rig.fly(27)
  if (name === 'villas' || name === 'villasunset') rig.fly(28)
  if (name === 'valley') rig.goal = { x: -22, z: -386, y: 0, d: 583, pitch: 1.266, yaw: 0.1 }
  if (name === 'terrace') rig.goal = { x: -60, z: -328, y: 1.5, d: 72, pitch: 0.64, yaw: 0.16 }
  if (name === 'baypark') rig.goal = { x: 138, z: 29, y: 0.4, d: 30, pitch: 0.92, yaw: 1.35 }
  if (name === 'cedars') rig.goal = { x: -226, z: -415, y: 3, d: 100, pitch: 0.48, yaw: 0.35 }
  if (name === 'growth') rig.focus(w.lots.find((l) => l.growth))
  rig.update(0, w, true)
  record(
    name,
    name === 'midnight'
      ? 1.5
      : name === 'bluehour' || name === 'cafeRain'
        ? 18.65
        : [
              'night',
              'citynight',
              'port',
              'nightport',
              'moonlight',
              'sunpark',
              'eveningPark',
              'nightFloor',
            ].includes(name)
          ? 20.1
          : ['utopia', 'centralSun', 'dusk', 'after', 'sunset', 'villasunset', 'golden', 'tide'].includes(
                name,
              )
            ? 17.72
            : 15.13,
  )
}
console.log('total', Math.round(performance.now() - t0), 'ms')
