/** Launch the real page with its immutable assets. Exercise both network
 * orderings without changing the app clock, shader, pixel budget or code.
 * node tests/with-browser-lock.mjs node games/villa/assets-sources/audit-courtyard-arrival.mjs */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { readAtelierBuild } from './read-atelier-build.mjs';

const { release, manifest, source } = await readAtelierBuild();
const origin = 'http://127.0.0.1', prefix = release.base + 'assets/ground/';
const mime = { js:'text/javascript', css:'text/css', webp:'image/webp', html:'text/html', json:'application/json',
  svg:'image/svg+xml', woff2:'font/woff2', webmanifest:'application/manifest+json' };
const scans = ['gravel.webp','timber.webp','turf.webp'];
const browser = await chromium.launch({args:['--enable-unsafe-swiftshader']});
async function capture(early) {
  const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,
    deviceScaleFactor:1,timezoneId:'Asia/Shanghai'});
  const errors = [], requests = [];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{ if(m.type()==='error')errors.push(m.text()); });
  const barrier = Promise.withResolvers(), arrived = Promise.withResolvers();
  await page.exposeBinding('villaImagesReady',()=>arrived.resolve());
  await page.addInitScript(prefix=>{
    const sizes = new WeakMap(), gl = new WeakSet(), painted = {}, uploaded = new Set();
    const state = window.arrival = { paint:[], copies:0, ready:null, first:null, complete:0 };
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function(...args) {
      const p = decode.apply(this,args);
      if(new URL(this.src).pathname.startsWith(prefix)) p.then(()=>{
        if(++state.complete===3)void window.villaImagesReady();
      },()=>{});
      return p;
    };
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(kind,...args) {
      if(kind==='webgl2')gl.add(this);
      return getContext.call(this,kind,...args);
    };
    const paint = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function(image,...args) {
      const result = paint.call(this,image,...args);
      if(gl.has(image))state.copies++;
      if(image instanceof HTMLImageElement && image.src) {
        const path = new URL(image.src).pathname;
        if(path.startsWith(prefix)) {
          const name = path.slice(prefix.length);
          sizes.set(this.canvas,name);painted[name]=this;
          state.paint.push(name);
        }
      }
      return result;
    };
    for (const method of ['texImage2D','texSubImage2D']) {
      const upload = WebGL2RenderingContext.prototype[method];
      WebGL2RenderingContext.prototype[method] = function(...args) {
        const name = sizes.get(args.at(-1));
        if(name)uploaded.add(name);
        return upload.apply(this,args);
      };
    }
    window.addEventListener('carrick:ready',()=>{
      state.ready = { painted:[...state.paint].sort(), uploaded:[...uploaded].sort(), copies:state.copies };
      requestAnimationFrame(()=>{ state.first = state.copies; });
    }, {once:true});
    window.scanProof = async () => {
      const channels = {};
      for(const name of Object.keys(painted).sort()) {
        const ctx = painted[name], {width:w,height:h} = ctx.canvas;
        const {data} = ctx.getImageData(0,0,w,h);
        const hash = await crypto.subtle.digest('SHA-256',data);
        channels[name] = [w,h,[...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,'0')).join('')];
      }
      const canvas = document.querySelector('#gameCanvas');
      return { ready:state.ready, first:state.first, paint:state.paint, uploaded:[...uploaded].sort(), channels,
        size:[canvas.width,canvas.height], running:canvas.dataset.gameRunning, version:canvas.dataset.gameVersion };
    };
    window.scansUploaded = () => uploaded.size;
  },prefix);
  await page.route('**/*',async route=>{
    const u = new URL(route.request().url()), path = u.pathname==='/villa/'?release.base+'index.html':u.pathname;
    const body = source.get(path);
    if(!body || u.origin!==origin){errors.push(path);return route.abort();}
    if(path.startsWith(prefix)){
      requests.push(path.slice(prefix.length));
      if(!early)await barrier.promise;
    }
    if(early && path===release.base+'entry.js')await arrived.promise;
    return route.fulfill({body,contentType:mime[path.split('.').at(-1)]??'application/octet-stream'});
  });
  try {
    await page.clock.setFixedTime(await page.evaluate(()=>new Date(2026,5,18,17,25).getTime()));
    await page.goto(origin+'/villa/',{waitUntil:'commit',timeout:60000});
    await page.waitForFunction(()=>window.arrival.first!==null,null,{timeout:120000});
    barrier.resolve();
    await page.waitForFunction(()=>window.scansUploaded()===3,null,{timeout:60000});
    const result = await page.evaluate(()=>window.scanProof());
    console.log(JSON.stringify({early,requests,errors,...result}));
    assert.deepEqual(errors,[]);
    assert.deepEqual(requests.sort(),scans);
    assert.deepEqual(result.paint.sort(),scans);
    assert.deepEqual(result.ready.painted,early?scans:[]);
    assert.deepEqual(result.ready.uploaded,early?scans:[]);
    assert.equal(result.ready.copies,1);
    assert.equal(result.first,1);
    assert.deepEqual(result.size,[390,844]);
    assert.equal(result.running,'true');
    assert.equal(result.version,release.version);
    return result.channels;
  } finally {barrier.resolve();arrived.resolve();await page.close();}
}
try {
  const a = await capture(true), b = await capture(false);
  assert.deepEqual(b,a);
  console.log(JSON.stringify({entry:manifest.files['entry.js'],status:'same three RGBA canvases'}));
} finally {await browser.close();}
