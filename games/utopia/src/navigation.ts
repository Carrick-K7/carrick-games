import type { Game } from './game.ts'
import { facilities } from './landmarks.ts'
export function navigate(g: Game, key: string, action: (key: string) => void) {
  const w = g.world,
    c = g.camera
  g.mode('browse')
  const id = Number(key.slice(1))
  if (key[0] === 'f' || key.startsWith('site')) {
    const f = key[0] === 'f' ? facilities[id] : facilities[facilities.length - 11 + Number(key.slice(4))]
    if (f) {
      c.stop()
      c.goal = { x: f.x, z: f.z, y: f.y, d: f.span, pitch: f.pitch, yaw: f.yaw }
      g.notify(f.area + ' · ' + f.name)
    }
  } else if (key === 'park') {
    c.stop()
    c.goal = { x: 153, z: 153, y: 4, d: 203, pitch: 0.71, yaw: 0.29 }
  } else if (key.startsWith('view-') || key.startsWith('play-')) action(key)
  else if (key[0] === 'b') {
    const l = w.lots.find((l) => l.id === id)
    if (l) g.follow(l)
  } else if (key[0] === 'g') action('garage-' + id)
  else if (key[0] === 'p') g.follow(w.profiles[id])
  else if (key[0] === 'c') g.follow(w.cars[id])
  else if (key[0] === 't') g.follow(w.trains[id])
  else if (key[0] === 'r') {
    w.rides.robot = id
    c.startActivity('robot', w)
  }
  g.change()
}
