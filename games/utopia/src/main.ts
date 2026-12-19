import './style.css'
import './catalog.css'
import { Game } from './game.ts'
import { Interface } from './ui.ts'
const canvas = document.querySelector<HTMLCanvasElement>('#game')!
try {
  const game = new Game(canvas)
  const ui = new Interface(game)
  if (location.search.includes('qa')) Object.assign(window, { ui })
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
} catch (e) {
  console.error(e)
  const b = document.getElementById('loading')
  if (b) {
    b.style.overflow = 'auto'
    b.innerHTML = `<div style="width:min(84vw,690px);margin:24px auto;background:#fffcf3;border-radius:22px;overflow:hidden;box-shadow:0 15px 70px #174b4e25">
      <img src="${import.meta.env.BASE_URL}utopia.jpg" alt="Carrick Utopia · 晴屿湾日落" style="display:block;width:100%;height:auto"/>
      <div style="padding:24px;line-height:1.7"><strong style="font-size:21px">晴屿湾未能启动</strong>
      <p>游戏需要 WebGL 2。请在 Edge 或 Chrome 设置中开启图形加速，重启浏览器后重试。</p>
      <small id="why" style="display:block;overflow-wrap:anywhere;opacity:.8"></small>
      <button id="retry" style="cursor:pointer;border:0;border-radius:26px;background:#0b4b51;color:white;margin-top:16px;padding:12px 26px;font-size:16px">重新加载</button></div></div>`
    document.getElementById('retry')!.onclick = () => location.reload()
  }
  const why = document.getElementById('why')
  if (why) why.textContent = String(e)
}
