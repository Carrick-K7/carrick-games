import fs from 'node:fs'
// Offscreen timing includes a 1-pixel readback to wait for the GPU. Compare with the in-game FPS meter.
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
const swift = !!process.env.SWIFT
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  headless: true,
  args: [
    '--enable-precise-memory-info',
    ...(swift
      ? [
          '--enable-unsafe-swiftshader',
          '--no-sandbox',
          '--use-gl=angle',
          '--use-angle=swiftshader',
          '--disable-dev-shm-usage',
        ]
      : []),
  ],
})
try {
  const p = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  p.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text())
  })
  const begin = Date.now()
  await p.goto(pathToFileURL('dist/Carrick-Utopia-V' + JSON.parse(fs.readFileSync('package.json', 'utf8')).version + '.html').href + '?qa=1&quality=2', {
    timeout: 180000,
  })
  const metrics = await p.evaluate(
    async ({ level, count }) => {
      const g = window.game,
        d = g.display,
        r = d.r,
        gl = r.getContext(),
        gpu = gl.getExtension('WEBGL_debug_renderer_info'),
        tmp = new Uint8Array(4)
      const sync = () => {
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, tmp)
      }
      const heap = () => Math.round(((performance.memory?.usedJSHeapSize || 0) / 1048576) * 10) / 10
      sync()
      const first = performance.now()
      if (d.level !== level) d.resize(level)
      g.frame(0)
      sync()
      const start = performance.now(),
        mem = heap(),
        frames = []
      for (let i = 0; i < count; i++) {
        let t = performance.now()
        g.frame(1 / 144)
        sync()
        frames.push(+(performance.now() - t).toFixed(2))
      }
      const end = performance.now()
      const sorted = frames.slice().sort((a, b) => a - b)
      const low = sorted.slice(-Math.ceil(0.01 * count))
      return {
        renderer: gpu && gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL),
        level,
        size: [g.canvas.width, g.canvas.height],
        startupSubmitMs: g.first,
        firstReadbackMs: first,
        frames,
        target: 144,
        p95: sorted[Math.ceil(0.95 * count) - 1],
        p99: sorted[Math.ceil(0.99 * count) - 1],
        low1Percent: (1000 * low.length) / low.reduce((s, t) => s + t, 0),
        count,
        avgFps: (count * 1000) / (end - start),
        jsHeapMiB: [mem, heap()],
        gpuResources: r.info.memory,
        drawCalls: d.calls,
        triangles: d.triangles,
      }
    },
    { level: Number(process.env.QUALITY || 2), count: Number(process.env.FRAMES || 360) },
  )
  console.log(JSON.stringify({ ...metrics, wallTime: Date.now() - begin }, null, 2))
} finally {
  await browser.close()
}
