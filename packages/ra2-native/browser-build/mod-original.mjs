// SPDX-License-Identifier: GPL-3.0-or-later
// Private original-program ModPlan E2E. Original 179 FileList entries only; the
// browser/public APIs parse MIX and generate the omit-authored overlay themselves.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir,mkdir,mkdtemp,writeFile,realpath} from 'node:fs/promises';
import {dirname,join,resolve,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from '@playwright/test';
import {startOriginalValidationServer} from './serve-original.mjs';
import {installSessionObservation} from '../tests/original-validation/trace-fixture-session.ts';
import {installPeaceObservation} from '../tests/original-validation/peace-fixture-observation.ts';
import {installModSourceObservation,runModSourceNegativePreflights} from '../tests/original-validation/mod-source-observation.ts';
const arg=process.argv.indexOf('--released-runtime-sha');
assert(arg>0&&/^[a-f0-9]{64}$/.test(process.argv[arg+1]??''),'Require parent-frozen --released-runtime-sha');
const expectedRuntime=process.argv[arg+1],preflightOnly=process.argv.includes('--preflight-only');
const packageRoot=resolve(dirname(fileURLToPath(import.meta.url)),'..'),srcRoot=join(packageRoot,'src');
// Archive: supply your own private lab paths, never another user's installation, profile or backup.
const localPath=key=>{const p=process.env[key];assert(typeof p==='string'&&resolve(p)===p,`An explicit absolute ${key} is required`);return p;};
const installation=localPath('CG_RA2_LAB_INSTALLATION'),cpuPath=localPath('CG_RA2_LAB_CPU');
const root=localPath('CG_RA2_LAB_OUTPUT');
const hash=b=>createHash('sha256').update(b).digest('hex');
async function inventory(root){const out=[];async function walk(dir){for(const e of(await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const p=join(dir,e.name);assert(!e.isSymbolicLink());if(e.isDirectory())await walk(p);else if(e.isFile()){const b=await readFile(p);out.push({path:relative(root,p),bytes:b.length,sha256:hash(b)});}}}await walk(root);return out;}
await mkdir(root,{recursive:true});assert.equal(await realpath(root),root);
const output=await mkdtemp(join(root,preflightOnly?'preflight-':'run-')),commands=join(output,'commands'),profile=join(output,'chromium-profile');await mkdir(commands);
const originalBefore=await inventory(installation),stock=JSON.parse(await readFile(localPath('CG_RA2_LAB_INSTALLATION_INVENTORY'),'utf8')).files;
assert.equal(originalBefore.length,179);for(const file of originalBefore)assert.deepEqual(file,stock.find(x=>x.path===file.path));assert(!originalBefore.some(x=>/all01t\.map$/i.test(x.path)));
const report={scope:'Private browser-origin omit-authored experimental Isle ModPlan with separate original I and real persistent native Save/coldLoad; not full peaceful mode',preflightOnly,expectedRuntime,output,profile,startedAt:new Date().toISOString(),originalBefore,steps:[],browserRuns:[],externalRequests:[],pageErrors:[],console:[],cleanup:{}};
const sourceInputs=['browser-build/mod-original.mjs','tests/original-validation/mod-source-observation.ts','validation/entry.ts','validation/index.html','validation/scenario-profile.ts','browser-build/serve-original.mjs','tests/original-validation/trace-fixture-session.ts','tests/original-validation/peace-fixture-observation.ts'];
report.fixtureSources=await Promise.all(sourceInputs.map(async path=>({path,sha256:hash(await readFile(join(packageRoot,path)))})));
let server,context,page,failure,currentRun,browserGeneration=0,finished=false;const downloads=[];
async function capture(label){
  assert(/^[a-zA-Z0-9-]+$/.test(label));const state=await page.evaluate(label=>globalThis.__modSnapshot(label),label),path=join(output,label+'.json');
  await writeFile(path,JSON.stringify(state,null,2)+'\n',{flag:'wx'});await page.screenshot({path:join(output,label+'.png'),fullPage:true});
  report.steps.push({label,path,browserGeneration,at:state.at,status:state.session?.phase,page:state.shim?.page,profile:state.host.profile,mod:state.mod,durable:state.durable});
  console.log(JSON.stringify({stage:label,path,browserGeneration,status:state.session?.phase,page:state.shim?.page,profileReady:state.host.profile.ready,coreStarts:state.mod.coreStarts,adopts:state.mod.adoptCalls}));return state;
}
async function closeBrowser(){
  if(!context)return;
  try{
    if(page&&!page.isClosed()){
      if(await page.locator('#stop').isEnabled())await page.locator('#stop').click();
      await page.waitForFunction(()=>!globalThis.__sessionTrace?.session||(globalThis.__sessionTrace.session.dead&&globalThis.__sessionTrace.session.core===null&&globalThis.__sessionTrace.session.audio===null),{}, {timeout:30000});
      currentRun.cleanup=await page.evaluate(()=>({dead:globalThis.__sessionTrace?.session?.dead??null,coreDestroyed:globalThis.__sessionTrace?.core?.destroyed??null,sessionCoreReleased:!globalThis.__sessionTrace?.session||globalThis.__sessionTrace.session.core===null,audioReleased:!globalThis.__sessionTrace?.session||globalThis.__sessionTrace.session.audio===null,profilePreparing:globalThis.__modHostSnapshot().profile.preparing,stopStatus:document.querySelector('#status').textContent}));
      currentRun.events=await page.evaluate(()=>globalThis.__modObservation.events);
    }
  }finally{await Promise.allSettled(downloads);await context.close();currentRun.contextClosed=true;currentRun.browserProcessClosed=true;context=null;page=null;}
}
async function openBrowser(){
  browserGeneration++;currentRun={browserGeneration,origin:server.origin,startedAt:new Date().toISOString()};report.browserRuns.push(currentRun);
  context=await chromium.launchPersistentContext(profile,{headless:true,serviceWorkers:'block',viewport:{width:1280,height:1300},deviceScaleFactor:1});
  await context.route('**/*',route=>{const url=route.request().url();if(url.startsWith(server.origin+'/')||url.startsWith('data:')||url.startsWith('blob:'))return route.continue();report.externalRequests.push(url);return route.abort();});
  page=context.pages()[0]??await context.newPage();page.on('pageerror',error=>report.pageErrors.push({browserGeneration,error:String(error)}));page.on('console',message=>{if(report.console.length<500)report.console.push({browserGeneration,type:message.type(),text:message.text()});});
  page.on('download',download=>{const promise=(async()=>{const path=join(output,`browser-${browserGeneration}-`+download.suggestedFilename());await download.saveAs(path);(report.downloads??=[]).push({path,bytes:(await readFile(path)).length,sha256:hash(await readFile(path))});})();downloads.push(promise);void promise.catch(error=>(report.downloadErrors??=[]).push(String(error)));});
  await page.goto(server.url);await page.waitForFunction(expected=>document.querySelector('#identity')?.textContent.includes(expected),expectedRuntime,{timeout:30000});
  await page.evaluate(installSessionObservation,{srcRoot});await page.evaluate(installPeaceObservation);await page.evaluate(installModSourceObservation,{srcRoot,browserGeneration});
  await page.evaluate(async()=>{globalThis.__modHostSnapshot=(await import('/entry.ts')).nativeValidationSnapshot;});
  currentRun.databasesBefore=await page.evaluate(()=>indexedDB.databases());if(browserGeneration===1)assert.deepEqual(currentRun.databasesBefore,[]);
  await page.locator('#installation').setInputFiles(installation);await page.locator('#mode').selectOption('persistent');
  assert.equal(await page.locator('#installation').evaluate(input=>input.files.length),179);
  currentRun.originalSelected=await page.evaluate(()=>({count:document.querySelector('#installation').files.length,containsDerived:[...document.querySelector('#installation').files].some(file=>/(?:^|\/)all01t\.map$/i.test(file.webkitRelativePath)),profile:globalThis.__modHostSnapshot().profile}));assert.equal(currentRun.originalSelected.containsDerived,false);
}
async function prepareProfile(){
  await page.locator('#scenarioProfile').selectOption('experimental-isle-single-house');
  await page.waitForFunction(()=>{const p=globalThis.__modHostSnapshot().profile;return !p.preparing&&(p.ready||p.error);},undefined,{timeout:90000});
  const prepared=await page.evaluate(()=>globalThis.__modHostSnapshot().profile);assert.equal(prepared.error,null);assert.equal(prepared.ready,true);assert.equal(prepared.evidence.originalFiles,179);
  assert.equal(prepared.evidence.derivation.output.sha256,'a85adcec508f3297b1b5587b2dd63ce9e3ef8ec8e5b0e1817099640556649b5e');assert.equal(prepared.evidence.derivation.output.bytes,204317);assert.equal(prepared.plan.installation.sha256,prepared.evidence.independentInstallationSha256);
  currentRun.prepared=prepared;if(report.firstPlan)assert.deepEqual(prepared.plan,report.firstPlan,'Cold trusted recipe did not rebuild the same I/M/final');else report.firstPlan=prepared.plan;
}
async function launchOriginal(restoreId){
  await openBrowser();await prepareProfile();await capture(`browser-${browserGeneration}-prepared-before-vm`);
  if(restoreId){
    await page.locator('#restoreTools > summary').click();await page.locator('#listSaves').click();
    await page.waitForFunction(id=>[...document.querySelector('#savedSession').options].some(o=>o.value===id),restoreId,{timeout:10000});
    await page.locator('#savedSession').selectOption(restoreId);await page.waitForFunction(()=>!document.querySelector('#run').disabled&&document.querySelector('#restoreNotice').textContent.includes('SAV'),undefined,{timeout:10000});
    currentRun.restoreNotice=await page.locator('#restoreNotice').textContent();
    currentRun.negatives=await page.evaluate(runModSourceNegativePreflights,{srcRoot,sessionId:restoreId,runtime:server.identity.runtime});
    await capture('cold-negative-preflights');await page.locator('#restoreTools > summary').click();
  }
  await page.locator('#run').click();await page.waitForFunction(()=>globalThis.__playReady('GUI:SinglePlayer'),undefined,{timeout:90000});
  currentRun.sessionId=await page.evaluate(()=>globalThis.__modObservation.writer.sessionId);if(restoreId)assert.equal(currentRun.sessionId,restoreId);
  const state=await capture(browserGeneration===1?'000-main-ready':`cold-${browserGeneration}-main-ready`);assert.equal(state.mod.originalEntries,179);assert.equal(state.mod.originalProviderHasDerivedMap,false);assert.equal(state.mod.guestProviderHasDerivedMap,true);assert.equal(state.mod.guestProviderDistinct,true);
  assert.deepEqual(state.identity.mod,report.firstPlan.binding);assert.equal(state.identity.runtime.sha256,expectedRuntime);
}
async function clickGuest(c){
  const target=await page.evaluate(c=>{const g=globalThis.__sessionTrace,ws=g.core.shim.inspectWindowState();const visible=w=>{const seen=new Set();while(w&&!seen.has(w.hwnd)){seen.add(w.hwnd);if(!(w.style&0x10000000)||(w.style&0x08000000))return false;w=ws.find(item=>item.hwnd===w.parent);}return true;};const w=(c.text?ws.filter(w=>w.text===c.text):c.id!==undefined?ws.filter(w=>w.id===c.id):[]).find(visible);if((c.text||c.id!==undefined)&&!w?.rect)throw new Error('Visible enabled native control not found');const guest=w?{x:w.rect.x+w.rect.width/2,y:w.rect.y+Math.min(w.rect.height/2,15)}:{x:c.x,y:c.y};if(w){let p=ws.find(item=>item.hwnd===w.parent);const seen=new Set([w.hwnd]);while(p&&!seen.has(p.hwnd)){seen.add(p.hwnd);guest.x+=p.rect?.x??0;guest.y+=p.rect?.y??0;p=ws.find(item=>item.hwnd===p.parent);}}const r=document.querySelector('#gameCanvas').getBoundingClientRect(),d=g.lastDraw,inp=g.session.input;return{guest,target:w,point:{x:r.left+(d.rect.x+guest.x/inp.clientWidth*d.rect.width)*r.width/d.content.width,y:r.top+(d.rect.y+guest.y/inp.clientHeight*d.rect.height)*r.height/d.content.height}};},c);
  report.steps.push({input:target,browserGeneration});await page.mouse.click(target.point.x,target.point.y,{button:c.button??'left',clickCount:c.clickCount??1});
}
async function preflight(){
  await openBrowser();await capture('preflight-original-default');
  await page.locator('#scenarioProfile').selectOption('experimental-isle-single-house');await page.waitForFunction(()=>globalThis.__modHostSnapshot().profile.preparing);
  await page.locator('#stop').click();await page.waitForTimeout(1200);let state=await capture('preflight-stop-preparation');assert.equal(state.host.profile.ready,false);assert.equal(state.host.profile.plan,null);assert.equal(state.mod.coreStarts,0);assert.equal(state.mod.adoptCalls,0);
  await page.locator('#scenarioProfile').selectOption('original');await page.locator('#scenarioProfile').selectOption('experimental-isle-single-house');await page.locator('#scenarioProfile').selectOption('original');await page.waitForTimeout(1200);
  state=await capture('preflight-change-profile');assert.equal(state.host.profile.selected,'original');assert.equal(state.host.profile.plan,null);assert.equal(state.host.profile.ready,true);
  const empty=join(output,'empty-installation');await mkdir(empty);
  await page.locator('#scenarioProfile').selectOption('experimental-isle-single-house');await page.locator('#installation').setInputFiles(empty);await page.waitForTimeout(1200);
  state=await capture('preflight-clear-resources');assert.equal(state.host.profile.ready,false);assert.equal(state.host.profile.plan,null);assert.equal(await page.locator('#run').isDisabled(),true);
  const bad=join(output,'synthetic-missing-archive');await mkdir(bad);await writeFile(join(bad,'synthetic.txt'),'Synthetic missing-resource fixture. Never executed.\n',{flag:'wx'});
  await page.locator('#installation').setInputFiles(bad);await page.waitForFunction(()=>!!globalThis.__modHostSnapshot().profile.error);
  state=await capture('preflight-missing-source-no-fallback');assert.equal(state.host.profile.selected,'experimental-isle-single-house');assert.equal(state.host.profile.ready,false);assert.equal(state.mod.coreStarts,0);assert.equal(state.mod.adoptCalls,0);
  await page.locator('#installation').setInputFiles(installation);await prepareProfile();await capture('preflight-correct-profile');
  const old=localPath('CG_RA2_LAB_PRIOR_RUNTIME_BACKUP');report.oldRuntimeBackup={path:old,sha256:hash(await readFile(old))};
  await page.locator('#restoreTools > summary').click();await page.locator('#backup').setInputFiles(old);await page.waitForFunction(()=>!document.querySelector('#run').disabled&&document.querySelector('#restoreNotice').textContent.includes('SAV'));
  await page.locator('#run').click();await page.waitForFunction(()=>!globalThis.__modHostSnapshot().active&&document.querySelector('#status').textContent.includes('native-save-installation-or-runtime-mismatch'),undefined,{timeout:90000});
  state=await capture('preflight-old-runtime-rejected');assert.equal(state.mod.coreStarts,0);assert.equal(state.mod.adoptCalls,0);assert.deepEqual(await page.evaluate(()=>indexedDB.databases()),[]);
  report.preflightPassed=true;
}
const interrupt=()=>{finished=true;};process.once('SIGINT',interrupt);process.once('SIGTERM',interrupt);
try{
  server=await startOriginalValidationServer({port:0,cpuPath});report.url=server.url;report.runtime=server.identity;report.hostSources=server.hostSources;report.serverPolicy=server.serverPolicy;
  assert.equal(server.identity.runtime.sha256,expectedRuntime);assert.equal(server.serverPolicy.hmr,false);assert.equal(server.serverPolicy.ws,false);assert.equal(server.serverPolicy.ownedHttpAddress.address,'127.0.0.1');
  if(preflightOnly){await preflight();finished=true;}
  else{
    await launchOriginal();console.log(JSON.stringify({commands,profile,origin:server.origin,ready:true}));
    const done=new Set(),deadline=Date.now()+40*60*1000;
    while(!finished&&Date.now()<deadline){
      for(const name of(await readdir(commands)).filter(n=>/^\d{3}\.json$/.test(n)).sort()){
        if(done.has(name))continue;done.add(name);const c=JSON.parse(await readFile(join(commands,name),'utf8'));report.steps.push({command:c,browserGeneration});
        try{
          if(c.readyText)await page.waitForFunction(({text,cycle})=>globalThis.__playReady(text,cycle),{text:c.readyText,cycle:c.requireCycle!==false},{timeout:30000});
          if(c.action==='click')await clickGuest(c);
          else if(c.action==='key'){await page.locator('#gameCanvas').focus();await page.keyboard.press(c.key);}
          else if(c.action==='text'){await page.locator('#gameCanvas').focus();await page.keyboard.type(c.text,{delay:30});}
          else if(c.action==='host'){assert(['#pause','#stop','#export'].includes(c.selector));await page.locator(c.selector).click();}
          else if(c.action==='cold-restart'){const id=await page.evaluate(()=>globalThis.__modObservation.writer.sessionId);await capture(c.label+'-before-close');await closeBrowser();await server.assertUnchanged();await launchOriginal(id);}
          else if(c.action==='dump-saves'){const saved=await page.evaluate(()=>globalThis.__modReadDurable(true));assert(saved);const dir=join(output,c.label+'-native-saves');await mkdir(dir);for(const file of saved.files){assert(/^(?:ra2\.ini|[a-z0-9_-]+\.sav)$/i.test(file.path));const bytes=Buffer.from(file.base64,'base64');assert.equal(hash(bytes),file.sha256);await writeFile(join(dir,file.path),bytes,{flag:'wx',mode:0o600});delete file.base64;}await writeFile(join(dir,'manifest.json'),JSON.stringify(saved,null,2)+'\n',{flag:'wx',mode:0o600});report.steps.push({durableDump:dir});}
          else if(c.action==='stop')finished=true;else assert.equal(c.action,'observe');
          if(c.waitMs)await page.waitForTimeout(Math.min(120000,c.waitMs));await capture(c.label);
        }catch(error){report.steps.push({label:c.label,error:String(error)});console.log(JSON.stringify({commandError:c.label,error:String(error)}));await capture(c.label+'-error');}
      }
      if(!finished)await delay(300);
    }
    report.deadlineReached=!finished;
  }
}catch(error){failure=error;report.error=error.stack??String(error);if(page)try{await capture('fatal');}catch{}}
finally{
  try{await closeBrowser();}catch(error){failure??=error;report.cleanup.browserError=String(error);}
  try{await server?.assertUnchanged();report.sourceUnchanged=true;for(const file of report.fixtureSources)assert.equal(hash(await readFile(join(packageRoot,file.path))),file.sha256);report.fixturesUnchanged=true;report.originalAfter=await inventory(installation);assert.deepEqual(report.originalAfter,originalBefore);report.originalUnchanged=true;assert.deepEqual(report.externalRequests,[]);assert.deepEqual(report.pageErrors,[]);}catch(error){failure??=error;report.integrityError=String(error);}
  try{await server?.close();Object.assign(report.cleanup,server?.cleanup);}catch(error){failure??=error;report.cleanup.serverError=String(error);}
  process.removeListener('SIGINT',interrupt);process.removeListener('SIGTERM',interrupt);report.finishedAt=new Date().toISOString();await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});console.log(JSON.stringify({report:join(output,'report.json'),error:report.error,preflightPassed:report.preflightPassed,cleanup:report.cleanup}));
}
if(failure)throw failure;
