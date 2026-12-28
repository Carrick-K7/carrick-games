// Usage (inside the repository browser lock):
// node games/utopia/tests/artCapture.mjs <build directory or offline HTML> <new output> [suite] [width]
// Never updates a reference in the repository. Camera parameters belong to the game.
import { chromium } from 'playwright-core'
import { mkdir, stat, writeFile } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { cityView, cityViews, walkView } from './cityViews.mjs'
import { cafeView } from './cafeView.mjs'

const [, , input, output, suite = 'cafe', pixels = '1920'] = process.argv
assert(input && output && Number(pixels) > 0)
const base = resolve(input), dest = resolve(output), width = Number(pixels)
const revision = /^live-([0-9a-f]{40})$/.exec(input)?.[1]
const offline = !revision && (await stat(base)).isFile()
const url = revision ? 'https://games.carrick7.com/utopia/' : offline ? pathToFileURL(base).href : 'https://localhost/utopia/'
const lights = { morning: [572, 0], noon: [750, 0], dusk: [1066, 0], rain: [1215, 3] }
const samples = suite === 'city' ? [...cityViews] : []
if (suite === 'frontage' || suite === 'entry') {
  const shots=[
    ['door',2057,[3.93,1.185,4.18],[2.668,1.179,2.44],39],
    ['key',2057,[3.329,.954,2.635],[3.043,.947,2.208],33],
    ['lamp',2057,[1.481,1.401,2.68],[2.017,1.42,2.28],37],
    ['box',2057,[2.392,.984,2.746],[2.025,.826,2.227],36],
    ['glass',2057,[.441,1.43,3.867],[1.13,1.197,2.135],45],
    ['boot',2057,[3.403,.633,3.489],[2.526,.402,2.488],32],
    ['overhang',2057,[3.75,1.366,3.617],[2.753,1.798,2.405],42],
    ['balcony',2057,[3.43,3.361,6.45],[1.823,2.956,2.196],41],
    ['flat',2057,[5.22,7.78,5.77],[.34,4.82,-.108],38],
    ['gable',24,[-4.48,8.203,5.884],[-1.661,5.924,.066],41],
    ['compact',24,[-4.081,1.242,4.397],[-2.82,1.315,2.12],53],
    ['mirror',24,[.69,1.342,4.568],[.088,1.123,2.37],44],
    ['terrace',24,[3.485,4.451,9.849],[.24,2.443,1.205],57],
    ['pool',22,[-4.342,1.613,5.74],[-1.64,1.338,2.01],47],
    ['villa',35,[1.45,1.36,4.96],[-.053,1.44,2.68],48],
    ['apex',35,[5.934,7.661,6.893],[.038,4.61,.188],47],
    ['lawn',35,[-3.11,2.646,6.846],[-.613,1.202,2.85],59],
    ['elm',2226,[-1.466,1.3,4.285],[-1.922,1.306,2.121],53],
  ]
  const moments=suite==='entry'?['morning','rain']:['morning','dusk','rain']
  for(const moment of moments){
    const [time,weather]=lights[moment]
    for(const [id,lot,eye,aim,fov] of shots.slice(0,suite==='entry'?7:shots.length))
      samples.push({id:moment+'-'+id,lot,eye,aim,fov,time,weather})
  }
}
if (suite === 'yards') {
  const ground = [
    ['scope',2057,[1.981,3.615,3.621],[2.92,2.926,2.49],34],
    ['flowers',2057,[1.416,3.467,3.41],[.755,2.888,2.511],36],
    ['rack',26,[-1.841,2.883,3.576],[-2.149,2.331,2.511],36],
    ['washing',71,[-2.46,1.17,4.163],[-1.798,.535,3.112],36],
    ['can',63,[-1.51,.65,3.733],[-1.79,.315,3.079],35],
    ['patio',72,[1.462,3.578,2.083],[.562,2.858,1.61],36],
    ['cycle',35,[-1.165,.899,4.065],[-1.794,.396,3.095],29],
    ['spokes',56,[-3.404,2.858,3.579],[-2.98,2.314,2.524],33],
    ['basin',22,[3.248,2.582,6.21],[1.355,.327,3.062],40],
    ['ladder',22,[1.171,1.288,4.914],[2.721,.366,3.112],30],
    ['veranda',22,[3.581,4.57,6.381],[-.494,2.595,.818],50],
    ['seam',2057,[3.785,6.965,2.024],[1.558,4.962,-.89],38],
    ['flue',24,[-1.382,7.571,.053],[-2.552,6.321,-1.64],37],
    ['hip',35,[.275,6.88,.904],[-1.226,4.958,-.834],47],
    ['vent',22,[1.393,6.848,-.896],[-.172,5.059,-2.182],43],
  ]
  for(const moment of ['morning','dusk','rain']){
    const [time,weather]=lights[moment]
    for(const [id,lot,eye,aim,fov] of ground)
      samples.push({id:moment+'-'+id,lot,eye,aim,fov,time,weather})
  }
}
if (suite === 'light' || suite === 'lamps') {
  const byName = key => cityViews.find(v=>v.id.startsWith(key+'-'))
  for (const [name, [time, weather]] of Object.entries(lights)) {
    if (suite === 'lamps' && !['morning','rain'].includes(name)) continue
    for (const [where, shot] of [
      ['cafe', { view: 'door', phase: 'brew', lot: 19 }],
      ['counter', { view: 'counter', phase: 'brew', lot: 19 }],
      ['section', { view: 'section', phase: 'brew', lot: 19 }],
      ['lounge', { lot: 2057, enter: 1 }],
      ['home', byName('S02')],
      ['upstairs', { lot: 2057, cut: [1,1] }],
      ['shop', byName('S04')],
    ]) {
      for (const lamp of [false,true]) samples.push({ ...shot, time, weather, lamp, id: [name,where,lamp?'on':'off'].join('-') })
    }
    if (suite === 'light'){
      for (const key of ['S01','S06','S07','S09','S12','S22']) {
        const shot=byName(key)
        samples.push({ ...shot, time, weather, id: [name,shot.id].join('-') })
      }
    }
  }
}
if (suite === 'portrait') {
  for (const [id,rig,fov] of [
    ['front',[.76,.16,.83,.829],36], ['side',[.262,.812,.754,.794],35],
    ['coat',[.673,-.461,.615,.519],31], ['back',[-.714,.6,.794,.657],39],
    ['shoes',[.451,.545,.164,.123],25],
  ]) samples.push({id:'ma-'+id,track:'portrait',rig,fov,time:700,weather:0,step:0})
}
if (suite === 'showers') {
  for (const [person,time] of [[44,700],[7,492],[38,492]]) {
    for(const [key,rig,fov] of [
      ['carry',[1.807,-1.11,1.682,.863],49], ['silk',[-.495,1.341,2.211,1.271],45],
      ['below',[1.139,.674,1.017,1.287],47], ['grip',[.676,.666,.63,.556],35],
    ]) samples.push({id:'shower-'+person+'-'+key,person,time,track:'showers',rig,fov,weather:3,step:0})
  }
}
if (suite === 'neighbors') {
  const rows=[
    [19,700,.977],[44,700,1.011],[9,700,.964],[23,700,.96],[45,700,1.036],[2,700,1.023],[5,700,.981],[405,492,.95],
    [108,492,.96],[57,492,.983],[38,492,.98],[4,492,.957],[7,492,1.03],[24,492,.984],
  ]
  for(const [person,time,h] of rows) {
    for (const [key,front,side,aim,fov] of [['face',.81,.294,.828,36],['outfit',1.18,-.54,.596,47]]) {
      const id='neighbor-'+person+'-'+key, rig=[front,side,aim*h+.046,aim*h]
      samples.push({id,rig,track:'portrait',person,time,step:0,fov,weather:0})
    }
  }
}
if (suite === 'bedtime') {
  for(const step of [.21,.51,.82,1.02,1.17,1.29,1.42,1.54,1.68,1.76,1.81,1.87,1.93,1.97,2.02,2.07]) {
    samples.push({id:'settling-'+Math.round(100*step),time:1365,weather:0,follow:'马雨桐',lot:2057,tuck:step,bedLamp:true,
      bedRig:[1.91,1.29,.648,.598,-.062,52]})
  }
}
if (suite === 'sleep' || suite === 'portrait') {
  for (const [id,bedRig] of [
    ['foot',[.81,.946,.749,.538,-.086,46]],
    ['side',[.89,.736,-.371,.615,-.316,35]],
    ['face',[.482,1.189,-.189,.704,-.397,41]],
    ['loft',[.439,1.32,.525,.512,-.096,51]],
  ]) for(const bedLamp of [false,true]) {
    samples.push({id:'rest-'+id+(bedLamp?'-on':'-off'),follow:'马雨桐',lot:2057,time:1365,weather:0,bedRig,bedLamp})
  }
  samples.push(cityViews.find(v=>v.id==='S05-bed'))
}
if (suite === 'walk') {
  for(const [track,time,rig] of [['lunch',700,[1.49,.95,.597,.52]],['work',492,[.43,-1.16,.311,.356]]])
    for(let step=0;step<19;step++) samples.push({track,time,weather:0,step,rig,id:track+'-'+String(step).padStart(2,'0')})
}
if (suite === 'service') {
  const scenes = [
    ['pantry', 'fetch', .47], ['board', 'prep', .79], ['board', 'cut', .62],
    ['board', 'plate', .51], ['detail', 'brew', .94], ['counter', 'serve', .28],
    ['tray', 'serve', .51], ['tray', 'serve', .95], ['till', 'serve', .88],
    ['chairs', 'serve', .98], ['section', 'serve', .96], ['door', 'serve', .93],
  ]
  for (const [name, [time, weather]] of [['morning', lights.morning], ['rain', lights.rain]]) {
    for (const [view, order, phase] of scenes)
      samples.push({ id: [name, view, order, Math.round(phase * 100)].join('-'), view, order, phase, time, weather })
  }
}
if (suite === 'casting') {
  for (const [name, eye, aim, fov] of [
    ['blade', [1.3, 1.96, 3.61], [2.98, 2.09, 3.31], 32],
    ['edge', [4.07, 1.91, 4.21], [2.97, 2.13, 3.27], 38],
    ['pavement', [.87, 1.18, 5.72], [1.41, 1.69, 2.46], 54],
  ]) for (const time of [572, 1066, 1215])
    samples.push({ id: name + '-' + time, eye, aim, fov, lot: 19, time, weather: time === 1215 ? 3 : 0 })
}
if (['cafe', 'quick', 'path'].includes(suite)) {
  for (const [name, [time, weather]] of Object.entries(lights)) {
    if (suite !== 'cafe' && name !== 'morning') continue
    const views = suite === 'path' ? ['counter', 'detail', 'section'] : ['door', 'counter', 'detail', 'section', 'aerial', 'mobile']
    for (const view of views) {
      for (const phase of suite === 'path' ? ['approach', 'brew', 'foam', 'idle'] : ['brew']) {
        samples.push({ id: [name, view, phase].join('-'), view: view === 'mobile' ? 'counter' : view, time, weather, phase, mobile: view === 'mobile' })
      }
    }
  }
}
assert(samples.length, 'Unknown suite')
await mkdir(dest)
const browser = await chromium.launch({
  headless: true, channel: process.env.ART_BROWSER || (process.platform === 'win32' ? 'msedge' : undefined),
  args: ['--enable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
})
try {
  const desktop = { width, height: Math.round(width * 9 / 16) }
  const page = await browser.newPage({ viewport: desktop, deviceScaleFactor: 1 })
  page.setDefaultTimeout(75000)
  const errors = [], rows = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 1200)) })
  const production = new Set()
  await page.route('**/*', r => {
    const u = new URL(r.request().url())
    if (revision) {
      if (u.origin !== 'https://games.carrick7.com') return r.abort()
      if (u.pathname === '/utopia/') return r.continue()
      if (!u.pathname.startsWith('/utopia/releases/') || !u.pathname.includes('/' + revision + '/')) {
        errors.push('Unpinned production request ' + u.pathname)
        return r.abort()
      }
      production.add(u.pathname)
      return r.continue()
    }
    if (offline && u.protocol === 'file:') return r.continue()
    if (offline || u.origin !== 'https://localhost' || !u.pathname.startsWith('/utopia/')) return r.abort()
    const path = resolve(base, u.pathname.slice(8) || 'index.html')
    assert(path.startsWith(base + sep))
    return r.fulfill({ path })
  })
  await page.addInitScript(() => {
    let seed = 3159
    Math.random = () => { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return seed / 4294967296 }
  })
  await page.goto(url + '?qa=1&quality=2')
  await page.waitForFunction(() => window.game?.first)
  const gpu = await page.evaluate(() => game.gpuName)
  console.log(browser.version(), gpu)
  const finish = process.argv.includes('--uniform') ? 'uniform' : process.argv.includes('--roughness') ? 'roughness' : 'original'
  const clay = await page.evaluate(() => !!game.display.u.kilnSurface)
  if (clay) await page.waitForFunction(() => game.display.u.kilnSurface.value.image?.naturalWidth === 2048)
  const layer = await page.evaluate(() => !!game.display.u.mapleSurface)
  if (layer) {
    await page.waitForFunction(() => game.display.u.mapleSurface.value.image?.naturalWidth)
    const dimensions = await page.evaluate(mode => {
      const tex = game.display.u.mapleSurface.value, img = tex.image
      const width = img.naturalWidth, height = img.naturalHeight
      if (mode !== 'original') {
        // Keep the shader and base colour identical. Only replace data in
        // this isolated page, never generate or overwrite an app asset.
        const canvas = document.createElement('canvas')
        Object.assign(canvas, { width, height })
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0)
        const pixels = ctx.getImageData(0, 0, width, height)
        for (let i = 0; i < pixels.data.length; i += 4) {
          if (mode === 'uniform') pixels.data[i] = 111
          pixels.data[i + 1] = pixels.data[i + 2] = 128
        }
        ctx.putImageData(pixels, 0, 0)
        tex.image = canvas
        tex.needsUpdate = true
      }
      return [width, height]
    }, finish)
    assert.deepEqual(dimensions, [2048, 1024])
  } else assert.equal(finish, 'original')
  const native = process.argv.includes('--native')
  const resize = async () => page.evaluate(full => {
    const d = game.display
    d.resize()
    if (!full || (game.canvas.width === innerWidth && game.canvas.height === innerHeight)) return
    // Diagnostic 1:1 raster above the player's normal pixel cap. Keep
    // post-processing texels, shadows and the mirror in the correct space.
    const x = innerWidth, y = innerHeight
    d.r.setSize(x, y, false)
    d.target.setSize(x, y)
    d.glow.setSize(Math.ceil(x / 4), Math.ceil(y / 4))
    d.reflection.setSize(Math.ceil(x * .54), Math.ceil(y * .54))
    d.fx.pixel.value.set(1 / x, 1 / y)
  }, native)
  if (native) await resize()
  let mobile = false
  for (const s of samples) {
    if (!!s.mobile !== mobile) {
      mobile = !!s.mobile
      await page.setViewportSize(mobile ? { width: 390, height: 844 } : desktop)
      await resize()
    }
    if (s.welcome) {
      await page.goto(url + '?qa=welcome')
      await page.locator('#welcome #enter').waitFor()
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: join(dest, s.id + '.png'), animations: 'disabled' })
      assert.deepEqual(errors, [])
      rows.push({ id: s.id, size: [desktop.width, desktop.height] })
      continue
    }
    const row = await page.evaluate(s.track ? walkView : s.view ? cafeView : cityView, s)
    if (typeof s.lamp === 'boolean') assert.equal(row.lamp, s.lamp)
    if (s.bedRig) assert.equal(row.lamp,s.bedLamp)
    assert.equal(row.time, s.time)
    assert.equal(row.weather, s.weather)
    if (native) assert.deepEqual(row.size, mobile ? [390, 844] : [desktop.width, desktop.height])
    assert(row.calls > 0 && row.triangles > 0)
    await page.screenshot({ path: join(dest, s.id + '.png'), animations: 'disabled' })
    assert.deepEqual(errors, [])
    rows.push({ id: s.id, ...row })
    console.log(s.id, row.size, row.stage, row.calls, row.triangles)
  }
  if (revision) {
    assert([...production].some(path => path.endsWith('.js')), 'No immutable game script')
    if (clay) assert([...production].some(path => path.includes('kilnSurface-')), 'Missing kiln map')
    if (layer) assert([...production].some(path => path.includes('mapleSurface-')), 'Missing maple map')
  }
  const report = { browser: browser.version(), gpu, offline, native, layer, finish, revision, production: [...production], rows }
  await writeFile(join(dest, 'frames.json'), JSON.stringify(report, null, 2))
} finally {
  await browser.close()
}
