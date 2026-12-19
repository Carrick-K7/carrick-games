import { logo, icon } from './icons.ts'
import { read, write, fresh, weatherNames, snapshot, type State } from './save.ts'
import { clock } from './math.ts'
import { Board } from './board.ts'
import { Simulation } from './simulation.ts'
const arrow =
  '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12H21M14 5l7 7-7 7"/></svg>'
export function emptyCity(s: State) {
  return { ...fresh(), buildings: [], quality: s.quality, dof: s.dof }
}
export function welcome(run: (s: State, target: string, preview?: Simulation) => void) {
  const page = document.createElement('section')
  const view = document.createElement('div')
  page.id = 'welcome'
  document.body.append(page, view)
  const old = read(),
    state = old || fresh()
  const cur = state.buildings.length ? '晴屿湾' : '晴屿湾 · 新城'
  let preview: Simulation | undefined,
    creating = false,
    busy = false
  const world = () => {
    if (!preview) {
      preview = new Simulation(structuredClone(state.buildings), state.time, state.weather, state.profiles)
      preview.locked = state.locked
      preview.growth = state.growth
      Object.assign(preview.rooms.pocket, state.pocket)
      preview.trip.restore(preview, state.away)
      preview.breakfast.restore(preview,state.breakfast)
      if (state.supply) {
        preview.supply.state = structuredClone(state.supply)
        for (const c of preview.fleet.cabs) c.ev!.soc = state.supply.cells[c.ev!.id]
        preview.supply.history = []
        preview.supply.sample = 0
        preview.supply.step(preview, 0)
      }
    }
    return preview
  }
  const board = new Board(view, world, (key) => enter('resume', key), true)
  let stamp = 0
  const pulse = window.setInterval(() => {
    const now = performance.now()
    if (board.live && board.open && !busy && !document.hidden && preview && stamp) {
      preview.step(Math.min(0.2, (now - stamp) / 1000))
      board.tick(now)
      if (preview.weather !== state.weather || Math.floor(preview.minutes) !== Math.floor(state.time))
        refreshStamp()
    }
    stamp = now
  }, 100)
  function refreshStamp() {
    const small = page.querySelector('#enter small')
    if (small && preview)
      small.textContent = cur + '　' + clock(preview.minutes) + ' · ' + weatherNames[preview.weather]
  }
  view.addEventListener('click', refreshStamp)
  page.innerHTML =
    '<div class="cover dusk"></div><div class="startTint"></div><header><div>' +
    logo +
    '<span>晴 屿 湾</span></div><small>V1.1.0-dev</small></header>' +
    '<div class="welcomeMain"><h1>Carrick<br>Utopia<span></span></h1><p>从山间的第一班车，到海湾的最后一盏灯</p><div id="decide"></div><div role="status" id="startNote"></div></div>' +
    '<footer><div class="scener"><span id="shotName">中环 · 日落时分</span><button data-cover="dusk" class="on" aria-label="中环日落"></button><button data-cover="park" aria-label="南湾乐园"></button><button data-cover="industry" aria-label="澄光智造岛"></button></div></footer>'
  const bar = page.querySelector('#decide')!,
    note = page.querySelector<HTMLElement>('#startNote')!
  function draw() {
    note.textContent = ''
    bar.innerHTML = creating
      ? '<div class="deciding"><b>新建城市</b><p>当前城市会先存入「上次备份」。选择空地可保留岛屿、路网、公共交通、智造岛和乐园。</p><div><button data-start="empty">从空地开始</button><button data-start="demo">新示范城</button><button data-start="cancel">取消</button></div></div>'
      : '<button data-start="resume" id="enter"><span><b>' +
        (old ? '继续城市' : '进入城市') +
        '</b><small>' +
        cur +
        '　' +
        clock(state.time) +
        ' · ' +
        weatherNames[state.weather] +
        '</small></span>' +
        arrow +
        '</button>' +
        '<div class="startMore"><button data-start="new">' +
        icon('plus', 18) +
        '新建城市</button><button data-start="board">' +
        icon('chart', 18) +
        '城市看板</button></div>'
  }
  function enter(which: string, target = '') {
    if (busy) return
    if (which !== 'resume' && !write(state, 'backup')) {
      note.textContent = '无法写入备份。请检查浏览器存储空间，当前城市已保留。'
      return
    }
    busy = true
    note.textContent = '正在唤醒晴屿湾…'
    page.classList.add('starting')
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        try {
          const s =
            which === 'resume'
              ? preview
                ? snapshot(preview, new Set(state.favorites), state.quality, state.dof)
                : state
              : which === 'empty'
                ? emptyCity(state)
                : { ...fresh(), quality: state.quality, dof: state.dof }
          run(s, target, which === 'resume' ? preview : undefined)
          window.clearInterval(pulse)
          page.remove()
          view.remove()
          window.removeEventListener('keydown', hotkey)
          preview = undefined
        } catch (e) {
          busy = false
          page.classList.remove('starting')
          console.error(e)
          note.textContent = !document.querySelector<HTMLCanvasElement>('#game')?.getContext('webgl2')
            ? '3D 城市需要 WebGL 2。请开启浏览器图形加速后重试。你仍可以从这里查看城市看板。'
            : '启动未完成，请刷新页面后重试。' + String(e)
        }
      }),
    )
  }
  page.onclick = (e) => {
    const b = (e.target as Element).closest('button')
    if (!b || busy) return
    const k = b.dataset.start,
      sc = b.dataset.cover
    if (sc) {
      page.querySelector('.cover')!.className = 'cover ' + sc
      page.querySelectorAll('[data-cover]').forEach((t) => t.classList.toggle('on', t === b))
      page.querySelector('#shotName')!.textContent =
        sc === 'dusk' ? '中环 · 日落时分' : sc === 'park' ? '南湾 · 海岸乐园' : '澄光 · 智造工厂'
    }
    if (k === 'board') board.show()
    else if (k === 'new' || k === 'cancel') {
      creating = k === 'new'
      draw()
    } else if (k) enter(k)
  }
  function hotkey(e: KeyboardEvent) {
    if (board.open) {
      if (e.code === 'Escape') board.close()
      return
    }
    if (busy) return
    if (e.code === 'Escape') {
      creating = false
      draw()
    } else if (e.code === 'Enter' && !creating && (e.target as Element)?.tagName !== 'BUTTON') {
      e.preventDefault()
      enter('resume')
    }
  }
  window.addEventListener('keydown', hotkey)
  draw()
}
