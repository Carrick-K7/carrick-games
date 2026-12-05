// SPDX-License-Identifier: GPL-3.0-or-later
// Private derived-map campaign experiment. No guest commands, memory writes or fabricated native state.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir,mkdir,mkdtemp,writeFile} from 'node:fs/promises';
import {dirname,join,resolve,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from '@playwright/test';
import {startOriginalValidationServer} from './serve-original.mjs';
import {installSessionObservation} from '../tests/original-validation/trace-fixture-session.ts';
import {installPeaceObservation,appendPrivateScenario} from '../tests/original-validation/peace-fixture-observation.ts';
const packageRoot=resolve(dirname(fileURLToPath(import.meta.url)),'..'),srcRoot=join(packageRoot,'src');
const installation='/root/projects/red-homestead-native-reference/xwis-original-distribution/extracted';
const cpuPath='/root/projects/red-homestead-native-reference/v86-build/cpu-847e34d-2AoU5c/cpu.wasm';
const scenarioPath=resolve(process.argv[process.argv.indexOf('--map')+1]);assert(process.argv.includes('--map')&&scenarioPath.startsWith('/root/projects/red-homestead-native-reference/peace-scenario-experiments/'));const scenario=await readFile(scenarioPath);
const output=await mkdtemp('/root/projects/red-homestead-native-reference/peace-scenario-experiments/run-');const commands=join(output,'commands');await mkdir(commands);
const hash=b=>createHash('sha256').update(b).digest('hex');
async function inventory(root){const out=[];async function walk(dir){for(const e of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const p=join(dir,e.name);assert(!e.isSymbolicLink());if(e.isDirectory())await walk(p);else if(e.isFile()){const bytes=await readFile(p);out.push({path:relative(root,p),bytes:bytes.length,sha256:hash(bytes)});}}}await walk(root);return out;}
const originalBefore=await inventory(installation);assert.equal(originalBefore.length,179);assert.equal(originalBefore.find(x=>x.path==='game.exe').sha256,'06f994965ebde56116d5d53b2e8ffb0c999124166ad99032566cc33d7f83ccdb');
const stockInventory=JSON.parse(await readFile('/root/projects/red-homestead-native-reference/xwis-original-distribution/installation-inventory.json','utf8')).files;
assert.equal(stockInventory.length,179);for(const file of originalBefore)assert.deepEqual(file,stockInventory.find(row=>row.path===file.path),'Original installation inventory mismatch');
const report={scope:'Private derived Isle map M0/M1 real campaign UI experiment, not original scenario or full peaceful gameplay',scenario:{path:scenarioPath,bytes:scenario.length,sha256:hash(scenario)},startedAt:new Date().toISOString(),originalBefore,originalInventoryMatched:true,runnerSha256:hash(await readFile(fileURLToPath(import.meta.url))),steps:[],console:[],pageErrors:[],externalRequests:[],cleanup:{}};
let server,browser,context,page,failure,closing;let finished=false;
async function capture(label){const state=await page.evaluate(label=>globalThis.__playSnapshot(label),label);const p=join(output,label+'.json');await writeFile(p,JSON.stringify(state,null,2)+'\n',{flag:'wx'});await page.screenshot({path:join(output,label+'.png')});report.steps.push({label,path:p,at:state.at,page:state.shim?.page,status:state.session?.phase,frames:state.session?.presentedFrames,controls:state.shim?.visibleControls,controlItems:state.controlItems});console.log(JSON.stringify({stage:label,path:p,page:state.shim?.page,status:state.session?.phase,frames:state.session?.presentedFrames}));return state;}
async function cleanup(){if(closing)return closing;return closing=(async()=>{if(page&&!page.isClosed()){try{if(await page.locator('#stop').isEnabled())await page.locator('#stop').click();await page.waitForFunction(()=>!globalThis.__sessionTrace?.session||(globalThis.__sessionTrace.session.dead&&document.querySelector('#status').textContent.includes('停止或取消')),{}, {timeout:20000});report.cleanup.session=await page.evaluate(()=>({dead:globalThis.__sessionTrace?.session?.dead,phase:globalThis.__sessionTrace?.session?.status,coreDestroyed:globalThis.__sessionTrace?.core?.destroyed,sessionCoreReleased:globalThis.__sessionTrace?.session?.core===null,audioReleased:globalThis.__sessionTrace?.session?.audio===null}));report.cleanup.stopStatus=await page.locator('#status').textContent();}catch(e){report.cleanup.sessionError=String(e);}}try{await context?.close();report.cleanup.contextClosed=true;}finally{await browser?.close();report.cleanup.browserClosed=true;await server?.close();Object.assign(report.cleanup,server?.cleanup);}})();}
const interrupt=()=>{finished=true;};process.once('SIGINT',interrupt);process.once('SIGTERM',interrupt);
try{
  server=await startOriginalValidationServer({port:0,cpuPath});report.url=server.url;report.runtime=server.identity;report.hostSources=server.hostSources;report.serverPolicy=server.serverPolicy;assert.equal(report.serverPolicy?.hmr,false);assert.equal(report.serverPolicy?.ws,false);assert.equal(report.serverPolicy?.ownedHttpAddress?.address,'127.0.0.1');
  report.fixtureSources=await Promise.all(['browser-build/serve-original.mjs','tests/original-validation/trace-fixture-session.ts','tests/original-validation/peace-fixture-observation.ts'].map(async path=>({path,sha256:hash(await readFile(join(packageRoot,path)))})));
  browser=await chromium.launch({headless:true});context=await browser.newContext({serviceWorkers:'block',viewport:{width:1280,height:1000},deviceScaleFactor:1});report.browser=browser.version();
  await context.route('**/*',route=>{const url=route.request().url();if(url.startsWith(server.origin+'/')||url.startsWith('data:')||url.startsWith('blob:'))return route.continue();report.externalRequests.push(url);return route.abort();});
  page=await context.newPage();page.on('download',async download=>{const path=join(output,'exported-'+download.suggestedFilename());try{await download.saveAs(path);(report.downloads??=[]).push({path,sha256:hash(await readFile(path))});}catch(e){(report.downloadErrors??=[]).push(String(e));}});page.on('console',m=>{if(report.console.length<500)report.console.push({type:m.type(),text:m.text()});});page.on('pageerror',e=>{report.pageErrors.push(String(e));console.log(JSON.stringify({pageError:String(e)}));});
  await page.goto(server.url);await page.waitForFunction(()=>document.querySelector('#run')!==null);
  await page.evaluate(installSessionObservation,{srcRoot});await page.evaluate(installPeaceObservation);
  await page.locator('#installation').setInputFiles(installation);report.mount=await page.evaluate(appendPrivateScenario,{base64:scenario.toString('base64'),expectedSha256:hash(scenario)});assert.equal(report.mount.selectedFiles,180);await page.locator('#mode').selectOption('temporary');
  if(process.argv.includes('--restore')){const backupPath=resolve(process.argv[process.argv.indexOf('--restore')+1]);report.restore={path:backupPath,sha256:hash(await readFile(backupPath))};await page.locator('details > summary').click();await page.locator('#backup').setInputFiles(backupPath);await page.waitForFunction(()=>!document.querySelector('#run').disabled&&/[1-9]\d* 个 SAV/.test(document.querySelector('#restoreNotice').textContent),{}, {timeout:15000});report.restore.notice=await page.locator('#restoreNotice').textContent();}
  await page.locator('#run').click();
  await page.waitForFunction(()=>globalThis.__playReady('GUI:SinglePlayer'),{}, {timeout:60000});await capture('000-main-ready');
  console.log(JSON.stringify({commands,ready:true}));
  const done=new Set();const deadline=Date.now()+30*60*1000;
  while(!finished&&Date.now()<deadline){
    const names=(await readdir(commands)).filter(x=>/^\d{3}\.json$/.test(x)).sort();
    for(const name of names){if(done.has(name))continue;done.add(name);const c=JSON.parse(await readFile(join(commands,name),'utf8'));assert(/^[a-zA-Z0-9-]+$/.test(c.label));report.steps.push({command:c});
      try{
        if(c.readyText)await page.waitForFunction(({text,cycle})=>globalThis.__playReady(text,cycle),{text:c.readyText,cycle:c.requireCycle!==false},{timeout:30000});
        if(c.action==='click'){
          const target=await page.evaluate(c=>{const g=globalThis.__sessionTrace,ws=g.core.shim.inspectWindowState();const w=c.text?ws.find(w=>w.text===c.text):c.id!==undefined?ws.find(w=>w.id===c.id):null;if((c.text||c.id!==undefined)&&!w?.rect)throw new Error('Real control not found');const guest=w?{x:w.rect.x+w.rect.width/2,y:w.rect.y+Math.min(w.rect.height/2,15)}:{x:c.x,y:c.y};if(w){let parent=ws.find(item=>item.hwnd===w.parent);const seen=new Set([w.hwnd]);while(parent&&!seen.has(parent.hwnd)){seen.add(parent.hwnd);guest.x+=parent.rect?.x??0;guest.y+=parent.rect?.y??0;parent=ws.find(item=>item.hwnd===parent.parent);}}const r=document.querySelector('#gameCanvas').getBoundingClientRect(),d=g.lastDraw,inp=g.session.input;return{guest,target:w,point:{x:r.left+(d.rect.x+guest.x/inp.clientWidth*d.rect.width)*r.width/d.content.width,y:r.top+(d.rect.y+guest.y/inp.clientHeight*d.rect.height)*r.height/d.content.height}};},c);
          report.steps.push({input:target});await page.mouse.click(target.point.x,target.point.y,{button:c.button??'left',clickCount:c.clickCount??1});
        }else if(c.action==='key'){await page.locator('#gameCanvas').focus();await page.keyboard.press(c.key);}
        else if(c.action==='host'){assert(['#pause','#stop','#export'].includes(c.selector));await page.locator(c.selector).click();}
        else if(c.action==='stop'){finished=true;}
        else assert.equal(c.action,'observe');
        if(c.waitMs)await page.waitForTimeout(Math.min(120000,c.waitMs));
        await capture(c.label);
      }catch(e){report.steps.push({label:c.label,error:String(e)});console.log(JSON.stringify({commandError:c.label,error:String(e)}));await capture(c.label+'-error');}
    }
    if(!finished)await delay(300);
  }
  report.deadlineReached=!finished;await server.assertUnchanged();report.sourceUnchanged=true;report.originalAfter=await inventory(installation);assert.deepEqual(report.originalAfter,originalBefore);report.originalUnchanged=true;assert.equal(report.externalRequests.length,0);
}catch(e){failure=e;report.error=e.stack??String(e);if(page)try{await capture('fatal');}catch{} }
finally{try{await server?.assertUnchanged();report.sourceUnchanged=true;report.originalAfter=await inventory(installation);assert.deepEqual(report.originalAfter,originalBefore);report.originalUnchanged=true;assert.equal(hash(await readFile(scenarioPath)),hash(scenario));report.derivedUnchanged=true;}catch(e){failure??=e;report.integrityError=String(e);}try{await cleanup();}catch(e){failure??=e;report.cleanup.error=String(e);}process.removeListener('SIGINT',interrupt);process.removeListener('SIGTERM',interrupt);report.finishedAt=new Date().toISOString();await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({report:join(output,'report.json'),cleanup:report.cleanup}));}
if(failure)throw failure;
