// SPDX-License-Identifier: GPL-3.0-or-later
// Actual validation page + browser input/control fixtures. NO original/game/synthetic-PE execution.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { request as httpRequest } from 'node:http';
import { mkdir, mkdtemp, readFile, writeFile, realpath } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { startOriginalValidationServer, PINNED_ARTIFACTS } from './serve-original.mjs';
const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outputRoot = join(packageRoot, 'tests/browser-host/artifacts');
await mkdir(outputRoot, { recursive: true });
const output = await mkdtemp(join(outputRoot, 'run-'));
assert.equal(await realpath(output), output);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const report = { schemaVersion: 1, scope: 'UNACCEPTED original-installation host. Incomplete authored FileList + control-only NativeInputBridge fixture, NEVER a running game or synthetic EXE fallback.', url: null, runtime: null, results: [], requests: [], externalRequests: [], pageErrors: [], consoleErrors: [], cleanup: { browserClosed: false, viteClosed: false, serverClosed: false }, uncompletedGates: ['Original RA2 startup/menu/movies/campaign/skirmish have NOT run', 'Original native frame/input/audio and same-world pause/resume acceptance have NOT passed', 'Native-menu SAV creation, cold reload via original Load and Windows SAV interoperability NOT tested', 'No production integration, deployment, physical-device or native Edge installation claim'] };
let server, browser, context, failure;
async function check(name, action) { await action(); report.results.push({ name, passed: true }); console.log(`PASS ${name}`); }
try {
  server = await startOriginalValidationServer({ port: 0, onRequest: request => report.requests.push(request) });
  report.url = server.url; report.runtime = server.identity.runtime; report.runtimeInputs = server.identity.inputs; report.hostSources = server.hostSources;
  console.log(`UNACCEPTED host test URL: ${server.url}`);
  await check('CLI refuses DSH/preview ports and non-absolute CPU paths without opening listeners', async () => {
    for (const port of [3080, 8080, -1, 65536]) await assert.rejects(startOriginalValidationServer({ port }), /independent local validation port/);
    await assert.rejects(startOriginalValidationServer({ port: 0, cpuPath: 'relative/cpu.wasm' }), /absolute external/);
    await assert.rejects(startOriginalValidationServer({ port: 0, cpuPath: '' }), /absolute external/);
  });
  await check('Loopback server serves exactly pinned CPU/firmware/worklet bytes', async () => {
    for (const [key, spec] of Object.entries(PINNED_ARTIFACTS)) {
      const response = await fetch(`${server.origin}/${spec.path}`); const bytes = Buffer.from(await response.arrayBuffer());
      assert.equal(response.status, 200); assert.equal(bytes.length, spec.bytes); assert.equal(hash(bytes), spec.sha256);
      assert.match(response.headers.get('content-type'), key === 'cpu' ? /application\/wasm/ : key === 'worklet' ? /javascript/ : /octet-stream/);
    }
  });
  await check('Fixed identity JSON binds current native source inventory and exact artifacts', async () => {
    const response = await fetch(`${server.origin}/native/identity.json`); assert.equal(response.status, 200);
    const identity = await response.json(); assert.deepEqual(identity, server.identity);
    assert.equal(hash(JSON.stringify(identity.inputs)), identity.runtime.sha256);
    assert(identity.inputs.sources.some(source => source.path === 'src/session.ts'));
    assert(identity.inputs.sources.some(source => source.path === 'src/vendor/v86-browser.mjs'));
  });
  await check('No upload, broad fs, game directory, test fixture, Vite client or unknown-artifact route', async () => {
    for (const path of ['/@fs/root/.ssh/id_rsa', '/@fs/root/game/game.exe', `/@fs${packageRoot}/package.json`, `/@fs${packageRoot}/tests/browser-host/tsconfig.json`, '/README.md', '/@vite/client', '/native/cpu.wasm?raw', '/native/identity.json?raw']) {
      const response = await fetch(`${server.origin}${path}`); await response.arrayBuffer(); assert.equal(response.status, 403, path);
    }
    const missing = await fetch(`${server.origin}/native/unknown.wasm`); await missing.arrayBuffer(); assert.equal(missing.status, 404);
    const post = await fetch(server.url, { method: 'POST', body: 'not game content' }); await post.arrayBuffer(); assert.equal(post.status, 405);
    const foreign = await fetch(server.url, { headers: { Origin: 'https://example.invalid' } }); await foreign.arrayBuffer(); assert.equal(foreign.status, 403);
    const rebindStatus = await new Promise((yes, no) => { const request = httpRequest(server.url, { headers: { Host: 'example.invalid' } }, response => { response.resume(); response.on('end', () => yes(response.statusCode)); }); request.on('error', no); request.end(); }); assert.equal(rebindStatus, 403);
  });
  browser = await chromium.launch({ headless: true }); report.browser = browser.version();
  context = await browser.newContext({ viewport: { width: 1000, height: 800 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  await context.route('**/*', async route => {
    const request = route.request();
    if (new URL(request.url()).origin !== server.origin) { report.externalRequests.push(request.url()); await route.abort('blockedbyclient'); }
    else await route.continue();
  });
  context.on('page', page => {
    page.on('pageerror', error => report.pageErrors.push(error.stack ?? error.message));
    page.on('console', message => { if (message.type() === 'error') report.consoleErrors.push(message.text()); });
  });
  const page = await context.newPage(); page.setDefaultTimeout(20000);
  await page.goto(server.url);
  await page.waitForFunction(() => document.getElementById('identity')?.textContent?.includes('本地 runtime'));
  await check('Actual page is unaccepted/blank, one existing canvas, all utility targets at least 44px', async () => {
    assert.match(await page.title(), /未验收/);
    assert.equal(await page.locator('#gameApp').count(), 1); assert.equal(await page.locator('canvas').count(), 1);
    assert.equal(await page.locator('#gameCanvas').getAttribute('data-game-running'), 'false');
    assert.equal(await page.locator('#run').isDisabled(), true);
    assert.equal(await page.locator('#pause').isDisabled(), true);
    const sizes = await page.locator('#tools button, #tools .file-tool, #tools select, summary').evaluateAll(elements => elements.map(element => element.getBoundingClientRect().height));
    assert(sizes.every(height => height >= 44), JSON.stringify(sizes));
    const blank = await page.locator('#gameCanvas').evaluate(canvas => [...canvas.getContext('2d').getImageData(0, 0, 4, 4).data].every(byte => byte === 0)); assert(blank);
    assert.deepEqual(await page.evaluate(async () => (await indexedDB.databases()).map(db => db.name)), []);
  });
  await check('DPR2, width/height resize and 320px remain logical, blank and never reparent the canvas', async () => {
    for (const viewport of [{ width: 1000, height: 700 }, { width: 740, height: 900 }, { width: 320, height: 720 }]) {
      await page.setViewportSize(viewport);
      await page.waitForFunction(() => { const canvas = document.getElementById('gameCanvas'), stage = document.getElementById('stage'); return Number(canvas.dataset.logicalWidth) === stage.clientWidth; });
      const value = await page.locator('#gameCanvas').evaluate(canvas => ({ width: canvas.width, logicalWidth: Number(canvas.dataset.logicalWidth), height: canvas.height, logicalHeight: Number(canvas.dataset.logicalHeight), parent: canvas.parentElement.id, css: canvas.getBoundingClientRect().width, filter: getComputedStyle(canvas).filter, overflow: document.documentElement.scrollWidth > window.innerWidth }));
      assert.equal(value.width, value.logicalWidth * 2); assert.equal(value.height, value.logicalHeight * 2);
      assert.equal(value.css, value.logicalWidth); assert.equal(value.parent, 'stage'); assert.equal(value.filter, 'none'); assert.equal(value.overflow, false);
    }
    await page.setViewportSize({ width: 1000, height: 800 });
  });
  const missingDirectory = join(output, 'incomplete-authored-selection'); await mkdir(missingDirectory);
  await writeFile(join(missingDirectory, 'not-original.txt'), 'AUTHORED INCOMPLETE FILELIST — NEVER ORIGINAL RA2', { flag: 'wx' });
  await check('Native directory chooser supplies real FileList; missing game.exe blocks persistent activation', async () => {
    await page.locator('#mode').selectOption('persistent');
    const chooserPromise = page.waitForEvent('filechooser'); await page.locator('#installation').click(); const chooser = await chooserPromise; await chooser.setFiles(missingDirectory);
    assert.equal(await page.locator('#installation').evaluate(input => input.files[0].webkitRelativePath), 'incomplete-authored-selection/not-original.txt');
    await page.locator('#run').click();
    await page.waitForFunction(() => document.getElementById('status')?.textContent?.includes('Required installation file is missing or empty: game.exe'));
    await page.waitForFunction(() => !document.getElementById('run').disabled);
    assert.equal(await page.locator('#gameCanvas').getAttribute('data-game-running'), 'false');
    assert.equal(await page.locator('#pause').isDisabled(), true);
    assert.deepEqual(await page.evaluate(async () => (await indexedDB.databases()).map(db => db.name)), [], 'No DB/writer adoption before preflight');
  });
  await check('Export after failed startup requires a real SAV rather than claiming save success', async () => {
    let downloaded = false; const listener = () => { downloaded = true; }; page.on('download', listener);
    await page.locator('#export').click(); assert.match(await page.locator('#status').textContent(), /没有已写入的 \*\.sav/);
    assert.equal(downloaded, false); page.off('download', listener);
  });
  const invalidDirectory = join(output, 'invalid-authored-exe'); await mkdir(invalidDirectory);
  await writeFile(join(invalidDirectory, 'game.exe'), 'This is NOT a PE and is NOT a synthetic fallback', { flag: 'wx' });
  await check('An authored invalid EXE is refused, never replaced by synthetic/game runtime success', async () => {
    await page.locator('#installation').setInputFiles(invalidDirectory); await page.locator('#run').click();
    await page.waitForFunction(() => document.getElementById('status')?.textContent?.includes('Unsupported or invalid PE32 executable: game.exe'));
    await page.waitForFunction(() => !document.getElementById('run').disabled);
    assert.equal(await page.locator('#gameCanvas').getAttribute('data-game-running'), 'false');
    assert.deepEqual(await page.evaluate(async () => (await indexedDB.databases()).map(db => db.name)), []);
  });
  await check('Actual Stop cancels held local Blob preflight without activating storage or claiming execution success', async () => {
    await page.evaluate(() => {
      const original = Blob.prototype.arrayBuffer; window.heldBlobReads = [];
      window.releaseBlobReads = async () => { Blob.prototype.arrayBuffer = original; await Promise.all(window.heldBlobReads.map(release => release())); };
      Blob.prototype.arrayBuffer = function () { return new Promise((resolve, reject) => { window.heldBlobReads.push(() => original.call(this).then(resolve, reject)); }); };
    });
    try {
      await page.locator('#run').click(); await page.waitForFunction(() => window.heldBlobReads.length > 0);
      assert.equal(await page.locator('#stop').isDisabled(), false); await page.locator('#stop').click();
      await page.waitForFunction(() => !document.getElementById('run').disabled);
      assert.match(await page.locator('#status').textContent(), /会话已停止或取消/);
      assert.equal(await page.locator('#gameCanvas').getAttribute('data-game-running'), 'false');
      assert.deepEqual(await page.evaluate(async () => (await indexedDB.databases()).map(db => db.name)), []);
    } finally { await page.evaluate(async () => window.releaseBlobReads()); }
  });
  await check('F11 remains uncanceled and no fullscreen/pointer lock exists on the actual page', async () => {
    const observed = await page.locator('#gameCanvas').evaluate(canvas => {
      const events = ['keydown', 'keyup'].map(type => { const event = new KeyboardEvent(type, { key: 'F11', code: 'F11', bubbles: true, cancelable: true }); canvas.dispatchEvent(event); return event.defaultPrevented; });
      return { events, fullscreen: !!document.fullscreenElement, pointerLock: !!document.pointerLockElement };
    });
    assert.deepEqual(observed, { events: [false, false], fullscreen: false, pointerLock: false });
  });
  await check('Native backup input rejects city JSON, does not mutate native or legacy databases', async () => {
    await page.locator('summary').click();
    await page.locator('#backup').setInputFiles({ name: 'not-a-native-backup.cgrsav', mimeType: 'application/octet-stream', buffer: Buffer.from(JSON.stringify({ city: 'NOT AN IMPORTABLE NATIVE WORLD', padding: 'x'.repeat(100) })) });
    await page.waitForFunction(() => document.getElementById('status')?.textContent?.includes('native-save-format'));
    assert.deepEqual(await page.evaluate(async () => (await indexedDB.databases()).map(db => db.name)), []);
  });
  await check('Actual page sends no installation filenames/bytes or HTTP write requests', async () => {
    assert.equal(report.externalRequests.length, 0);
    const fromBrowser = report.requests.filter(request => request.url?.includes('not-original') || request.url?.includes('game.exe') || request.url?.includes('not-a-native-backup'));
    // The sole game.exe route earlier is an explicit server-denial probe, not a browser request.
    assert.deepEqual(fromBrowser, [{ method: 'GET', url: '/@fs/root/game/game.exe' }]);
    assert.equal(report.requests.filter(request => !['GET', 'HEAD'].includes(request.method)).length, 1, 'Only deliberate HTTP POST denial probe is allowed');
  });
  await page.screenshot({ path: join(output, 'unaccepted-error-host.png'), fullPage: true });
  await page.close();
  await check('A corrupted runtime identity blocks Run on the actual page', async () => {
    const rejected = await context.newPage(); rejected.setDefaultTimeout(15000);
    await rejected.route(`${server.origin}/native/identity.json`, route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...server.identity, runtime: { ...server.identity.runtime, sha256: '0'.repeat(64) } }) }));
    await rejected.goto(server.url);
    await rejected.waitForFunction(() => document.getElementById('status')?.textContent?.includes('native-runtime-identity-hash'));
    await rejected.locator('#installation').setInputFiles(missingDirectory);
    assert.equal(await rejected.locator('#run').isDisabled(), true);
    assert.equal(await rejected.locator('#gameCanvas').getAttribute('data-game-running'), 'false');
    await rejected.close();
  });

  // Control-only fixture: suppress automatic entry, use the SAME canvas host and actual input bridge.
  // No VM, EXE, frame renderer or synthetic game; mock lifecycle functions only test host ordering.
  const controls = await context.newPage(); controls.setDefaultTimeout(15000);
  await controls.route(`${server.origin}/entry.ts`, route => route.fulfill({ contentType: 'text/javascript', body: '// CONTROL-ONLY FIXTURE: no NativeSession startup' }));
  await controls.goto(server.url);
  await controls.evaluate(async ({ inputUrl }) => {
    const { NativeCanvasHost } = await import('/canvas-host.ts'); const { NativeInputBridge } = await import(inputUrl);
    const canvas = document.getElementById('gameCanvas'), messages = [], keys = [], positions = [], calls = [], wheels = [];
    canvas.addEventListener('wheel', event => wheels.push({ deltaY: event.deltaY, deltaMode: event.deltaMode, trusted: event.isTrusted }), { capture: true });
    const input = new NativeInputBridge(); input.bind({ setKeyState: (key, down) => keys.push([key, down]), postMessage: (...args) => messages.push(args), setCursorPosition: (x, y) => positions.push([x, y]) });
    const surface = {
      input, draw(_ctx, content) { input.setArea(content, 640, 480); return null; },
      async unlockAudio() { calls.push('unlock'); return true; },
      async setPresentationPaused(value) { calls.push(`pause:${value}`); input.setEnabled(!value); if (window.controlFixture.holdPause) await new Promise(resolve => { window.controlFixture.releasePause = resolve; }); },
      async flushNativeWrites() { calls.push('flush'); if (window.controlFixture.holdFlush) await new Promise(resolve => { window.controlFixture.releaseFlush = resolve; }); if (window.controlFixture.rejectFlush) throw new Error('fixture-write-rejected'); },
      async destroy() { calls.push('destroy'); input.destroy(); window.controlFixture.releaseFlush?.(); },
    };
    const host = new NativeCanvasHost(canvas, document.getElementById('stage'), error => { throw error; });
    window.controlFixture = { host, messages, keys, positions, calls, wheels, rejectFlush: false }; host.attach(surface);
    document.getElementById('status').textContent = 'CONTROL-ONLY FIXTURE · No VM, EXE, real frame or game execution';
  }, { inputUrl: `/@fs${packageRoot}/src/input.ts` });
  await check('Real canvas keyboard down/up and trusted audio unlock; unrelated tools are not captured', async () => {
    await controls.locator('#gameCanvas').focus(); await controls.keyboard.down('a'); await controls.keyboard.up('a');
    const result = await controls.evaluate(() => ({ messages: window.controlFixture.messages, calls: window.controlFixture.calls }));
    assert(result.messages.some(([message, key]) => message === 0x100 && key === 65));
    assert(result.messages.some(([message, key]) => message === 0x101 && key === 65)); assert(result.calls.includes('unlock'));
    const before = result.messages.length, unlocks = result.calls.filter(call => call === 'unlock').length;
    await controls.locator('#mode').focus(); await controls.keyboard.press('a');
    assert.equal(await controls.evaluate(() => window.controlFixture.messages.length), before);
    assert.equal(await controls.evaluate(() => window.controlFixture.calls.filter(call => call === 'unlock').length), unlocks);
  });
  await check('Real mouse maps logical coordinates at DPR2; drag release outside canvas and wheel normalize', async () => {
    const box = await controls.locator('#gameCanvas').boundingBox(); assert(box);
    // MouseEvent client coordinates are integer CSS pixels; account for fractional layout offsets.
    const clientX = Math.floor(box.x + box.width / 2), clientY = Math.floor(box.y + box.height / 2);
    await controls.mouse.move(clientX, clientY); await controls.mouse.down();
    const center = await controls.evaluate(() => window.controlFixture.positions.at(-1));
    assert.deepEqual(center, [Math.floor((clientX - box.x) * 640 / box.width), Math.floor((clientY - box.y) * 480 / box.height)]);
    await controls.mouse.move(2, 2); await controls.mouse.up();
    assert(await controls.evaluate(() => window.controlFixture.messages.some(([message]) => message === 0x202)));
    await controls.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await controls.mouse.wheel(0, 120);
    await controls.waitForFunction(() => window.controlFixture.messages.some(([message]) => message === 0x20a));
    const wheel = await controls.evaluate(() => ({ native: window.controlFixture.messages.findLast(([message]) => message === 0x20a), dom: window.controlFixture.wheels.at(-1) }));
    assert.equal(wheel.dom.trusted, true); assert.equal(wheel.dom.deltaMode, 0); assert(wheel.dom.deltaY > 0);
    assert.equal(wheel.native[1] >> 16, -Math.trunc(wheel.dom.deltaY)); report.wheelEvidence = wheel;
    const line = await controls.locator('#gameCanvas').evaluate(canvas => {
      const rect = canvas.getBoundingClientRect();
      canvas.dispatchEvent(new WheelEvent('wheel', { clientX: Math.floor(rect.x + rect.width / 2), clientY: Math.floor(rect.y + rect.height / 2), deltaY: 3, deltaMode: 1, cancelable: true }));
      return window.controlFixture.messages.findLast(([message]) => message === 0x20a);
    }); assert.equal(line[1] >> 16, -120);
  });
  await check('Blur releases held keys/buttons; synthetic input never unlocks audio; F11 remains owned by browser', async () => {
    await controls.locator('#gameCanvas').focus(); await controls.keyboard.down('w');
    const box = await controls.locator('#gameCanvas').boundingBox();
    await controls.mouse.move(Math.floor(box.x + box.width / 2), Math.floor(box.y + box.height / 2)); await controls.mouse.down();
    const result = await controls.locator('#gameCanvas').evaluate(canvas => {
      const fixture = window.controlFixture, before = fixture.calls.filter(call => call === 'unlock').length;
      canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', code: 'KeyX', bubbles: true, cancelable: true }));
      const f11 = new KeyboardEvent('keydown', { key: 'F11', code: 'F11', bubbles: true, cancelable: true }); canvas.dispatchEvent(f11);
      window.dispatchEvent(new Event('blur'));
      return { unchangedUnlocks: before === fixture.calls.filter(call => call === 'unlock').length, f11Canceled: f11.defaultPrevented, messages: fixture.messages };
    });
    assert(result.unchangedUnlocks); assert.equal(result.f11Canceled, false); assert(result.messages.some(([message, key]) => message === 0x101 && key === 87));
    assert(result.messages.some(([message]) => message === 0x1f), 'Blur must cancel held drag intent');
    assert.equal(await controls.evaluate(() => window.controlFixture.keys.findLast(([key]) => key === 1)[1]), false);
    await controls.keyboard.up('w'); await controls.mouse.up();
  });
  await check('Same-surface pause/resume; terminal stop bypasses held audio transition, awaits flush and propagates failure', async () => {
    const result = await controls.evaluate(async () => {
      const fixture = window.controlFixture;
      await fixture.host.pause(true); await fixture.host.pause(false);
      fixture.rejectFlush = true; fixture.holdPause = true; fixture.holdFlush = true;
      const pendingPause = fixture.host.pause(true); // Intentionally unsettled until AFTER terminal stop.
      let error = '', deadline;
      try { await Promise.race([fixture.host.stop(), new Promise((_, reject) => { deadline = setTimeout(() => reject(new Error('terminal-stop-blocked-on-transition')), 5000); })]); }
      catch (failure) { error = String(failure); }
      finally { clearTimeout(deadline); fixture.releasePause?.(); fixture.releaseFlush?.(); await pendingPause; }
      fixture.host.dispose(); return { calls: fixture.calls, error, running: document.getElementById('gameCanvas').dataset.gameRunning };
    });
    assert(result.calls.includes('pause:true')); assert(result.calls.includes('pause:false'));
    assert(result.calls.indexOf('flush') < result.calls.indexOf('destroy')); assert.match(result.error, /fixture-write-rejected/); assert.equal(result.running, 'false');
  });
  await controls.close();
  await server.assertUnchanged();
  assert.deepEqual(report.pageErrors, []); assert.deepEqual(report.externalRequests, []);
} catch (error) { failure = error; report.error = error.stack ?? String(error); }
finally {
  try { await context?.close(); await browser?.close(); report.cleanup.browserClosed = true; } catch (error) { failure ??= error; report.cleanupError = String(error); }
  try { await server?.close(); Object.assign(report.cleanup, server?.cleanup); } catch (error) { failure ??= error; report.cleanupError = String(error); }
  report.passed = report.results.length; report.scriptSha256 = hash(await readFile(fileURLToPath(import.meta.url)));
  const path = join(output, 'report.json'); await writeFile(path, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ report: path, url: report.url, passed: report.passed, cleanup: report.cleanup }));
}
if (failure) throw failure;
