// Run with CHROME_PATH pointing to a Chrome/Edge executable. Uses the game's deterministic QA clock.
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  headless: true,
  args: process.env.SWIFT
    ? [
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--no-sandbox',
        '--disable-dev-shm-usage',
      ]
    : [],
})
const p = await b.newPage({ viewport: { width: 1200, height: 740 }, acceptDownloads: true })
p.setDefaultTimeout(120000)
const errors = []
p.on('pageerror', (e) => {
  errors.push(e.message)
  console.error(e)
})
p.on('console', (m) => {
  if (m.type() === 'error') {
    errors.push(m.text())
    console.error(m.text())
  }
})
const url =
  (process.env.CG_UTOPIA_URL ||
    pathToFileURL(
      'dist/Carrick-Utopia-V' + JSON.parse(fs.readFileSync('package.json', 'utf8')).version + '.html',
    ).href) + '?qa=welcome'
const ev = (js) => p.evaluate(js)
const btn = (key) =>
  p
    .locator('[data-do="' + key + '"]')
    .first()
    .click()
const shot = async (name) => {
  if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/' + name + '.png' })
}
const snap = async () => ev('game.camera.update(0,game.world,true)')
const coords = async (x, y, z) => ev('game.camera.screen(' + [x, y, z] + ')')
const click = async (pos) => p.mouse.click(pos.x, pos.y)
const nav = (key) =>
  p
    .locator('[data-nav="' + key + '"]:visible')
    .first()
    .click()
const draw = () => ev('game.frame(0);ui.tick(true)')
const count = () => ev('game.world.lots.length')
const enterCity = async (choice) => {
  if (choice !== 'resume') {
    await btn('menu')
    await p.locator('#welcome [data-start="new"]').click()
  }
  await p.locator('#welcome [data-start="' + choice + '"]').click()
  await p.waitForFunction('window.game&&game.first')
}
try {
  await p.goto(url)
  await enterCity('resume')
  console.log(
    'boot',
    await ev('[game.first,game.world.lots.length,document.getElementById("clock").textContent]'),
  )
  await p.keyboard.press('g')
  await p.locator('#atlas[open]').waitFor()
  // The development map adds four industrial landmarks and seven coastal attractions.
  assert.equal(await p.locator('#lotGrid .property').count(), 432 + 43)
  for (const name of ['生态温室', '海湾之眼'])
    assert.equal(await p.locator('#lotGrid .property[aria-label*="' + name + '"]').count(), 1)
  await shot('catalog')
  await p.locator('#lotSearch').fill('#013')
  assert.equal(await p.locator('#lotGrid .property').count(), 1)
  await p.locator('#lotGrid .property').first().click()
  await snap()
  assert.equal(await ev('game.selected?.id'), 13)
  await btn('restyle')
  assert.equal(await ev('game.selected?.design'), 5)
  await p.keyboard.press('Control+z')
  assert.equal(await ev('game.world.lots.find(l=>l.id===13).design'), undefined)
  await btn('home')
  await snap()
  console.log('PASS building catalog and style change')
  for (const mode of ['bumper', 'climb', 'ferry', 'horses', 'lift']) {
    await btn('explore')
    await btn('play-' + mode)
    await snap()
    assert.equal(await ev('game.camera.activity?.mode'), mode)
    await shot(mode)
    await p.keyboard.press('Escape')
    assert.equal(await ev('game.camera.activity'), null)
  }
  await btn('home')
  await snap()
  await btn('gear')
  await btn('seat')
  await snap()
  assert.equal(await ev('game.camera.seat?.id'), 19)
  const origin = await ev('game.display.cam.position.toArray()')
  await ev('game.camera.rotate(93,23);game.camera.update(0,game.world,true)')
  assert.ok(
    await ev(
      'game.display.cam.position.distanceTo({x:' +
        origin[0] +
        ',y:' +
        origin[1] +
        ',z:' +
        origin[2] +
        '})<0.0001',
    ),
  )
  await btn('exitView')
  await btn('gear')
  await btn('view-0')
  await snap()
  assert.ok(await ev('game.display.cam.position.distanceTo({x:74,y:18,z:96})<0.001'))
  await btn('home')
  await snap()
  console.log('PASS cafe seat, look around, bridge viewpoint, home')
  await btn('build')
  await btn('kind-park')
  await snap()
  await p.keyboard.press('r')
  const pad = await ev('game.pads[0]')
  const center = await coords(pad.x, 0, pad.z)
  await p.mouse.move(center.x, center.y)
  await ev('game.frame(0);ui.tick(true)')
  await shot('preview')
  console.log('preview', await ev('[game.reason,game.ghost,game.camera.now]'))
  await click(center)
  assert.equal(await count(), 433)
  assert.equal(await ev('game.world.lots.at(-1).turn'), 1)
  await click(center)
  assert.equal(await count(), 433)
  await btn('move')
  await click(await coords(pad.x, 0.68, pad.z))
  assert.equal(await ev('game.moving?.id'), await ev('game.world.lots.at(-1).id'))
  await click(await coords(58.75, 0, 33.75))
  assert.equal(await ev('game.world.lots.at(-1).x'), 58.75)
  await btn('remove')
  await click(await coords(58.75, 0.76, 33.75))
  assert.equal(await count(), 432)
  await p.keyboard.press('Control+z')
  assert.equal(await count(), 433)
  await p.keyboard.press('Control+y')
  assert.equal(await count(), 432)
  await p.keyboard.press('Control+z')
  assert.equal(await count(), 433)
  console.log('PASS place, rotate, collision guard, move, delete, undo, redo')
  await btn('browse')
  await btn('time')
  await btn('hour-1215')
  await btn('lock')
  await btn('weather-2')
  await btn('close')
  await btn('pause')
  const before = await ev('game.world.t')
  await ev('game.world.step(1)')
  assert.equal(await ev('game.world.t'), before)
  await btn('pause')
  await btn('speed')
  await ev('game.world.step(.1)')
  assert.equal(await ev('game.world.minutes'), 1215)
  assert.equal(await ev('game.world.speed'), 2)
  await btn('files')
  await btn('save')
  const dl = p.waitForEvent('download')
  await btn('export')
  const file = await dl,
    content = fs.readFileSync(await file.path())
  assert.equal(JSON.parse(content).buildings.length, 433)
  await enterCity('empty')
  assert.equal(await count(), 0)
  await btn('files')
  await btn('backup')
  assert.equal(await count(), 433)
  await btn('files')
  await enterCity('demo')
  assert.equal(await count(), 432)
  await btn('files')
  await p.locator('#file').setInputFiles({ name: 'city.json', mimeType: 'application/json', buffer: content })
  await p.waitForFunction('game.world.lots.length===433')
  assert.equal(await ev('game.world.weather'), 2)
  console.log('PASS time, pause, speed, lock, weather, manual, empty, backup, export, import')
  await btn('home')
  await snap()
  for (const kind of ['car', 'person', 'train']) {
    const cmd = 'game.world.' + { car: 'cars', person: 'people', train: 'trains' }[kind]
    const pos = await ev(
      '(()=>{for(const a of ' +
        cmd +
        '){let v=game.camera.screen(a.x,a.y+(a.type==="train"?1:.57),a.z);if(v.x>352&&v.x<1100&&v.y>131&&v.y<625&&game.camera.pick(v.x,v.y,game.world)===a)return v}})()',
    )
    assert.ok(pos, 'could not find ' + kind)
    await click(pos)
    assert.equal(await ev('game.selected?.type'), kind)
    if (kind === 'person') await btn('star')
    await btn('locate')
    await snap()
    assert.equal(await ev('game.camera.following?.type'), kind)
    if (kind === 'person') {
      await ev('game.frame(0);ui.tick(true)')
      await shot('resident')
    }
    await btn('exitView')
    await btn('home')
    await snap()
  }
  console.log('PASS direct 3D hit tests and follow for car, person, train')
  await btn('tour')
  const angle = await ev('game.camera.now.yaw')
  await ev('game.camera.update(4,game.world,true)')
  assert.ok((await ev('game.camera.tour')) && angle !== (await ev('game.camera.now.yaw')))
  await p.keyboard.press('h')
  assert.ok(!(await p.locator('#dock').isVisible()))
  await p.keyboard.press('h')
  await p.keyboard.press('Escape')
  await btn('sound')
  assert.ok(await ev('game.sound.playing'))
  await ev('game.sound.update(game.world,game.display.cam.position)')
  await btn('sound')
  await ev('game.save()')
  await p.reload()
  await enterCity('resume')
  assert.equal(await count(), 433)
  assert.equal(await ev('game.stars.size'), 1)
  assert.equal(await ev('game.world.weather'), 2)
  await btn('files')
  await btn('restore')
  assert.equal(await count(), 433)
  await btn('explore')
  await btn('view-6')
  await snap()
  await ev('game.frame(0);ui.tick(true)')
  await shot('interchange')
  await btn('explore')
  await btn('ride')
  await p.keyboard.down('w')
  await ev('for(let i=0;i<8;i++)game.frame(.08);ui.tick(true)')
  await p.keyboard.up('w')
  assert.equal(await ev('game.camera.street.mode'), 'drive')
  await shot('drive')
  await btn('stepOut')
  assert.equal(await ev('game.camera.street.mode'), 'walk')
  await btn('exitView')
  for (const type of ['shop', 'library']) {
    await btn('explore')
    await btn('inside-' + type)
    await btn('sit')
    await ev('game.frame(0);ui.tick(true)')
    assert.ok(await ev('game.camera.street.sitting'))
    await shot('window-' + type)
    await p.keyboard.press('e')
    assert.equal(await ev('game.camera.street.mode'), 'walk')
    await btn('exitView')
  }
  await btn('grow')
  await btn('project')
  assert.ok(await ev('game.selected.growth'))
  await btn('gear')
  await btn('bench')
  await ev('for(let i=0;i<910;i++)game.record(1/60)')
  assert.ok(await ev('game.report.includes("60.0 FPS")'))
  console.log('PASS manual reload and FPS arithmetic with a synthetic 60 Hz clock')
  await btn('files')
  await enterCity('demo')
  await btn('board')
  await nav('tab8')
  await nav('shift0')
  await nav('morning')
  assert.deepEqual(await ev('[game.world.minutes,game.selected.id,game.world.breakfast.cargo]'), [202, 16, 0])
  await snap()
  await ev('game.world.step(7)')
  await draw()
  assert.equal(await ev('game.world.breakfast.phase'), 'crate')
  await shot('packing')
  await p.evaluate(() => {
    const w = game.world,
      b = w.breakfast
    for (let i = 0; i < 750 && (!b.cold || b.cook > 0 || b.stockTime > 0 || w.minutes < 420); i++) w.step(1)
  })
  const cold = await ev('game.world.breakfast.cold')
  assert(cold > 0)
  await draw()
  await btn('board-8')
  assert.match(await p.locator('.bManifest').textContent(), /#1/)
  await nav('inside-shop')
  await draw()
  await btn('sandwich')
  assert.equal(await ev('game.world.rooms.purchase?.batch'), 1)
  await btn('sandwich')
  assert.equal(await ev('game.world.breakfast.cold'), cold - 1)
  console.log('PASS truck, cold stock and one charge for a repeated click')
  await shot('sandwich')
  await btn('exitView')
  await btn('board')
  await nav('tab9')
  const store = await ev('game.world.supply.state.store.slice()')
  await nav('grid-run2')
  assert.match(await p.locator('.bProjection').textContent(), /末周均量/)
  assert.deepEqual(await ev('game.world.supply.state.store'), store)
  await shot('circulation')
  await nav('cycle-walk')
  await snap()
  await draw()
  assert.equal(await p.locator('#streetName').textContent(), '海上循环站')
  await shot('water-works')
  console.log('PASS projection and recycling walk')
  await btn('exitView')
  await btn('board')
  await nav('tab10')
  await p.setViewportSize({ width: 390, height: 844 })
  await p.locator('.scPeople [data-social]').first().click()
  await shot('journal-phone')
  const dog = p.locator('.scPortrait [data-nav^=dog]')
  const owner = Number((await dog.getAttribute('data-nav')).slice(3))
  await dog.click()
  await draw()
  assert.equal(await ev('game.section.lot.id'), await ev('game.world.profiles[' + owner + '].home.id'))
  await btn('pet-ball')
  await ev('game.world.step(4)')
  await draw()
  assert.equal(await ev('game.world.pets.dogs.get(' + owner + ').games'), 1)
  await shot('dog-phone')
  console.log('PASS journal and pet in cutaway')
  for (const [width, height] of [
    [320, 600],
    [568, 320],
    [844, 390],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height })
    await draw()
    const visible = await p.locator('.cutPet button, [data-do="cutWalk"]').evaluateAll((buttons) =>
      buttons.every((b) => {
        const r = b.getBoundingClientRect()
        return (
          r.left >= 0 &&
          r.top >= 0 &&
          r.right <= innerWidth &&
          r.bottom <= innerHeight &&
          b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
        )
      }),
    )
    assert(visible, 'pet controls outside viewport at ' + width + ' x ' + height)
  }
  await btn('cutWalk')
  await draw()
  await btn('pet-come')
  await btn('stairs')
  assert.equal(await p.locator('[data-do="pet-come"]').count(), 0)
  await btn('stairs')
  await btn('exitView')
  await p.setViewportSize({ width: 1200, height: 740 })
  await ev('game.save()')
  await p.reload()
  await enterCity('resume')
  assert.equal(await ev('game.world.pets.dogs.get(' + owner + ').games'), 1)
  assert.equal(await ev('game.world.breakfast.receipt'), 1)
  console.log(
    'PASS first truck, counter, projection, recycling station, journal, touch layouts and persistent pet',
  )
  await btn('explore')
  await btn('overpass-0')
  const completeCrossing = async () => {
    const result = await p.evaluate(() => {
      const v = game.camera.street
      const bridge = v.guide?.bridge
      let high = 0
      for (let i = 0; i < 500 && v.guide; i++) {
        game.world.step(0.04)
        game.camera.update(0.04, game.world)
        high = Math.max(high, v.y)
      }
      return [bridge, high > 4.8, v.y < 1.2, game.world.walker === v, v.bridgeDoor?.name]
    })
    assert.deepEqual(result, ['中环天桥', true, true, true, '中环天桥'])
    await draw()
  }
  await completeCrossing()
  assert.match(await p.locator('[data-do="enter"]:visible').innerText(), /中环天桥/)
  await p.keyboard.press('e')
  await completeCrossing()
  await p.keyboard.press('Escape')
  assert.equal(await ev('game.camera.street'), null)
  console.log('PASS first-person pedestrian bridge, lift, re-entry and exit')
  const beforePlan = await count()
  await btn('plan')
  await snap()
  const plot = async (x, z) => click(await coords(x, 0, z))
  await plot(360, -484)
  await plot(480, -484)
  await p.keyboard.press('Escape')
  await plot(420, -484)
  await plot(420, -544)
  await plot(420, -444)
  assert.equal(await ev('game.world.roads.length'), 4)
  await btn('planTool-home')
  await plot(385, -494.5)
  await btn('planTool-business')
  await plot(385, -473.5)
  assert.equal(await count(), beforePlan + 2)
  await btn('planTool-erase')
  await plot(385, -484)
  assert.equal(await ev('game.world.roads.length'), 4)
  await plot(420, -527)
  assert.equal(await ev('game.world.roads.length'), 3)
  await btn('undo')
  assert.equal(await ev('game.world.roads.length'), 4)
  await btn('planDone')
  await ev('game.save()')
  await p.reload()
  await enterCity('resume')
  assert.equal(await count(), beforePlan + 2)
  assert.equal(await ev('game.world.roads.length'), 4)
  await p.keyboard.press('g')
  await p.locator('#atlas[open] [data-streets]').waitFor({ state: 'attached' })
  await p.keyboard.press('Escape')
  await p.setViewportSize({ width: 390, height: 844 })
  await btn('plan')
  await snap()
  await draw()
  await shot('new-streets')
  await btn('planDone')
  await p.setViewportSize({ width: 1200, height: 740 })
  console.log('PASS road drawing, zoning, protected lots, erase, undo, reload, map and mobile editor')
  await btn('traffic')
  await snap()
  await btn('trafficExample')
  await snap()
  await draw()
  assert.equal(await count(), beforePlan + 2)
  assert.equal(await ev('game.world.network.edges.filter(e=>e.raised).length'), 1)
  assert.equal(await ev('game.world.network.edges.filter(e=>e.custom && e.rapid).length'), 1)
  await btn('trafficTool-raised')
  await plot(480, -484)
  assert.equal(await ev('game.world.mobility.raised.length'), 0)
  await plot(480, -544)
  await plot(480, -424)
  assert.equal(await ev('game.world.mobility.raised.length'), 1)
  await btn('trafficTool-signal')
  await btn('trafficTiming-north')
  const mode = () => ev('game.world.mobility.signals.find(s=>s.x===420 && s.z===-484).mode')
  await ev('window.testTraffic = game.world.cars[0]')
  await plot(420, -484)
  assert.equal(await mode(), 'north')
  await btn('undo')
  assert.equal(await mode(), 'east')
  await btn('redo')
  assert.equal(await mode(), 'north')
  assert(await ev('window.testTraffic === game.world.cars[0]'))
  await btn('trafficTool-heat')
  await btn('trafficFocus-busy')
  await snap()
  await draw()
  assert.match(await p.locator('#trafficSummary').textContent(), /在途.*排队/)
  await shot('traffic-heat')
  await btn('trafficFocus-district')
  await snap()
  await btn('trafficTool-bridge')
  await btn('trafficWalk')
  const crossing = await p.evaluate(() => {
    const v = game.camera.street
    const name = v.guide.bridge
    let high = 0
    for (let i = 0; i < 500 && v.guide; i++) {
      game.world.step(0.04)
      game.camera.update(0.04, game.world)
      high = Math.max(high, v.y)
    }
    return [name, high > 4.8, v.y < 1.2, !v.guide, v.bridgeDoor?.name === name]
  })
  assert.match(crossing[0], /^潮汐/)
  assert(crossing.slice(1).every(Boolean))
  await p.keyboard.press('Escape')
  await ev('game.save()')
  await p.reload()
  await enterCity('resume')
  assert.equal(await mode(), 'north')
  assert.equal(await ev('game.world.mobility.raised.length'), 1)
  await p.keyboard.press('g')
  assert.equal(await p.locator('#atlas[open] [data-raised]').count(), 1)
  assert.equal(await p.locator('#atlas[open] [data-rapid]').count(), 1)
  await p.keyboard.press('Escape')
  console.log('PASS flyover and surface road, live retiming, queue map, new lift crossing and reload')
  assert.deepEqual(errors, [])
  console.log('PASS tour, UI toggle, Web Audio, automatic save, reload, favorites. No JS or shader errors')
} finally {
  await b.close()
}
