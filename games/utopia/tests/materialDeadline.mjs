import assert from 'node:assert/strict'
import { mock } from 'node:test'
import { materialImage } from '../src/materialImage.ts'

// Image.src may only start transferring after a long synchronous render.
// Exercise the real deadline without waiting for shaders or the network.
const source = new URL('https://localhost/utopia/relief.png')
const saved = new Map(['Image', 'location', 'fetch', 'requestAnimationFrame', 'cancelAnimationFrame'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]))
let direct, requests = 0, aborted = 0, ticket = 0
const frames = new Map()
function frame() {
  const batch = [...frames.values()]
  frames.clear()
  batch.forEach(cb => cb())
}
class LocalImage {
  complete = false
  naturalWidth = 0
  naturalHeight = 0
  constructor() { direct = this }
  removeAttribute(name) {
    assert.equal(name, 'src')
    this.src = ''
  }
}
function finished() {
  Object.assign(direct, {complete: true, naturalWidth: 2048, naturalHeight: 1024})
}
function start() {
  const map = materialImage(source, 1024)
  assert.equal(direct.src, source.href)
  return map
}
mock.timers.enable({apis: ['setTimeout']})
try {
  globalThis.requestAnimationFrame = cb => {
    frames.set(++ticket, cb)
    return ticket
  }
  globalThis.cancelAnimationFrame = id => { frames.delete(id) }
  globalThis.location = source
  globalThis.Image = LocalImage
  globalThis.fetch = (url, init) => {
    assert.equal(url, source.href)
    assert.equal(init.headers.Range, 'bytes=0-262143')
    requests++
    return new Promise((_, reject) => {
      init.signal.addEventListener('abort', () => {
        aborted++
        reject(new Error('disposed'))
      }, {once: true})
    })
  }

  const afterRender = start()
  // Both a synchronous first draw and a draw in the first animation
  // callback may leave the main thread blocked while the image is pending.
  mock.timers.tick(60000)
  assert.equal(requests, 0)
  frame()
  await Promise.resolve()
  mock.timers.tick(60000)
  assert.equal(requests, 0, 'no timeout before the browser can start loading')
  frame()
  mock.timers.tick(17999)
  assert.equal(requests, 0)
  finished()
  direct.onload()
  mock.timers.tick(60000)
  assert.equal(afterRender.image, direct)
  assert.equal(afterRender.version, 1)
  assert.equal(requests, 0)

  // A completed transfer may still have a pending load or error event.
  for (const event of ['load', 'error']) {
    const before = requests
    const pending = start()
    frame()
    frame()
    finished()
    mock.timers.tick(60000)
    assert.equal(requests, before)
    assert.equal(pending.image, null)
    direct['on' + event]()
    if (event === 'load') {
      assert.equal(pending.image, direct)
      assert.equal(requests, before)
    } else {
      assert.equal(requests, before + 1)
      pending.dispose()
    }
  }

  for (const wait of [0, 1, 2]) {
    const loaded = start()
    for (let i = 0; i < wait; ++i) frame()
    finished()
    direct.onload()
    assert.equal(frames.size, 0)
    assert.equal(loaded.image, direct)
    assert.equal(loaded.version, 1)
    const before = requests
    const gone = start()
    for (let i = 0; i < wait; ++i) frame()
    gone.dispose()
    assert.equal(frames.size, 0)
    mock.timers.tick(60000)
    assert.equal(direct.onload, null)
    assert.equal(direct.onerror, null)
    assert.equal(requests, before)
  }

  // Wrong dimensions and immediate errors still retry without a delay.
  for (const cause of ['size', 'error', 'idle']) {
    const before = requests
    const map = start()
    if (cause === 'size') {
      finished()
      direct.naturalWidth = 1024
      direct.onload()
    } else if (cause === 'error') {
      direct.onerror()
    } else {
      frame()
      frame()
      mock.timers.tick(17999)
      assert.equal(requests, before)
      mock.timers.tick(1)
    }
    assert.equal(requests, before + 1)
    assert.equal(frames.size, 0)
    assert.equal(direct.src, '')
    map.dispose()
    await new Promise(setImmediate)
    mock.timers.tick(60000)
    assert.equal(requests, before + 1)
    assert.equal(map.image, null)
  }
  assert.equal(requests, 4)
  assert.equal(aborted, requests)
} finally {
  mock.timers.reset()
  for (const [key, descriptor] of saved) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor)
    else delete globalThis[key]
  }
}
console.log('PASS material transfer after first render, pending events, idle, retry and disposal')
