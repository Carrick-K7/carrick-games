/**
 * Measure a normal launch of the locally built Villa. Capture and timing are
 * separate passes, since copying pixels and tracing shaders perturb timing.
 * Serve the verified release bytes from memory on a private loopback port.
 * Run from the repository root under tests/with-browser-lock.mjs.
 * See ARRIVAL.md for the capture matrix, timing boundaries and limitations.
 */
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir, readFile, realpath, writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {join} from 'node:path';
import {chromium, devices, webkit} from 'playwright';
import {atelierRoot, readAtelierBuild, sha} from './read-atelier-build.mjs';

const win = process.platform === 'win32';
const [tag, agent, pixels, kind, expected] = process.argv.slice(2);
assert.equal(process.argv.length, 7);
assert.match(tag, /^first[a-z0-9-]+$/);
assert(['native', 'software', 'webkit'].includes(agent));
assert(['photos', 'pace', 'settle'].includes(kind));
assert(['390x844', '1280x720', '1920x1080', '2560x1080', '2560x1440', '3840x2160'].includes(pixels));
assert.match(expected, /^[a-f0-9]{64}$/);
const [width, height] = pixels.split('x').map(Number);
const photos = kind !== 'pace';
// Extra proof for drivers whose asynchronous decodes run past the eight-second sample.
const settle = kind === 'settle';
// Optional slow-network control. Release the untouched response bytes only
// after the first real frame. Keep normal resource and performance clocks.
const hold = process.env.VILLA_ARRIVAL_HOLD;
const recovery = process.env.VILLA_ARRIVAL_RECOVERY === '1';
if (recovery) assert.equal(hold, 'house', 'Only cycle a local, hardware, delayed-house probe');
const controls = {
  quarry: [1, /^assets\/atelier\/quarry-grain\.webp$/],
  atlas: [6, /^assets\/atelier\/(oak|plaster|limestone)-(colour|relief)\.webp$/],
  survey: [2, /^assets\/lighting\/(sun-survey|interior-fine)\.bin$/],
  radiance: [4, /^assets\/lighting\/room-[a-z]+\.webp$/],
  metal: [2, /^assets\/atelier\/bronze-(grain|relief)\.webp$/],
  house: [37, /^assets\/(?!ground\/).+\.(webp|bin)$/],
};
if (hold !== undefined) assert(Object.hasOwn(controls, hold) && settle && agent === 'native');
const pending = [];
let runningAt;
const holdRequest = name => hold && controls[hold][1].test(name);
const isMobile = width === 390;
const {release, source, manifest} = await readAtelierBuild();
assert.equal(manifest.files['entry.js'], expected);

// Never overwrite an existing proof. The result directory can be on a
// separate volume. Keep only verified shots and the final JSON report.
const root = process.env.VILLA_ARRIVAL_DIR || join(atelierRoot, '.ci', 'atelier');
await mkdir(root, {recursive:true});
const out = join(await realpath(root), tag);
await mkdir(out);
const mime = {
  html:'text/html', js:'text/javascript', css:'text/css', svg:'image/svg+xml',
  webp:'image/webp', woff2:'font/woff2', bin:'application/octet-stream',
  webmanifest:'application/manifest+json', json:'application/json',
};
const log = [], unknown = [], errors = [], warnings = [];
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const path = url.pathname === '/villa/' ? release.base + 'index.html' : url.pathname;
  const body = source.get(path);
  if (path === '/favicon.ico' && !body) { res.writeHead(204).end(); return; }
  if (req.method !== 'GET' || !body) { unknown.push(path); res.writeHead(404).end(); return; }
  const name = path.slice(release.base.length);
  log.push({name, at:Date.now(), bytes:body.length});
  const respond = () => {
    res.writeHead(200, {
      'content-type':mime[path.split('.').at(-1)] || 'application/octet-stream',
      'content-length':body.length, 'cache-control':'no-store',
    });
    res.end(body);
  };
  if (!runningAt && holdRequest(name)) pending.push({name, respond});
  else respond();
});
function options() {
  if (agent === 'webkit') {
    const runtime = process.env.VILLA_WEBKIT_RUNTIME;
    return runtime ? readFile(runtime, 'utf8').then(JSON.parse) : {};
  }
  if (agent === 'software') return {args:['--enable-unsafe-swiftshader']};
  const args = ['--enable-gpu', '--force-high-performance-gpu'];
  if (process.platform === 'win32') args.push('--use-angle=d3d11');
  return {args, executablePath:process.env.VILLA_CHROME_PATH};
}

let browser, page;
try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  browser = await (agent === 'webkit' ? webkit : chromium).launch(await options());
  page = await browser.newPage({
    ...(isMobile && agent === 'webkit' ? devices['iPhone 13'] : {}),
    viewport:{width, height}, deviceScaleFactor:1, isMobile, hasTouch:isMobile,
    locale:'zh-CN', timezoneId:'Asia/Shanghai', serviceWorkers:'block',
  });
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 220));
    if (msg.type() === 'warning') warnings.push(msg.text().slice(0, 220));
  });
  page.on('requestfailed', r => {
    if (r.failure()?.errorText !== 'net::ERR_ABORTED') errors.push([new URL(r.url()).pathname, r.failure()?.errorText]);
  });
  page.on('response', r => {
    if (r.status() >= 400) errors.push([new URL(r.url()).pathname, r.status()]);
  });
  // Use only a new browser context's house preference for matched lighting.
  // Preserve the real Performance and Resource Timing APIs and the system clock.
  const minute = process.env.VILLA_ARRIVAL_MINUTE;
  if (minute !== undefined) {
    assert.match(minute, /^\d{1,4}$/);
    assert(Number(minute) < 1440);
    await page.addInitScript(value => {
      if (window === window.top && location.pathname === '/villa/')
        localStorage.setItem('carrick:villa:house-clock:v1', JSON.stringify({v:1, mode:'custom', minute:value}));
    }, Number(minute));
  }
  await page.addInitScript(instrument, {photos, settle});
  const doc = await page.goto(origin + '/villa/', {waitUntil:'commit', timeout:60000});
  assert(doc.ok());
  if (hold) {
    await page.waitForFunction(() => document.getElementById('gameCanvas')?.dataset.gameRunning === 'true',
      null, {timeout:60000, polling:100});
    const beforeDelivery = await page.evaluate(() => {
      const s = window.villaWorldProbe.report();
      return [s.first, s.ready, s.draws, s.dataset.instance];
    });
    const [first, ready, draws, instance] = beforeDelivery;
    assert(first > 0 && ready >= first && draws >= 1 && instance === '1');
    if (recovery) {
      await page.evaluate(() => window.villaWorldProbe.cycle());
      await page.waitForFunction(() => !!window.villaWorldProbe.recovered(),
        null, {timeout:90000, polling:100});
    }
    runningAt = beforeDelivery;
    assert(pending.length > 0, 'No delayed requests at first frame');
    for (const {respond} of pending) respond();
  }
  await page.waitForFunction(() => window.villaWorldProbe?.complete(), null, {timeout:210000, polling:200});
  const data = await page.evaluate(() => window.villaWorldProbe.report());
  if (hold) {
    const waiting = log.filter(row => holdRequest(row.name));
    assert.equal(waiting.length, controls[hold][0]);
    for (const {name} of waiting) {
      const received = data.resources.filter(row => row.name === name.split('/').pop());
      assert.equal(received.length, 1);
      assert(received[0].end > data.ready);
      if (recovery) assert(received[0].ttfb > data.cycle.drawn);
    }
    assert.equal(runningAt[0], data.first);
    assert.equal(runningAt[1], data.ready);
    data.held = {hold, pending:pending.map(r => r.name), runningAt, count:waiting.length};
  }
  data.customMinute = minute === undefined ? null : Number(minute);
  assert.deepEqual([data.dataset.id, data.dataset.version, data.dataset.running, data.dataset.instance],
    ['villa', release.version, 'true', '1']);
  assert.deepEqual(data.view, [width, height, 1]);
  assert.deepEqual(data.main, [width, height]);
  assert.equal(data.hidden, false);
  assert(data.draws > 1 && data.phases[0].draws >= 1);
  const software = /swiftshader|llvmpipe|softpipe|software|subzero/i.test(data.gl.renderer);
  if (agent === 'native') {
    assert(!software, data.gl.renderer);
    assert(data.sizes.every(o => o.w === width && o.h === height && o.display[0] === width && o.display[1] === height));
  }
  if (agent === 'software') assert(software, data.gl.renderer);
  assert(data.resources.some(r => r.name === 'entry.js'), 'No Resource Timing measurement for the Villa module');
  assert(data.page.origin > 0 && data.nav.length === 1);
  assert.deepEqual(log.filter(o => o.name === 'entry.js').map(o => o.bytes), [source.get(release.base + 'entry.js').length]);
  const expectedFrames = photos ? ['first','ms2500','ms500','ms8000','ready','second'] : [];
  if (settle) {
    expectedFrames.push('settled');
    assert(data.decode.every(row => row.end > 0 && !row.error));
    assert.equal(data.decode.filter(row => row.kind === 'bitmap').length, 24);
    assert.equal(data.decode.filter(row => row.kind === 'decode').length, 3);
    const resources = new Set(data.resources.filter(r => r.end > 0).map(r => r.name));
    const surfaces = log.filter(r => /\.(webp|bin)$/.test(r.name));
    assert.equal(surfaces.length, 40);
    for (const {name} of surfaces) assert(resources.has(name.split('/').pop()), name);
  }
  if (recovery) {
    const {requested, lost, restored, drawn} = data.cycle;
    assert(data.ready <= requested && requested <= lost && lost < restored && restored <= drawn);
    assert.equal(data.webgl.length, 1);
    expectedFrames.push('restored');
  }
  assert.deepEqual(data.collected.map(o => o.key).sort(), expectedFrames.sort());
  for (const row of data.collected) {
    const buf = Buffer.from(await page.evaluate(k => window.villaWorldProbe.png(k), row.key), 'base64');
    assert.deepEqual([buf.readUInt32BE(16), buf.readUInt32BE(20)], row.size);
    row.hash = sha(buf);
    await writeFile(join(out, row.key + '.png'), buf, {flag:'wx'});
  }
  assert.deepEqual(unknown, []);
  assert.deepEqual(errors, []);
  assert.deepEqual(data.errors, []);
  const metrics = photos ? await page.evaluate(() => window.villaWorldProbe.pixels()) : cadence(data);
  if (recovery) {
    assert.deepEqual(warnings.filter(msg=>/INVALID_|does not belong to this context/i.test(msg)), []);
    const facade = metrics.restored.entrance.outside;
    assert(facade.mae < 1 && facade.over20 < .01, 'Restored field is visibly different');
  }
  if (photos) for (const row of data.collected) assert(metrics[row.key].sigma > 1, row.key + ' lost detail');
  const board = photos || agent !== 'native' ? null : await boardAfterTest();
  const memory = photos || agent !== 'native' ? null : await residentMemory(browser);
  const record = {tag, agent, kind, metrics, board, memory, version:browser.version(), release, entry:expected, photos, software, errors, unknown, warnings, log, data};
  await writeFile(join(out, 'proof.json'), JSON.stringify(record) + '\n', {flag:'wx'});
  console.log({tag, first:data.first, ready:data.ready, visible:data.visible, copies:data.draws,
    gpu:data.gl.renderer, sizes:data.sizes, warnings:warnings.length});
} catch (error) {
  const s = await page?.evaluate(() => window.villaWorldProbe?.report()).catch(() => null);
  if (s) console.error('Incomplete', s.ready, s.first, s.visible, s.draws, s.gl, s.dataset, s.sizes, s.cycle, s.collected, s.errors);
  console.error('Events', errors, unknown, warnings.slice(-5), log.length);
  throw error;
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}

/** Count the main-canvas copies separately from browser animation callbacks.
 * Software rendering can repeat the previous frame. Neither series measures
 * physical monitor presentations. No shader timers or images in this pass. */
function cadence(data) {
  function windowStats(sequence, begin, end) {
    const samples = sequence.filter(t => t >= data.visible + begin && t <= data.visible + end);
    const steps = samples.slice(1).map((t, i) => t - samples[i]).filter(t => t > 0).sort((a, b) => a - b);
    const n = steps.length;
    if (!n) return {n};
    const round = x => +x.toFixed(3);
    const fps = count => round(1000 * count / steps.slice(-count).reduce((a, b) => a + b, 0));
    const q = p => round(steps[Math.ceil(p * n) - 1]);
    return {n, fps:fps(n), low:fps(Math.ceil(n / 100)), median:q(.5), p95:q(.95), p99:q(.99),
      worst:q(1), over50:steps.filter(t => t > 50).length};
  }
  const both = series => ({
    start:windowStats(series, 0, 2500),
    settled:windowStats(series, 4000, 14000),
  });
  return {raf:both(data.ticks), copies:both(data.present)};
}

async function residentMemory(owner) {
  // Only this test browser's GPU child, after the recorded intervals.
  if(!win || !process.env.SystemRoot)return null;
  let session;
  try{
    session=await owner.newBrowserCDPSession();
    const proc=(await session.send('SystemInfo.getProcessInfo')).processInfo.filter(p=>p.type.toLowerCase()==='gpu');
    if(proc.length!==1||!Number.isSafeInteger(proc[0].id)||proc[0].id<=0)return {sample:'no unique GPU child'};
    const {execFileSync}=await import('node:child_process');
    const query="Get-CimInstance -ClassName Win32_PerfFormattedData_GPUPerformanceCounters_GPUProcessMemory -Filter \"Name LIKE 'pid_"+proc[0].id+"_%'\" | Where-Object { $_.Name.StartsWith('pid_"+proc[0].id+"_') } | Select-Object DedicatedUsage,SharedUsage,TotalCommitted | ConvertTo-Json -Compress";
    const raw=execFileSync(join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),['-NoLogo','-NoProfile','-NonInteractive','-Command',query],
       {encoding:'utf8',timeout:15000,windowsHide:true,stdio:['ignore','pipe','pipe']}).trim();
    if(!raw)return {sample:'no counter'};
    const rows=[JSON.parse(raw)].flat();
    assert(rows.length>0&&rows.every(r=>[r.DedicatedUsage,r.SharedUsage,r.TotalCommitted].every(n=>Number.isSafeInteger(n)&&n>=0)));
    return {sample:'GPU process after sampling',rows};
  }catch{return {sample:'counter unavailable'};}
  finally{await session?.detach().catch(()=>{});}
}

async function boardAfterTest() {
 if(!win || !process.env.SystemRoot)return null;
 try {
  const {execFileSync}=await import('node:child_process');
  const readings=execFileSync(join(process.env.SystemRoot, 'System32', 'nvidia-smi.exe'),
    ['--query-gpu=name,driver_version,memory.total,memory.used,utilization.gpu,power.draw,temperature.gpu','--format=csv,noheader,nounits'],
    {encoding:'utf8',timeout:6000,windowsHide:true,stdio:['ignore','pipe','pipe']}).trim();
  const parts=readings.split(',').map(v=>v.trim());
  if(parts.length===7&&parts.slice(2).every(v=>Number.isFinite(+v)))return {
    sample:'whole board, single reading after the interval run',model:parts[0],driver:parts[1],
    totalMiB:+parts[2],usedMiB:+parts[3],utilization:+parts[4],watts:+parts[5],temperature:+parts[6]};
 }catch{}
 return {sample:'sensor unavailable'};
}

/** Observe the game's real 2D presentation surface. Never draw to a game canvas. */
function instrument({photos, settle}) {
  const s={ready:null,visible:null,first:null,main:null,draws:0,collected:[],errors:[],ticks:[],sizes:[],present:[],phases:[],gl:null};
  let settledDraw = 0, displayGL;
  const gpu=new WeakMap(),cache=new WeakMap(),stills=new Map(),nativeDraw=CanvasRenderingContext2D.prototype.drawImage;
  const native=HTMLCanvasElement.prototype.getContext;
  const now=()=>Math.round(performance.now()*1000)/1000;
  const size=c=>[c.width,c.height],root=()=>document.querySelector('#gameCanvas');
  performance.setResourceTimingBufferSize(1000);
  const pose=()=>{
    const d=root()?.dataset;if(!d)return null;
    return Object.fromEntries(['villaPosition','villaRoom','villaLook','villaWeather','villaAtmosphere','villaTime','villaLights','villaClock','villaRenderer'].map(k=>[k,d[k]||null]));
  };
  const store=(key,canvas)=>{
    if(!photos||stills.has(key)||!canvas?.width||!canvas.height)return;
    const copy=document.createElement('canvas');
    [copy.width,copy.height]=size(canvas);
    nativeDraw.call(native.call(copy,'2d',{willReadFrequently:true}),canvas,0,0);
    stills.set(key,copy);s.collected.push({key,at:now(),frame:s.draws,size:size(copy),pose:pose()});
  };
  // A separate, opt-in pass. CPU time spent in WebGL entry points is
  // NOT GPU execution time, and stays out of the cadence measurement.
  const programStats=new WeakMap();
  const observePrograms=context=>{
    if(!photos||programStats.has(context))return;
    const row={calls:Object.create(null),first:null,spikes:[],uploads:0};
    programStats.set(context,row);
    for(const method of ['compileShader','linkProgram','getProgramParameter','getUniformLocation','useProgram',
        'getAttribLocation','getActiveUniform','getShaderInfoLog','getProgramInfoLog','getActiveAttrib',
        'bufferData','texImage2D','texSubImage2D','drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
      const fn=context[method];
      if(typeof fn!=='function')continue;
      const group=row.calls[method]={begin:null,previous:null,count:0,total:0,max:0,at:null,pre:0,preTotal:0,preMax:0};
      context[method]=function(...args){
        const t=performance.now();
        const result=Reflect.apply(fn,this,args);
        const elapsed=performance.now()-t;
        if(group.begin===null) group.begin=t;
        if(!s.first){
          group.previous=t+elapsed;
          if (method==='bufferData') row.uploads+=args[1]?.byteLength??0;
        }
        if(row.first===null && method==='compileShader')row.first=t;
        group.count++;group.total+=elapsed;
        if(elapsed>group.max){group.max=elapsed;group.at=t;}
        if(!s.first){group.pre++;group.preTotal+=elapsed;group.preMax=Math.max(group.preMax,elapsed);}
        if(elapsed>8&&row.spikes.length<128)row.spikes.push({method,t,elapsed});
        return result;
      };
    }
  };
  s.blocks=[];
  if(photos&&globalThis.PerformanceObserver&&PerformanceObserver.supportedEntryTypes?.includes('longtask')){
    const longtask=new PerformanceObserver(list=>{
      for(const item of list.getEntries())if(s.blocks.length<512)s.blocks.push([item.startTime,item.duration]);
    });
    longtask.observe({type:'longtask',buffered:true});
  }
  s.page={origin:performance.timeOrigin};
  document.addEventListener('DOMContentLoaded',()=>s.page.parsed=now(),{once:true});
  window.addEventListener('load',()=>s.page.load=now(),{once:true});
  // Observe completion of *existing* decode requests. Do not initiate or await any loads.
  s.decode=[];s.webgl=[];s.bridges=[];
  if(photos){
    if(typeof HTMLImageElement.prototype.decode==='function'){
      const decode=HTMLImageElement.prototype.decode;
      HTMLImageElement.prototype.decode=function(...args){
        const url=new URL(this.currentSrc||this.src||'about:blank',location.href);
        if(url.origin!==location.origin||!url.pathname.includes('/villa/'))return Reflect.apply(decode,this,args);
        const row={kind:'decode',name:url.pathname.split('/').pop(),start:now(),end:null};
        s.decode.push(row);
        const answer=Reflect.apply(decode,this,args);
        answer.then(()=>{row.end=now();row.dim=[this.naturalWidth,this.naturalHeight];},()=>{row.error=now();});
        return answer;
      };
    }
    if(typeof window.createImageBitmap==='function'){
      const create=window.createImageBitmap;
      window.createImageBitmap=function(...args){
        const first=args[0];
        const row={kind:'bitmap',start:now(),end:null,bytes:first instanceof Blob?first.size:null};
        s.decode.push(row);
        const answer=Reflect.apply(create,this,args);
        answer.then(img=>{row.end=now();row.dim=[img.width,img.height];},()=>{row.error=now();});
        return answer;
      };
    }

    const viewStages=()=>{
      const canvas=root();
      if(!canvas)return;
      const ds=canvas.dataset,status=[ds.gamePrepareCount,ds.gameRunning,ds.villaRenderer,canvas.matches('[inert],[inert] *'),!!document.querySelector('.game-opening')];
      if(!s.hostChanges.length||s.hostChanges.at(-1).status.join('|')!==status.join('|'))s.hostChanges.push({at:now(),status});
    };
    s.hostChanges=[];
    const hook=()=>{
      const c=root();
      if(!c)return;
      const observer=new MutationObserver(viewStages);
      observer.observe(c,{attributes:true,attributeFilter:['data-game-prepare-count','data-game-running','data-villa-renderer','inert']});
      viewStages();
    };
    if (root()) hook();
    else {
      const mounted = new MutationObserver(() => {
        if (root()) { mounted.disconnect(); hook(); }
      });
      mounted.observe(document, {childList:true, subtree:true});
    }
  }
  HTMLCanvasElement.prototype.getContext=function(type,...args){
    const context=native.call(this,type,...args);
    if(context&&type==='webgl2'&&!gpu.has(this)) {
      gpu.set(this,context);s.webgl.push({time:now(),size:size(this)});observePrograms(context);
      this.addEventListener('webglcontextlost',()=>{
        if (context===displayGL && s.cycle?.requested && !s.cycle.lost) s.cycle.lost=now();
        else s.errors.push('contextlost');
      });
    }
    return context;
  };
  CanvasRenderingContext2D.prototype.drawImage=function(img,...args){
    const stamp=photos&&!s.first?now():null;
    const result=nativeDraw.call(this,img,...args);
    const context=gpu.get(img)||cache.get(img);
    if(!context)return result;
    if(stamp!==null)s.bridges.push({at:stamp,fromGL:gpu.has(img),display:this.canvas.id==='gameCanvas',delay:now()-stamp});
    const target=this.canvas;
    if(target.id!=='gameCanvas'){cache.set(target,context);return result;}
    const t=now();
    if(!s.first){
      displayGL=context;
      s.first=t;s.driver=programStats.get(context)||null;
      const ext=context.getExtension('WEBGL_debug_renderer_info');
      s.gl={color:context.drawingBufferColorSpace,attributes:context.getContextAttributes(),renderer:context.getParameter(ext?.UNMASKED_RENDERER_WEBGL||context.RENDERER),
        version:context.getParameter(context.VERSION),max:context.getParameter(context.MAX_TEXTURE_SIZE),
        precision:context.getShaderPrecisionFormat(context.FRAGMENT_SHADER,context.HIGH_FLOAT)?.precision};
    }
    const [w,h]=[context.drawingBufferWidth,context.drawingBufferHeight],prev=s.sizes.at(-1);
    if(!prev||prev.w!==w||prev.h!==h||prev.display[0]!==target.width||prev.display[1]!==target.height)
      s.sizes.push({at:t,w,h,display:size(target)});
    s.draws++;s.present.push(t);
    if(photos){
      if(s.draws===1)store('first',target);
      if(s.draws===2)store('second',target);
      if(s.cycle?.restored && !s.cycle.drawn && context===displayGL && !context.isContextLost()){
        store('restored',target);
        s.cycle.drawn=now();
      }
      for(const delay of [500,2500,8000])if(t-s.first>=delay)store('ms'+delay,target);
      // This additional frame is specific to Villa's full material set. It
      // does not replace an earlier observation, unblock or delay the game.
      if (settle && stills.has('ms8000') && !stills.has('settled') && s.decode.length === 27 &&
          s.decode.every(row => row.end && t - row.end >= 1000) &&
          resources().filter(r => /\.(webp|bin)$/.test(r.name) && r.end > 0).length === 40) {
        if (++settledDraw >= 3) store('settled', target);
      }
    }
    return result;
  };
  addEventListener('carrick:ready',()=>{
    s.ready=now();const c=root();s.main=size(c);
    s.surface={inert:c.closest('[inert]')!==null,opening:!!document.querySelector('.game-opening'),visibility:getComputedStyle(c).visibility};
    s.phaseBounds=document.visibilityState;
    s.readyPose=pose();s.phases.push({at:s.ready,draws:s.draws,stage:'ready'});
    store('ready',c);
    requestAnimationFrame(()=>{
      s.visible=now();s.firstPaint={opening:!!document.querySelector('.game-opening'),visibility:getComputedStyle(c).visibility};s.phases.push({at:s.visible,draws:s.draws,stage:'first-rAF'});
    });
  },{once:true});
  requestAnimationFrame(function tick(t){
    s.ticks.push(t);
    if(s.ticks.length<12000)requestAnimationFrame(tick);
  });
  const resources=()=>performance.getEntriesByType('resource')
    .filter(r=>new URL(r.name).pathname.includes('/villa/'))
    .map(r=>({name:new URL(r.name).pathname.split('/').pop(),start:Math.round(r.startTime),end:Math.round(r.responseEnd),bytes:r.decodedBodySize,wire:r.transferSize,encoded:r.encodedBodySize,ttfb:Math.round(r.responseStart)}));
  // Defer readback and comparison until all six observations are frozen.
  // A rain ripple, motion or a HUD update also counts as a pixel change.
  // Fixed areas in the 17:25 garden view. The lawn and the pets move,
  // so measure the facade separately from the full image. Do not infer
  // positions by stretching these samples onto a wider or different FOV.
  function entrance(p, ref, width, height, luma) {
    const wide = width * 9 === height * 16;
    if (!wide && width * 844 !== height * 390) return;
    const regions = wide
      ? {outside:[0,0,660,270], entry:[196,135,230,208], upper:[332,116,380,153], sod:[298,337,408,367]}
      : {outside:[0,0,202,273], pier:[7,149,19,226], upper:[61,128,105,180], sod:[75,377,118,416]};
    const result = {};
    for (const [name, rect] of Object.entries(regions)) {
      const [x0,y0,x1,y1] = rect.map(v => Math.round(v * width / (wide ? 660 : 202)));
      const n = (x1-x0) * (y1-y0);
      if (x1 > width || y1 > height || n <= 0) throw Error('Invalid garden crop');
      let delta = 0, large = 0;
      for (let y=y0; y<y1; y++) for (let x=x0; x<x1; x++) {
        const i = (y * width + x) * 4, d = Math.abs(luma(p,i) - luma(ref,i));
        delta += d;
        large += +(d > 20);
      }
      result[name] = {n, mae:+(delta/n).toFixed(5), over20:+(large/n).toFixed(7)};
    }
    return result;
  }
  const pixels = () => {
    const pixelsOf = key => {
      const image = stills.get(key);
      return native.call(image, '2d').getImageData(0, 0, image.width, image.height).data;
    };
    const ref = pixelsOf(settle ? 'settled' : 'ms8000');
    const luma = (p, i) => Math.fround(.2126 * p[i] + .7152 * p[i + 1] + .0722 * p[i + 2]);
    const round = x => +x.toFixed(5);
    const result = {};
    for (const [key, c] of stills) {
      if (c.width !== stills.get('ms8000').width || c.height !== stills.get('ms8000').height)
        throw Error('Launch canvas changed size at ' + key);
      const p = pixelsOf(key), n = p.length / 4;
      let sum = 0, squares = 0, delta = 0, large = 0, dark = 0, clipped = 0;
      const histogram = new Uint32Array(256);
      for (let i = 0; i < p.length; i += 4) {
        const value = luma(p, i), d = Math.abs(value - luma(ref, i));
        sum += value;
        squares += value * value;
        delta += d;
        large += +(d > 20);
        dark += +(value < 3);
        clipped += +(value > 252);
        histogram[Math.round(d)]++;
      }
      const mean = sum / n;
      let cumulative = 0, p99 = 0;
      while (p99 < 255 && (cumulative += histogram[p99]) < n * .99) p99++;
      result[key] = {
        mean:round(mean), sigma:round(Math.sqrt(Math.max(0, squares / n - mean * mean))),
        nearBlack:round(dark / n), nearWhite:round(clipped / n),
        mae:round(delta / n), over20:round(large / n), p99,
        entrance:settle && key !== 'ready' ? entrance(p, ref, c.width, c.height, luma) : undefined,
      };
    }
    return result;
  };
  window.villaWorldProbe={
    pixels,
    // A single intentional loss on the real display context. The game must
    // prevent the loss itself and draw again before we release any material.
    cycle(){
      const gl=displayGL, ext=gl?.getExtension('WEBGL_lose_context');
      if(!s.ready || s.cycle || !ext) throw Error('No display to cycle');
      s.cycle={requested:now()};
      gl.canvas.addEventListener('webglcontextlost',()=>{
        setTimeout(()=>ext.restoreContext(),100);
      },{once:true});
      gl.canvas.addEventListener('webglcontextrestored',()=>{s.cycle.restored=now();},{once:true});
      ext.loseContext();
    },
    recovered:()=>s.cycle?.drawn,
    complete:()=>s.ready&&s.first&&s.visible&&(photos?stills.has(settle ? 'settled' : 'ms8000'):performance.now()-s.visible>14000),
    png:k=>stills.get(k).toDataURL('image/png').split(',')[1],
    report:()=>{
      const c=root();
      return {...s,at:now(),lastPose:pose(),dataset:c&&{version:c.dataset.gameVersion,running:c.dataset.gameRunning,instance:c.dataset.gamePrepareCount,
        id:c.dataset.gameId,renderer:c.dataset.villaRenderer},css:c&&[c.clientWidth,c.clientHeight],view:[innerWidth,innerHeight,devicePixelRatio],
        resources:resources(),hidden:document.hidden,nav:performance.getEntriesByType('navigation').map(e=>[e.requestStart,e.responseStart,e.responseEnd,e.domInteractive,e.domContentLoadedEventEnd,e.transferSize]),paint:performance.getEntriesByType('paint').map(e=>[e.name,e.startTime])};
    }
  };
}
