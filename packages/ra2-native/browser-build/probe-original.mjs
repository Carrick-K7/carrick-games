// SPDX-License-Identifier: GPL-3.0-or-later
// Opt-in private original-program observation. This runner never certifies ownership,
// pristine-retail identity, game compatibility or a successful peaceful experience.
import { mkdir,mkdtemp,readFile,realpath,writeFile } from 'node:fs/promises';
import { resolve,dirname,isAbsolute,join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { chromium } from '@playwright/test';
import { startOriginalValidationServer } from './serve-original.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const input=process.env.RA2_INSTALL_DIR;
const extraObservationMs=Number(process.env.RA2_OBSERVE_EXTRA_MS??0);
if(!Number.isSafeInteger(extraObservationMs)||extraObservationMs<0||extraObservationMs>240000)throw new Error('Extra observation must be 0..240000ms');
if(process.env.RA2_RUN_ORIGINAL!=='1'||!input||!isAbsolute(input))throw new Error('Explicit RA2_RUN_ORIGINAL=1 and absolute RA2_INSTALL_DIR are required; no game data download/fallback occurs here');
const installation=await realpath(input);if(installation!==input||installation.startsWith(root+'/'))throw new Error('Keep original installation outside the source package');
const exe=await readFile(join(installation,'game.exe'));
const exeSha256=createHash('sha256').update(exe).digest('hex');
const artifacts=join(root,'tests/original-validation/artifacts');await mkdir(artifacts,{recursive:true});
const output=await mkdtemp(join(artifacts,'run-'));let server,browser,context;
const report={scope:'Private supplied-original-program launch observation; not completed RA2/peaceful-gameplay acceptance or entitlement verification',installation,executableSha256:exeSha256,executableBytes:exe.length,startedAt:new Date().toISOString(),url:null,browser:null,statuses:[],console:[],pageErrors:[],externalRequests:[],requests:[],screenshots:[],cleanup:{browserClosed:false,serverClosed:false}};
let failure;
try{
  server=await startOriginalValidationServer({port:0,onRequest:request=>report.requests.push(request)});report.url=server.url;report.runtimeIdentity=server.identity;console.log('Original-program observation URL:',server.url);
  browser=await chromium.launch({headless:true});report.browser=browser.version();context=await browser.newContext({viewport:{width:1280,height:900},deviceScaleFactor:1});
  await context.route('**/*',route=>{const url=route.request().url();if(url.startsWith(server.origin+'/')||url.startsWith('data:')||url.startsWith('blob:'))return route.continue();report.externalRequests.push(url);return route.abort();});
  const page=await context.newPage();page.on('console',message=>{if(report.console.length<400)report.console.push({type:message.type(),text:message.text()});});page.on('pageerror',error=>report.pageErrors.push(String(error)));
  await page.goto(server.url);await page.waitForFunction(hash=>document.querySelector('#identity')?.textContent?.includes(hash),server.identity.runtime.sha256);
  await page.evaluate(()=>{globalThis.__observedNativeStatuses=[];const target=document.querySelector('#status');new MutationObserver(()=>globalThis.__observedNativeStatuses.push({time:performance.now(),text:target.textContent,error:target.dataset.error})).observe(target,{childList:true,subtree:true,characterData:true,attributes:true});});
  await page.locator('#installation').setInputFiles(installation);report.selected=await page.locator('#selection').textContent();await page.locator('#run').click();
  await page.waitForFunction(()=>document.querySelector('#status')?.getAttribute('data-error')==='true'||document.querySelector('#gameCanvas')?.getAttribute('data-game-running')==='true',{},{timeout:180000});
  if(process.env.RA2_MENU_SMOKE==='1'){
    const menuStart=Date.now();
    await page.evaluate(async()=>{const m=await import('/entry.ts');globalThis.__nativeObservedSnapshot=m.nativeValidationSnapshot;});
    await page.waitForFunction(()=>{const s=globalThis.__nativeObservedSnapshot();return s.shellPage==='GUI:MainMenu'&&s.presentedFrames>=3&&!!s.frameSize;},{},{timeout:180000});
    report.mainMenuReadyAfterRunWaitMs=Date.now()-menuStart;
    report.mainMenuSnapshot=await page.evaluate(async()=>{const m=await import('/entry.ts');return m.nativeValidationSnapshot();});
    const mainShot=join(output,'native-main-menu.png');await page.screenshot({path:mainShot});report.screenshots.push(mainShot);
    const target=await page.evaluate(async()=>{
      const m=await import('/entry.ts'),s=m.nativeValidationSnapshot(),r=document.querySelector('#gameCanvas').getBoundingClientRect(),f=s.frameSize;
      if(!f||f.width!==800||f.height!==600)throw new Error('Unreviewed native menu layout; refuse guessed click: '+JSON.stringify(f));
      const scale=Math.min(r.width/f.width,r.height/f.height);
      return {x:r.left+(r.width-f.width*scale)/2+716*scale,y:r.top+(r.height-f.height*scale)/2+220*scale};
    });
    await page.mouse.click(target.x,target.y);
    await page.waitForFunction(()=>{const s=globalThis.__nativeObservedSnapshot();return !!s.shellPage&&s.shellPage!=='GUI:MainMenu';},{},{timeout:30000});
    report.afterSinglePlayerClick=await page.evaluate(async()=>{const m=await import('/entry.ts');return m.nativeValidationSnapshot();});
    const nextShot=join(output,'native-single-player-menu.png');await page.screenshot({path:nextShot});report.screenshots.push(nextShot);
  }
  for(const [index,delay]of [0,10000,30000,...(extraObservationMs?[extraObservationMs]:[])].entries()){
    if(delay)await page.waitForTimeout(delay);
    const state=await page.evaluate(()=>({status:document.querySelector('#status')?.textContent,error:document.querySelector('#status')?.getAttribute('data-error'),running:document.querySelector('#gameCanvas')?.getAttribute('data-game-running'),nativeStatuses:globalThis.__observedNativeStatuses}));
    state.observation=await page.evaluate(async()=>{const module=await import('/entry.ts');return module.nativeValidationSnapshot();});
    report.statuses.push(state);console.log(JSON.stringify({index,status:state.status,running:state.running,frames:state.observation.presentedFrames}));
    const screenshot=join(output,`observed-${index}.png`);await page.screenshot({path:screenshot});report.screenshots.push(screenshot);
    if(state.error==='true'||state.running!=='true')break;
  }
  if(await page.locator('#stop').isEnabled())await page.locator('#stop').click();
  await page.waitForFunction(()=>document.querySelector('#gameCanvas')?.getAttribute('data-game-running')==='false',{}, {timeout:20000});
  report.finalStatus=await page.locator('#status').textContent();await server.assertUnchanged();
}catch(error){failure=error;report.failure=String(error);}
finally{
  try{await context?.close();await browser?.close();report.cleanup.browserClosed=true;}catch(error){report.cleanupError=String(error);failure??=error;}
  try{await server?.close();report.cleanup.serverClosed=true;}catch(error){report.cleanupError=String(error);failure??=error;}
  report.finishedAt=new Date().toISOString();await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');console.log('Observation report:',join(output,'report.json'));
}
if(failure)throw failure;
