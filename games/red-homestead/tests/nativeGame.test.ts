// Automatically collected by existing root/game Vitest gates. Real Chromium DOM/input, synthetic
// public NativeSession/preparation doubles only. No VM, original resources, real prepared identity or FPS claim.
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { chromium, type Browser, type Page } from '@playwright/test';
import { openChooserWithoutFiles } from '../../../tests/support/empty-file-selection.js';
import { encodeNativeSaveBackup } from '@carrick/ra2-native';
import { encodeNativeHomeConfiguration } from '../src/nativeHomeConfiguration.js';
import { config as recipeConfig, manifest as recipeManifest, sovietManifest, sha } from './nativeConstructionMetadata.fixture.js';
let server: Server | undefined, browser: Browser | undefined, origin = '';
const failures: string[] = []; let completed = 0;
async function cleanup() {
  let failure: unknown;
  try { await browser?.close(); } catch (error) { failure = error; } finally { browser = undefined; }
  if (server?.listening) { const owned = server; try { await new Promise<void>((yes,no) => { owned.close(error => error ? no(error) : yes()); owned.closeAllConnections(); }); } catch (error) { failure ??= error; } }
  server = undefined; if (failure) throw failure;
}
beforeAll(async () => {
  try {
    const sessionDouble = fileURLToPath(new URL('./nativeGameSession.fixture.ts', import.meta.url));
    const preparationDouble = fileURLToPath(new URL('./nativeGamePreparation.fixture.ts', import.meta.url));
    const output = await build({ configFile: false, envFile: false, publicDir: false, logLevel: 'silent',
      root: fileURLToPath(new URL('../../../', import.meta.url)),
      plugins: [{ name: 'owning-native-game-synthetic-only', enforce: 'pre', resolveId(id, importer) {
        if (id === '@carrick/ra2-native' && importer?.endsWith('/src/nativeSessionOwner.ts')) return sessionDouble;
        if (importer?.endsWith('/src/nativeGame.ts') && ['./nativeResources.js', './nativeRuntimeAssets.js'].includes(id)) return preparationDouble;
      } }],
      build: { write: false, emptyOutDir: false, copyPublicDir: false, minify: false, sourcemap: false, target: 'es2020', reportCompressedSize: false,
        lib: { entry: fileURLToPath(new URL('./nativeGame.fixture.ts', import.meta.url)), formats: ['es'], fileName: 'fixture' },
        rollupOptions: { output: { inlineDynamicImports: true } } },
    });
    if ('on' in output) throw new Error('Unexpected watcher');
    const chunks = (Array.isArray(output) ? output : [output]).flatMap(item => item.output);
    const js = chunks.filter(chunk => chunk.type === 'chunk'), css = chunks.filter(chunk => chunk.type === 'asset' && chunk.fileName.endsWith('.css'));
    expect(js).toHaveLength(1); expect(css).toHaveLength(1); expect(chunks).toHaveLength(2);
    const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><link rel="stylesheet" href="/fixture.css"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden}#gameApp{position:relative;width:100vw;height:100vh}#gameCanvas{position:absolute;left:0;top:0} [data-shell-target]{position:absolute;top:12px;width:44px;height:44px;z-index:20}#brand{left:12px}#help{right:64px}#menu{right:12px}</style></head><body><div id="gameApp"><canvas id="gameCanvas" tabindex="0"></canvas><button id="brand" data-shell-target>G</button><button id="help" data-shell-target>?</button><button id="menu" data-shell-target>…</button></div></body></html>`;
    const routes = new Map<string, { type: string; body: string | Uint8Array }>([
      ['/', { type: 'text/html; charset=utf-8', body: html }],
      ['/fixture.js', { type: 'text/javascript; charset=utf-8', body: js[0]!.type === 'chunk' ? js[0]!.code : '' }],
      ['/fixture.css', { type: 'text/css; charset=utf-8', body: css[0]!.type === 'asset' ? css[0]!.source : '' }],
    ]);
    server = createServer((request, response) => {
      const route = request.method === 'GET' ? routes.get(request.url ?? '') : undefined;
      if (!route) { response.writeHead(403); response.end('Denied'); return; }
      response.setHeader('Cache-Control', 'no-store'); response.setHeader('Content-Type', route.type);
      response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src data:; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"); response.end(route.body);
    });
    const owned = server; await new Promise<void>((yes,no) => { owned.once('error',no); owned.listen(0,'127.0.0.1',yes); });
    const address = owned.address(); if (!address || typeof address === 'string') throw new Error('No owned listener');
    expect(address.address).toBe('127.0.0.1'); expect(address.port).not.toBe(3080); expect(owned.listenerCount('upgrade')).toBe(0);
    origin = `http://127.0.0.1:${address.port}`;
    for (const path of ['/game.exe', '/@fs/etc/passwd', '/native/identity.json', '/fixture.js?x']) expect((await fetch(origin+path)).status).toBe(403);
    expect((await fetch(origin, { method:'POST',body:'synthetic' })).status).toBe(403);
    browser = await chromium.launch({ headless:true,args:['--disable-background-networking','--disable-component-update','--disable-sync','--no-first-run','--no-default-browser-check','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
  } catch (error) { await cleanup(); throw error; }
}, 90000);
afterAll(async () => { await cleanup(); console.info(JSON.stringify({scope:'Real Chromium DOM with synthetic NativeSession/preparation; no VM',completed,failures,closed:true,memoryRoutesOnly:true})); });
async function scenario(run: (page: Page) => Promise<void>, options: { viewport?: {width:number;height:number}; touch?:boolean; mount?:Record<string,unknown> } = {}) {
  if (!browser) throw new Error('No browser'); const context = await browser.newContext({ viewport:options.viewport ?? {width:900,height:700},deviceScaleFactor:2,hasTouch:options.touch,serviceWorkers:'block',acceptDownloads:false });
  const errors: string[] = [];
  try {
    await context.route('**/*', async route => { const request = route.request(), url = new URL(request.url());
      if (url.origin !== origin || url.search || request.method() !== 'GET' || !['/','/fixture.js','/fixture.css'].includes(url.pathname)) { errors.push(request.url()); await route.abort(); } else await route.continue(); });
    await context.routeWebSocket('**/*', socket => { errors.push('unexpected websocket'); socket.close(); });
    const page = await context.newPage(); page.on('pageerror',error=>errors.push(error.message)); await page.goto(origin);
    await page.evaluate(`import('/fixture.js').then(f => { window.fixture = f; f.mount(${JSON.stringify(options.mount ?? {})}); })`);
    try { await run(page); } finally { await page.evaluate(() => (window as any).fixture.dispose()); }
    expect(errors).toEqual([]); completed++;
  } catch (error) { failures.push(String(error)); throw error; } finally { await context.close(); }
}
const snapshot = (page: Page): Promise<any> => page.evaluate(() => (window as any).fixture.snapshot());
async function ready(page: Page) {
  await page.evaluate(() => (window as any).fixture.chooseFiles('synthetic-installation.txt'));
  await expect.poll(async()=>{const value=await snapshot(page);return value.game.resourcesReady && value.game.runtimeReady;}).toBe(true);
}
async function run(page: Page) {
  await ready(page); await page.locator('[data-native-action=run]').click();
  await expect.poll(async()=> (await snapshot(page)).sessions[0]?.area !== null && (await snapshot(page)).sessions.length === 1).toBe(true);
}
async function uiTarget(page: Page, target: string): Promise<string> {
  if (target === 'input' || target === 'select') return page.evaluate(tag => (window as any).fixture.releaseTarget(tag), target);
  return target;
}
describe('internal NativeGame — real DOM, no runtime acceptance claim',()=>{
  it('fails closed on old host with zero preparation/session/IDB activity',async()=>scenario(async page=>{
    const value=await snapshot(page); expect(value.sessions).toHaveLength(0);expect(value.preparations).toBe(0);expect(value.runtimes).toBe(0);
    expect(await page.locator('[data-native-action=run]').isDisabled()).toBe(true);
    expect(await page.locator('[data-native-status]').textContent()).toContain('No VM or writer');
    expect(await page.evaluate(()=>indexedDB.databases())).toEqual([]);
  },{mount:{capability:false}}));
  describe('local input negotiation', () => {
    it('the entry opts in; only verified resources may precede a real chooser, never a VM', async () => scenario(async page => {
      const initial = await snapshot(page);
      expect(initial.declaration).toEqual({protocol:'carrick-local-input-preparation', version:1, kind:'files'});
      expect(initial.bindings).toBeGreaterThan(0); expect(initial.waitingReports).toEqual([]);
      await page.evaluate(() => (window as any).fixture.finishRuntime());
      await expect.poll(async () => (await snapshot(page)).waitingReports.length).toBeGreaterThan(0);
      const ready = await snapshot(page), receipt = ready.waitingReports.at(-1);
      const input = page.locator('[data-native-field=installation]');
      expect(receipt).toMatchObject({sameControl:true,hidden:false,runtimeChecks:1});
      expect(await input.getAttribute('id')).toBe(receipt.inputId);
      await openChooserWithoutFiles(page, input);
      const afterCancel = await snapshot(page);
      expect(afterCancel.reports).not.toContain('running'); expect(afterCancel.sessions).toEqual([]);
      expect(afterCancel.preparations).toBe(0); expect(await page.evaluate(() => indexedDB.databases())).toEqual([]);
    }, {mount:{holdRuntime:true}}));
    it('a real lifecycle-v1 host without file preparation gets a stopped compatibility page', async () => scenario(async page => {
      const state = await snapshot(page); expect(state.reports.at(-1)).toBe('stopped');
      expect(state.runtimes).toBe(0); expect(state.preparations).toBe(0); expect(state.sessions).toEqual([]);
      expect(await page.locator('[data-native-action=run]').isDisabled()).toBe(true); expect(await page.evaluate(() => indexedDB.databases())).toEqual([]);
    }, {mount:{preparation:false}}));
    it('never reports behind an overlay; returns to the verified input without refetching', async () => scenario(async page => {
      await page.evaluate(() => { const f=(window as any).fixture; f.shellOverlay(true); f.finishRuntime(); });
      await expect.poll(async () => (await snapshot(page)).game.runtimeReady).toBe(true); expect((await snapshot(page)).waitingReports).toEqual([]);
      await page.evaluate(() => (window as any).fixture.shellOverlay(false));
      await expect.poll(async () => (await snapshot(page)).waitingReports.length).toBeGreaterThan(0);
      const state = await snapshot(page); expect(state.waitingReports.every((r:any)=>r.sameControl&&!r.hidden)).toBe(true); expect(state.runtimes).toBe(1);
    }, {mount:{holdRuntime:true}}));
    it('corrupt runtime cannot report readiness', async () => scenario(async page => {
      await expect.poll(async()=> (await snapshot(page)).game.error).toContain('missing owned artifacts');
      expect((await snapshot(page)).waitingReports).toEqual([]); expect((await snapshot(page)).sessions).toEqual([]);
    }, {mount:{runtimeFailure:true}}));
    it('a rejected replacement cannot run the previous valid directory', async () => scenario(async page => {
      await ready(page); expect(await page.locator('[data-native-action=run]').isEnabled()).toBe(true);
      await page.evaluate(() => { const f=(window as any).fixture; f.controls.invalidDirectory=true; f.chooseFiles('bad.txt'); });
      expect((await snapshot(page)).game.resourcesReady).toBe(false); expect(await page.locator('[data-native-action=run]').isDisabled()).toBe(true);
      expect((await snapshot(page)).sessions).toEqual([]);
    }));
    it('re-entering start while waiting does not duplicate the wheel input sent to the original game', async () => scenario(async page => {
      await page.evaluate(() => (window as any).fixture.startAgain());
      await run(page);
      const area = (await snapshot(page)).sessions[0].area;
      await page.mouse.move(area.x+area.width/2,area.y+area.height/2); await page.mouse.wheel(0,120);
      await expect.poll(async () => (await snapshot(page)).sessions[0].messages.filter((m:number[])=>m[0]===0x20a).length).toBe(1);
    }));
    it('destroy fences even a late successful runtime check', async () => scenario(async page => {
      await page.evaluate(async () => { const f=(window as any).fixture; await f.destroy(); f.finishRuntime(); });
      const state = await snapshot(page); expect(state.waitingReports).toEqual([]); expect(state.game.runtimeReady).toBe(false);
    }, {mount:{holdRuntime:true}}));
  });
  it('missing owned artifacts disable Run rather than creating a replacement city',async()=>scenario(async page=>{
    await page.evaluate(()=>(window as any).fixture.chooseFiles('synthetic.txt'));
    await expect.poll(async()=> (await snapshot(page)).game.error).toContain('missing owned artifacts');
    expect(await page.locator('[data-native-action=run]').isDisabled()).toBe(true);expect((await snapshot(page)).sessions).toHaveLength(0);
    expect(await page.locator('[data-rh-ui]').count()).toBe(0);
  },{mount:{runtimeFailure:true}}));
  it.each([{width:320,height:640},{width:640,height:320}])('keeps real DOM targets >=44px and safe-area controls inside %j',async viewport=>scenario(async page=>{
    const boxes=await page.locator('.rh-native-panel button,.rh-native-panel input,.rh-native-panel select').evaluateAll(nodes=>nodes.map(node=>{const box=node.getBoundingClientRect();return {width:box.width,height:box.height};}));
    for(const box of boxes){expect(box.width).toBeGreaterThanOrEqual(44);expect(box.height).toBeGreaterThanOrEqual(44);}
    const panel=await page.locator('.rh-native-panel').boundingBox();expect(panel!.x).toBeGreaterThanOrEqual(20);expect(panel!.y).toBeGreaterThanOrEqual(100);
    expect(panel!.x+panel!.width).toBeLessThanOrEqual(viewport.width-18);expect(panel!.y+panel!.height).toBeLessThanOrEqual(viewport.height-32);
    expect(await page.locator('[data-shell-target]').count()).toBe(3);expect(await page.evaluate(()=>document.fullscreenElement)).toBeNull();
    expect(await page.locator('#gameApp > .rh-native-ui').count()).toBe(1);
  },{viewport,mount:{safe:{top:24,right:6,bottom:20,left:8}}}));
  it('ignores late resource selection and starts only the newest prepared local files',async()=>scenario(async page=>{
    await page.evaluate(()=>{const f=(window as any).fixture;f.controls.hold=true;f.chooseFiles('first.txt');f.chooseFiles('second.txt');f.finishPreparation(0);});
    expect((await snapshot(page)).game.resourcesReady).toBe(false);
    await page.evaluate(()=>(window as any).fixture.finishPreparation(1));await expect.poll(async()=> (await snapshot(page)).game.resourcesReady).toBe(true);
    await page.locator('[data-native-action=run]').click();await expect.poll(async()=> (await snapshot(page)).sessions.length).toBe(1);
    expect((await snapshot(page)).sessions[0].file).toBe('second.txt');
  }));
  it('explicitly cancels pending preparation and ignores its late rejection',async()=>scenario(async page=>{
    await page.evaluate(()=>{const f=(window as any).fixture;f.controls.hold=true;f.chooseFiles('held.txt');});
    await page.locator('[data-native-action=stop]').click();expect((await snapshot(page)).game.preparing).toBe(false);
    await page.evaluate(()=>(window as any).fixture.finishPreparation(0,true));
    expect((await snapshot(page)).game.resourcesReady).toBe(false);expect((await snapshot(page)).sessions).toHaveLength(0);
    expect(await page.locator('[data-native-status]').textContent()).toContain('Preparation cancelled');
    expect(await page.locator('[data-native-action=run]').isDisabled()).toBe(true);
  }));
  it('updates bilingual/theme presentation without rebuilding edited native controls',async()=>scenario(async page=>{
    await page.locator('[data-native-field=name]').fill('preserved label');
    await page.evaluate(()=>{document.documentElement.dataset.lang='zh';document.documentElement.dataset.theme='dark';(window as any).fixture.simulateUpdate(0);});
    expect(await page.locator('[data-native-field=name]').inputValue()).toBe('preserved label');
    expect(await page.locator('[data-native-action=run]').textContent()).toBe('运行原程序');
    expect(await page.locator('.rh-native-panel').evaluate(node=>getComputedStyle(node).backgroundColor)).toBe('rgb(23, 38, 34)');
    expect((await snapshot(page)).sessions).toHaveLength(0);
  }));
  it('requires trusted Run and calls first start with user activation, without fake simulation updates',async()=>scenario(async page=>{
    await ready(page);await page.locator('[data-native-action=run]').evaluate((node:HTMLButtonElement)=>node.click());expect((await snapshot(page)).sessions).toHaveLength(0);
    await page.locator('[data-native-action=run]').click();await expect.poll(async()=> (await snapshot(page)).sessions.length).toBe(1);
    await page.evaluate(()=>(window as any).fixture.simulateUpdate(100000));const value=await snapshot(page);
    expect(value.sessions[0].starts).toBe(1);expect(value.sessions[0].startHadUserActivation).toBe(true);expect(value.game.profile).toBe('original');
    expect(await page.evaluate(()=>indexedDB.databases())).toEqual([]);
  }));
  it('holds Run disabled through failed-start cleanup, then requires a fresh trusted retry',async()=>scenario(async page=>{
    await ready(page);await page.evaluate(()=>{const f=(window as any).fixture;f.setHoldClose(true);f.failNextStart();});
    await page.locator('[data-native-action=run]').click();await expect.poll(async()=>(await snapshot(page)).sessions[0]?.closes).toBe(1);
    expect(await page.locator('[data-native-action=run]').isDisabled()).toBe(true);expect((await snapshot(page)).game.closing).toBe(true);
    await page.evaluate(()=>{const f=(window as any).fixture;f.setHoldClose(false);f.finishClose();});
    await expect.poll(async()=>(await snapshot(page)).game.closing).toBe(false);
    expect((await snapshot(page)).sessions).toHaveLength(1);await page.locator('[data-native-action=run]').click();
    await expect.poll(async()=>(await snapshot(page)).sessions.length).toBe(2);expect((await snapshot(page)).sessions[1].startHadUserActivation).toBe(true);
  }));
  it('fits the whole frame, maps HiDPI input correctly and never restarts on resize',async()=>scenario(async page=>{
    await run(page);let value=await snapshot(page), area=value.sessions[0].area;expect(area.y).toBeGreaterThanOrEqual(64);
    expect(area.width/area.height).toBeCloseTo(4/3,5);expect(area.x+area.width).toBeLessThanOrEqual(900);
    await page.mouse.click(area.x+area.width/4,area.y+area.height/4);
    value=await snapshot(page);expect(Math.abs(value.sessions[0].cursor.x-160)).toBeLessThanOrEqual(1);expect(Math.abs(value.sessions[0].cursor.y-120)).toBeLessThanOrEqual(1);
    expect(value.sessions[0].messages.filter((row:number[])=>row[0]===0x201)).toHaveLength(1);expect(value.sessions[0].messages.filter((row:number[])=>row[0]===0x202)).toHaveLength(1);
    await page.setViewportSize({width:320,height:640});await expect.poll(async()=> (await snapshot(page)).game.content.width).toBe(320);
    value=await snapshot(page);area=value.sessions[0].area;expect(area.width/area.height).toBeCloseTo(4/3,5);expect(area.x+area.width).toBeLessThanOrEqual(320);expect(value.sessions).toHaveLength(1);expect(value.sessions[0].starts).toBe(1);
  }));
  it.each(['brand','help','menu','input','select'])('finishes owned mouseup over %s without requiring blur or overlay',async target=>scenario(async page=>{
    await run(page);const id=await uiTarget(page,target),area=(await snapshot(page)).sessions[0].area;
    await page.mouse.move(area.x+area.width/2,area.y+area.height/2);await page.mouse.down();
    expect((await snapshot(page)).sessions[0].leftDown).toBe(true);
    const box=await page.locator(`#${id}`).boundingBox();await page.mouse.move(box!.x+box!.width/2,box!.y+box!.height/2);await page.mouse.up();
    const value=await snapshot(page);expect(value.terminalEvents.at(-1)).toMatchObject({type:'mouseup',target:id,trusted:true});
    expect(value.windowBlurs).toBe(0);expect(value.game.managerOpen).toBe(false);expect(value.sessions[0].paused).toBe(false);
    expect(value.sessions[0].messages.filter((row:number[])=>row[0]===0x1f)).toHaveLength(0);
    expect(value.sessions[0].leftDown).toBe(false);expect(value.sessions[0].messages.filter((row:number[])=>row[0]===0x202)).toHaveLength(1);
    await page.mouse.move(area.x+area.width/3,area.y+area.height/3);
    const moves=(await snapshot(page)).sessions[0].messages.filter((row:number[])=>row[0]===0x200);expect(moves.at(-1)[1]&1).toBe(0);
  }));
  it.each(['brand','input','select'])('finishes owned keyup over %s after a focus transfer without window blur',async target=>scenario(async page=>{
    await run(page);const id=await uiTarget(page,target);await page.locator('#gameCanvas').focus();await page.keyboard.down('a');
    expect((await snapshot(page)).sessions[0].aDown).toBe(true);await page.locator(`#${id}`).focus();await page.keyboard.up('a');
    const value=await snapshot(page);expect(value.terminalEvents.at(-1)).toMatchObject({type:'keyup',target:id,trusted:true});expect(value.windowBlurs).toBe(0);
    expect(value.game.managerOpen).toBe(false);expect(value.sessions[0].aDown).toBe(false);
    expect(value.sessions[0].messages.filter((row:number[])=>row[0]===0x101&&row[1]===65)).toHaveLength(1);
  }));
  it('ignores unowned UI mouseup and keyup without even mutating guest key state',async()=>scenario(async page=>{
    await run(page);const id=await uiTarget(page,'input'),before=(await snapshot(page)).sessions[0];
    await page.locator(`#${id}`).click();await page.keyboard.type('xy');await page.locator('#brand').click();
    const value=await snapshot(page).then(value=>value.sessions[0]);
    expect(value.keyChanges).toEqual(before.keyChanges);expect(value.messages.filter((row:number[])=>[0x100,0x101,0x102,0x201,0x202].includes(row[0]))).toEqual([]);
  }));
  it('keeps F11, Meta and Ctrl-K outside accepted guest key ownership',async()=>scenario(async page=>{
    await run(page);const before=(await snapshot(page)).sessions[0].keyChanges.length;
    const prevented=await page.evaluate(()=>{
      const canvas=document.querySelector('#gameCanvas')!,ui=document.querySelector('#brand')!;
      return [{code:'F11',key:'F11'},{code:'MetaLeft',key:'Meta',metaKey:true},{code:'KeyK',key:'k',ctrlKey:true}].map(key=>{
        const down=new KeyboardEvent('keydown',{...key,bubbles:true,cancelable:true});canvas.dispatchEvent(down);
        const up=new KeyboardEvent('keyup',{...key,bubbles:true,cancelable:true});ui.dispatchEvent(up);return down.defaultPrevented||up.defaultPrevented;
      });
    });expect(prevented).toEqual([false,false,false]);expect((await snapshot(page)).sessions[0].keyChanges).toHaveLength(before);
  }));
  it.each(['blur','destroy'])('releases owned input once on explicit %s cleanup and ignores the later physical release',async boundary=>scenario(async page=>{
    await run(page);const area=(await snapshot(page)).sessions[0].area;await page.mouse.move(area.x+area.width/2,area.y+area.height/2);
    await page.mouse.down();await page.keyboard.down('a');
    // This is a separate cleanup-contract test. Cross-UI release cases above explicitly assert NO blur.
    if(boundary==='blur')await page.evaluate(()=>window.dispatchEvent(new Event('blur')));else await page.evaluate(()=>(window as any).fixture.destroy());
    await page.mouse.move(30,30);await page.mouse.up();await page.locator('#brand').focus();await page.keyboard.up('a');
    const value=(await snapshot(page)).sessions[0];expect(value.leftDown).toBe(false);expect(value.aDown).toBe(false);
    expect(value.messages.filter((row:number[])=>row[0]===0x202)).toHaveLength(1);expect(value.messages.filter((row:number[])=>row[0]===0x101&&row[1]===65)).toHaveLength(1);
  }));
  it('locks setup to the current home while its manager is open, without locking Resume or Stop',async()=>scenario(async page=>{
    await run(page); await expect.poll(async()=>(await snapshot(page)).game.launching).toBe(false);
    await page.evaluate(()=>(window as any).fixture.restart());
    const setup=page.locator('[data-native-field]'), resume=page.locator('[data-native-action=resume]'), stop=page.locator('[data-native-action=stop]');
    const before=await snapshot(page);expect(before.game.paused).toBe(true);expect(before.sessions[0].file).toBe('synthetic-installation.txt');
    expect(await setup.evaluateAll(nodes=>nodes.filter(n=>!(n as HTMLInputElement).disabled).map(n=>(n as HTMLElement).dataset.nativeField))).toEqual([]);
    for(const key of ['refresh','clear','retry','run'])expect(await page.locator(`[data-native-action=${key}]`).isDisabled()).toBe(true);
    expect(await resume.isEnabled()).toBe(true);expect(await stop.isEnabled()).toBe(true);
    expect(await page.locator('[data-native-status]').textContent()).toContain('End the current session before changing');
    // A late change notification must not stage another directory or open a world DB while an existing session owns the controls.
    await page.evaluate(()=>{const f=(window as any).fixture;f.chooseFiles('late-other-installation.txt');
      const select=document.querySelector<HTMLSelectElement>('[data-native-field=profile]')!;select.value='experimental-isle-single-house';select.dispatchEvent(new Event('change',{bubbles:true}));
      document.querySelector('[data-native-action=refresh]')!.dispatchEvent(new MouseEvent('click',{bubbles:true}));});
    const held=await snapshot(page);expect(held.game.profile).toBe(before.game.profile);expect(held.game.mode).toBe(before.game.mode);expect(held.preparations).toBe(before.preparations);
    expect(held.sessions).toHaveLength(1);expect(held.sessions[0].file).toBe(before.sessions[0].file);expect(await page.evaluate(()=>indexedDB.databases())).toEqual([]);
    await resume.click();await expect.poll(async()=>(await snapshot(page)).game.paused).toBe(false);
    await page.evaluate(()=>(window as any).fixture.restart());await stop.click();const profile=page.locator('[data-native-field=profile]');
    await expect.poll(()=>profile.isEnabled()).toBe(true);
    expect(await page.locator('[data-native-action=run]').isDisabled()).toBe(true);
    expect(await page.locator('[data-native-field=installation]').evaluate((el:HTMLInputElement)=>el.files!.length)).toBe(0);
    expect(await page.locator('[data-native-status]').textContent()).toContain('Reselect the installation');
    await profile.selectOption('experimental-isle-single-house');await page.evaluate(()=>(window as any).fixture.chooseFiles('new-explicit-choice.txt'));
    await expect.poll(async()=>(await snapshot(page)).game.resourcesReady).toBe(true);expect((await snapshot(page)).game.profile).toBe('experimental-isle-single-house');
    expect((await snapshot(page)).sessions).toHaveLength(1);
  }));
  it('keeps the matching installation prepared after ordinary Stop when no late chooser arrived',async()=>scenario(async page=>{
    await run(page);await expect.poll(async()=>(await snapshot(page)).game.launching).toBe(false);
    const count=(await snapshot(page)).preparations;await page.evaluate(()=>(window as any).fixture.restart());
    await page.locator('[data-native-action=stop]').click();await expect.poll(()=>page.locator('[data-native-action=run]').isEnabled()).toBe(true);
    expect((await snapshot(page)).game.resourcesReady).toBe(true);expect((await snapshot(page)).preparations).toBe(count);
    expect(await page.locator('[data-native-field=installation]').evaluate((el:HTMLInputElement)=>el.files![0]!.name)).toBe('synthetic-installation.txt');
  }));
  it('preserves local manager pause across a Shell overlay and resumes the same instance',async()=>scenario(async page=>{
    await run(page);await page.evaluate(()=>{const f=(window as any).fixture;f.restart();f.shellOverlay(true);});
    expect((await snapshot(page)).game.paused).toBe(true);expect(await page.locator('.rh-native-ui').isHidden()).toBe(true);
    await page.evaluate(()=>(window as any).fixture.shellOverlay(false));expect((await snapshot(page)).game.paused).toBe(true);
    await page.locator('[data-native-action=resume]').click();await expect.poll(async()=> (await snapshot(page)).game.paused).toBe(false);
    expect((await snapshot(page)).sessions).toHaveLength(1);
  }));
  it('does not clear explicit host pause when visibility and Shell ownership change',async()=>scenario(async page=>{
    await run(page);await page.evaluate(()=>{const f=(window as any).fixture;f.action('native-pause');f.hidden(true);f.shellOverlay(true);f.hidden(false);f.shellOverlay(false);});
    expect((await snapshot(page)).game.paused).toBe(true);
    await page.evaluate(()=>(window as any).fixture.action('native-pause'));await expect.poll(async()=>(await snapshot(page)).game.paused).toBe(false);
    expect((await snapshot(page)).sessions).toHaveLength(1);
  }));
  it('does not double-send touch compatibility mouse events and cancels held touch input',async()=>scenario(async page=>{
    await run(page);const area=(await snapshot(page)).sessions[0].area;
    await page.touchscreen.tap(area.x+area.width/2,area.y+area.height/2);let value=await snapshot(page);
    expect(value.sessions[0].messages.filter((row:number[])=>row[0]===0x201)).toHaveLength(1);expect(value.sessions[0].messages.filter((row:number[])=>row[0]===0x202)).toHaveLength(1);
    await page.evaluate(({x,y})=>{const canvas=document.querySelector('canvas')!;const touch=new Touch({identifier:7,target:canvas,clientX:x,clientY:y});
      canvas.dispatchEvent(new TouchEvent('touchstart',{touches:[touch],changedTouches:[touch],bubbles:true,cancelable:true}));canvas.dispatchEvent(new TouchEvent('touchcancel',{touches:[],changedTouches:[touch],bubbles:true}));}, {x:area.x+20,y:area.y+20});
    value=await snapshot(page);expect(value.sessions[0].messages.some((row:number[])=>row[0]===0x1f)).toBe(true);
  },{viewport:{width:320,height:640},touch:true}));
  it('destroys once, removes game DOM immediately and waits for synthetic close before acknowledgement',async()=>scenario(async page=>{
    await run(page);await page.evaluate(()=>{const f=(window as any).fixture;f.setHoldClose(true);(window as any).__nativeCloseAcknowledged=false;void f.destroy().then(()=>{(window as any).__nativeCloseAcknowledged=true;});});
    expect(await page.locator('.rh-native-ui').count()).toBe(0);expect(await page.evaluate(()=>(window as any).__nativeCloseAcknowledged)).toBe(false);expect((await snapshot(page)).sessions[0].closes).toBe(1);
    const reportCount=(await snapshot(page)).reports.length;await page.evaluate(()=>(window as any).fixture.lateStatus());expect((await snapshot(page)).reports).toHaveLength(reportCount);
    await page.evaluate(()=>(window as any).fixture.finishClose());await expect.poll(()=>page.evaluate(()=>(window as any).__nativeCloseAcknowledged)).toBe(true);
  }));
  it.each(['Allied', 'Soviet'])('holds a restore with no sidecar, then re-prepares only the correctly identified %s construction profile', async side => scenario(async page => {
    const preparations = (await snapshot(page)).preparations; expect(preparations).toBe(0);
    const good = recipeConfig(side === 'Soviet' ? sovietManifest() : recipeManifest()), id = '12345678-1234-4123-8123-123456789abc', bytes = Uint8Array.of(1, 2, 3);
    const saved = await encodeNativeSaveBackup({ metadata: { format: 'opaque-native-v1', identity: good.identity, sessionId: id, revision: 1,
      createdAt: 1, updatedAt: 1, label: 'Synthetic, not a real world', parent: null }, files: [{ path: 'sample.sav', bytes, sha256: sha(bytes) }] });
    await page.locator('[data-native-field=backup]').setInputFiles({ name: 'synthetic.cgrsav', mimeType: 'application/octet-stream', buffer: Buffer.from(saved) });
    const profile = page.locator('[data-native-field=profile]'), run = page.locator('[data-native-action=run]');
    await expect.poll(async () => (await snapshot(page)).game.selection).toBe(id);
    expect(await profile.inputValue()).toBe(''); expect((await snapshot(page)).game.profile).toBeNull();
    expect(await run.isDisabled()).toBe(true); expect((await snapshot(page)).preparations).toBe(preparations);
    expect(await page.locator('[data-native-status]').textContent()).toContain('matching configuration');
    await page.evaluate(() => (window as any).fixture.finishRuntime());
    await expect.poll(async () => (await snapshot(page)).game.runtimeReady).toBe(true);
    expect((await snapshot(page)).waitingReports).toEqual([]); // no Shell receipt for the unrelated installation input
    await page.evaluate(() => { const f = (window as any).fixture; f.shellOverlay(true); f.shellOverlay(false); });
    expect((await snapshot(page)).waitingReports).toEqual([]);
    expect(await page.locator('[data-native-status]').textContent()).toContain('matching configuration');
    await page.evaluate(() => (window as any).fixture.chooseFiles('synthetic-installation.txt'));
    expect((await snapshot(page)).preparations).toBe(preparations); expect(await run.isDisabled()).toBe(true);
    const attach = async (c: typeof good) => page.locator('[data-native-field=configuration]').setInputFiles({ name: 'metadata.json', mimeType: 'application/json', buffer: Buffer.from(await encodeNativeHomeConfiguration(c)) });
    // A matching UUID or matching recipe alone is not a full binding. Neither rejection prepares a world.
    for (const wrong of [recipeConfig(recipeManifest(false)), recipeConfig(side === 'Soviet' ? recipeManifest() : sovietManifest()),
      { ...good, identity: { ...good.identity, runtime: { ...good.identity.runtime, sha256: 'c'.repeat(64) } } }]) {
      await attach(wrong); await expect.poll(async () => { const g = (await snapshot(page)).game; return g.preparing ? null : g.error; }).toContain('configuration-mismatch');
      expect(await run.isDisabled()).toBe(true); expect(await profile.inputValue()).toBe(''); expect((await snapshot(page)).preparations).toBe(preparations);
    }
    await attach(good); await expect.poll(() => profile.inputValue()).toBe(good.manifest.recipe.options.profile);
    await expect.poll(() => run.isEnabled()).toBe(true); const result = await snapshot(page);
    expect(result.game.mode).toBe('persistent'); expect(result.preparations).toBe(preparations + 1); expect(result.sessions).toEqual([]);
    if (side === 'Soviet') {
      expect(await page.locator('[data-native-status]').textContent()).toContain('New Campaign → Soviet');
      expect(await page.locator('[data-native-status]').textContent()).toContain('Soviet save/restore and firing behavior remain unverified');
    }
    // A staged backup/config pair may be selected, but never opens/creates the native world DB or a writer before trusted Run.
    expect((await page.evaluate(() => indexedDB.databases())).map(db => db.name)).not.toContain('cg-red-homestead-native-v1');
  }, { mount: { holdRuntime: true } }));
  it('identifies a self-consistent backup from another runtime before enabling Run or writing a home', async () => scenario(async page => {
    await ready(page);
    const c = recipeConfig(); const foreign = { ...c, identity: { ...c.identity, runtime: { ...c.identity.runtime, sha256: 'c'.repeat(64) } } };
    const bytes=Uint8Array.of(1,2,3), id='a2345678-1234-4123-8123-123456789abc';
    const backup=await encodeNativeSaveBackup({metadata:{format:'opaque-native-v1',identity:foreign.identity,sessionId:id,revision:5,createdAt:1,updatedAt:1,label:'Synthetic foreign world',parent:null},files:[{path:'other.sav',bytes,sha256:sha(bytes)}]});
    await page.locator('[data-native-field=backup]').setInputFiles({name:'foreign.cgrsav',mimeType:'application/octet-stream',buffer:Buffer.from(backup)});
    await expect.poll(async () => (await snapshot(page)).game.selection).toBe(id);
    await page.locator('[data-native-field=configuration]').setInputFiles({name:'foreign.json',mimeType:'application/json',buffer:Buffer.from(await encodeNativeHomeConfiguration(foreign))});
    await expect.poll(() => page.locator('[data-native-field=profile]').inputValue()).toBe('experimental-isle-gi-grizzly-construction');
    expect(await page.locator('[data-native-action=run]').isDisabled()).toBe(true);
    expect(await page.locator('[data-native-status]').textContent()).toContain('different runtime');
    expect((await snapshot(page)).sessions).toEqual([]);
    expect((await page.evaluate(()=>indexedDB.databases())).map(d=>d.name)).not.toContain('cg-red-homestead-native-v1');
    await page.locator('[data-native-action=clear]').click();
    await expect.poll(async () => (await snapshot(page)).game.selection).toBeNull();
  }));
  it('shows experimental scope honestly and never enables legacy persistent mode',async()=>scenario(async page=>{
    const disclaimer = page.locator('.rh-native-panel h1 + p [lang="en"]');
    expect(await disclaimer.isVisible()).toBe(true);
    expect(await disclaimer.textContent()).toBe('EA has not endorsed and does not support this product.');
    // Locator.isDisabled() does not reflect OPTION.disabled in this browser/tool pairing.
    // Assert the real DOM property plus actual keyboard selection, not a weakened visual proxy.
    expect(await page.locator('[data-native-field=mode] option[value=persistent]').evaluate((node: HTMLOptionElement) => node.disabled)).toBe(true);
    await page.locator('[data-native-field=mode]').focus(); await page.keyboard.press('End');
    expect(await page.locator('[data-native-field=mode]').inputValue()).toBe('temporary');
    const profile = page.locator('[data-native-field=profile]'); expect(await profile.inputValue()).toBe('original');
    await profile.selectOption('experimental-isle-gi-grizzly-construction');
    expect(await profile.locator('option:checked').textContent()).toContain('only GI/Grizzly weapon slots disabled; other weapons remain');
    expect((await snapshot(page)).game.profile).toBe('experimental-isle-gi-grizzly-construction');
    expect((await snapshot(page)).sessions).toEqual([]); expect(await page.locator('[data-native-action=run]').isDisabled()).toBe(true);
    await profile.selectOption('experimental-soviet-isle-construction');
    expect(await profile.locator('option:checked').textContent()).toContain('choose Soviet in New Campaign');
    expect((await snapshot(page)).sessions).toEqual([]); expect(await page.locator('[data-native-action=run]').isDisabled()).toBe(true);
    await profile.selectOption('experimental-isle-single-house');
    expect(await page.locator('.rh-native-panel').textContent()).toContain('NOT a complete peaceful mode');
    expect(await page.locator('[data-native-field=mode] option[value=persistent]').evaluate((node: HTMLOptionElement) => node.disabled)).toBe(false);
    expect(await page.locator('.rh-native-panel').textContent()).toContain('Stop/flush is NOT Save');
  }));
});
