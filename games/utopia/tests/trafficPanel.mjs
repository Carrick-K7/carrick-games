// Simulated DOM and camera with the live controller, road graph and history.
import assert from 'node:assert/strict'
import { parseHTML } from 'linkedom'
import { PerspectiveCamera } from 'three'
import { CameraRig } from '../src/camera.ts'
import { Blueprint } from '../src/blueprint.ts'
import { Simulation } from '../src/simulation.ts'
import { TrafficEditor } from '../src/trafficEditor.ts'
import { trafficSample } from '../src/mobility.ts'
import { fixedLights } from '../src/trafficFlow.ts'
import { bridgesFor } from '../src/bridges.ts'
import { inDistrict } from '../src/planning.ts'

const { window, document } = parseHTML(
  '<html><body><canvas id="game"></canvas><main id="ui"></main></body></html>',
)
const mem = new Map()
Object.assign(globalThis, {
  window,
  document,
  innerWidth: 390,
  innerHeight: 844,
  addEventListener: window.addEventListener.bind(window),
  location: { search: '' },
  localStorage: { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) },
})
const [{ Game }, { Interface }] = await Promise.all([import('../src/game.ts'), import('../src/ui.ts')])
const element = (id) => document.getElementById(id)
const canvas = element('game')
canvas.setPointerCapture = () => {}
const camera = new CameraRig(new PerspectiveCamera(39, innerWidth / innerHeight, 0.16, 1600))
const g = Object.assign(Object.create(Game.prototype), {
  canvas,
  camera,
  display: { level: 2, fx: { dof: { value: 1 } } },
  sound: {},
  world: new Simulation([]),
  tool: 'browse',
  plan: new Blueprint(),
  traffic: new TrafficEditor(),
  lastX: -1,
  stars: new Set(),
  prev: [],
  next: [],
  rebuild() {},
  rebuildGrowth() {},
  rebuildStreets() {},
})
const ui = new Interface(g)
const draw = () => {
  camera.update(0, g.world, true)
  g.updateGhost()
  ui.tick(true)
}
const button = (name) => document.querySelector('[data-do="' + name + '"]')
const click = (name) => {
  const b = button(name)
  assert(b && !b.closest('[hidden]') && !b.disabled, name + ' should be available')
  b.click()
  draw()
}
const key = (code, modifiers = {}) => {
  window.dispatchEvent(Object.assign(new window.Event('keydown'), { code, ...modifiers }))
  window.dispatchEvent(Object.assign(new window.Event('keyup'), { code }))
  draw()
}
const tap = ({ x, z }, button = 0) => {
  const p = camera.screen(x, 0, z)
  assert(p.x > 0 && p.x < innerWidth && p.y > 80 && p.y < innerHeight - 195)
  const event = { clientX: p.x, clientY: p.y, pointerId: 1, button, pointerType: button ? 'mouse' : 'touch' }
  canvas.onpointerdown(event)
  canvas.onpointerup(event)
  draw()
}

click('traffic')
assert.equal(g.tool, 'traffic')
assert.equal(g.traffic.tool, 'heat')
assert.equal(element('trafficSummary').textContent, g.traffic.summary)
assert.match(element('trafficSummary').textContent, /排队/)
assert.match(element('trafficLegend').textContent, /缓行.*35.*拥堵.*65/)
click('trafficFocus-busy')
assert.match(element('trafficTip').textContent, /km\/h.*排队/)
click('trafficFocus-city')
key('Digit5')
assert.equal(g.traffic.tool, 'signal')
assert.equal(button('trafficTiming-balanced').getAttribute('aria-pressed'), 'true')
const downtown = fixedLights.find((p) => p.x < 30 && p.x > -70 && p.z < 0)
click('trafficTiming-north')
tap(downtown)
assert.equal(g.world.mobility.signals[0].mode, 'north')
click('trafficTiming-auto')
tap(downtown)
assert.equal(g.world.mobility.signals.length, 0)

click('trafficPlan')
assert(element('trafficEditor').hidden)
click('planExample')
click('planTraffic')
assert(element('planEditor').hidden)
assert.equal(document.querySelectorAll('[data-do=undo]').length, 1)
click('trafficExample')
const sample = trafficSample()
assert.deepEqual(g.world.roads, sample.roads)
assert.deepEqual(g.world.mobility, sample.mobility)
assert(button('trafficExample').hidden)
assert(!button('trafficWalk').hidden)
assert.equal(g.world.lots.length, 5)
click('trafficFocus-district')
assert(inDistrict(camera.now))
click('trafficTool-raised')
const overpass = sample.mobility.raised[0]
tap({ x: overpass.a.x, z: (overpass.a.z + overpass.b.z) / 2 })
assert.equal(g.world.mobility.raised.length, 0)
tap(overpass.a)
assert.deepEqual(g.traffic.start, overpass.a)
assert(button('trafficWalk').hidden)
assert.equal(element('trafficStep').textContent, '终点')
click('trafficCancel')
assert(!g.traffic.start)
tap(overpass.a)
tap(overpass.a, 2)
assert(!g.traffic.start && g.tool === 'traffic')
tap(overpass.a)
key('Escape')
assert(!g.traffic.start && g.tool === 'traffic')
tap(overpass.a)
tap({ x: overpass.a.x, z: -484 })
assert.match(element('trafficTip').textContent, /80/)
tap(overpass.b)
assert.deepEqual(g.world.mobility.raised, sample.mobility.raised)
click('trafficTool-bridge')
tap({ x: 450, z: -544 })
assert.equal(g.world.mobility.bridges.length, 2)
key('KeyZ', { ctrlKey: true })
assert.deepEqual(g.world.mobility.bridges, sample.mobility.bridges)
click('redo')
tap({ x: 450, z: -544 })
assert.deepEqual(g.world.mobility.bridges, sample.mobility.bridges)
tap(sample.mobility.rapid[0].a)
assert.match(element('trafficTip').textContent, /快速路/)
click('trafficTool-rapid')
const ground = { x: 460, z: -484 }
tap(ground)
assert.equal(g.world.mobility.rapid.length, 0)
tap(ground)
assert.deepEqual(g.world.mobility.rapid, sample.mobility.rapid)
click('trafficTool-signal')
click('trafficTiming-east')
tap({ x: 420, z: -424 })
assert(g.world.mobility.signals.every((s) => s.mode === 'east'))
click('trafficTool-bridge')
click('trafficWalk')
const crossings = bridgesFor(g.world.network).filter((b) => inDistrict(b.n.center))
assert(crossings.some((b) => b.name === camera.street.guide.bridge))
assert.equal(g.tool, 'browse')
key('Escape')
click('explore')
click('trafficWalk')
assert(crossings.some((b) => b.name === camera.street.guide.bridge))
key('Escape')
key('KeyJ')
assert.equal(g.tool, 'traffic')
click('trafficDone')
assert.equal(g.tool, 'browse')
assert(element('trafficEditor').hidden)
clearTimeout(ui.toast)
console.log('PASS traffic legend, focus, signals, sample, flyover, bridge, rapid road, undo, redo and bridge walk')
