// Uses the unmodified game's requestAnimationFrame loop and in-game four-view test.
// Run after pack:offline in a foreground desktop session with hardware WebGL 2.
import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import metadata from '../package.json' with { type: 'json' }

const file = new URL('../dist/Carrick-Utopia-V' + metadata.version + '.html', import.meta.url)
const html = await readFile(file)
const server = createServer((request, response) => {
  if (request.url !== '/') return response.writeHead(request.url === '/favicon.ico' ? 204 : 404).end()
  response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
  response.end(html)
})
await new Promise((resolve, reject) => server.on('error', reject).listen(0, '127.0.0.1', resolve))
let browser
const uncapped = process.argv.includes('--uncapped')
const edge = process.argv.includes('--edge')
try {
  browser = await chromium.launch({
    channel: edge ? 'msedge' : undefined,
    executablePath:
      process.env.CHROME_PATH ||
      (process.platform === 'win32' && !edge
        ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
        : undefined),
    headless: false,
    args: uncapped ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : [],
  })
  if (!uncapped) {
    // A separate foreground tab characterizes the browser's refresh ceiling.
    // Its samples never enter the game timing or its reported results.
    const reference = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })
    await reference.bringToFront()
    const baseline = await reference.evaluate(async () => {
      const dot = document.createElement('canvas')
      dot.width = dot.height = 4
      document.body.append(dot)
      const pen = dot.getContext('2d')
      const intervals = []
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
      const begin = await frame()
      let last = begin
      while (last - begin < 4000) {
        pen.fillStyle = intervals.length % 2 ? '#178' : '#1ac'
        pen.fillRect(0, 0, 4, 4)
        const now = await frame()
        if (last - begin >= 1000) intervals.push(now - last)
        last = now
      }
      return {
        average: (1000 * intervals.length) / intervals.reduce((a, b) => a + b, 0),
        p95: intervals.sort((a, b) => a - b)[Math.ceil(intervals.length * 0.95) - 1],
        hidden: document.hidden,
      }
    })
    assert(!baseline.hidden)
    console.log('REFERENCE', JSON.stringify(baseline))
    await reference.close()
  }
  for (const sky of process.argv.includes('--day-only') ? [0] : [0, 3]) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    await page.goto('http://127.0.0.1:' + server.address().port + '/')
    await page.bringToFront()
    await page.locator('[data-start="resume"]').click()
    await page.locator('#dock').waitFor({ timeout: 90000 })
    const btn = (key) =>
      page
        .locator('[data-do="' + key + '"]:visible')
        .first()
        .click()
    await btn('time')
    await btn('hour-' + (sky ? 1215 : 750))
    await btn('weather-' + sky)
    await page.locator('[data-do="weather-' + sky + '"].active').waitFor()
    await btn('gear')
    await btn('testRoute')
    const info = await page.evaluate(() => {
      const canvas = document.querySelector('#game')
      const gl = canvas.getContext('webgl2'),
        gpu = gl.getExtension('WEBGL_debug_renderer_info')
      window.hiddenDuringBench = document.hidden
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) window.hiddenDuringBench = true
      })
      return {
        renderer: gpu && gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL),
        size: [canvas.width, canvas.height],
        visibility: document.visibilityState,
      }
    })
    assert.deepEqual(info.size, [1920, 1080])
    assert(
      info.renderer && !/swiftshader|llvmpipe|software|microsoft basic/i.test(info.renderer),
      'Hardware renderer required',
    )
    console.log(
      'RENDERER',
      JSON.stringify({
        version: metadata.version,
        browser: browser.version(),
        userAgent: await page.evaluate(() => navigator.userAgent),
        uncapped,
        sky,
        ...info,
      }),
    )
    await page.waitForFunction(() => localStorage.getItem('carrick.tiny.perf')?.includes('空港'), null, {
      timeout: 90000,
      polling: 400,
    })
    const result = await page.evaluate(() => {
      const sample = JSON.parse(localStorage.getItem('carrick.tiny.01.auto'))
      return {
        report: localStorage.getItem('carrick.tiny.perf'),
        hidden: window.hiddenDuringBench,
        weather: sample.weather,
        minute: Math.floor(sample.time),
      }
    })
    assert.equal(result.weather, sky)
    const start = sky ? 1215 : 750
    assert(result.minute >= start && result.minute < start + 20)
    assert(!result.hidden, 'Tab was not in the foreground')
    assert.deepEqual(errors, [])
    console.log('HARDWARE', JSON.stringify({ sky, uncapped, ...result }))
    await page.close()
  }
} finally {
  await browser?.close()
  server.close()
}
