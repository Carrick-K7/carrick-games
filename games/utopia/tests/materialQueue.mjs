import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mock } from 'node:test'
import { recoverMap } from '../src/materialImage.ts'

const names = ['mapleSurface', 'kilnSurface', 'loomSurface', 'brick', 'asphalt',
  'sward', 'gneiss', 'backwash', 'limestone']
const images = new Map(names.map(key => [key, readFileSync(new URL('../src/' + key + '.png', import.meta.url))]))
const step = () => new Promise(resolve => setImmediate(resolve))
const block = 256 * 1024

// Model six available connections. The deadline must include waiting for
// response headers and the body, but never time in our own pending queue.
async function slowBatch(stall) {
  const pending = []
  const requested = new Map()
  let busy = 0, peak = 0, time = 0, cancelled = 0, done = false
  function pump() {
    while (busy < 6 && pending.length) pending.shift()()
  }
  function send(key, { headers, signal }) {
    const bytes = images.get(key)
    const [, lo, hi] = /^bytes=(\d+)-(\d+)$/.exec(headers.Range)
    const start = +lo, end = Math.min(+hi, bytes.length - 1)
    const id = key + '/' + lo
    const count = (requested.get(id) ?? 0) + 1
    requested.set(id, count)
    return new Promise((resolve, reject) => {
      let timer, body
      function finish() {
        signal.removeEventListener('abort', cancel)
        busy--
        pump()
      }
      function cancel() {
        cancelled++
        const error = new Error('idle')
        const index = pending.indexOf(admit)
        if (index >= 0) {
          pending.splice(index, 1)
          reject(error)
        } else {
          clearTimeout(timer)
          body.error(error)
          finish()
        }
      }
      function admit() {
        busy++
        const stream = new ReadableStream({ start: c => { body = c } })
        resolve(new Response(stream, { status: 206, headers: {
          'Content-Type': 'image/png', 'Content-Range': 'bytes ' + start + '-' + end + '/' + bytes.length,
          ETag: '"' + key + '"',
        }}))
        const part = bytes.subarray(start, end + 1)
        body.enqueue(part.subarray(0, 31))
        // One genuine stalled body. Its second attempt should recover.
        if (stall && key === 'loomSurface' && start === block && count === 1) return
        timer = setTimeout(() => {
          body.enqueue(part.subarray(31))
          body.close()
          finish()
        }, 16000)
      }
      signal.addEventListener('abort', cancel, { once: true })
      pending.push(admit)
      pump()
      peak = Math.max(peak, busy + pending.length)
    })
  }

  const work = Promise.allSettled(names.map(key => recoverMap(key, new AbortController(), send)))
    .then(rows => { done = true; return rows })
  await step()
  while (!done && time < 1200000) {
    time += 1000
    mock.timers.tick(1000)
    await step()
  }
  assert(done, 'the recovery queue did not drain')
  const rows = await work
  const complete = rows.filter(r => r.status === 'fulfilled').length
  const total = [...requested.values()].reduce((a, b) => a + b, 0)
  console.log('material batch', { stall, complete, peak, cancelled, total, time })
  assert.equal(complete, images.size)
  for (const [i, row] of rows.entries()) {
    const data = Buffer.from(await row.value.arrayBuffer())
    assert(data.equals(images.get(names[i])), names[i])
  }
  assert.equal(busy + pending.length, 0)
  assert.equal(peak, 6)
  assert.deepEqual([...requested.keys()].slice(0, names.length), names.map(s => s + '/0'))
  assert.equal(cancelled, Number(stall))
  assert.equal(requested.get('loomSurface/' + block), 1 + Number(stall))
  assert.equal(total, Number(stall) + [...images.values()].reduce((n, b) => n + Math.ceil(b.length / block), 0))
}

// Reject a waiting job immediately on disposal. Do not fetch it later, even
// after an active job is disposed and a connection becomes available.
async function cancelWaiting() {
  const began = [], cancelled = [], controllers = names.map(() => new AbortController())
  function wait(key, { signal }) {
    began.push(key)
    return new Promise((_, reject) => signal.addEventListener('abort', () => {
      cancelled.push(key)
      reject(new Error('disposed'))
    }, { once: true }))
  }
  const rows = names.map((key, i) => recoverMap(key, controllers[i], wait))
  const work = Promise.allSettled(rows)
  assert.deepEqual(began, names.slice(0, 6))
  let discarded = false
  rows[7].catch(() => { discarded = true })
  controllers[7].abort()
  await step()
  assert(discarded)
  assert.equal(began.length, 6)
  controllers[1].abort()
  controllers[5].abort()
  await step()
  assert.deepEqual(began, names.filter((_, i) => i !== 7))
  controllers.forEach(c => c.abort())
  await step()
  mock.timers.tick(90000)
  assert((await work).every(r => r.status === 'rejected'))
  assert.deepEqual(cancelled.sort(), [...began].sort())
}

// An active transfer may take longer than the idle interval. A header
// stall is retried once; each nonempty body read buys a fresh interval.
async function lateHeaders() {
  let attempt = 0, aborted = 0, body
  function send(_, { signal }) {
    attempt++
    signal.addEventListener('abort', () => { aborted++ }, { once: true })
    if (attempt === 1) {
      return new Promise((_, reject) => signal.addEventListener('abort',
        () => reject(new Error('no headers')), { once: true }))
    }
    const stream = new ReadableStream({ start: c => { body = c } })
    return Promise.resolve(new Response(stream, {
      status: 206, headers: { 'Content-Type': 'image/png', 'Content-Range': 'bytes 0-2/3' },
    }))
  }
  const work = recoverMap('brick', new AbortController(), send)
  mock.timers.tick(44999)
  await step()
  assert.equal(aborted, 0)
  mock.timers.tick(1)
  await step()
  assert.equal(aborted, 1)
  assert.equal(attempt, 2)
  for (const byte of [19, 33, 24]) {
    mock.timers.tick(44000)
    body.enqueue(Uint8Array.of(byte))
    await step()
  }
  body.close()
  const result = await work
  assert.deepEqual([...new Uint8Array(await result.arrayBuffer())], [19, 33, 24])
  assert.equal(aborted, 1)
}

mock.timers.enable({ apis: ['setTimeout'] })
try {
  await slowBatch(false)
  await slowBatch(true)
  await lateHeaders()
  await cancelWaiting()
} finally {
  mock.timers.reset()
}
console.log('PASS nine image recoveries, stalled body, bounded transfers and disposal in flight or in queue')
