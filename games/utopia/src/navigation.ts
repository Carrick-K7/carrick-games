import type { Game } from './game.ts'
import { facilities } from './landmarks.ts'
import { cycleViews } from './cycleArt.ts'
export function navigate(g: Game, key: string, action: (key: string) => void) {
  const w = g.world,
    c = g.camera
  g.mode('browse')
  const id = Number(key.slice(1))
  if (key.startsWith('dog')) {
    const dog = w.pets.dogs.get(Number(key.slice(3)))
    if (dog?.owner.home) {
      g.openSection(dog.owner.home, dog.owner.id)
      if (g.section) g.section.focusPet = true
    }
  } else if (key === 'cycle-walk') {
    c.explore(w).walk({ x: 396, z: -231.3 })
    if (c.street) c.street.yaw = Math.PI
  } else if (key.startsWith('cycle')) {
    const view = cycleViews[Number(key.slice(5))]
    if (view) {
      const [x, y, z] = view.look
      const [dx, dy, dz] = view.eye.map((e, i) => e - view.look[i])
      c.stop()
      c.goal = {
        x,
        y,
        z,
        d: Math.hypot(dx, dy, dz),
        yaw: Math.atan2(dx, dz),
        pitch: Math.atan2(dy, Math.hypot(dx, dz)),
      }
      g.notify('澄光智造岛 · ' + view.name)
    }
  } else if (key[0] === 'f' || key.startsWith('site')) {
    const f = key[0] === 'f' ? facilities[id] : facilities[facilities.length - 11 + Number(key.slice(4))]
    if (f) {
      c.stop()
      c.goal = { x: f.x, z: f.z, y: f.y, d: f.span, pitch: f.pitch, yaw: f.yaw }
      g.notify(f.area + ' · ' + f.name)
    }
  } else if (key === 'park') {
    c.stop()
    c.goal = { x: 153, z: 153, y: 4, d: 203, pitch: 0.71, yaw: 0.29 }
  } else if (
    key.startsWith('view-') ||
    key.startsWith('play-') ||
    key === 'inside-shop' ||
    key === 'cutSample'
  )
    action(key)
  else if (key[0] === 'b') {
    const l = w.lots.find((l) => l.id === id)
    if (l) g.follow(l)
  } else if (key[0] === 'g') action('garage-' + id)
  else if (key[0] === 'p') {
    if (w.life.exits.has(id)) action('life-' + id)
    else if (w.profiles[id]?.home) g.follow(w.profiles[id])
  }
  else if (key[0] === 'c') g.follow(w.cars[id])
  else if (key[0] === 't') g.follow(w.trains[id])
  else if (key[0] === 'r') {
    w.rides.robot = id
    c.startActivity('robot', w)
  }
  g.change()
}
