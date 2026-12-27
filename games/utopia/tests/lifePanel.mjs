// Exercise the real family book, board, perspective camera and local save without WebGL.
import assert from 'node:assert/strict'
import { parseHTML } from 'linkedom'
import { PerspectiveCamera } from 'three'
import { CameraRig } from '../src/camera.ts'
import { Simulation } from '../src/simulation.ts'
import { sample } from '../src/city.ts'

const { window, document } = parseHTML(
  '<html><body><canvas id="game"></canvas><main id="ui"></main><div id="standby"></div></body></html>',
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
const [{ Game }, { Interface }, { Board }] = await Promise.all([
  import('../src/game.ts'), import('../src/ui.ts'), import('../src/board.ts'),
])
const element = (id) => document.getElementById(id)
const w = new Simulation(sample())
const camera = new CameraRig(new PerspectiveCamera(39, innerWidth / innerHeight, 0.16, 1600))
const g = Object.assign(Object.create(Game.prototype), {
  canvas: element('game'),
  camera,
  display: { level: 2, fx: { dof: { value: 1 } } },
  sound: {},
  world: w,
  tool: 'browse',
  stars: new Set(),
  prev: [],
  next: [],
})
const ui = new Interface(g)
const query = (cmd) => document.querySelector('#cityBoard [data-nav="' + cmd + '"]')
const nav = (cmd) => {
  const b = query(cmd)
  assert(b && !b.disabled && !b.closest('[hidden]'), cmd + ' should be available')
  b.click()
}
const action = (cmd) => document.querySelector('#ui [data-do="' + cmd + '"]').click()
const key = (code) => window.dispatchEvent(Object.assign(new window.Event('keydown'), { code }))
const life = w.life
const selected = () => Number(document.querySelector('#cityBoard .lifePage')?.dataset.resident)
const id = life.featured(w)
const p = w.profiles[id]
const q = life.suitor(w,id)
const start = w.minutes
const preview = new Board(element('standby'), () => w, () => {}, true)
preview.show(11)
assert(element('standby').querySelector('[data-nav="life-year"]').disabled)
for (const cmd of ['life-meet', 'life-train', 'life-year']) preview.action(cmd)
assert.equal(life.quarter,0)
assert.equal(life.get(id).partner,undefined)
assert.equal(mem.size,0)
preview.close()
key('KeyK')
assert.equal(ui.board.tab,11)
assert.equal(selected(),id)
nav('life-next')
assert.notEqual(selected(),id)
nav('life-prev')
assert.equal(selected(),id)
nav('life-select-'+q.id)
assert.equal(selected(),q.id)
if (q.job === '大学生') assert(!query('life-train'))
nav('life-featured')
assert.equal(selected(),id)
const rank = life.get(id).rank
nav('life-train')
assert(query('life-train').disabled)
nav('life-meet')
assert.equal(life.get(id).partner,q.id)
assert.match(element('lifeStatus').textContent,/交往/)
assert(mem.has('carrick.tiny.01.auto'))
nav('life-quarter')
assert.equal(life.quarter,1)
assert(!life.get(id).married)
nav('life-train')
nav('life-quarter')
assert(life.get(id).married)
assert.equal(p.home,q.home)
assert.match(element('lifeEvents').textContent,/结婚/)
nav('life-quarter')
nav('life-quarter')
assert.equal(w.minutes,start)
assert.equal(life.children(id).length,1)
assert(life.get(id).rank>rank)
const child = w.profiles[life.children(id)[0]]
assert.match(element('lifeEvents').textContent,/迎来了/)
assert(query('life-select-'+child.id))
const old = p.home
nav('life-homes')
if (query('life-page-1')) nav('life-page-1')
const move = document.querySelector('#lifeHomes [data-nav^="life-move-"]').dataset.nav
nav(move)
assert.notEqual(p.home,old)
assert.equal(p.home,child.home)
assert.equal(p.home,q.home)
assert.equal(p.home.id, Number(move.split('-')[2]))
nav('life-select-'+child.id)
assert.equal(selected(),child.id)
assert(!query('life-train') && !query('life-meet'))
for (let i=0;i<6;i++)nav('life-year')
assert.equal(child.age,6)
assert.match(element('lifeEvents').textContent,/小学/)
assert.equal(JSON.parse(mem.get('carrick.tiny.01.auto')).life.quarter, life.quarter)
nav('life-journal')
assert.equal(ui.board.tab,10)
nav('life-open')
assert.equal(selected(),child.id)
nav('p'+child.id)
assert.equal(g.selected,child)
assert.equal(element('residentPlace').textContent,'学习地点')
assert.match(element('residentRole').textContent,/小学/)
action('life-'+child.id)
assert.equal(selected(),child.id)
nav('life-select-'+id)
assert.equal(selected(),id)
nav('life-history')
assert.match(element('lifeEvents').textContent,/全城大事/)
nav('b'+p.home.id)
assert.equal(g.selected,p.home)
action('board')
nav('tab11')
assert.equal(ui.board.tab,11)
key('KeyK')
assert(!ui.board.open)
clearTimeout(ui.toast)
console.log('PASS read-only preview, household timeline, promotion, family move, schooling, journal and resident links')
