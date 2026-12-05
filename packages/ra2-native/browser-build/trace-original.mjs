// SPDX-License-Identifier: GPL-3.0-or-later
// Private startup tracing only. Original program bytes enter through local FileList, never HTTP.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer as createHttpServer} from 'node:http';
import {readFile,mkdir,mkdtemp,writeFile,realpath} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer as createViteServer} from 'vite';
import {chromium} from '@playwright/test';
import {startOriginalValidationServer} from './serve-original.mjs';
import {installSessionObservation} from '../tests/original-validation/trace-fixture-session.ts';
const packageRoot=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const fixtureRoot=join(packageRoot,'tests/original-validation'),srcRoot=join(packageRoot,'src');
const cpuPath='/root/projects/red-homestead-native-reference/v86-build/cpu-847e34d-2AoU5c/cpu.wasm';
const installation='/root/projects/red-homestead-native-reference/xwis-original-distribution/extracted';
const CPU_SHA='b085b32341a4a0d8df80c60ce678f0d31cf8e224644e486339473dc219fa1fa3';
const DRIVER_SHA='3157652f1b8db31bd21273c75757b740893b493ee274345a89b69273ab84aede';
const FIRMWARE_SHA='03e380f0780485881cd8c7bcee0851197fadee016aa6eaa01a163808cd3fa2d3';
const EXE_SHA='06f994965ebde56116d5d53b2e8ffb0c999124166ad99032566cc33d7f83ccdb';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const driverPath=join(srcRoot,'vendor/v86-browser.mjs'),firmwarePath=join(srcRoot,'upstream/vm86/boot.bin');
const [cpu,driver,firmware,exe]=await Promise.all([cpuPath,driverPath,firmwarePath,join(installation,'game.exe')].map(path=>readFile(path)));
for(const [bytes,expected]of [[cpu,CPU_SHA],[driver,DRIVER_SHA],[firmware,FIRMWARE_SHA],[exe,EXE_SHA]])assert.equal(hash(bytes),expected);
assert.equal(await realpath(installation),installation);
const outputRoot=join(fixtureRoot,'artifacts');await mkdir(outputRoot,{recursive:true});
const output=await mkdtemp(join(outputRoot,'trace-'));assert.equal(await realpath(output),output);
const report={scope:'Private read-only unmodified XWIS original RA2 main startup diagnosis, not pristine/full retail, entitlement or playable-game acceptance',startedAt:new Date().toISOString(),executable:{sha256:EXE_SHA,bytes:exe.length},runtime:{cpuSha256:CPU_SHA,driverSha256:DRIVER_SHA,firmwareSha256:FIRMWARE_SHA},runnerSha256:hash(await readFile(fileURLToPath(import.meta.url))),sourceInputs:[],console:[],pageErrors:[],externalRequests:[],requests:[],transportChecks:[],screenshots:[],liveSamples:[],cleanup:{browserClosed:false,viteClosed:false,serverClosed:false}};
let vite,server,nativeServer,browser,context,failure,cleanupPromise;const sourceInputs=new Map();
async function cleanup(){if(cleanupPromise)return cleanupPromise;return cleanupPromise=(async()=>{const errors=[];try{await context?.close();await browser?.close();report.cleanup.browserClosed=true;}catch(error){errors.push(error);}try{await nativeServer?.close();await vite?.close();report.cleanup.viteClosed=true;}catch(error){errors.push(error);}try{if(server){server.closeAllConnections();await new Promise((yes,no)=>server.close(error=>error?no(error):yes()));}report.cleanup.serverClosed=true;}catch(error){errors.push(error);}if(errors.length)throw new AggregateError(errors,'Trace cleanup failed');})();}
const interrupted=()=>{void cleanup().finally(()=>process.exit(1));};process.once('SIGINT',interrupted);process.once('SIGTERM',interrupted);
try{
  if(process.argv.includes('--session')||process.argv.includes('--session-early')){
    report.mode='real-NativeSession-validation-host';
    report.observerSha256=hash(await readFile(join(fixtureRoot,'trace-fixture-session.ts')));
    nativeServer=await startOriginalValidationServer({port:0,cpuPath,onRequest:request=>report.requests.push(request)});report.url=nativeServer.url;report.nativeRuntimeIdentity=nativeServer.identity;report.hostSources=nativeServer.hostSources;
    browser=await chromium.launch({headless:true});context=await browser.newContext({serviceWorkers:'block',viewport:{width:1280,height:900},deviceScaleFactor:1});report.browser=browser.version();
    await context.route('**/*',route=>{const url=route.request().url();if(url.startsWith(nativeServer.origin+'/')||url.startsWith('data:')||url.startsWith('blob:'))return route.continue();report.externalRequests.push(url);return route.abort();});
    const page=await context.newPage();page.on('console',m=>{if(report.console.length<400)report.console.push({type:m.type(),text:m.text()});});page.on('pageerror',e=>report.pageErrors.push(String(e)));
    await page.goto(nativeServer.url);await page.waitForFunction(()=>document.querySelector('#run')!==null);
    await page.evaluate(installSessionObservation,{srcRoot});
    await page.locator('#installation').setInputFiles(installation);await page.locator('#run').click();
    report.sessionSamples=[];let previous=0;
    if(process.argv.includes('--session-early')){
      const capture=async label=>{const s=await page.evaluate(label=>globalThis.__sessionTraceSnapshot(label),label);report.sessionSamples.push(s);const path=join(output,`${label}.json`);await writeFile(path,JSON.stringify(s,null,2)+'\n',{flag:'wx'});report.liveSamples.push(path);const shot=join(output,`${label}.png`);await page.screenshot({path:shot});report.screenshots.push(shot);return s;};
      await page.evaluate(async()=>{globalThis.__nativeObservedSnapshot=(await import('/entry.ts')).nativeValidationSnapshot;});
      await page.waitForFunction(()=>{const s=globalThis.__nativeObservedSnapshot();return s.shellPage==='GUI:MainMenu'&&s.presentedFrames>=3&&!!s.frameSize;},{},{timeout:45000});
      const early=await capture('early-gate');
      const point=await page.evaluate(()=>{const s=globalThis.__nativeObservedSnapshot(),r=document.querySelector('#gameCanvas').getBoundingClientRect(),f=s.frameSize;const scale=Math.min(r.width/f.width,r.height/f.height);return{x:r.left+(r.width-f.width*scale)/2+716*scale,y:r.top+(r.height-f.height*scale)/2+220*scale};});
      report.earlyClick={point,guest:{x:716,y:220},at:early.at,gate:'Parent exact synchronous MainMenu+3frames+frameSize condition'};await page.mouse.click(point.x,point.y);
      await page.waitForTimeout(7000);const afterEarly=await capture('after-early-click');
      report.afterEarlySamePage=afterEarly.shim?.page==='GUI:MainMenu';
      await page.waitForFunction(()=>{const g=globalThis.__sessionTrace;if(g.session.shellPage!=='GUI:MainMenu')return false;const ws=g.core.shim.inspectWindowState(),target=ws.find(w=>w.id===1667);if(!target)return false;let w=target;const seen=new Set();while(w&&!seen.has(w.hwnd)){seen.add(w.hwnd);if(!(w.style&0x10000000)||(w.style&0x08000000))return false;w=ws.find(x=>x.hwnd===w.parent);}return true;},{},{timeout:15000});
      report.readyBeforeSecondClick=await capture('ready-before-second-click');
      report.readyClick={point,guest:{x:716,y:220},sameBrowserClickMethod:true};await page.mouse.click(point.x,point.y);
      await page.waitForFunction(()=>globalThis.__sessionTrace.session.shellPage==='GUI:SinglePlayerMenu',{},{timeout:15000});
      await page.waitForTimeout(1500);await capture('after-ready-click');
      console.log(JSON.stringify({earlyAt:early.at,earlyFrames:early.session.presentedFrames,earlyParent:early.shim.windows.find(w=>w.className==='#32770'),afterEarlySamePage:report.afterEarlySamePage,finalPage:report.sessionSamples.at(-1).shim.page,point}));
    }else{
    for(const seconds of [5,10,12,15,20,25,30,40,50,60]){
      await page.waitForTimeout(Math.max(0,(seconds-previous)*1000));previous=seconds;
      const sample=await page.evaluate(label=>globalThis.__sessionTraceSnapshot(label),`t${seconds}`);report.sessionSamples.push(sample);
      const path=join(output,`session-${seconds}.json`);await writeFile(path,JSON.stringify(sample,null,2)+'\n',{flag:'wx'});report.liveSamples.push(path);
      const shot=join(output,`session-${seconds}.png`);await page.screenshot({path:shot});report.screenshots.push(shot);
      console.log(JSON.stringify({path,seconds,time:Math.round(sample.at),sourceFrames:sample.sourceFrames,presented:sample.session?.presentedFrames,page:sample.shim?.page,schedules:sample.scheduleRequests,executions:sample.scheduleExecutions,calls:sample.calls,draws:sample.draws,pending:sample.session?.pendingEmit,frameScheduled:sample.shim?.frameScheduled}));
      if(seconds===25){
        const target=sample.shim?.windows.find(w=>w.id===1667&&w.text==='GUI:SinglePlayer');const draw=sample.lastDraw,input=sample.session?.input;
        if(target?.rect&&draw?.rect&&input?.enabled&&sample.sourceFrames>30){
          const box=await page.locator('#gameCanvas').boundingBox();assert(box);const guest={x:target.rect.x+target.rect.width/2,y:target.rect.y+target.rect.height/2};const point={x:box.x+(draw.rect.x+guest.x/input.clientWidth*draw.rect.width)*box.width/draw.content.width,y:box.y+(draw.rect.y+guest.y/input.clientHeight*draw.rect.height)*box.height/draw.content.height};
          report.pointerAttempt={at:sample.at,guest,point,target,meaning:'Diagnostic real pointer click only; not assumed transition success'};await page.mouse.move(point.x,point.y);await page.mouse.down();await page.waitForTimeout(100);await page.mouse.up();
        }else report.pointerAttempt={skipped:true,reason:'No displayed-frame progression/visible input target; do not click invisible early background'};
      }
    }
    }
    report.sessionObserver=await page.evaluate(()=>{const g=globalThis.__sessionTrace;return{calls:g.calls,counts:g.counts,tail:g.tail,frameEvents:g.frameEvents,shellEvents:g.shellEvents,enableEvents:g.enableEvents,scheduleRequests:g.scheduleRequests,scheduleExecutions:g.scheduleExecutions,sourceFrames:g.sourceFrames,draws:g.draws};});
    if(await page.locator('#stop').isEnabled())await page.locator('#stop').click();
    await page.waitForFunction(()=>document.querySelector('#gameCanvas')?.getAttribute('data-game-running')==='false',{}, {timeout:20000});report.stoppedStatus=await page.locator('#status').textContent();
    await nativeServer.assertUnchanged();assert.equal(hash(await readFile(join(installation,'game.exe'))),EXE_SHA);assert.equal(report.externalRequests.length,0);
  }else{
  vite=await createViteServer({configFile:false,root:fixtureRoot,publicDir:false,mode:'test',cacheDir:join(output,'.vite-cache'),appType:'custom',logLevel:'warn',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,host:'127.0.0.1',hmr:false,ws:false,watch:null,fs:{strict:true,allow:[srcRoot,fixtureRoot]}},plugins:[{name:'trace-source-identity',enforce:'pre',async transform(code,id){const path=id.split('?')[0];if((path.startsWith(srcRoot+'/')||path.startsWith(fixtureRoot+'/'))&&!path.startsWith(outputRoot+'/')){const digest=hash(await readFile(path));const old=sourceInputs.get(path);if(old&&old!==digest)throw new Error('Source changed: '+path);sourceInputs.set(path,digest);}return null;}}]});
  server=createHttpServer((request,response)=>{response.setHeader('Cache-Control','no-store');const url=request.url??'';if(!['GET','HEAD'].includes(request.method)){response.writeHead(405);response.end();return;}const binary=url==='/__cpu.wasm'?cpu:url==='/__firmware.bin'?firmware:null;if(binary){response.writeHead(200,{'Content-Type':url==='/__cpu.wasm'?'application/wasm':'application/octet-stream','Content-Length':binary.length});response.end(request.method==='HEAD'?undefined:binary);return;}if(url.startsWith('/__cpu')||url.startsWith('/__firmware')){response.writeHead(404);response.end();return;}if(url==='/'){response.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});response.end('<!doctype html><html><meta charset="utf-8"><link rel="icon" href="data:,"><title>Private startup trace</title><input id="installation" type="file" webkitdirectory multiple><p>Private original menu observation; no playability claim.</p><canvas id="nativeCanvas" width="800" height="600" style="background:black"></canvas></html>');return;}vite.middlewares(request,response,()=>{response.writeHead(404);response.end();});});
  await new Promise((yes,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',yes);});const address=server.address();assert.equal(address.address,'127.0.0.1');const origin=`http://127.0.0.1:${address.port}`;report.url=origin+'/';
  for(const [route,status,digest]of [['/__cpu.wasm',200,CPU_SHA],['/__firmware.bin',200,FIRMWARE_SHA],['/__cpu.wasm?unexpected=1',404,null],[`/@fs${cpuPath}`,403,null],[`/@fs${installation}/game.exe`,403,null]]){const response=await fetch(origin+route);const bytes=Buffer.from(await response.arrayBuffer());assert.equal(response.status,status);if(digest)assert.equal(hash(bytes),digest);report.transportChecks.push({route,status,sha256:digest});}
  browser=await chromium.launch({headless:true});context=await browser.newContext({serviceWorkers:'block'});report.browser=browser.version();
  await context.route('**/*',async route=>{if(new URL(route.request().url()).origin!==origin){report.externalRequests.push(route.request().url());await route.abort();}else await route.continue();});
  const page=await context.newPage();page.on('console',message=>{if(report.console.length<400)report.console.push({type:message.type(),text:message.text()});});page.on('pageerror',error=>report.pageErrors.push(String(error)));
  page.on('request',request=>report.requests.push({url:request.url(),method:request.method(),type:request.resourceType()}));
  let sampleCount=0,lastScreenshotFrames=-1;
  await page.exposeBinding('__traceSample',async(_source,sample)=>{
    const path=join(output,`sample-${String(++sampleCount).padStart(2,'0')}.json`);await writeFile(path,JSON.stringify(sample,null,2)+'\n',{flag:'wx'});
    report.liveSamples.push(path);
    console.log(JSON.stringify({sample:sampleCount,path,time:Math.round(sample.atMs),calls:sample.calls,frames:sample.frames,eip:'0x'+sample.cpu.eip.toString(16),thread:sample.cpu.currentThread,windows:sample.windows.length,shell:sample.shellPage,pendingFiles:sample.pendingFiles.length}));
    if(sample.frames!==lastScreenshotFrames){lastScreenshotFrames=sample.frames;const screenshot=join(output,`frame-${sample.frames}.png`);await page.screenshot({path:screenshot});report.screenshots.push(screenshot);}
  });
  await page.goto(report.url);await page.locator('#installation').setInputFiles(installation);
  let deadline;try{report.trace=await Promise.race([page.evaluate(async()=>await(await import('/trace-entry.ts')).traceOriginal()),new Promise((_,reject)=>{deadline=setTimeout(()=>reject(new Error('Trace browser deadline exceeded')),120000);})]);}finally{clearTimeout(deadline);}
  if(report.trace.codeAtEnd){
    const pe=exe.readUInt32LE(0x3c),sectionCount=exe.readUInt16LE(pe+6),optionalBytes=exe.readUInt16LE(pe+20),imageBase=exe.readUInt32LE(pe+52);
    report.trace.codeObservations=report.trace.codeAtEnd.map(sample=>{
      const rva=sample.address-imageBase;let original;
      for(let i=0;i<sectionCount;i++){const offset=pe+24+optionalBytes+i*40,start=exe.readUInt32LE(offset+12),length=exe.readUInt32LE(offset+16),raw=exe.readUInt32LE(offset+20);if(rva>=start&&rva+sample.bytes.length<=start+length)original=exe.subarray(raw+rva-start,raw+rva-start+sample.bytes.length);}
      assert(original,'Unmapped original code snapshot');const guest=Buffer.from(sample.bytes);return{address:sample.address,bytes:guest.length,guestSha256:hash(guest),originalSha256:hash(original),equalOriginal:guest.equals(original)};
    });
  }
  for(const [path,digest]of sourceInputs)assert.equal(hash(await readFile(path)),digest,'Source changed during observation: '+path);
  assert.equal(hash(await readFile(join(installation,'game.exe'))),EXE_SHA);assert.equal(report.externalRequests.length,0);
  console.log(JSON.stringify({calls:report.trace.calls,exit:report.trace.exit?.key,frames:report.trace.frames,statuses:report.trace.statuses}));
  }
}catch(error){failure=error;report.error=error.stack??String(error);}
finally{try{await cleanup();}catch(error){failure??=error;report.cleanupError=String(error);}process.removeListener('SIGINT',interrupted);process.removeListener('SIGTERM',interrupted);report.sourceInputs=[...sourceInputs].map(([path,sha256])=>({path,sha256}));report.finishedAt=new Date().toISOString();await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({report:join(output,'report.json'),cleanup:report.cleanup}));}
if(failure)throw failure;
