// Fresh isolated QA context per build. Await window.game?.first, then:
// await page.evaluate(cafeView, { view: 'counter', phase: 'brew' })
// One page can cycle through all five views. Use the same order for both builds.
// No renderer overrides. The game clock is locked, but game.frame(dt) still
// animates the order. Capture the returned pose before advancing the clock.
export function cafeView({ view = 'counter', phase = 'brew', order, lamp, time = 572, weather = 0 } = {}) {
  const { game: g, ui } = window
  if (!g?.first) throw Error('Wait for window.game?.first in ?qa=1')
  if (!['counter', 'detail', 'door', 'section', 'aerial', 'board', 'tray', 'till', 'pantry', 'chairs'].includes(view)) throw Error('Unknown cafe view')
  const progress = typeof phase === 'number' ? phase : ({ approach: .12, brew: .56, foam: .71, idle: 0 })[phase]
  if (!(progress >= 0 && progress <= 1)) throw Error('Expected brew progress 0..1, approach, brew, foam or idle')
  const w = g.world, c = g.camera, d = g.display, b = w.breakfast, shop = b.shop
  if (shop?.id !== 19 || shop.turn !== 0) throw Error('Use the original demo city in a clean QA context')
  g.closeSection()
  c.stop()
  ui.panel = ''
  g.mode('browse')
  c.keys.clear()

  // At 09:32 the demonstration city has a genuine resident coffee order.
  // At u=.56 the barista grips the cup and the coffee stream is visible.
  const t = phase === 'idle' ? 9 : Math.min(2.999, Math.max(.001, progress * 3))
  w.speed = 1
  if (w.minutes !== 572 || !w.locked || w.weather !== 0 || Math.abs(w.t - t) > .00001) {
    w.locked = true
    w.supply.setWeather(w, 0)
    w.t = 0
    w.setTime(572)
    w.step(t)
  }
  // Keep the standard espresso order untouched. The separate service
  // suite samples a paid breakfast at precise points on its real timeline.
  if (order) {
    const index = ['fetch','prep','cut','plate','brew','serve'].indexOf(order)
    if (index < 0 || progress >= 1) throw Error('Unknown service pose')
    b.stockTime = 0
    b.cook = 5.8 * (1 - (index + progress) / 5.99999)
    b.after(w)
  }
  const state = b.scene(w)
  if (state.worker == null || state.stage !== (order || (phase === 'idle' ? 'idle' : 'brew')) ||
      (phase !== 'idle' && Math.abs(state.u - progress) > .001)) {
    throw Error('Unexpected cafe action ' + JSON.stringify(state))
  }

  if (w.weather !== weather) w.supply.setWeather(w, weather)
  // Sample only solar time here. setTime() reassigns shifts and can
  // send the worker to open the shop while the cup remains at the brewer.
  // The separate paused-clock simulation test exercises a real time jump.
  w.minutes = time
  if (typeof lamp === 'boolean' && w.rooms.light(shop, 0, w.minutes) !== lamp) w.rooms.switch(shop, 0, w.minutes)
  if (view === 'section') {
    g.openSection(shop, 0, 0)
    g.section.zoom = g.section.scale = 1.36
  } else if (view === 'aerial') {
    // Negative control. The real roof hides the machine at city scale.
    c.focus(shop)
    Object.assign(c.goal, { d: 48, pitch: 1.01 })
  } else {
    const v = c.explore(w)
    v.arrive(shop)
    if (view !== 'door') {
      // Keep the actual 1.18 eye height and 66° lens. Walk from the doorway
      // through the ordinary collision checks, keeping clear of the tables.
      const [x, z, yaw, pitch] = {
        counter: [.205, .36, 0, .01], detail: [.69, -.22, .61, .01],
        board: [-1.29, -.18, -.068, .31], tray: [-.46, -.21, .067, .391],
        till: [1.08, -.151, .211, .043], pantry: [-1.99, -.072, .31, .015],
        chairs: [.542, .389, -2.321, .392],
      }[view]
      v.yaw = 0
      const forward = () => v.step((1.66 - z) / 1.04, new Set(['KeyW']))
      if (order) forward()
      v.step(Math.abs(x) / 1.04, new Set([x < 0 ? 'KeyA' : 'KeyD']))
      if (!order) forward()
      if (Math.hypot(v.x - shop.x - x, v.z - shop.z - z) > .001) throw Error(view + ' path blocked')
      v.yaw = yaw
      v.pitch = pitch
    }
  }
  d.dirty = true
  d.lastReflection = -1
  c.update(0, w, true)
  if (!ui.hidden) ui.action('hide')
  g.frame(0)
  ui.tick(true)
  const cam = g.section?.cam ?? c.cam
  return {
    workerPose: b.worker?.visit && [b.worker.visit.x, b.worker.visit.z, b.worker.visit.a],
    lamp: typeof lamp === 'boolean' ? w.rooms.light(shop, 0, w.minutes) : undefined, view, phase, lot: shop.id, time: w.minutes, weather: w.weather, t: w.t,
    stage: b.scene(w).stage, u: b.scene(w).u, worker: b.scene(w).worker, action: b.worker?.action,
    eye: cam.position.toArray(), rotation: cam.quaternion.toArray(), projection: cam.projectionMatrix.toArray(),
    size: [g.canvas.width, g.canvas.height], quality: d.level, calls: d.calls, triangles: d.triangles,
  }
}
