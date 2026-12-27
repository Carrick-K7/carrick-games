// Exercise the real editor, input handlers and perspective camera without WebGL.
import assert from 'node:assert/strict'
import { parseHTML } from 'linkedom'
import { PerspectiveCamera } from 'three'
import { CameraRig } from '../src/camera.ts'
import { Blueprint } from '../src/blueprint.ts'
import { Simulation } from '../src/simulation.ts'
import { frontages, gate, inDistrict } from '../src/planning.ts'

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
const point = ({ x, z }) => camera.screen(x, 0, z)
const pointer = (action, p, id = 1, button = 0) =>
  canvas['onpointer' + action]({
    clientX: p.x,
    clientY: p.y,
    pointerId: id,
    button,
    pointerType: button ? 'mouse' : 'touch',
  })
const tap = (p, button = 0) => {
  const xy = point(p)
  pointer('down', xy, 1, button)
  pointer('up', xy, 1, button)
  draw()
}

click('plan')
assert.equal(g.tool, 'plan')
assert(element('ui').classList.contains('planMode'))
assert.equal(element('planEditor').hidden, false)
assert(button('planTool-home').disabled && button('undo').disabled)
assert.match(element('planTip').textContent, /桥头/)
const start = point(gate)
assert(start.x > 0 && start.x < innerWidth && start.y > 80 && start.y < innerHeight - 170)

const distance = camera.goal.d
pointer('down', start)
pointer('down', { x: start.x + 60, y: start.y }, 2)
pointer('move', { x: start.x + 110, y: start.y }, 2)
pointer('up', { x: start.x + 110, y: start.y }, 2)
pointer('up', start)
assert(camera.goal.d < distance)
assert(!g.plan.start && !g.world.roads.length)
click('planFocus')
tap(gate)
assert.deepEqual(g.plan.start, gate)
assert.equal(element('planStep').textContent, '终点')
click('planCancel')
assert(!g.plan.start)
tap(gate)
tap(gate, 2)
assert(!g.plan.start && g.tool === 'plan')
tap(gate)
key('Escape')
assert(!g.plan.start && g.tool === 'plan')
tap(gate)
tap({ x: 370, z: gate.z })
assert.equal(g.world.roads.length, 0)
assert.match(element('planTip').textContent + element('notice').textContent, /20/)
tap({ x: 440, z: gate.z })
assert.equal(g.world.roads.length, 1)
assert.match(element('planStats').textContent, /80 米/)
assert(button('planExample').hidden && !button('planTool-home').disabled)
assert.equal(document.querySelectorAll('[data-do="undo"]').length, 1)
key('KeyZ', { ctrlKey: true })
assert.equal(g.world.roads.length, 0)
key('KeyZ', { metaKey: true, shiftKey: true })
assert.equal(g.world.roads.length, 1)
click('undo')
click('planExample')
assert.equal(g.world.roads.length, 4)
assert.deepEqual(
  [...element('planStats').children].map((s) => s.textContent),
  ['220 米', '1 路口', '5 地块'],
)
assert.equal(g.world.lots.filter(inDistrict).length, 5)
for (const [i, name] of ['road', 'home', 'business', 'office', 'park', 'erase'].entries()) {
  key('Digit' + (i + 1))
  assert.equal(g.plan.tool, name)
  assert.equal(button('planTool-' + name).getAttribute('aria-pressed'), 'true')
  assert.equal(document.querySelectorAll('#planEditor [aria-pressed=true]').length, 1)
  if (name === 'road') continue
  if (name === 'erase') {
    const lot = g.world.lots.at(-1)
    tap(lot)
    assert.equal(g.world.lots.length, 8)
    click('undo')
    assert.equal(g.world.lots.length, 9)
    continue
  }
  const pad = frontages(g.world.roads, g.world.lots)[0]
  tap(pad)
  const lot = g.world.lots.at(-1)
  assert.equal(lot.growth?.zone ?? lot.kind, name)
  assert.deepEqual([lot.x, lot.z, lot.turn], [pad.x, pad.z, pad.turn])
}
click('planTool-road')
click('planDone')
assert.equal(g.tool, 'browse')
assert(element('planEditor').hidden)
click('build')
assert.equal(document.querySelectorAll('[data-do="undo"]').length, 1)
key('KeyL')
assert.equal(g.tool, 'plan')
assert.equal(element('shelf').childElementCount, 0)
key('Escape')
assert.equal(g.tool, 'browse')
clearTimeout(ui.toast)
console.log(
  'PASS planning dock, touch zoom, tap, short road feedback, cancel, keyboard, undo, example, zoning and return',
)
