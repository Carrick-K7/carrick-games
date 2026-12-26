import assert from 'node:assert/strict'
import { parseHTML } from 'linkedom'
import { fresh, restoreCity } from '../src/save.ts'
import { EconomyPanel } from '../src/economyPanel.ts'
import { retail } from '../src/economy.ts'

const w = restoreCity(fresh())
const panel = new EconomyPanel()
panel.show(w)
const render = (preview = false) => parseHTML(panel.render(w, preview)).document
const nav = (cmd, persist) => panel.action(w, 'eco-' + cmd, persist)
const before = structuredClone(w.money.snapshot())
for (const cmd of ['up-income', 'down-housing', 'quarter', 'year']) {
  assert(render(true).querySelector('[data-nav="eco-' + cmd + '"]').disabled)
  assert.equal(nav(cmd), undefined)
}
nav('firm')
assert(render(true).querySelector('[data-nav="eco-mode-2"]').disabled)
nav('mode-2')
assert.deepEqual(w.money.snapshot(), before)
assert.equal(w.life.quarter, 0)

let saves = 0
const save = () => {
  saves++
  return true
}
nav('city')
nav('up-income', save)
nav('down-housing', save)
assert.equal(w.money.policy.income, before.policy.income + 1)
assert.equal(w.money.policy.housing, before.policy.housing - 10)
assert.equal(saves, 2)

nav('firm')
const firm = () => Number(render().querySelector('[data-firm]').dataset.firm)
const first = firm()
nav('next')
assert.notEqual(firm(), first)
nav('prev')
assert.equal(firm(), first)
nav('shop')
assert.notEqual(firm(), first)
assert(w.jobs.some((l) => l.id === firm() && retail(l)))
const shop = w.money.firms.get(firm())
const mode = (shop.mode + 1) % 3
nav('mode-' + mode, save)
assert.equal(shop.mode, mode)
assert.equal(saves, 3)

nav('home')
const id = panel.id
nav('next')
assert.notEqual(panel.id, id)
assert(render().querySelector('article').textContent.includes(w.profiles[panel.id].name))
nav('prev')
assert.equal(panel.id, id)
nav('city')
assert.equal(
  nav('quarter', () => {
    saves++
    assert.equal(w.money.quarter, 1)
    return false
  }),
  '',
)
assert.equal(saves, 4)
assert.equal(w.life.quarter, 1)
assert.equal(w.money.history.length, 1)
assert.match(render().querySelector('[role="status"]').textContent, /自动保存失败，请导出存档/)
assert(render().querySelector('.ecoChart'))

panel.show(w)
nav('firm')
const employer = firm()
const clerk = render().querySelector('[data-nav^=eco-person-]').dataset.nav.slice(4)
nav(clerk)
assert(w.profiles[panel.id].work.id === employer)
assert(render().querySelector('[data-nav="eco-employer-' + employer + '"]'))
nav('employer-' + employer)
assert.equal(firm(), employer)
