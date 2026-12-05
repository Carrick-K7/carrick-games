/** Manual frozen-release inspection. Use the shared host browser lock. Reads only the supplied
 * descriptor + inventoried release; never starts a server, resolves current dev source, builds,
 * changes the house, swaps a material or replaces the renderer. Tested in software Chromium. */
import {chromium} from '@playwright/test';
import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const [origin,version,revision,entry,descriptor,output,selection]=process.argv.slice(2), delta=selection==='--delta';
assert(output && /^[\da-f]{40}$/.test(revision) && [entry,descriptor].every(s=>/^[\da-f]{64}$/.test(s)),'Pass origin version revision entrySHA descriptorSHA output');
if(existsSync('/usr/local/bin/vps-browser-lock'))assert.equal(process.env.VPS_BROWSER_LOCK_HELD,'1','Use the host browser lock');
const sha=b=>createHash('sha256').update(b).digest('hex'),base=new URL(`/games/villa/${version}/${revision}/`,origin).href;
async function get(url){const r=await fetch(url,{cache:'no-store',redirect:'error'});assert.equal(r.status,200,url);return Buffer.from(await r.arrayBuffer());}
const spec=await get(base+'game.json');assert.equal(sha(spec),descriptor);const d=JSON.parse(spec);assert.deepEqual([d.id,d.version,d.apiVersion,d.revision,d.files[d.entry]],['villa',version,1,revision,entry]);
const files=new Map();for(const [path,h] of Object.entries(d.files)){const url=new URL(path,base).href;assert(url.startsWith(base));const b=await get(url);assert.equal(sha(b),h,path);files.set(url,b);}
await mkdir(output,{recursive:true});const errors=[],report={pin:{origin,version,revision,entry,descriptor,inventory:files.size},observations:[],errors};
const host=new URL('/__landing-book-visit',origin).href;
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const shelf=(low,u,h,v)=>{const yaw=low?-5*Math.PI/6:Math.PI,c=Math.cos(yaw),s=Math.sin(yaw);return [(low?8.22:5.85)+c*u+s*v,3.6+h,(low?3.25:3.68)-s*u+c*v];};
try {for(const phone of [false,true]){
  const viewport=phone?{width:320,height:568}:{width:1168,height:657};
  const context=await browser.newContext({viewport,deviceScaleFactor:1,locale:'zh-CN',timezoneId:'Asia/Shanghai',isMobile:phone,hasTouch:phone,serviceWorkers:'block'});
  try {const page=await context.newPage();page.setDefaultTimeout(70000);page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/three\.|shader|webgl/i.test(m.text()))errors.push(m.text());});
    await page.route('**/*',r=>{const url=r.request().url();if(url===host)return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><style>html,body{margin:0;width:100%;height:100%}#gameApp{position:absolute;inset:0;pointer-events:none}#gameApp>*{pointer-events:auto}#gameCanvas{display:block;width:100%;height:100%}</style><main id="gameApp"><canvas id="gameCanvas" tabindex="0"></canvas></main>'});
      if(!files.has(url)){errors.push('Uninventoried request: '+url);return r.abort();}return r.fulfill({body:files.get(url),contentType:url.endsWith('.js')?'text/javascript':url.endsWith('.webp')?'image/webp':url.endsWith('.svg')?'image/svg+xml':url.endsWith('.png')?'image/png':'application/octet-stream'});});
    await page.clock.setFixedTime('2026-06-18T12:00:00+08:00');await page.goto(host);
    const ready=await page.evaluate(async({base,url,version,viewport})=>{
      const m=await import(url);if(m.id!=='villa'||m.version!==version||m.apiVersion!==1)throw Error('Wrong entry');
      const canvas=document.querySelector('#gameCanvas'),g=m.create({canvas,logicalWidth:viewport.width,logicalHeight:viewport.height,isDarkTheme:()=>false,isZhLang:()=>true,isPixelMode:()=>false,getRecord:()=>null,reportScore(){},requestShellRender(){},assetUrl:p=>new URL(p,base).href});
      g.setViewport({...viewport,dpr:1,safeArea:{top:0,bottom:0,left:0,right:0}});g.prepare();g.start();cancelAnimationFrame(g.animationId);g.audio.setEnabled(false);canvas.focus();
      const s=g.scene,results=await Promise.all([s.roomSwatches.ready,s.groundSwatches.ready,s.surveyedSun.ready,s.roomMirrors.ready]);
      for(const dict of results.slice(0,3))if(!dict||Object.values(dict).some(v=>v!=='decoded'))throw Error('Undecoded surface '+JSON.stringify(dict));
      if(Object.values(s.roomMirrors.states).some(v=>v!=='decoded'))throw Error('Undecoded mirror plate');
      const root=s.scene.getObjectByName('villa-landing-library'),mesh=root?.getObjectByName('landing-library/editions');if(!mesh||!s.lowSpec||mesh.material.map.image.data.length!==1200*512*4)throw Error('Missing original cloth, fixed model, or software renderer');
      const tick=n=>{for(let i=0;i<n;i++)g.update(.05);};
      const walk=(x,z)=>{for(let i=0;i<400;i++){const dx=x-g.position.x,dz=z-g.position.z,l=Math.hypot(dx,dz);if(l<.008)return;const old={...g.position};g.yaw=Math.atan2(-dx,-dz);g.pitch=0;g.keys.add('w');g.update(Math.min(.05,l/2.75));g.keys.delete('w');if(Math.hypot(g.position.x-old.x,g.position.z-old.z)<.0001)throw Error('Blocked walk '+JSON.stringify({x,z,old}));}throw Error('Walk did not arrive');};
      window.bookVisit={g,s,walk,tick};return {indoor:results[0],estate:results[1],light:results[2],mirrors:s.roomMirrors.states,software:s.lowSpec,touch:g.touchMode};
    },{base,url:base+d.entry,version,viewport});assert.equal(ready.touch,phone);report.observations.push({phone,ready});
    await page.keyboard.press('h');await page.evaluate(()=>{const {g,tick,walk}=bookVisit;tick(14);for(const [x,z]of [[.04,1.42],[.04,-6.22],[2.06,-6.22],[2.06,.84]])walk(x,z);if(Math.abs(g.position.y-3.6)>.01)throw Error('No stair arrival');});
    const shot=async(id,feet,aim,crouch=false)=>{
      const result=await page.evaluate(({id,feet,aim,crouch})=>{
        const {g,s,walk,tick}=bookVisit;walk(feet[0],feet[2]);if(crouch!==g.motion.crouched){g.activate('crouch');tick(15);}
        if(Math.abs(g.position.y-feet[1])>.02||!g.canFit(crouch?1.05:1.75))throw Error('No support '+id);
        const height=crouch?.90:1.65;g.yaw=Math.atan2(g.position.x-aim[0],g.position.z-aim[2]);g.pitch=Math.max(-1.14,Math.min(1.14,Math.atan2(aim[1]-g.position.y-height,Math.hypot(aim[0]-g.position.x,aim[2]-g.position.z))));
        const frame=s.renderer.info.render.frame;s.invalidateCameraFrame();g.renderFrame();const eye=s.camera.position;
        if(s.cachedTime!==g.time||s.readback?.pending||s.renderer.info.render.frame<=frame||s.camera.fov!==64||Math.hypot(eye.x-g.position.x,eye.y-height-g.position.y,eye.z-g.position.z)>.002)throw Error('Stale eye '+id);
        return {id,feet:{...g.position},eye:eye.toArray(),pitch:g.pitch,frame:s.renderer.info.render.frame,callCount:s.renderer.info.render.calls,raster:[s.cachedFrame.width,s.cachedFrame.height],target:g.hotspot()?.id,png:s.cachedFrame.toDataURL().split(',')[1]};
      },{id,feet,aim,crouch});const {png,...obs}=result,b=Buffer.from(png,'base64');await writeFile(join(output,id+'.png'),b);report.observations.push({...obs,sha256:sha(b)});console.log(id,obs.raster,obs.target||'');
    };
    async function browse(id,names,english=false){
      if(phone){const button=page.locator('button[data-villa-use]');assert(await button.isVisible());await button.tap();}else{await page.keyboard.press('e');}
      const dialog=page.locator(`dialog[data-villa-landing-shelf="landing-shelf-${id}"]`);await dialog.waitFor({state:'visible'});
      assert.deepEqual(await dialog.locator('h2').allTextContents(),names);const closed=dialog.getByRole('button',{name:english?'Close':'合上'});assert(await closed.evaluate(e=>e===e.ownerDocument.activeElement));
      const details=await dialog.locator('li').allTextContents();const overflow=await dialog.evaluate(d=>[d.scrollWidth,d.clientWidth,d.querySelector('ol').scrollHeight,d.querySelector('ol').clientHeight]);assert(overflow[0]<=overflow[1]+1);
      const photo=`${phone?'phone':'desktop'}-list-${id}.png`;await page.screenshot({path:join(output,photo)});
      if(phone)await closed.tap();else await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
      const after=await page.evaluate(()=>({locked:!!document.pointerLockElement,focus:document.activeElement===bookVisit.g.canvas?'canvas':document.activeElement?.matches('[data-villa-use]')?'use':document.activeElement?.tagName}));
      assert.equal(after.locked,false);assert(['canvas','use'].includes(after.focus),'No reachable invoker after native dismissal: '+JSON.stringify(after));
      report.observations.push({photo,open:phone?'trusted native Use tap':'trusted E',close:phone?'native close tap':'Escape',after,details,overflow});
    }
    if(delta){
      if(!phone){
        await page.evaluate(()=>{bookVisit.walk(2.06,1.52);bookVisit.walk(6.81,1.52);});
        await shot('both-presses-at-the-turn',[6.81,3.6,1.52],[6.97,4.52,3.51]);
        await shot('verse-whole-case',shelf(false,0,0,1.56),shelf(false,0,.85,.12));
        await shot('verse-home-bindings',shelf(false,.072,0,.66),shelf(false,.072,.936,.163),true);
        await browse('verse',['唐诗三百首','诗经','论语','浮生六记','声律启蒙']);
        await shot('verse-bookmark-and-primer',shelf(false,.18,0,.65),shelf(false,.18,.553,.12),true);
      }
      await page.evaluate(()=>{bookVisit.walk(6.66,1.88);bookVisit.walk(7.81,2.18);});
      if(!phone)await shot('field-whole-case',shelf(true,0,0,1.35),shelf(true,0,.64,.12),true);
      else{
        await shot('phone-fabre-seven-to-ten',shelf(true,-.257,0,.70),shelf(true,-.257,.320,.164),true);
        await browse('field',['瓦尔登湖','昆虫记','绿山墙的安妮','小王子','小妇人']);
      }
      await page.evaluate(()=>bookVisit.g.destroy());continue;
    }
    if(!phone)await shot('hall-from-stair',[2.06,3.6,.84],[6.89,4.80,3.5]);
    await page.evaluate(()=>{bookVisit.walk(4.55,1.65);bookVisit.walk(4.55,-4.18);});
    if(!phone)await shot('hall-from-lift',[4.55,3.6,-4.18],[6.89,4.80,3.5]);
    await page.evaluate(()=>{bookVisit.walk(4.55,1.72);bookVisit.walk(5.86,2.15);});
    if(!phone){await shot('verse-reader',shelf(false,0,0,.82),shelf(false,0,1.30,.145));await browse('verse',['唐诗三百首','诗经','论语','浮生六记','声律启蒙']);}
    await shot(`${phone?'phone':'desktop'}-verse-spines`,shelf(false,-.35,0,.55),shelf(false,-.35,1.31,.164));
    if(phone)await browse('verse',['唐诗三百首','诗经','论语','浮生六记','声律启蒙']);
    await shot(`${phone?'phone':'desktop'}-verse-primer`,shelf(false,.18,0,.58),shelf(false,.18,.554,.138),true);
    if(!phone)await shot('verse-home-bindings',shelf(false,.074,0,.62),shelf(false,.074,.931,.166),true);
    await page.evaluate(()=>{bookVisit.walk(6.60,2.23);bookVisit.walk(7.80,2.26);});
    if(!phone){await shot('field-reader',shelf(true,0,0,.84),shelf(true,0,.976,.148));await browse('field',['瓦尔登湖','昆虫记','绿山墙的安妮','小王子','小妇人']);}
    await shot(`${phone?'phone':'desktop'}-field-spines`,shelf(true,.205,0,.57),shelf(true,.205,.968,.175),true);
    if(phone)await browse('field',['瓦尔登湖','昆虫记','绿山墙的安妮','小王子','小妇人']);
    await shot(`${phone?'phone':'desktop'}-field-fabre`,shelf(true,-.255,0,.57),shelf(true,-.255,.596,.166),true);
    if(!phone)await shot('field-lower-volumes',shelf(true,-.254,0,.71),shelf(true,-.254,.310,.166),true);
    await page.evaluate(()=>bookVisit.g.destroy());
  }finally{await context.close();}
}assert.deepEqual(errors,[]);
}finally{await browser.close();await writeFile(join(output,'photos.json'),JSON.stringify(report,null,2)+'\n');}
