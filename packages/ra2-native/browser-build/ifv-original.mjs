// SPDX-License-Identifier: GPL-3.0-or-later
// Private derived-map campaign experiment. No guest commands, memory writes or fabricated native state.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir,mkdir,mkdtemp,writeFile,realpath} from 'node:fs/promises';
import {dirname,join,resolve,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '@playwright/test';
import {ifvProbePoint,installIfvAudioObservation,validateIfvApproval,createIfvVisualGate,applyIfvVerdict,mayRunBehindIfvGate,requireVerifiedIfvExit,newNativeSavWrites,validateIfvRestoreBinding,IFV_BROWSER_LAUNCH,createIfvStopController,IfvStopRequested,createIfvCleanup,prepareIfvFileWriteObservation,installIfvFileWriteObservation} from '../tests/original-validation/ifv-input.ts';
import {startOriginalValidationServer} from './serve-original.mjs';
import {installSessionObservation} from '../tests/original-validation/trace-fixture-session.ts';
import {installPeaceObservation,appendPrivateScenario} from '../tests/original-validation/peace-fixture-observation.ts';
const packageRoot=resolve(dirname(fileURLToPath(import.meta.url)),'..'),srcRoot=join(packageRoot,'src');
const installation='/root/projects/red-homestead-native-reference/xwis-original-distribution/extracted';
const cpuPath='/root/projects/red-homestead-native-reference/v86-build/cpu-847e34d-2AoU5c/cpu.wasm';
assert(process.argv.includes('--authorized')&&process.argv.includes('--approval')&&process.argv.includes('--variant'),'Await explicit M4 parent release; M3 approval is not accepted');
const approvalPath=resolve(process.argv[process.argv.indexOf('--approval')+1]),approval=validateIfvApproval(JSON.parse(await readFile(approvalPath,'utf8'))),variant=process.argv[process.argv.indexOf('--variant')+1];assert(['baseline','candidate'].includes(variant));
const scenarioPath=resolve(process.argv[process.argv.indexOf('--map')+1]);assert(process.argv.includes('--map')&&scenarioPath.startsWith('/root/projects/red-homestead-native-reference/ifv-experiments/'));const scenario=await readFile(scenarioPath);assert.equal(createHash('sha256').update(scenario).digest('hex'),approval.maps[variant],'Unapproved probe map');
const writeDiagnostic=process.argv.includes('--write-diagnostic');if(writeDiagnostic)assert.equal(variant,'baseline','Write-path diagnostic is baseline-only');
const output=await mkdtemp('/root/projects/red-homestead-native-reference/ifv-experiments/run-');const commands=join(output,'commands');await mkdir(commands);
const hash=b=>createHash('sha256').update(b).digest('hex');
async function inventory(root){const out=[];async function walk(dir){for(const e of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const p=join(dir,e.name);assert(!e.isSymbolicLink());if(e.isDirectory())await walk(p);else if(e.isFile()){const bytes=await readFile(p);out.push({path:relative(root,p),bytes:bytes.length,sha256:hash(bytes)});}}}await walk(root);return out;}
const originalBefore=await inventory(installation);assert.equal(originalBefore.length,179);assert.equal(originalBefore.find(x=>x.path==='game.exe').sha256,'06f994965ebde56116d5d53b2e8ffb0c999124166ad99032566cc33d7f83ccdb');
const originalInventorySha256=hash(JSON.stringify(originalBefore));
const stockInventory=JSON.parse(await readFile('/root/projects/red-homestead-native-reference/xwis-original-distribution/installation-inventory.json','utf8')).files;
assert.equal(stockInventory.length,179);for(const file of originalBefore)assert.deepEqual(file,stockInventory.find(row=>row.path===file.path),'Original installation inventory mismatch');
let restoreInput=null;
if(process.argv.includes('--restore')||process.argv.includes('--restore-binding')){
  assert(process.argv.includes('--restore')&&process.argv.includes('--restore-binding'),'Cold import requires both genuine backup and binding record');
  const path=resolve(process.argv[process.argv.indexOf('--restore')+1]),bindingPath=resolve(process.argv[process.argv.indexOf('--restore-binding')+1]);
  for(const p of [path,bindingPath]){assert(p.startsWith('/root/projects/red-homestead-native-reference/ifv-experiments/'),'Only M4 private backups');assert.equal(await realpath(p),p,'No redirected backup');}
  const backupSha256=hash(await readFile(path)),binding=validateIfvRestoreBinding(JSON.parse(await readFile(bindingPath,'utf8')),{variant,runtimeSha256:approval.runtimeSha256,scenarioSha256:hash(scenario),originalInventorySha256,backupSha256});restoreInput={path,bindingPath,backupSha256,binding};
}
const immutablePaths=[cpuPath,'/root/projects/red-homestead-native-reference/peace-scenario-inputs/extraction-final/original/ra2.mix/a8548fd9--local.mix/f025a96c--rules.ini','/root/projects/red-homestead-native-reference/peace-scenario-inputs/extraction-final/original/multi.mix/ca3f74ac--mp02t2.map','/root/projects/red-homestead-native-reference/peace-scenario-experiments/input-m0-mcv/ALL01T.MAP','/root/projects/red-homestead-native-reference/peace-scenario-experiments/input-m0-mcv/map-manifest.json',approvalPath,resolve(dirname(scenarioPath),'..','map-manifest.json'),...(restoreInput?[restoreInput.path,restoreInput.bindingPath]:[])];
const immutableBefore=await Promise.all(immutablePaths.map(async path=>{const b=await readFile(path);return {path,bytes:b.length,sha256:hash(b)};}));assert.equal(immutableBefore[1].sha256,'fd1e95cea0306ea78049dc81c8cd816e18c28c496872a1ff02edd50bd082062f');
const report={immutableBefore,approval,variant,writeDiagnostic,originalInventorySha256,restore:restoreInput,scope:'M4 isolated FV weapon slots/passenger/repair and true temporary-backup cold Load; stock outside GI/MTNK weapons remain; not complete peace',scenario:{path:scenarioPath,bytes:scenario.length,sha256:hash(scenario)},startedAt:new Date().toISOString(),originalBefore,originalInventoryMatched:true,runnerSha256:hash(await readFile(fileURLToPath(import.meta.url))),steps:[],console:[],pageErrors:[],externalRequests:[],cleanup:{}};
let server,browser,context,page,failure;let finished=false;let pendingGate=null,exitControl=null,lastSnapshot=null,preSaveSnapshot=null,nativeSaveSnapshot=null;const verifiedGates=new Map();const stop=createIfvStopController();
async function capture(label){stop.check();const state=await page.evaluate(async label=>{const s=await globalThis.__playSnapshot(label);s.audioEvents=globalThis.__weaponAudioEvents?.slice(-200);s.audioCount=globalThis.__weaponAudioEvents?.length;s.fileWriteObservation=globalThis.__ifvFileWriteObservation;return s;},label);lastSnapshot=state;const p=join(output,label+'.json');await writeFile(p,JSON.stringify(state,null,2)+'\n',{flag:'wx'});await page.screenshot({path:join(output,label+'.png')});report.steps.push({label,path:p,at:state.at,page:state.shim?.page,status:state.session?.phase,frames:state.session?.presentedFrames,controls:state.shim?.visibleControls,controlItems:state.controlItems});console.log(JSON.stringify({stage:label,path:p,page:state.shim?.page,status:state.session?.phase,frames:state.session?.presentedFrames}));if(writeDiagnostic&&state.fileWriteObservation?.firstAdmissionFailure){report.firstRejectedWrite=state.fileWriteObservation.firstAdmissionFailure;report.writeDiagnosticStopped=true;finished=true;}if(state.session?.failed||state.session?.phase?.phase==='failed')throw new Error('Native program failed; stop this IFV candidate, never patch runtime');return state;}
const cleanup=createIfvCleanup(()=>({page,context,browser,server}),report.cleanup);
const signalHandlers=new Map(['SIGINT','SIGTERM','SIGHUP'].map(signal=>[signal,()=>{finished=true;stop.request(signal);report.interrupted={signal,at:new Date().toISOString()};}]));
for(const [signal,handler]of signalHandlers)process.on(signal,handler);
try{
  server=await startOriginalValidationServer({port:0,cpuPath,onRequest:req=>(report.httpRequests??=[]).push(req)});report.url=server.url;report.runtime=server.identity;report.hostSources=server.hostSources;report.serverPolicy=server.serverPolicy;assert.equal(report.runtime.runtime.sha256,approval.runtimeSha256,'Runtime differs from parent freeze');assert.deepEqual([...report.hostSources].sort((a,b)=>a.path.localeCompare(b.path)),[...approval.hostSources].sort((a,b)=>a.path.localeCompare(b.path)),'Validation host differs from parent freeze');assert.equal(report.serverPolicy?.hmr,false);assert.equal(report.serverPolicy?.ws,false);assert.equal(report.serverPolicy?.ownedHttpAddress?.address,'127.0.0.1');
  report.fixtureSources=await Promise.all(['browser-build/serve-original.mjs','tests/original-validation/trace-fixture-session.ts','tests/original-validation/peace-fixture-observation.ts','tests/original-validation/peace-weapons-input.ts','tests/original-validation/unarmed-input.ts','tools/create-single-house-scenario.mjs','tools/create-peace-weapon-probe.mjs','tools/create-native-ifv-probe.mjs','tools/create-native-ifv-probe.test.mjs','tests/original-validation/ifv-input.ts','tests/original-validation/ifv-input.test.ts'].map(async path=>({path,sha256:hash(await readFile(join(packageRoot,path)))})));
  stop.check();browser=await chromium.launch(IFV_BROWSER_LAUNCH);stop.check();context=await browser.newContext({serviceWorkers:'block',viewport:{width:1280,height:1000},deviceScaleFactor:1});report.browser=browser.version();
  await context.route('**/*',route=>{const url=route.request().url();if(url.startsWith(server.origin+'/')||url.startsWith('data:')||url.startsWith('blob:'))return route.continue();report.externalRequests.push(url);return route.abort();});
  stop.check();page=await context.newPage();stop.check();page.on('console',m=>{if(report.console.length<500)report.console.push({type:m.type(),text:m.text()});});page.on('pageerror',e=>{report.pageErrors.push(String(e));console.log(JSON.stringify({pageError:String(e)}));});
  await stop.waitFor(page.goto(server.url));await stop.waitFor(page.waitForFunction(()=>document.querySelector('#run')!==null));
  await page.evaluate(installSessionObservation,{srcRoot});await page.evaluate(installPeaceObservation);await page.evaluate(installIfvAudioObservation,{srcRoot});if(writeDiagnostic){await page.evaluate(prepareIfvFileWriteObservation,{srcRoot});report.writeObservation=await page.evaluate(installIfvFileWriteObservation);}
  await page.locator('#scenarioProfile').selectOption('original');report.validationProfile='original + private loose map fixture, not the browser ModPlan profile';await page.locator('#installation').setInputFiles(installation);report.mount=await page.evaluate(appendPrivateScenario,{base64:scenario.toString('base64'),expectedSha256:hash(scenario)});assert.equal(report.mount.selectedFiles,180);await page.locator('#mode').selectOption('temporary');
  if(restoreInput){await page.locator('#restoreTools > summary').click();await page.locator('#backup').setInputFiles(restoreInput.path);await stop.waitFor(page.waitForFunction(()=>!document.querySelector('#run').disabled&&/[1-9]\d* 个 SAV/.test(document.querySelector('#restoreNotice').textContent),{},{timeout:20000}));report.restore.notice=await page.locator('#restoreNotice').textContent();}
  stop.check();await page.locator('#run').click();
  await stop.waitFor(page.waitForFunction(()=>globalThis.__playReady('GUI:SinglePlayer'),{}, {timeout:60000}));await capture('000-main-ready');if(restoreInput){assert.deepEqual(lastSnapshot.identity,restoreInput.binding.nativeIdentity,'Cold native R/I identity differs from saved binding');report.restore.nativeIdentityMatched=true;}
  console.log(JSON.stringify({commands,ready:true}));
  const done=new Set();const deadline=Date.now()+20*60*1000;
  while(!finished&&Date.now()<deadline){
    const names=(await readdir(commands)).filter(x=>/^\d{3}\.json$/.test(x)).sort();
    for(const name of names){if(finished)break;if(done.has(name))continue;const c=JSON.parse(await readFile(join(commands,name),'utf8'));assert(/^[a-zA-Z0-9-]+$/.test(c.label));if(!mayRunBehindIfvGate(pendingGate,c))continue;done.add(name);report.steps.push({command:c});
      try{
        stop.check();requireVerifiedIfvExit(c,exitControl);if(c.readyText)await stop.waitFor(page.waitForFunction(({text,cycle})=>globalThis.__playReady(text,cycle),{text:c.readyText,cycle:c.requireCycle!==false},{timeout:30000}));
        if(c.action==='verdict'){
          for(const label of c.evidence??[])assert(report.steps.some(s=>s.label===label&&s.path),'Verdict evidence was not captured');
          const gate=pendingGate,verdict=applyIfvVerdict(gate,c);report.steps.push({visualVerdict:{...c,pendingGate}});pendingGate=null;
          if(verdict.stop){report.falsified={label:c.label,reason:c.reason};finished=true;}else{
            verifiedGates.set(verdict.verifiedKind,gate.label);if(verdict.exitControl)exitControl=verdict.exitControl;
            const observed=JSON.parse(await readFile(join(output,gate.label+'.json'),'utf8'));
            if(gate.kind==='pre-save-half-health'){assert(verifiedGates.has('engineer-mode'),'Engineer mode must first be actually reviewed');preSaveSnapshot=observed;}
            if(gate.kind==='native-save-complete'){assert(preSaveSnapshot&&verifiedGates.has('engineer-mode'),'Actual half-health Engineer-FV pre-save state required');const newWrites=newNativeSavWrites(preSaveSnapshot.fileWrites,observed.fileWrites);assert(newWrites.length,'No newly written native manual SAV after pre-save state');nativeSaveSnapshot=observed;report.nativeSave={before:preSaveSnapshot.label,after:observed.label,newWrites,evidence:[preSaveSnapshot.label,verifiedGates.get('engineer-mode'),gate.label,...c.evidence]};}
            if(gate.kind==='native-load-complete'){assert(restoreInput&&report.restore.nativeIdentityMatched,'A genuine bound cold backup import is required before Load verdict');report.restore.originalLoadReviewed=true;}
            if(gate.kind==='repair-complete'&&restoreInput)assert(report.restore.originalLoadReviewed,'Cold repair cannot stand in for actual original Load verification');
          }
        }else if(c.action==='click'||c.action==='move'){
          const target=await page.evaluate(ifvProbePoint,c);
           report.steps.push({input:target});await page.locator('#gameCanvas').focus();
           try{if(c.modifier){assert.equal(c.modifier,'Control');await page.keyboard.down('ControlLeft');await page.mouse.move(target.point.x,target.point.y);await stop.wait(500);await capture(c.label+'-modifier-held');}
              stop.check();if(c.action==='move')await page.mouse.move(target.point.x,target.point.y);else await page.mouse.click(target.point.x,target.point.y,{button:c.button??'left',clickCount:c.clickCount??1,delay:80});if(c.modifier)await stop.wait(500);
            }finally{if(c.modifier)await page.keyboard.up('ControlLeft');}
        }else if(c.action==='text'){assert(typeof c.text==='string'&&/^[\x20-\x7e]{1,64}$/.test(c.text),'Bounded native UI save-name text only');await page.locator('#gameCanvas').focus();await page.keyboard.type(c.text,{delay:40});
        }else if(c.action==='key'){await page.locator('#gameCanvas').focus();if(c.holdMs){assert(Number.isFinite(c.holdMs)&&c.holdMs>0&&c.holdMs<=3000);await page.keyboard.down(c.key);try{await stop.wait(c.holdMs);}finally{await page.keyboard.up(c.key);}}else await page.keyboard.press(c.key);}
        else if(c.action==='host'){
          assert(['#pause','#stop','#export'].includes(c.selector));
          if(c.selector==='#export'){
            assert(nativeSaveSnapshot&&report.nativeSave,'Native Save completion, new SAV write, Engineer mode and half-health pre-save must be reviewed before export');
            const [download]=await stop.waitFor(Promise.all([page.waitForEvent('download',{timeout:20000}),page.locator('#export').click()]));const suggested=download.suggestedFilename();assert(/^[a-zA-Z0-9_.-]+$/.test(suggested));
            const path=join(output,'exported-'+suggested);assert(!(report.downloads??[]).some(x=>x.path===path),'Do not overwrite an earlier backup');await stop.waitFor(download.saveAs(path));const backupSha256=hash(await readFile(path));
            const binding={schemaVersion:1,scope:'m4-ifv-probe',variant,profile:'original-loose-map',writeMode:'temporary-export-import',runtimeSha256:approval.runtimeSha256,scenarioSha256:hash(scenario),originalInventorySha256,backupSha256,nativeIdentity:nativeSaveSnapshot.identity,saveEvidence:report.nativeSave.evidence};assert.equal(binding.nativeIdentity.runtime.sha256,approval.runtimeSha256);
            const bindingPath=path+'.binding.json';await writeFile(bindingPath,JSON.stringify(binding,null,2)+'\n',{flag:'wx',mode:0o600});(report.downloads??=[]).push({path,backupSha256,bindingPath,binding});
          }else{await page.locator(c.selector).click();if(c.selector==='#stop'){finished=true;report.stopCommand=c.label;break;}}
        }
        else if(c.action==='stop'){finished=true;report.stopCommand=c.label;break;}
        else assert.equal(c.action,'observe');
        if(c.samples){assert(Number.isSafeInteger(c.samples)&&c.samples>0&&c.samples<=120);for(let i=1;i<=c.samples;i++){await stop.wait(Math.min(10000,c.intervalMs??1000));await capture(c.label+'-sample-'+String(i).padStart(3,'0'));}}
         if(c.waitMs)await stop.wait(Math.min(120000,c.waitMs));
        await capture(c.label);
         if(c.gateKind){pendingGate=createIfvVisualGate(c);console.log(JSON.stringify({pendingIfvVisualGate:pendingGate,continueRequires:'Actual UI/passenger/health/save/load evidence; falsified stops candidate'}));}
      }catch(e){if(e instanceof IfvStopRequested){report.steps.push({label:c.label,interrupted:true,reason:e.reason});finished=true;}else{report.steps.push({label:c.label,error:String(e)});console.log(JSON.stringify({commandError:c.label,error:String(e)}));try{await capture(c.label+'-error');}catch{}failure=e;finished=true;}}
    }
    if(!finished)await stop.wait(300);
  }
  report.pendingGate=pendingGate;report.verifiedGates=Object.fromEntries(verifiedGates);report.exitControl=exitControl;report.deadlineReached=!finished;
}catch(e){if(e instanceof IfvStopRequested){report.interrupted??={reason:e.reason,at:new Date().toISOString()};}else{failure=e;report.error=e.stack??String(e);if(page)try{await capture('fatal');}catch{}} }
finally{try{await cleanup();}catch(e){failure??=e;report.cleanup.error=String(e);}try{await server?.assertUnchanged();report.sourceUnchanged=true;report.immutableAfter=await Promise.all(immutablePaths.map(async path=>{const b=await readFile(path);return {path,bytes:b.length,sha256:hash(b)};}));assert.deepEqual(report.immutableAfter,immutableBefore);report.immutableUnchanged=true;if(report.fixtureSources){report.fixtureAfter=await Promise.all(report.fixtureSources.map(async f=>({path:f.path,sha256:hash(await readFile(join(packageRoot,f.path)))})));assert.deepEqual(report.fixtureAfter,report.fixtureSources);}assert.equal(hash(await readFile(fileURLToPath(import.meta.url))),report.runnerSha256);report.fixtureUnchanged=true;assert(!(report.httpRequests??[]).some(r=>/\.(?:exe|mix|map|sav|ini)(?:\?|$)/i.test(r.url)),'Original file HTTP request');report.originalAfter=await inventory(installation);assert.deepEqual(report.originalAfter,originalBefore);report.originalUnchanged=true;assert.equal(hash(await readFile(scenarioPath)),hash(scenario));report.derivedUnchanged=true;assert.equal(report.externalRequests.length,0);}catch(e){failure??=e;report.integrityError=String(e);}for(const [signal,handler]of signalHandlers)process.removeListener(signal,handler);report.finishedAt=new Date().toISOString();await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({report:join(output,'report.json'),cleanup:report.cleanup}));}
if(failure)throw failure;
