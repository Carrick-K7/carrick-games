// SPDX-License-Identifier: GPL-3.0-or-later
// Private real-original persistent Save receipt / cold-IDB test. Requires parent's frozen identity.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir,mkdir,mkdtemp,writeFile,realpath} from 'node:fs/promises';
import {dirname,join,resolve,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from '@playwright/test';
import {startOriginalValidationServer} from './serve-original.mjs';
import {installSessionObservation} from '../tests/original-validation/trace-fixture-session.ts';
import {installPeaceObservation,appendPrivateScenario} from '../tests/original-validation/peace-fixture-observation.ts';
import {installPersistentObservation} from '../tests/original-validation/persistent-fixture-observation.ts';

const runtimeIndex=process.argv.indexOf('--released-runtime-sha');
assert(runtimeIndex>0&&/^[a-f0-9]{64}$/.test(process.argv[runtimeIndex+1]??''),'Parent release required: --released-runtime-sha <frozen runtime identity>');
const expectedRuntime=process.argv[runtimeIndex+1];
const packageRoot=resolve(dirname(fileURLToPath(import.meta.url)),'..'),srcRoot=join(packageRoot,'src');
const installation='/root/projects/red-homestead-native-reference/xwis-original-distribution/extracted';
const cpuPath='/root/projects/red-homestead-native-reference/v86-build/cpu-847e34d-2AoU5c/cpu.wasm';
const mapRoot='/root/projects/red-homestead-native-reference/peace-scenario-experiments/input-m0-mcv';
const scenarioPath=join(mapRoot,'ALL01T.MAP'),scenarioManifestPath=join(mapRoot,'map-manifest.json');
const evidenceRoot='/root/projects/red-homestead-native-reference/persistent-original-validation';
const hash=b=>createHash('sha256').update(b).digest('hex');
async function inventory(root){const out=[];async function walk(dir){for(const e of(await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const p=join(dir,e.name);assert(!e.isSymbolicLink());if(e.isDirectory())await walk(p);else if(e.isFile()){const b=await readFile(p);out.push({path:relative(root,p),bytes:b.length,sha256:hash(b)});}}}await walk(root);return out;}
await mkdir(evidenceRoot,{recursive:true});assert.equal(await realpath(evidenceRoot),evidenceRoot);
const output=await mkdtemp(join(evidenceRoot,'run-')),commands=join(output,'commands'),profile=join(output,'chromium-profile');await mkdir(commands);
const scenario=await readFile(scenarioPath),manifestBytes=await readFile(scenarioManifestPath),manifest=JSON.parse(manifestBytes);
assert.equal(hash(scenario),manifest.output.sha256);assert.equal(scenario.length,manifest.output.bytes);
assert.equal(hash(scenario),'f501d1c703c110f894ea063f6c443cc6940cfbc773550f60617cccef384aea37');
const originalBefore=await inventory(installation);assert.equal(originalBefore.length,179);
const originalInventory=JSON.parse(await readFile('/root/projects/red-homestead-native-reference/xwis-original-distribution/installation-inventory.json','utf8')).files;
for(const file of originalBefore)assert.deepEqual(file,originalInventory.find(row=>row.path===file.path));
assert.equal(originalBefore.find(x=>x.path==='game.exe').sha256,'06f994965ebde56116d5d53b2e8ffb0c999124166ad99032566cc33d7f83ccdb');
const report={scope:'Private original persistent receipt and same-origin cold-IDB validation using disclosed M0 derived scenario; not original campaign, complete peace mode or release acceptance',startedAt:new Date().toISOString(),expectedRuntime,profile,originalBefore,scenario:{path:scenarioPath,bytes:scenario.length,sha256:hash(scenario),manifestSha256:hash(manifestBytes)},steps:[],browserRuns:[],pageErrors:[],externalRequests:[],console:[],cleanup:{}};
let server,context,page,failure,finished=false,browserGeneration=0,currentRun;
const downloads=[];
const sourceInputs=['browser-build/persistent-original.mjs','tests/original-validation/persistent-fixture-observation.ts','browser-build/serve-original.mjs','tests/original-validation/trace-fixture-session.ts','tests/original-validation/peace-fixture-observation.ts'];
report.fixtureSources=await Promise.all(sourceInputs.map(async path=>({path,sha256:hash(await readFile(join(packageRoot,path)))})));
async function capture(label){
  assert(/^[a-zA-Z0-9-]+$/.test(label));
  const state=await page.evaluate(label=>globalThis.__persistentSnapshot(label),label);
  state.durable=await page.evaluate(()=>globalThis.__persistentReadDurable(false));
  const path=join(output,label+'.json');await writeFile(path,JSON.stringify(state,null,2)+'\n',{flag:'wx'});
  await page.screenshot({path:join(output,label+'.png'),fullPage:true});
  report.steps.push({label,path,browserGeneration,at:state.at,page:state.shim?.page,status:state.session?.phase,frames:state.session?.presentedFrames,persistence:{sessionId:state.persistence.sessionId,revision:state.persistence.revision,hold:state.persistence.hold,missionSavedVisible:state.persistence.missionSavedVisible},durable:state.durable});
  console.log(JSON.stringify({stage:label,path,browserGeneration,page:state.shim?.page,status:state.session?.phase,hold:state.persistence.hold,missionSavedVisible:state.persistence.missionSavedVisible}));return state;
}
async function closeBrowser(){
  if(!context)return;
  try{
    if(page&&!page.isClosed()){
      await page.evaluate(()=>globalThis.__persistentReleaseHold?.());
      if(await page.locator('#stop').isEnabled())await page.locator('#stop').click();
      await page.waitForFunction(()=>!globalThis.__sessionTrace?.session||(globalThis.__sessionTrace.session.dead&&globalThis.__sessionTrace.session.core===null&&globalThis.__sessionTrace.session.audio===null),{}, {timeout:30000});
      currentRun.cleanup=await page.evaluate(()=>({dead:globalThis.__sessionTrace?.session?.dead,phase:globalThis.__sessionTrace?.session?.status,coreDestroyed:globalThis.__sessionTrace?.core?.destroyed,sessionCoreReleased:globalThis.__sessionTrace?.session?.core===null,audioReleased:globalThis.__sessionTrace?.session?.audio===null,stopStatus:document.querySelector('#status').textContent}));
      currentRun.events=await page.evaluate(()=>globalThis.__persistent?.events??[]);
    }
  }catch(e){currentRun.cleanupError=String(e);throw e;}
  finally{await Promise.allSettled(downloads);await context.close();currentRun.contextClosed=true;currentRun.browserProcessClosed=true;context=null;page=null;}
}
async function launchBrowser(restoreSessionId){
  browserGeneration++;currentRun={browserGeneration,origin:server.origin,restoreSessionId:restoreSessionId??null,startedAt:new Date().toISOString()};report.browserRuns.push(currentRun);
  context=await chromium.launchPersistentContext(profile,{headless:true,serviceWorkers:'block',viewport:{width:1280,height:1100},deviceScaleFactor:1});currentRun.browser=context.browser()?.version();
  await context.route('**/*',route=>{const url=route.request().url();if(url.startsWith(server.origin+'/')||url.startsWith('data:')||url.startsWith('blob:'))return route.continue();report.externalRequests.push(url);return route.abort();});
  page=context.pages()[0]??await context.newPage();page.on('console',m=>{if(report.console.length<800)report.console.push({browserGeneration,type:m.type(),text:m.text()});});page.on('pageerror',e=>{report.pageErrors.push({browserGeneration,error:String(e)});console.log(JSON.stringify({pageError:String(e)}));});
  page.on('download',download=>{const operation=(async()=>{const path=join(output,`browser-${browserGeneration}-`+download.suggestedFilename());await download.saveAs(path);(report.downloads??=[]).push({path,sha256:hash(await readFile(path))});})();downloads.push(operation);void operation.catch(e=>(report.downloadErrors??=[]).push(String(e)));});
  await page.goto(server.url);await page.waitForFunction(()=>document.querySelector('#run')!==null);
  currentRun.databasesBefore=await page.evaluate(()=>indexedDB.databases());if(!restoreSessionId)assert.deepEqual(currentRun.databasesBefore,[],'Fresh private profile must contain no previous user databases');
  await page.evaluate(installSessionObservation,{srcRoot});await page.evaluate(installPeaceObservation);await page.evaluate(installPersistentObservation,{srcRoot,browserGeneration});
  await page.locator('#installation').setInputFiles(installation);
  currentRun.mount=await page.evaluate(appendPrivateScenario,{base64:scenario.toString('base64'),expectedSha256:hash(scenario)});assert.equal(currentRun.mount.selectedFiles,180);
  await page.locator('#mode').selectOption('persistent');
  if(restoreSessionId){
    await page.locator('details > summary').click();await page.locator('#listSaves').click();
    await page.waitForFunction(id=>[...document.querySelector('#savedSession').options].some(option=>option.value===id),restoreSessionId,{timeout:10000});
    currentRun.savedOptions=await page.locator('#savedSession option').evaluateAll(options=>options.map(option=>({value:option.value,text:option.textContent})));
    await page.locator('#savedSession').selectOption(restoreSessionId);
    await page.waitForFunction(()=>!document.querySelector('#run').disabled&&document.querySelector('#restoreNotice').textContent.includes('SAV'),{}, {timeout:10000});
    currentRun.restoreNotice=await page.locator('#restoreNotice').textContent();await page.locator('details > summary').click();
  }
  await page.locator('#run').click();await page.waitForFunction(()=>globalThis.__playReady('GUI:SinglePlayer'),{}, {timeout:60000});
  currentRun.sessionId=await page.evaluate(()=>globalThis.__persistent.writer.sessionId);if(restoreSessionId)assert.equal(currentRun.sessionId,restoreSessionId);
  await capture(browserGeneration===1?'000-main-ready':`cold-${browserGeneration}-main-ready`);
}
async function clickGuest(c){
  const target=await page.evaluate(c=>{
    const g=globalThis.__sessionTrace,ws=g.core.shim.inspectWindowState();
    const visible=w=>{const seen=new Set();while(w&&!seen.has(w.hwnd)){seen.add(w.hwnd);if(!(w.style&0x10000000)||(w.style&0x08000000))return false;w=ws.find(item=>item.hwnd===w.parent);}return true;};
    const w=(c.text?ws.filter(w=>w.text===c.text):c.id!==undefined?ws.filter(w=>w.id===c.id):[]).find(visible);
    if((c.text||c.id!==undefined)&&!w?.rect)throw new Error('Visible enabled original control not found');
    const guest=w?{x:w.rect.x+w.rect.width/2,y:w.rect.y+Math.min(w.rect.height/2,15)}:{x:c.x,y:c.y};
    if(w){let parent=ws.find(item=>item.hwnd===w.parent);const seen=new Set([w.hwnd]);while(parent&&!seen.has(parent.hwnd)){seen.add(parent.hwnd);guest.x+=parent.rect?.x??0;guest.y+=parent.rect?.y??0;parent=ws.find(item=>item.hwnd===parent.parent);}}
    const r=document.querySelector('#gameCanvas').getBoundingClientRect(),d=g.lastDraw,inp=g.session.input;
    return{guest,target:w,point:{x:r.left+(d.rect.x+guest.x/inp.clientWidth*d.rect.width)*r.width/d.content.width,y:r.top+(d.rect.y+guest.y/inp.clientHeight*d.rect.height)*r.height/d.content.height}};
  },c);report.steps.push({input:target,browserGeneration,wall:Date.now()});await page.mouse.click(target.point.x,target.point.y,{button:c.button??'left',clickCount:c.clickCount??1});
}
const interrupt=()=>{finished=true;};process.once('SIGINT',interrupt);process.once('SIGTERM',interrupt);
try{
  server=await startOriginalValidationServer({port:0,cpuPath});report.url=server.url;report.runtime=server.identity;report.hostSources=server.hostSources;report.serverPolicy=server.serverPolicy;
  assert.equal(server.identity.runtime.sha256,expectedRuntime,'Source identity not released by parent');assert.equal(server.serverPolicy.hmr,false);assert.equal(server.serverPolicy.ws,false);assert.equal(server.serverPolicy.ownedHttpAddress.address,'127.0.0.1');
  await launchBrowser();console.log(JSON.stringify({commands,profile,origin:server.origin,ready:true}));
  const done=new Set(),deadline=Date.now()+45*60*1000;
  while(!finished&&Date.now()<deadline){
    for(const name of(await readdir(commands)).filter(x=>/^\d{3}\.json$/.test(x)).sort()){
      if(done.has(name))continue;done.add(name);const c=JSON.parse(await readFile(join(commands,name),'utf8'));report.steps.push({command:c,browserGeneration,wall:Date.now()});
      try{
        if(c.readyText)await page.waitForFunction(({text,cycle})=>globalThis.__playReady(text,cycle),{text:c.readyText,cycle:c.requireCycle!==false},{timeout:30000});
        if(c.action==='click')await clickGuest(c);
        else if(c.action==='key'){await page.locator('#gameCanvas').focus();await page.keyboard.press(c.key);}
        else if(c.action==='text'){await page.locator('#gameCanvas').focus();await page.keyboard.type(c.text,{delay:30});}
        else if(c.action==='host'){assert(['#pause','#stop'].includes(c.selector));await page.locator(c.selector).click();}
        else if(c.action==='arm-hold')await page.evaluate(()=>globalThis.__persistentArmHold());
        else if(c.action==='release-hold')assert(await page.evaluate(()=>globalThis.__persistentReleaseHold()));
        else if(c.action==='cold-restart'){const id=await page.evaluate(()=>globalThis.__persistent.writer.sessionId);await capture(c.label+'-before-close');await closeBrowser();await server.assertUnchanged();await launchBrowser(id);}
        else if(c.action==='dump-saves'){
          const saved=await page.evaluate(()=>globalThis.__persistentReadDurable(true)),directory=join(output,c.label+'-native-saves');await mkdir(directory);assert(saved);
          for(const file of saved.files){assert(/^(?:ra2\.ini|[a-z0-9_-]+\.sav)$/i.test(file.path));const bytes=Buffer.from(file.base64,'base64');assert.equal(hash(bytes),file.sha256);await writeFile(join(directory,file.path),bytes,{flag:'wx'});delete file.base64;}
          await writeFile(join(directory,'manifest.json'),JSON.stringify(saved,null,2)+'\n',{flag:'wx'});report.steps.push({durableDump:directory,browserGeneration});
        }else if(c.action==='stop')finished=true;
        else assert.equal(c.action,'observe');
        if(c.waitMs)await page.waitForTimeout(Math.min(120000,c.waitMs));await capture(c.label);
      }catch(e){report.steps.push({label:c.label,error:String(e)});console.log(JSON.stringify({commandError:c.label,error:String(e)}));await capture(c.label+'-error');}
    }
    if(!finished)await delay(300);
  }
  report.deadlineReached=!finished;
}catch(e){failure=e;report.error=e.stack??String(e);if(page)try{await capture('fatal');}catch{}}
finally{
  try{await closeBrowser();}catch(e){failure??=e;report.cleanup.browserError=String(e);}
  try{await server?.assertUnchanged();report.sourceUnchanged=true;report.originalAfter=await inventory(installation);assert.deepEqual(report.originalAfter,originalBefore);report.originalUnchanged=true;assert.equal(hash(await readFile(scenarioPath)),hash(scenario));assert.equal(hash(await readFile(scenarioManifestPath)),hash(manifestBytes));report.derivedUnchanged=true;for(const file of report.fixtureSources)assert.equal(hash(await readFile(join(packageRoot,file.path))),file.sha256);report.fixturesUnchanged=true;assert.equal(report.externalRequests.length,0);}catch(e){failure??=e;report.integrityError=String(e);}
  try{await server?.close();Object.assign(report.cleanup,server?.cleanup);}catch(e){failure??=e;report.cleanup.serverError=String(e);}
  process.removeListener('SIGINT',interrupt);process.removeListener('SIGTERM',interrupt);report.finishedAt=new Date().toISOString();await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({report:join(output,'report.json'),cleanup:report.cleanup}));
}
if(failure)throw failure;
