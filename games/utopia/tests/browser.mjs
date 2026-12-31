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
// The deterministic clock can submit many full scene renders in a single
// browser turn. Complete each GPU batch before a new draw or navigation.
// In particular, do not leave eight driving frames in the old document
// when Playwright clicks the real save-and-return button.
async function painted() {
  const batch = await p.evaluateHandle(() => {
    const gl = game.display.r.getContext()
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    if (!fence) throw Error('No WebGL frame fence')
    gl.flush()
    return { gl, fence }
  })
  try {
    const done = await p.waitForFunction(({ gl, fence }) => {
      if (gl.isContextLost()) throw Error('WebGL context lost during a frame')
      const status = gl.clientWaitSync(fence, 0, 0)
      if (status === gl.WAIT_FAILED) throw Error('WebGL frame fence failed')
      return status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED
    }, batch, { polling: 32 })
    await done.dispose()
  } finally {
    await batch.evaluate(({ gl, fence }) => gl.deleteSync(fence))
    await batch.dispose()
  }
}
async function draw() {
  await ev('game.frame(0);ui.tick(true)')
  await painted()
}
const count = () => ev('game.world.lots.length')
const enterCity = async (choice) => {
  if (choice !== 'resume') {
    await painted()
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
  await draw()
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
      await draw()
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
  await painted()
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
  await draw()
  await shot('interchange')
  await btn('explore')
  await btn('ride')
  await p.keyboard.down('w')
  for (let i = 0; i < 8; i++) {
    await ev('game.frame(.08)')
    await painted()
  }
  await ev('ui.tick(true)')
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
    await draw()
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
  for (let i = 0; i < 2; i++) {
    await btn('explore')
    await btn('cutSample')
    await draw()
    assert.equal(await ev('game.section.lot.id'), 19)
    assert(await ev('game.display.u.maple.value.isDataTexture && game.section.u.maple.value === game.display.u.maple.value'))
    await p.waitForFunction(() => game.display.u.mapleSurface.value.image?.naturalWidth === 2048)
    assert(await ev(`(() => {
      const map = game.display.u.mapleSurface.value
      return map === game.section.u.mapleSurface.value && map.image.naturalHeight === 1024 &&
        map.colorSpace === '' && !map.flipY && map.generateMipmaps
    })()`))
    await p.waitForFunction(() => game.display.u.limestone.value?.image?.naturalHeight === 1024)
    await p.waitForFunction(() => game.display.u.brick.value?.image?.naturalHeight === 1024)
    assert(await ev('game.display.u.brick.value.image.naturalWidth === 2048'))
    await p.waitForFunction(() => game.display.u.asphalt.value?.image?.naturalHeight === 1024)
    assert(await ev('game.display.u.asphalt.value.image.naturalWidth === 2048'))
    await p.waitForFunction(() => game.display.u.gneiss.value.image?.naturalWidth === 2048)
    // Rock faces only occur in the outdoor shader. Reopening a cutaway
    // must keep that binding alive without adding a spare room sampler.
    assert(await ev(`(() => {
      const m=game.display.u.gneiss.value
      return m===game.display.mat.uniforms.gneiss.value && m.image.naturalHeight===1024 &&
        m.name==='qixia.gneiss.relief-Nx-Ny' && m.colorSpace==='' && !m.flipY &&
        m.generateMipmaps && m.anisotropy===8 && m.wrapS===m.wrapT &&
        game.display.mat.fragmentShader.includes('uniform sampler2D gneiss;') &&
        !('gneiss' in game.section.mat.uniforms) && !game.section.mat.fragmentShader.includes('sampler2D gneiss')
    })()`))
    await p.waitForFunction(()=>game.display.u.backwash.value.image?.naturalHeight===1024)
    assert(await ev(`(() => {
      const map=game.display.u.backwash.value
      return map===game.display.mat.uniforms.backwash.value && map.image.naturalWidth===2048 &&
        map.name==='south-bay.sand.height-Nx-Nz' && !map.flipY && map.generateMipmaps && map.anisotropy===8 &&
        map.colorSpace==='' && map.wrapS===map.wrapT &&
        game.display.mat.fragmentShader.includes('uniform sampler2D backwash;') &&
        !('backwash' in game.section.mat.uniforms) && !game.section.mat.fragmentShader.includes('sampler2D backwash')
    })()`))
    await p.waitForFunction(() => game.display.u.sward.value.image?.naturalHeight === 1024)
    assert(await ev(`(() => {
      const m=game.display.u.sward.value
      return m===game.display.mat.uniforms.sward.value && m.image.naturalWidth===2048 &&
        !('sward' in game.section.mat.uniforms) && m.name==='land.sward.cover-Nx-Nz' &&
        m.generateMipmaps && m.anisotropy===8 && !m.flipY && m.colorSpace===''
    })()`))
    assert(await ev('game.section.u.limestone.value === game.display.u.limestone.value'))
    assert(await ev('game.section.u.loomSurface.value === game.display.u.loomSurface.value'))
    await btn('cutBack')
  }
  await p.waitForFunction(() => game.display.u.kilnSurface.value.image?.naturalWidth === 2048)
  assert(await ev(`(() => {
    const map = game.display.u.kilnSurface.value
    return map.image.naturalHeight === 2048 && map.colorSpace === '' && !map.flipY &&
      map.generateMipmaps && map.anisotropy >= 4
  })()`))
  console.log('PASS clay texture data, mipmaps and sampling after reopening the cutaway')
  console.log('PASS coffee shop reuses colour and surface textures when reopening the cutaway')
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
  await p.waitForFunction(() => game.section?.u.loomSurface.value?.image?.naturalWidth === 2048)
  assert(await ev(`(() => {
    const map = game.display.u.loomSurface.value
    return map === game.section.u.loomSurface.value && map.image.naturalHeight === 2048 &&
      map.colorSpace === '' && !map.flipY && map.generateMipmaps && map.anisotropy >= 8
  })()`))
  console.log('PASS same woven texture object, raw channels and mipmaps in both cameras')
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
  await painted()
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
  await painted()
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
  await painted()
  await p.reload()
  await enterCity('resume')
  assert.equal(await mode(), 'north')
  assert.equal(await ev('game.world.mobility.raised.length'), 1)
  await p.keyboard.press('g')
  assert.equal(await p.locator('#atlas[open] [data-raised]').count(), 1)
  assert.equal(await p.locator('#atlas[open] [data-rapid]').count(), 1)
  await p.keyboard.press('Escape')
  console.log('PASS flyover and surface road, live retiming, queue map, new lift crossing and reload')
  await p.keyboard.press('k')
  const familyView = p.locator('.lifePage')
  const hero = Number(await familyView.getAttribute('data-resident'))
  const year = await ev('game.world.life.quarter')
  const residents = await ev('game.world.people.length')
  const fixedTime = await ev('game.world.minutes')
  await nav('life-meet')
  await nav('life-train')
  await nav('life-year')
  const child = await ev('game.world.life.children(' + hero + ')[0]')
  assert(Number.isInteger(child) && child >= 536)
  assert(await ev('game.world.life.get(' + hero + ').married'))
  assert.equal(await ev('game.world.life.quarter'), year + 4)
  assert.equal(await ev('game.world.minutes'), fixedTime)
  assert((await ev('game.world.people.length')) > residents)
  assert.match(await p.locator('#lifeEvents').innerText(), /迎来了/)
  await shot('family')
  await p.setViewportSize({ width: 390, height: 844 })
  await nav('life-select-' + child)
  assert.equal(await familyView.getAttribute('data-resident'), String(child))
  assert.match(await familyView.innerText(), /婴幼儿/)
  await shot('newborn-phone')
  await nav('life-select-' + hero)
  await nav('life-homes')
  const listing = p.locator('[data-nav^="life-move-"]:visible').first()
  const address = Number((await listing.getAttribute('data-nav')).split('-')[2])
  await listing.click()
  const livingAt = () => ev('game.world.profiles[' + child + '].home.id')
  assert.equal(await livingAt(), address)
  await p.keyboard.press('Escape')
  await p.setViewportSize({ width: 1200, height: 740 })
  await painted()
  await p.reload()
  await enterCity('resume')
  assert.equal(await livingAt(), address)
  assert.equal(await ev('game.world.life.children(' + hero + ')[0]'), child)
  assert.equal(await ev('game.world.life.quarter'), year + 4)
  assert.equal(await ev('game.world.mobility.raised.length'), 1)
  console.log('PASS family story, career training, marriage, baby, household move on phone and automatic reload')
  await p.keyboard.press('y')
  const eco = p.locator('.ecoPage')
  assert.equal(await eco.getAttribute('data-quarter'), String(year + 4))
  const priorTax = await ev('game.world.money.policy.income')
  await nav('eco-up-income')
  await nav('eco-up-commerce')
  assert.equal(await ev('game.world.money.policy.income'), priorTax + 1)
  await nav('eco-quarter')
  assert.equal(await eco.getAttribute('data-quarter'), String(year + 5))
  const cash = await ev('game.world.money.balance')
  assert(await ev('game.world.money.last.spending > 0 && game.world.money.last.income > 0'))
  assert.equal(await ev('game.world.minutes'), fixedTime)
  await shot('ledger')
  await p.setViewportSize({ width: 390, height: 844 })
  await nav('eco-firm')
  await nav('eco-shop')
  const firm = Number(await p.locator('[data-firm]').getAttribute('data-firm'))
  const strategy = () => ev('game.world.money.firms.get(' + firm + ').mode')
  await nav('eco-mode-2')
  assert.equal(await strategy(), 2)
  await nav('eco-home')
  assert.match(await eco.innerText(), /累计欠租/)
  assert(await eco.evaluate(e => e.scrollWidth <= e.clientWidth + 1))
  await p.keyboard.press('Escape')
  await p.setViewportSize({ width: 1200, height: 740 })
  await painted()
  await p.reload()
  await enterCity('resume')
  assert.equal(await strategy(), 2)
  assert.equal(await ev('game.world.money.policy.commerce'), 110)
  assert.equal(await ev('game.world.money.balance'), cash)
  assert.equal(await ev('game.world.money.quarter'), year + 5)
  assert.equal(await livingAt(), address)
  console.log('PASS municipal accounts, tax and budget controls, mobile retail strategy and household reload')
  const baselineLots = await count()
  await p.keyboard.press('u')
  await nav('sos-build')
  assert.equal(await count(), baselineLots + 4)
  await nav('sos-auto')
  await nav('sos-fire')
  const engine = await ev('game.world.services.state.calls[0].car')
  assert.equal(await ev('game.world.cars[' + engine + '].response'), 'fire')
  await shot('dispatch')
  await nav('c' + engine)
  assert(await ev('game.camera.following === game.world.cars[' + engine + ']'))
  assert.equal(await p.locator('[data-do="drive"]:visible').count(), 0)
  await snap()
  await draw()
  await shot('engine')
  await p.keyboard.press('u')
  await p.setViewportSize({ width: 390, height: 844 })
  await nav('sos-health')
  await nav('sos-police')
  assert(await p.locator('.cuBoard .bScroll').evaluate(e => e.scrollWidth <= e.clientWidth + 1))
  await shot('dispatch-phone')
  await p.keyboard.press('Escape')
  await p.setViewportSize({ width: 1200, height: 740 })
  await painted()
  await p.reload()
  await enterCity('resume')
  assert.equal(await ev('game.world.services.state.automatic'), false)
  assert.equal(await ev('game.world.services.state.calls.length'), 3)
  assert.equal(await ev('game.world.services.state.calls[0].car'), engine)
  assert.equal(await ev('game.world.money.balance'), cash)
  assert.equal(await livingAt(), address)
  console.log('PASS civic buildings, simulated response crews, follow engine, mobile exercises and reload')
  await p.keyboard.press('n')
  await draw()
  const reservedBay = await ev('game.world.coupe.bay')
  assert(reservedBay >= 0)
  assert(await ev('game.world.coupe.active'))
  await shot('bay')
  await p.keyboard.press('v')
  assert(await ev('game.world.coupe.cockpit'))
  await p.keyboard.press('f')
  assert.equal(await ev('game.camera.street.mode'), 'walk')
  await p.keyboard.press('f')
  assert(await ev('game.world.coupe.active'))
  await btn('parkCar')
  await ev('game.world.step(34)')
  await draw()
  assert.equal(await ev('game.world.coupe.bay'), -1)
  assert(await ev('game.world.coupe.distance>5 && !game.world.coupe.assist'))
  await shot('coupe')
  await p.keyboard.press('Escape')
  assert.equal(await ev('game.world.coupe.active'), false)
  await btn('explore')
  await btn('inside-hospital')
  assert.equal(await ev('game.camera.street.building.kind'),'hospital')
  await btn('buy')
  await ev('game.world.step(4.5)')
  await draw()
  assert(await ev('game.world.coupe.stamps.includes("急诊登记")'))
  await btn('cutOpen')
  await draw()
  assert.equal(await ev('game.section.lot.kind'),'hospital')
  await shot('hospital')
  await p.keyboard.press('Escape')
  console.log('PASS parking, dismount, cockpit, assisted departure, hospital service and cutaway')
  const previousLots = await count()
  const oldTime = await ev('game.world.minutes')
  const previousQuarter = await ev('game.world.life.quarter')
  const oldBalance = await ev('game.world.money.balance')
  await p.keyboard.press('o')
  assert(await p.locator('[data-nav="era-build"]').isDisabled())
  await nav('era-open')
  await nav('era-build')
  assert.equal(await ev('game.world.era.stage'), 1)
  assert.equal(await ev('game.world.money.balance'), oldBalance - 180000)
  assert(await count() > previousLots)
  await nav('era-visit-1')
  await snap()
  await draw()
  assert(await ev('game.camera.now.x > 540'))
  await shot('east-quay')
  await p.keyboard.press('o')
  await nav('era-focus-1')
  await nav('era-time-4')
  await p.setViewportSize({ width: 390, height: 844 })
  await nav('era-build')
  assert.equal(await ev('game.world.era.stage'), 2)
  await nav('era-time-40')
  assert(await p.locator('.eraPage').evaluate(el => el.scrollWidth <= el.clientWidth + 1))
  await shot('almanac-phone')
  await p.setViewportSize({ width: 1200, height: 740 })
  await nav('era-time-40')
  await shot('almanac')
  assert.equal(await ev('game.world.life.quarter'), previousQuarter + 84)
  assert.equal(await ev('game.world.minutes'), oldTime)
  assert(await ev('game.world.life.exits.size > 0 && game.world.life.arrived.size > 0'))
  const almanac = () => ev('[game.world.era.snapshot(),game.world.people.length,game.world.life.exits.size,game.world.money.balance,game.world.roads,game.world.coupe.save()]')
  const throughYears = await almanac()
  await p.locator('.eraFamily button').last().click()
  assert(await p.locator('.lifePage').isVisible())
  await p.keyboard.press('Escape')
  await painted()
  await p.reload()
  await enterCity('resume')
  assert.deepEqual(await almanac(), throughYears)
  assert.equal(await ev('game.world.mobility.raised.length'), 1)
  assert(await ev('game.world.coupe.stamps.includes("急诊登记")'))
  console.log('PASS urban evolution, both annexes, employment cycles, new generations, archived residents and mobile reload')
  await btn('gear')
  const lifeMode = p.getByRole('switch', { name: '稳定生活' })
  assert.equal(await lifeMode.getAttribute('aria-checked'), 'false')
  const speed = await ev('game.world.speed')
  await lifeMode.press('Space')
  assert.equal(await ev('game.world.speed'), speed)
  assert.equal(await lifeMode.getAttribute('aria-checked'), 'true')
  await shot('stable')
  await painted()
  await p.reload()
  await enterCity('resume')
  assert.equal(await ev('game.world.stable'), true)
  const midnight = () => ev('game.world.setTime(1439.9); game.world.step(1); game.world.life.quarter')
  assert.equal(await midnight(), previousQuarter + 84)
  assert.deepEqual(await almanac(), throughYears)
  for (const [key, action] of [['k', 'life-year'], ['y', 'eco-quarter'], ['o', 'era-time-40']]) {
    await p.keyboard.press(key)
    assert(await p.locator('[data-nav="' + action + '"]').isDisabled())
    assert.match(await p.locator('#cityBoard').innerText(), /稳定生活/)
  }
  await p.keyboard.press('Escape')
  await p.setViewportSize({ width: 390, height: 844 })
  await btn('time')
  assert.equal(await lifeMode.getAttribute('aria-checked'), 'true')
  assert(await p.locator('#panel').evaluate(el => el.scrollWidth <= el.clientWidth + 1))
  await shot('stable-time-phone')
  await lifeMode.click()
  assert.equal(await lifeMode.getAttribute('aria-checked'), 'false')
  assert.equal(await midnight(), previousQuarter + 85)
  console.log('PASS stable life, keyboard switch, protected seasons, saved city and mobile resume')
  // At the waterline the mirror may sample the local atlas before it is
  // drawn. Low quality also leaves both sea captures idle for a frame.
  await painted()
  const captures = await p.evaluate(() => {
    const d = game.display, gl = d.r.getContext(), rig = game.camera
    const level = d.level, update = rig.update
    const results = []
    game.world.supply.setWeather(game.world, 0)
    game.world.setTime(572)
    rig.stop()
    rig.update = () => {
      d.cam.position.set(35.569, .177, 280.046)
      d.cam.lookAt(33.183, -.264, 241.279)
      d.cam.updateMatrixWorld()
      rig.now.d = 3
    }
    try {
      for (const quality of [1, 2, 0, 2]) {
        d.resize(quality)
        for (const [map, sampler] of [
          [d.localShade.atlas, d.u.contactDepth],
          [d.reflection, d.u.mirrorDepth],
          [d.refraction.target, d.u.bedDepth],
        ]) {
          const z = sampler.value
          if (z !== map.depthTexture || z.image.width !== map.width || z.image.height !== map.height)
            throw Error('Stale capture depth at quality ' + quality)
        }
        game.frame(0)
        results.push([gl.getError(), d.refraction.params.w, d.localShade.params.w])
      }
    } finally {
      rig.update = update
      d.resize(level)
    }
    return results
  })
  await painted()
  assert.deepEqual(captures, [[0, 1, 1], [0, 1, 1], [0, 0, 1], [0, 1, 1]])
  console.log('PASS shoreline depth, local shade and mirror after quality switches')
  assert.deepEqual(errors, [])
  console.log('PASS tour, UI toggle, Web Audio, automatic save, reload, favorites. No JS or shader errors')
} finally {
  await b.close()
}
