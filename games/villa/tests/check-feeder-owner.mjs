// Local native-API probe, not a publication receipt. No server, dist build, game RAF or WebGL.
// node tests/with-browser-lock.mjs node games/villa/tests/check-feeder-owner.mjs
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import ts from 'typescript';
import { chromium } from '@playwright/test';
if (existsSync('/usr/local/bin/vps-browser-lock') && process.env.VPS_BROWSER_LOCK_HELD !== '1') {
  throw Error('Run this probe through the shared tests/with-browser-lock.mjs wrapper.');
}
const base='https://villa-feeder.invalid/',modules=new Map();
for(const name of ['villaPetFeederOwner','villaPetFeederLayout','villaPetFeeders']) {
  const text=readFileSync(new URL(`../src/${name}.ts`,import.meta.url),'utf8');
  modules.set(`/${name}.js`,ts.transpileModule(text,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText);
}
const html=`<!doctype html><title>Villa care • native lock probe</title><script type="module">
import {VillaPetFeeders} from './villaPetFeeders.js';
const f=new VillaPetFeeders();window.f=f;window.tick=minute=>f.advance({minute,mode:new URL(location.href).searchParams.get('mode'),dayKey:400,discontinuity:0},minute);
</script>`;
const browser=await chromium.launch();
try {
  const context=await browser.newContext(),errors=[];
  await context.route(`${base}**`,route=>{
    const path=new URL(route.request().url()).pathname;
    return path==='/'?route.fulfill({contentType:'text/html',body:html}):modules.has(path)?
      route.fulfill({contentType:'text/javascript',body:modules.get(path)}):route.fulfill({status:404,body:''});
  });
  async function page(mode) {
    const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));
    await p.goto(`${base}?mode=${mode}`);await p.waitForFunction(()=>!!window.f);
    assert.equal(await p.evaluate(()=>window.isSecureContext&&!!navigator.locks&&!!window.localStorage),true);
    await p.evaluate(()=>f.setForeground(true));return p;
  }
  const role=(p,v)=>p.waitForFunction(expected=>f.snapshot().careRole===expected,v,{timeout:6_000});
  const tick=(p,m)=>p.evaluate(n=>tick(n),m);
  const owner=await page('real');await role(owner,'owner');const viewer=await page('custom');await role(viewer,'observer');
  const native=await viewer.evaluate(async()=>{const {held,pending}=await navigator.locks.query(),match=l=>l.name==='carrick:villa:pet-feeders:writer';return [held.filter(match).length,pending.filter(match).length];});
  assert.deepEqual(native,[1,1]);
  await Promise.all([tick(owner,449),tick(viewer,449)]);await Promise.all([tick(owner,450),tick(viewer,450)]);
  await viewer.waitForFunction(()=>f.snapshot().bowls.dog && f.snapshot().bowls['dog-teddy']);
  const streams=await Promise.all([owner,viewer].map(p=>p.evaluate(()=>f.station('dog').sequence)));
  assert.deepEqual(streams,[1,0]);const meal=await owner.evaluate(()=>f.offer('dog'));
  const claims=await Promise.all([owner,viewer].map(p=>p.evaluate(m=>f.take('dog',m),meal)));
  assert.deepEqual(claims,[true,false]);await viewer.waitForFunction(()=>!f.snapshot().bowls.dog);
  const teddyMeal=await owner.evaluate(()=>f.offer('dog-teddy'));
  assert.ok(teddyMeal);
  assert.equal(await viewer.evaluate(()=>Boolean(f.snapshot().bowls['dog-teddy'])),true);
  const teddyClaims=await Promise.all([owner,viewer].map(p=>p.evaluate(m=>f.take('dog-teddy',m),teddyMeal)));
  assert.deepEqual(teddyClaims,[true,false]);
  await viewer.waitForFunction(()=>!f.snapshot().bowls['dog-teddy']);
  assert.deepEqual(await viewer.evaluate(()=>{f.setEnabled(false);return [f.enabled,f.refill(),f.setMealTime(1,456),f.offer('rabbit',true)];}),[true,false,false,null]);
  assert.equal(await owner.evaluate(()=>f.setMealTime(1,456)),true);await viewer.waitForFunction(()=>f.snapshot().schedule[1].minute===456);
  await tick(viewer,464);await owner.evaluate(()=>f.setForeground(false));await role(viewer,'owner');
  await tick(viewer,465);assert.equal(await viewer.evaluate(()=>f.snapshot().bowls.cat),false); // First sample after handoff, not 07:44→07:45.
  await tick(viewer,959);await tick(viewer,960);assert.equal(await viewer.evaluate(()=>f.station('parrot').sequence),1);
  await owner.evaluate(()=>f.setForeground(true));await role(owner,'observer');await owner.waitForFunction(()=>f.snapshot().bowls.parrot);
  await viewer.close({runBeforeUnload:false}); // No programmatic dispose/setForeground in the closing page.
  await role(owner,'owner');await tick(owner,960);
  const recovered=await owner.evaluate(()=>({stock:f.station('parrot').stock,occupied:!!f.offer('parrot'),seq:f.station('parrot').sequence}));
  assert.deepEqual(recovered,{stock:7,occupied:true,seq:0});await owner.evaluate(()=>f.dispose());
  assert.deepEqual(errors,[]);console.log(JSON.stringify({chromium:browser.version(),heldAndQueued:native,dogStreams:streams,dogClaims:claims,teddyClaims,afterNativePageClose:recovered,pageErrors:errors}));
  await context.close();
} finally {await browser.close();}
