import './style.css'
import './catalog.css'
import './section.css'
import { Game } from './game.ts'
import { Interface } from './ui.ts'
const canvas = document.querySelector<HTMLCanvasElement>('#game')!
import './release.css'
import './driver.css'
import './social.css'
import { welcome } from './start.ts'
import { navigate } from './navigation.ts'
import type { State } from './save.ts'
import type { Simulation } from './simulation.ts'
function run(s?: State, target = '', preview?: Simulation) {
  if (!canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }))
    throw Error('WebGL 2 不可用')

  const game = new Game(canvas, s, preview)
  const ui = new Interface(game)
  if (location.search.includes('qa')) Object.assign(window, { ui })
  if (target) navigate(game, target, (k) => ui.action(k))
  if (s) game.save()
  game.run()
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    game.save()
    ui.note('显卡上下文丢失，等待浏览器恢复。', 12000)
  })
  canvas.addEventListener('webglcontextrestored', () => {
    game.display.dirty = true
    ui.note('显示已恢复')
  })
}
const qa = new URLSearchParams(location.search).get('qa')
if (qa !== null && qa !== 'welcome') run()
else welcome(run)
window.dispatchEvent(new Event('carrick:ready'))
