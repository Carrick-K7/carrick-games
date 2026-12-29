// Real controller, DOM and camera. Audio output and the GPU driver are stubbed.
import { parseHTML } from 'linkedom'
import * as T from 'three'
import { Blueprint } from '../src/blueprint.ts'
import { TrafficEditor } from '../src/trafficEditor.ts'
import assert from 'node:assert/strict'
import { softwarePresenter } from '../src/presentation.ts'

// The software compositor must leave room for the HUD without building up
// extra draws or skipping a frame.
{
  const paints = [], timers = [], stamps = []
  const after = softwarePresenter(
    (ms) => stamps.push(ms),
    (cb) => paints.push(cb),
    (cb, ms) => timers.push({ cb, ms }),
  )
  for (const elapsed of [7, 160, 177, 600, 10000, 16]) {
    const start = stamps.at(-1) ?? 0
    const seen = stamps.length
    after(start)
    assert.equal(paints.length, 1)
    paints.shift()(start + elapsed)
    if (elapsed > 160) {
      assert.equal(timers.length, 1)
      assert.equal(stamps.length, seen)
      const { cb, ms } = timers.shift()
      assert.equal(ms, Math.min(100, elapsed * 0.08))
      cb()
      assert.equal(paints.length, 1)
      paints.shift()(start + elapsed + ms + 6)
    }
    assert.equal(paints.length + timers.length, 0)
    assert.equal(stamps.length, seen + 1)
    assert.ok(stamps.at(-1) >= start + elapsed)
  }
  console.log('PASS software presentation yields after long frames and resumes once')
}
const { window, document } = parseHTML(
  '<html><body><canvas id="game"></canvas><main id="ui"></main></body></html>',
)
const mem = new Map()
Object.assign(globalThis, {
  window,
  document,
  location: { search: '' },
  innerWidth: 1400,
  innerHeight: 800,
  addEventListener: window.addEventListener.bind(window),
  localStorage: { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) },
})
const src = (id) => import('../src/' + id + '.ts')
const [
  { Game },
  { Interface },
  { Simulation },
  { CameraRig },
  { Kit },
  { landscape },
  { BlockGrid },
  { sample },
] = await Promise.all(['game', 'ui', 'simulation', 'camera', 'kit', 'landscape', 'street', 'city'].map(src))
const mat = new T.ShaderMaterial()
const kit = () => new Kit(mat, false, true)
const map = kit()
landscape(map)
const g = Object.create(Game.prototype)
let streetAttachments = 0
const cam = new T.PerspectiveCamera(39, innerWidth / innerHeight, 0.16, 1000)
Object.assign(g, {
  canvas: document.getElementById('game'),
  camera: new CameraRig(cam),
  world: new Simulation(sample()),
  scene: kit(),
  streets: kit(),
  streetscape: map,
  plan: new Blueprint(),
  traffic: new TrafficEditor(),
  evolving: kit(),
  dynamic: kit(),
  preview: kit(),
  zone: null,
  tool: 'browse',
  selected: null,
  kind: null,
  moving: null,
  turn: 0,
  pads: [],
  padId: 0,
  ghost: null,
  reason: '',
  stars: new Set(),
  prev: [],
  next: [],
  lastX: -1,
  lastY: 0,
  stamp: 0,
  needsSave: false,
  autoOk: true,
  sound: { playing: false, music: false, update() {} },
  fps: 60,
  frames: 0,
  elapsed: 0,
  gpuName: 'Test',
  bench: [],
  report: '',
  display: {
    resize() {},
    setShore(stage) { assert([0, 1, 2].includes(stage)) },
    dirty: true,
    triangles: 0,
    level: 2,
    cam,
    fx: { dof: { value: 1 }, street: {} },
    u: { terrace: {}, subject: { value: new T.Vector4() } },
    draw() {},
    weather: {},
  },
  light: Object.assign(() => {}, {
    streets(kit, network) {
      assert(kit === g.streets && network === g.world.network)
      streetAttachments++
    },
  }),
})
const c = g.camera
c.blocks = new BlockGrid(map)
g.rebuild()
assert.equal(streetAttachments, 1)
g.rebuildStreets()
assert.equal(streetAttachments, 1, 'unchanged roads retain their lights')
c.update(0, g.world, true)
const ui = new Interface(g)
const btn = (name) => {
  const b = document.querySelector('[data-do="' + name + '"]')
  assert.ok(
    b && !b.hidden,
    'missing btn ' + name + ' in ' + ui.panel + ' / ' + document.getElementById('streetbar').innerHTML,
  )
  b.click()
  c.update(0, g.world, true)
  g.frame(0)
  ui.tick(true)
}
const key = (code, fn = () => {}) => {
  const send = (type) =>
    window.dispatchEvent(Object.assign(new window.Event(type, { bubbles: true }), { code }))
  send('keydown')
  fn()
  send('keyup')
  g.frame(0.015)
  ui.tick(true)
}
for (const ride of ['lift', 'climb', 'ferry', 'horses', 'bumper']) {
  btn('explore')
  btn('play-' + ride)
  assert.equal(c.activity?.mode, ride)
  assert.ok(document.getElementById('rideTitle').textContent.length > 4)
  if (ride === 'climb') {
    key('KeyW', () => g.frame(0.1))
    assert.ok(c.activity.distance > 0.1)
    btn('autowalk')
    const start = c.activity.distance
    g.frame(0.1)
    assert.ok(c.activity.distance > start)
  } else if (ride === 'bumper') {
    const car = c.activity.cars[0],
      x = car.x
    key('ArrowRight', () => g.frame(0.1))
    assert.ok(car.x > x)
    btn('play-bumper')
    assert.equal(c.activity.score, 0)
  }
  key('Escape')
  assert.ok(!c.activity)
}
btn('explore')
btn('farmer')
assert.equal(c.following.farm, 1)
key('Escape')
btn('explore')
btn('view-16')
btn('explore')
btn('walk')
assert.ok(c.street.x < -250)
key('Escape')
btn('explore')
btn('view-19')
const field = c.screen(115, 0.2, 102)
g.click(field.x, field.y)
assert.equal(c.activity?.mode, 'bumper')
key('Escape')
console.log(
  'PASS island walk, islander follow, all five attractions, keyboard control, field click and reset',
)
btn('explore')
btn('view-14')
assert.equal(c.now.z, 49)
btn('explore')
btn('view-15')
assert.equal(c.now.x, -90)
btn('explore')
btn('view-13')
assert.ok(c.now.x < -179)
btn('explore')
btn('view-12')
assert.equal(c.now.x, 311)
btn('explore')
btn('airshow')
assert.ok(c.airwatch)
assert.ok(document.getElementById('flightTitle').textContent.includes('湾航'))
key('Escape')
assert.ok(!c.airwatch)
btn('explore')
btn('shuttle')
assert.ok(c.following.shuttle && c.following.kind === 2)
key('Escape')
assert.ok(!c.following)
g.follow(g.world.lots.find((l) => l.id === 18))
btn('inside')
assert.equal(c.street.building.id, 18)
assert.ok(document.getElementById('streetbar').textContent.includes('浅湾花舍'))
key('Escape')
btn('explore')
btn('inside-shop')
assert.equal(c.street.building.id, 19)
key('Escape')
console.log('PASS island, apron, runway, A1 follow, florist interior and sole cafe')
btn('explore')
btn('view-6')
assert.equal(c.now.z, -136)
btn('explore')
btn('ride')
const car = c.street.car
assert.equal(g.world.driver, car)
const before = car.run
key('KeyW', () => {
  for (let i = 0; i < 10; i++) g.frame(0.1)
})
assert.ok(car.run > before)
key('KeyQ')
assert.ok(g.world.cruise)
btn('stepOut')
assert.equal(g.world.driver, null)
assert.equal(c.street.mode, 'walk')
btn('drive')
assert.ok(g.world.driver)
key('KeyF')
assert.equal(c.street.mode, 'walk')
key('Escape')
assert.equal(c.street, null)
console.log('PASS explore, ride, keyboard, throttle, cruise, step out, resume, Escape')
for (const kind of ['shop', 'library']) {
  btn('explore')
  btn('inside-' + kind)
  assert.equal(c.street.building.kind, kind)
  if (g.world.rooms.free(c.street.building, 0) < 0) {
    btn('sit')
    assert.ok(!c.street.sitting && g.world.rooms.message.includes('满座'))
    for (let j = 0; j < 240 && g.world.rooms.free(c.street.building, 0) < 0; j++) g.world.step(0.5)
  }
  btn('sit')
  assert.ok(c.street.sitting)
  key('KeyF')
  assert.ok(!c.street.sitting)
  btn('leave')
  assert.ok(c.street.nearby)
  key('KeyE')
  assert.equal(c.street.building.kind, kind)
  key('KeyE')
  assert.equal(c.street.mode, 'walk')
  btn('enter')
  assert.ok(c.street.building)
  btn('exitView')
  assert.equal(c.street, null)
  assert.equal(cam.fov, 39)
}
console.log('PASS walk, enter, exit, window seat, camera')
btn('gear')
const savedMode = () => JSON.parse(mem.get('carrick.tiny.01.auto')).stable
const setItem = localStorage.setItem
localStorage.setItem = () => { throw Error('quota') }
btn('lifeMode')
assert(g.world.stable && !g.autoOk)
assert.match(document.getElementById('notice').textContent, /无法保存到本机/)
localStorage.setItem = setItem
btn('lifeMode')
assert.equal(savedMode(), false)
btn('lifeMode')
assert.equal(savedMode(), true)
btn('grow')
assert(document.querySelector('[data-do="growth"]').hasAttribute('disabled'))
ui.action('growth')
assert(g.world.growth && !g.world.growing)
ui.board.show(14)
assert(document.querySelector('[data-nav="era-open"]').hasAttribute('disabled'))
ui.board.action('era-open')
ui.board.close()
assert(!g.world.era.active)
btn('time')
btn('lifeMode')
assert(g.world.growing && !savedMode())
console.log('PASS mode switch, failed storage warning, growth preference and locked yearbook')
btn('grow')
btn('growth')
assert.equal(g.world.growth, false)
btn('growth')
btn('zone-home')
const pt = c.screen(g.pads[0].x, 0, g.pads[0].z)
g.click(pt.x, pt.y)
assert.equal(g.world.lots.length, sample().length + 1)
const last = g.world.lots.at(-1)
assert.equal(last.growth.zone, 'home')
btn('browse')
g.follow(last)
g.world.step(15)
g.frame(0)
ui.tick(true)
assert.ok(document.querySelector('#projectInfo').innerHTML.includes('施工'))
btn('files')
btn('save')
const done = last.growth.progress
if (!ui.panel) btn('files')
assert.equal(document.querySelector('[data-do="empty"]'), null)
assert.equal(document.querySelector('[data-do="demo"]'), null)
assert.ok(document.querySelector('[data-do="menu"]'))
ui.panel = ''
g.load({ ...g.state(), buildings: [], profiles: undefined })

assert.equal(g.world.lots.length, 0)
btn('files')
btn('restore')
assert.equal(g.world.lots.at(-1).growth.progress, done)
btn('grow')
btn('project')
assert.ok(document.querySelector('#projectInfo'))
g.world.step(230)
g.frame(0)
ui.tick(true)
console.log(
  'PASS zoning, construction, pause and resume, manual save, empty map, load and follow construction',
)
btn('data')
btn('train-0')
assert.equal(c.following?.type, 'train')
btn('exitView')
btn('tour')
assert.ok(c.tour)
key('Escape')
btn('build')
btn('kind-park')
const p = g.pads[0],
  hit = c.screen(p.x, 0, p.z)
g.click(hit.x, hit.y)
assert.equal(g.world.lots.length, sample().length + 2)
g.undo()
assert.equal(g.world.lots.length, sample().length + 1)
g.undo(true)
assert.equal(g.world.lots.length, sample().length + 2)
btn('browse')
btn('gear')
btn('view-7')
btn('home')
btn('data')
// Crossing a doorway or boarding a cab can leave an indoor person with
// a nonzero speed. The nearest moving actor need not be camera-visible.
const indoorTarget = g.world.people.find(p=>p.hidden)
assert.ok(indoorTarget)
const indoorSpeed = indoorTarget.speed
indoorTarget.speed = 1.5
Object.assign(c.now,{x:indoorTarget.x,z:indoorTarget.z})
btn('trace-person')
indoorTarget.speed = indoorSpeed
assert.notEqual(c.following, indoorTarget)
assert.equal(c.following.type, 'person')
assert(!c.following.hidden)
assert.ok(document.getElementById('lives').textContent.includes(' · '))
const resident = c.following
g.world.weather = 0
btn('portrait')
assert.equal(c.following, resident)
assert.equal(c.goal.d, 2.36)
assert.equal(c.frontView, true)
assert.ok(Math.abs(c.now.x - resident.x - resident.ox) < 0.0001)
assert.ok(Math.abs(c.now.z - resident.z - resident.oz) < 0.0001)
assert.ok(Math.cos(c.now.yaw - resident.a - Math.PI * 0.5) > 0)
const wasStar = g.stars.has(resident.id)
btn('star')
assert.notEqual(g.stars.has(resident.id), wasStar)
btn('exitView')
assert.equal(c.following, null)
assert.equal(c.frontView, false)
g.world.weather = 2
g.follow(g.world.people.find((p) => !p.hidden && p.id % 5 !== 0))
btn('portrait')
assert.equal(c.goal.d, 2.98)
btn('exitView')
console.log('PASS portrait, front-facing camera, rainy framing, favorite, exit')
console.log('PASS train, tour, manual placement, undo and redo')
clearTimeout(ui.toast)

const { design, titleOf } = await src('designs')
const { parse } = await src('save')
const { facilities } = await src('landmarks')
const choose = (selector) => {
  const el = document.querySelector('#atlas ' + selector)
  assert.ok(el, selector)
  el.dispatchEvent(new window.Event('click', { bubbles: true }))
  c.update(0, g.world, true)
  ui.tick(true)
}
key('KeyG')
const atlas = ui.catalog
assert.ok(atlas.open)
assert.equal(atlas.shown.length, g.world.lots.length + facilities.length)
choose('[data-plot="b13"]')
assert.equal(atlas.active, 'b13')
assert.ok(document.querySelector('.property.current[data-key="b13"]'))
choose('[data-group="2"]')
assert.ok(atlas.shown.every((i) => ['tower', 'lab'].includes(i.lot.kind)))
const search = document.getElementById('lotSearch')
search.value = '#013'
search.oninput()
assert.equal(atlas.shown.length, 1)
assert.equal(atlas.active, 'b13')
assert.ok(document.getElementById('featured').textContent.includes('棱光大厦'))
key('KeyW', () => assert.ok(!c.keys.has('KeyW')))
choose('button.property')
assert.equal(atlas.open, false)
assert.equal(g.selected.id, 13)
assert.ok(Math.abs(c.now.x - g.selected.x) < 1e-7)
const old = g.selected,
  prior = design(old)
btn('restyle')
const updated = g.selected
assert.notEqual(design(updated), prior)
assert.equal(updated.x, old.x)
assert.equal(updated.h, old.h)
assert.equal(updated.seed, old.seed)
assert.equal(parse(JSON.stringify(g.state())).buildings.find((b) => b.id === 13).design, design(updated))
g.undo()
assert.equal(design(g.world.lots.find((b) => b.id === 13)), prior)
g.undo(true)
assert.equal(design(g.world.lots.find((b) => b.id === 13)), design(updated))
g.follow(updated)
btn('catalog')
assert.equal(atlas.shown.length, 1)
assert.equal(document.getElementById('lotSearch').value, '#013')
assert.ok(document.getElementById('featured').textContent.includes(titleOf(updated)))
choose('[data-clear]')
choose('[data-group="7"]')
assert.ok(atlas.shown.some((i) => i.title === '湾区空港'))
choose('button[data-key="f2"]')
assert.equal(c.now.x, facilities[2].x)
assert.equal(c.now.z, facilities[2].z)
assert.ok(!document.getElementById('fixedTitle').hidden)
btn('catalog')
choose('[data-clear]')
const input = document.getElementById('lotSearch')
input.value = '<img src=test>'
input.oninput()
assert.equal(atlas.shown.length, 0)
assert.ok(!document.querySelector('#lotGrid img'))
choose('.no-results [data-clear]')
assert.equal(atlas.shown.length, g.world.lots.length + facilities.length)
key('Escape')
assert.ok(!atlas.open)
btn('home')
btn('data')
btn('catalog')
assert.ok(atlas.open)
key('Escape')
console.log(
  'PASS open, search, filter, map, keyboard isolation, restyle, reload, undo/redo, return, facility, empty search',
)
btn('home')
btn('data')
assert.ok(document.getElementById('garage0').textContent.includes('5'))
btn('census')
assert.equal(document.querySelectorAll('.tenant').length, 10)
const person = g.world.profiles[411]
const censusSearch = document.getElementById('tenantSearch')
censusSearch.value = person.name
censusSearch.oninput()
btn('person-' + person.id)
assert.equal(g.selected, person)
assert.equal(c.following, person)
assert.ok(document.getElementById('diary').textContent.length > 0)
assert.ok(document.getElementById('forth').textContent.includes('下一站'))
btn('visitHome')
assert.equal(g.selected, person.home)
btn('household-' + person.home.id)
assert.equal(
  document.querySelectorAll('.tenant').length,
  g.world.people.filter((p) => p.home === person.home).length,
)
key('Escape')
btn('explore')
btn('garage-0')
const { garages } = await src('parking')
assert.equal(c.goal.x, garages[0].center.x)
btn('explore')
btn('view-27')
assert.ok(c.goal.z < -224)
console.log('PASS census, name, resident log and follow, household filter, parking and suburb shortcuts')
clearTimeout(ui.toast)
btn('home')
for (const kind of ['villa', 'flats', 'clinic']) {
  btn('explore')
  btn('inside-' + kind)
  assert.equal(c.street.building.kind, kind)
  if (kind !== 'clinic') {
    btn('stairs')
    assert.equal(c.street.upstairs, true)
    btn('stairs')
    assert.equal(c.street.upstairs, false)
    btn('buy')
    assert.ok(g.world.rooms.message.endsWith('灯'))
  }
  btn('exitView')
}
btn('explore')
btn('hall')
assert.ok(c.street.hall)
btn('exitView')
assert.ok(!c.street)
btn('explore')
btn('staff')
assert.equal(c.following.job, '咖啡师')
btn('home')
btn('explore')
btn('journey')
assert.ok(g.world.trip.owner && g.world.trip.owner === c.following)
g.startBench()
for (let i = 0; i < 2170; i++) g.record(1 / 144)
assert.match(g.report, /144.0 FPS/)
assert.match(g.report, /P95 6.94 ms/)
btn('home')
btn('gear')
btn('testRoute')
assert.ok(g.tourBench)
for (let i = 0; i < 3600; i++) g.record(1 / 144)
assert.ok(!g.tourBench)
assert.ok(g.report.includes('鸟瞰') && g.report.includes('空港'))
console.log('PASS home lights, stairs, clinic, terminal, barista, airport trip, frame timing arithmetic')
const { canWalk } = await src('street')
const { siteKeys } = await src('quarters')
for (const kind of siteKeys) {
  const l = g.world.lots.find((p) => p.kind === kind)
  btn('explore')
  btn('district-' + l.id)
  assert.equal(g.selected, l)
  btn('stroll')
  const at = c.street
  assert.ok(at && canWalk(at, g.world, c.blocks), kind + ' starting position')
  const { x, z } = at
  for (let i = 0; i < 25; i++) at.step(0.04, new Set(['KeyW']))
  assert.ok(canWalk(at, g.world, c.blocks) && Math.hypot(at.x - x, at.z - z) > 1.2, kind + ' entry path')
  btn('exitView')
}
for (const time of [450, 1080]) {
  btn('explore')
  btn('commute-' + time)
  assert.equal(c.following.ride?.phase, 'ride')
  assert.ok(c.following.ride.train.north === (time === 450 ? 1 : -1))
  btn('data')
  assert.ok(document.getElementById('cbdJobs').textContent.includes('人就业'))
  btn('riverstop-4')
  assert.equal(c.goal.z, -16)
  assert.ok(!document.getElementById('fixedTitle').hidden)
  assert.ok(document.getElementById('fixedTitle').textContent.includes('扶梯出站'))
  c.update(0, g.world, true)
  const target = c.screen(17, 14.75, -11)
  g.click(target.x, target.y)
  assert.equal(c.stationHit, 4)
  assert.equal(ui.fixedName, '中环站')
}
console.log('PASS all six walks, morning and evening commutes, dashboard and Central Station')
clearTimeout(ui.toast)

// Switch the selected address without replacing it or editing its orientation.
btn('home')
const terraced = g.world.lots.find((l) => l.kind === 'flats' && !l.growth)
const oldRot = terraced.turn
g.follow(terraced)
const exterior = { ...c.goal }
btn('cutOpen')
assert.equal(g.section.lot, terraced)
assert.ok(document.getElementById('ui').classList.contains('cutMode'))
btn('cutUnit-1')
btn('cutFloor-1')
btn('cutRight')
assert.equal(g.section.turn, 1)
assert.equal(terraced.turn, oldRot)
btn('cutLow')
btn('cutPlan')
assert.ok(g.section.plan && g.section.low)
btn('cutPlus')
assert.ok(g.section.zoom > 1)
btn('cutReset')
assert.equal(g.section.zoom, 1)
btn('cutPause')
assert.equal(g.world.speed, 0)
btn('cutPause')
assert.ok(g.world.speed)
const startLight = g.world.rooms.light(terraced, 1, g.world.minutes)
btn('cutLight')
assert.notEqual(g.world.rooms.light(terraced, 1, g.world.minutes), startLight)
btn('cutWalk')
assert.ok(!g.section && c.street.upstairs && c.street.unit === 1)
assert.equal(c.street.building, terraced)
btn('cutOpen')
assert.equal(g.section.floor, 1)
assert.equal(g.section.unit, 1)
assert.equal(g.world.rooms.player, null)
key('PageDown')
assert.equal(g.section.floor, 0)
key('KeyI')
assert.equal(g.selected, terraced)
assert.equal(g.section, undefined)
assert.deepEqual(c.goal, exterior)
const officeLot = g.world.lots.find((l) => l.kind === 'tower' && !l.growth)
g.follow(officeLot)
key('KeyI')
assert.ok(document.getElementById('cutPanel').textContent.includes('示意'))
btn('cutFloor-2')
assert.equal(g.section.floor, 2)
assert.ok(!document.querySelector('[data-do="cutWalk"]'))
key('Escape')
assert.ok(!g.section)
assert.equal(g.selected, officeLot)
btn('explore')
btn('cutSample')
assert.equal(g.section.lot.id, 19)
btn('cutBack')
assert.ok(!g.section)
g.follow(g.world.lots.find((l) => l.kind === 'park'))
assert.ok(!document.querySelector('[data-do="cutOpen"]'))
console.log('PASS cutaway selection, unit B, both storeys, time, lights, walk, plan and return')
clearTimeout(ui.toast)

// Walk from the train to the street by both routes and come back on the lift.
for (const choice of [0, 1]) {
  btn('explore')
  btn('stationWalk-' + (8 + choice))
  const v = c.street
  assert.ok(v?.guide?.out)
  const run = () => {
    let frames = 0
    while (v.guide?.route.length && frames < 1500) {
      g.world.t += 0.05
      v.step(0.05, new Set())
      frames++
    }
    assert.ok(frames < 1500 && frames > 35)
    ui.tick(true)
  }
  run()
  assert.ok(!v.guide && v.y < 1.3 && v.stationDoor)
  assert.ok(canWalk(v, g.world, c.blocks))
  if (choice === 1) {
    btn('enter')
    assert.ok(v.guide && !v.guide.out)
    run()
    assert.ok(v.y > 12 && v.guide.route.length === 0)
    btn('liftExit')
    assert.ok(v.guide.out)
    run()
    assert.ok(!v.guide)
  }
  btn('exitView')
}
console.log('PASS Central Station escalator exit, lift exit and re-entry')
clearTimeout(ui.toast)

g.load((await src('save')).fresh())
g.display.kit = () => kit()
const navigateBoard = (cmd) => {
  const el = document.querySelector('#cityBoard [data-nav="' + cmd + '"]')
  assert.ok(el, 'Missing board button ' + cmd + ' in tab ' + ui.board.tab)
  el.click()
}
btn('board')
assert.equal(ui.board.open, true)
assert.equal(document.querySelectorAll('#cityBoard .bMetric').length, 5)
navigateBoard('sky4')
assert.equal(g.world.weather, 3)
assert.equal(g.world.supply.state.random, false)
navigateBoard('sky0')
assert.equal(g.world.supply.state.random, true)
for (const tab of [1, 2, 3, 4, 5, 6, 7]) {
  navigateBoard('tab' + tab)
  assert.equal(ui.board.tab, tab)
  if (tab < 6) assert.ok(document.querySelectorAll('#cityBoard button.bRow').length >= 7)
  if (tab === 1) {
    navigateBoard('group驾驶员')
    assert.equal(document.querySelector('#bCount').textContent, '184 / 184 条')
    navigateBoard('group')
    navigateBoard('next')
    assert.equal(ui.board.page, 1)
    const person = g.world.people[201]
    const input = document.querySelector('#bFind')
    input.value = person.name
    input.oninput()
    navigateBoard('p' + person.id)
    assert.equal(g.selected, person)
    btn('board')
  }
  if (tab === 2) {
    navigateBoard('b13')
    assert.equal(g.selected.id, 13)
    btn('board')
  }
  if (tab === 3) {
    navigateBoard('group无人驾驶')
    assert.equal(document.querySelectorAll('#cityBoard button.bRow').length, 12)
    const cab = g.world.fleet.cabs[0]
    navigateBoard('c' + cab.id)
    assert.equal(g.selected, cab)
    ui.tick(true)
    assert.ok(document.getElementById('operator').textContent.includes('无人驾驶'))
    assert.ok(!document.querySelector('[data-do="drive"]'))
    btn('board')
  }
  if (tab === 5) {
    navigateBoard('r0')
    c.update(0, g.world, true)
    ui.tick(true)
    assert.equal(c.activity.mode, 'robot')
    assert.ok(Math.abs(c.now.x - 463.4) < 2)
    btn('exitView')
    btn('board')
  }
  if (tab === 6) {
    navigateBoard('load0')
    assert.equal(g.world.supply.rate, 0)
    navigateBoard('load3')
    assert.equal(g.world.supply.rate, 1)
  }
}
navigateBoard('site0')
assert(!ui.board.open && c.goal.x === 394 && c.goal.z === -359)
for (const mode of ['coaster', 'swing', 'wheel', 'ship', 'dive', 'surf', 'ski']) {
  btn('board')
  navigateBoard('tab7')
  navigateBoard('play-' + mode)
  c.update(0, g.world, true)
  g.frame(0.03)
  assert.equal(c.activity.mode, mode)
  assert.ok(Number.isFinite(c.cam.position.y))
  assert.equal(c.cam.position.y < -1, mode === 'dive')
  if (mode === 'dive') assert(g.reef.root.visible)
  btn('exitView')
  g.frame(0.03)
  assert.equal(c.activity, null)
  if (g.reef) assert(!g.reef.root.visible)
}
btn('time')
btn('weather-2')
assert.equal(g.world.supply.state.random, false)
btn('autoWeather')
assert.equal(g.world.supply.state.random, true)
key('Escape')
key('KeyM')
assert.equal(ui.board.open, true)
key('Escape')
assert.equal(ui.board.open, false)
console.log(
  'PASS full Board navigation including 5 registers, map targets, charging, energy control, robots, 7 attractions, shortcuts and weather',
)
btn('board')
navigateBoard('tab8')
for (const mode of [2, 1, 0]) {
  navigateBoard('shift' + mode)
  assert.equal(g.world.breakfast.mode, mode)
}
navigateBoard('c16')
assert.equal(g.selected, g.world.breakfast.truck)
ui.tick(true)
assert.match(document.getElementById('vehicleDetails').textContent, /温室配送/)
assert(!document.querySelector('[data-do=drive]'))
btn('board-8')
navigateBoard('inside-shop')
assert.equal(c.street.building, g.world.breakfast.shop)
g.world.setTime(512)
btn('sandwich')
assert.match(g.world.rooms.message, /尚未送达/)
btn('exitView')
const [ownerId, familyCar] = g.world.drivers.owners.entries().next().value
g.follow(familyCar)
ui.tick(true)
btn('person-' + ownerId)
assert.equal(g.selected, g.world.profiles[ownerId])
btn('goto-c' + familyCar.id)
assert.equal(g.selected, familyCar)
console.log('PASS shift controls, cold chain, depleted counter and two-way owner lookup')
btn('board')
navigateBoard('tab9')
const supplies = g.world.supply.state
assert(!supplies.support)
navigateBoard('grid-support')
assert(supplies.support)
navigateBoard('grid-support')
for (const i of [1, 2, 3, 0]) {
  navigateBoard('grid-plan' + i)
  assert.equal(supplies.priority, i)
}
const bins = [...supplies.store]
navigateBoard('grid-run1')
assert.match(document.querySelector('.bProjection').textContent, /持续阴雨/)
assert.deepEqual(supplies.store, bins)
navigateBoard('cycle0')
c.update(0, g.world, true)
ui.tick(true)
assert.equal(document.getElementById('where').textContent, '海上循环站')
btn('board')
navigateBoard('tab9')
navigateBoard('cycle-walk')
c.update(0, g.world, true)
ui.tick(true)
assert.equal(c.street.mode, 'walk')
assert.equal(document.getElementById('streetName').textContent, '海上循环站')
btn('exitView')
g.follow(g.world.profiles[269])
ui.tick(true)
btn('journal-269')
assert.equal(ui.board.tab, 10)
assert.equal(ui.board.resident, 269)
const relative = document.querySelector('.scPeople [data-social]')
assert(relative)
relative.click()
assert.equal(ui.board.resident, Number(relative.dataset.social))
const card = document.querySelector('.scPortrait [data-nav^=dog]')
const dog = g.world.pets.dogs.get(Number(card.dataset.nav.slice(3)))
card.click()
assert.equal(g.section.lot, dog.owner.home)
assert.equal(g.world.pets.at(g.section.lot, g.section.unit), dog)
assert(g.section.focusPet)
btn('pet-ball')
assert.equal(dog.phase, 'ball')
btn('cutFloor-1')
assert(!g.section.focusPet && !document.querySelector('[data-do=pet-ball]'))
btn('cutFloor-0')
btn('cutWalk')
assert.equal(c.street.building, dog.owner.home)
assert(c.street.pitch > 0.2)
btn('stairs')
assert(c.street.upstairs && !document.querySelector('[data-do=pet-come]'))
btn('stairs')
g.world.step(4)
assert.equal(dog.games, 1)
btn('pet-come')
assert.equal(dog.phase, 'come')
btn('exitView')
btn('board')
navigateBoard('tab8')
navigateBoard('shift0')
const stock = g.world.supply.state.store[0]
navigateBoard('morning')
assert.equal(g.world.minutes, 202)
assert.equal(g.world.supply.state.store[0], stock)
assert.equal(g.selected, g.world.breakfast.truck)
g.world.step(5)
assert.equal(g.world.breakfast.phase, 'crate')
assert.equal(g.world.breakfast.cargo, 12)
btn('board-8')
assert(!document.querySelector('[data-nav=morning]'))
assert.match(document.querySelector('.bManifest').textContent, /#1/)
console.log('PASS supply projections and walk, social links, dogs in both views and first-batch tracking')
clearTimeout(ui.toast)
