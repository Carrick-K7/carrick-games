/** Optional manual QA, never a CI golden or a runtime import. No build/server or image editing.
 * From the repo root (Playwright Chromium installed): node games/villa/tests/silver-summit-study.mjs before
 * VILLA_AUDIT_BASE=http://127.0.0.1:8384 VILLA_AUDIT_VERSION="$V" VILLA_AUDIT_REVISION="$REV" \
 *   VILLA_AUDIT_ENTRY_SHA256="$ENTRY_SHA" node games/villa/tests/silver-summit-study.mjs candidate
 * node games/villa/tests/silver-summit-study.mjs compare candidate  # offline; requires ffmpeg and a CJK font
 * For public: use the independently verified published pins, https://games.carrick7.com and `public`, then
 * `compare public`. Public checks live catalog assignment at both ends. `measure before` gives a quick baseline.
 * Each capture/its sheets are archived by digest; current sheets are also in ../test-results/silver-summits/.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { retreatViews } from './retreat-views.mjs';

const root=fileURLToPath(new URL('../test-results/silver-summits/',import.meta.url));
const before={version:'1.18.0',revision:'5058bd29d1c0b4ca32135e19dbe176d7b75d93fb',entrySha256:'5e70066b5a204e3350f386c77b78d5a4a3d03e1481b6709961b30a8e8280350e'};
const publicOrigin='https://games.carrick7.com', sha=b=>createHash('sha256').update(b).digest('hex');
const record=(dir,name,value)=>writeFile(path.join(dir,name),JSON.stringify(value,null,2)+'\n');
const stations=['alpenglow-roof','alpenglow-north-bank','willow-scenic-pass'].map(k=>{const p=retreatViews.find(v=>v[0]===k);assert(p);return p;});
const climates=[['evening','clear'],['day','clear'],['night','clear'],['evening','rain']];
const viewport={width:960,height:600}; // same visitor lens as map-audit; sampled at full logical size for the inspection plates
const mode=process.argv[2];

async function response(url){
  const r=await fetch(url,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(60000)});
  assert.equal(r.status,200,url);assert.equal(r.url,url);
  return {body:Buffer.from(await r.arrayBuffer()),contentType:r.headers.get('content-type')};
}
async function release(kind){
  const env=process.env;if(kind==='candidate')assert(env.VILLA_AUDIT_BASE,'Supply the existing candidate preview origin');
  const url=new URL(env.VILLA_AUDIT_BASE??publicOrigin),origin=url.origin;
  assert(url.href===origin+'/'&&(origin===publicOrigin||/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(origin)),'Supply an origin only: production or an existing loopback preview');
  if(kind==='public')assert.equal(origin,publicOrigin,'A preview is not public evidence');
  const pins=kind==='before'?before:{version:env.VILLA_AUDIT_VERSION,revision:env.VILLA_AUDIT_REVISION,entrySha256:env.VILLA_AUDIT_ENTRY_SHA256};
  assert(/^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/.test(pins.version)&&/^[a-f0-9]{40}$/.test(pins.revision)&&/^[a-f0-9]{64}$/.test(pins.entrySha256),'Supply independent version, full revision and entry SHA-256');
  if(kind!=='before')assert.notEqual(pins.entrySha256,before.entrySha256,'Candidate and retained BEFORE have the same entry');
  const base=`${origin}/games/villa/${pins.version}/${pins.revision}/`,descriptor=base+'game.json';
  const {body:raw,contentType}=await response(descriptor),d=JSON.parse(raw);assert.match(contentType,/application\/json/i);
  assert(d.kind==='game'&&d.schemaVersion===1&&d.apiVersion===1&&d.meta?.id==='villa'&&d.id==='villa'&&d.version===pins.version&&d.revision===pins.revision&&d.entry==='entry.js'&&d.files[d.entry]===pins.entrySha256,'Wrong immutable release descriptor');
  const entry=base+d.entry,cache=new Map();
  async function asset(url){
    assert(url.startsWith(base),'Off-release resource: '+url);const key=url.slice(base.length);assert(Object.hasOwn(d.files,key),'Uninventoried resource: '+key);
    if(!cache.has(url))cache.set(url,response(url).then(a=>{assert.equal(sha(a.body),d.files[key],key);return a;}));return cache.get(url);
  }
  async function activeCatalog(){if(kind!=='public')return null;
    const {body}=await response(origin+'/games/index.json'),c=JSON.parse(body),g=c.games?.filter(v=>v.id==='villa');
    assert(c.schemaVersion===1&&c.apiVersion===1&&g?.length===1&&g[0].version===pins.version&&g[0].revision===pins.revision&&g[0].apiVersion===1&&origin+g[0].entry===entry&&origin+g[0].assetBase===base,'Pinned Villa is not the currently published catalog entry');
    return {generation:c.generation??null,catalogSha256:sha(body),version:g[0].version,revision:g[0].revision,entry:g[0].entry};
  }
  const catalogAtStart=await activeCatalog();await asset(entry);return {entry,base,asset,cache,origin,activeCatalog,catalogAtStart,identity:{id:d.id,apiVersion:d.apiVersion,...pins,entry,descriptor,descriptorSha256:sha(raw)}};
}

// Browser code runs only in the isolated manual host. No checked-in production JS is imported.
async function mount({entry,base,version,width,height,topologyOnly}){
  const abi=await import(entry);if(abi.id!=='villa'||abi.apiVersion!==1||abi.version!==version)throw Error('Wrong loaded ABI');
  const g=abi.create({canvas:document.querySelector('canvas'),logicalWidth:width,logicalHeight:height,isDarkTheme:()=>false,isZhLang:()=>true,isPixelMode:()=>false,getRecord:()=>null,reportScore(){},requestShellRender(){},assetUrl:p=>new URL(p,base).href});
  if(topologyOnly)g.init();else {await g.prepare();g.start();cancelAnimationFrame(g.animationId);}
  g.audio.setEnabled(false);window.summitGame=g;
  const s=g.scene,gl=s.renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info'),gpu=info&&gl.getParameter(info.UNMASKED_RENDERER_WEBGL);
  if(!s.lowSpec||!/swiftshader/i.test(gpu)||gl.isContextLost())throw Error('Expected a live SwiftShader world');
  const decoded={};for(const [id,keys] of [['groundSwatches',['gravel','timber','turf']],['surveyedSun',['sun','contact']],['roomSwatches',['limestone','oak','plaster']],['roomMirrors',['master','dressing','ensuite','bath','gym']]]){
    const h=s[id],ready=await h.ready;decoded[id]=Object.fromEntries(keys.map(k=>[k,(h.states??ready)[k]]));
    if(Object.values(decoded[id]).some(x=>x!=='decoded'))throw Error('Missing release art: '+JSON.stringify(decoded));
  }
  const digest=async a=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(a.buffer,a.byteOffset,a.byteLength))),v=>v.toString(16).padStart(2,'0')).join('');
  const topology=[];for(const o of s.scene.getObjectByName('alpine-divide').children.filter(o=>o.isMesh)){
    const p=o.geometry.getAttribute('position'),ix=o.geometry.index;topology.push({name:o.name,positions:p.count,indices:ix.count,positionSha256:await digest(p.array),indexSha256:await digest(ix.array)});
  }
  const framesAtMount=s.renderer.info.render.frame;if(topologyOnly&&framesAtMount!==0)throw Error('A checksum-only inspection must not draw');
  return {gpu,decoded,topology,framesAtMount,abi:{id:abi.id,version:abi.version,apiVersion:abi.apiVersion}};
}
function climate([time,weather]){
  const g=window.summitGame;g.init();g.activate('terminal');
  const root=g.terminal.element;root.querySelector('[data-villa-terminal-tab="weather"]').click();
  root.querySelector(`button[data-villa-time="${time}"]`).click();root.querySelector(`button[data-villa-weather="${weather}"]`).click();g.setTerminal(false);
  for(let i=0;i<260;i++)g.update(.05); // normal home transition to its exact endpoint; same clock in all conditions
  const h=g.state.home;if(h.timeOfDay!==time||h.weather!==weather||h.darkness!==({day:0,evening:.43,night:1})[time]||h.rain!==Number(weather==='rain'))throw Error('Time/weather did not settle');
}
function photograph({pose,width,height}){
  const g=window.summitGame,s=g.scene,cam=s.camera,r=s.renderer,[name,x,y,z,tx,tz,pitch,driver]=pose;
  const check=(v,msg)=>{if(!v)throw Error(name+': '+msg);};
  const support=g.supportAt(x,z,y,1.75);check(support!==null,'no walking support');
  g.position={x,y:support,z};g.eyeY=support;g.yaw=Math.atan2(x-tx,z-tz);g.pitch=pitch;g.transition=null;
  Object.assign(g.motion,{offset:0,velocity:0,crouched:false,stance:0});check(g.canFit(1.75),'blocked standing body');
  let flight=null;
  if(driver==='flight-tour'){
    g.interact();check(g.state.seated==='plane','normal Use failed to board');g.transition=null;g.toggleFlightAP();
    const f=g.state.flight;let steps=0;while(steps<4500&&!(f.phase==='scenic'&&f.leg===5&&f.x<61)){g.update(.05);steps++;}
    check(f.airborne&&f.autopilot&&f.phase==='scenic'&&f.leg===5&&f.x<61,'not on the scenic AP leg');
    g.yaw=0;g.pitch=pitch;flight={steps,simulationStep:.05,phase:f.phase,leg:f.leg,airborne:f.airborne,autopilot:f.autopilot,flights:f.flights,position:[f.x,f.y,f.z],heading:f.heading,pitch:f.pitch,bank:f.bank};
  }
  const fr=r.info.render.frame; s.invalidateCameraFrame();g.renderFrame();
  check(s.cachedTime===g.time&&r.info.render.frame>fr&&!s.readback?.pending,'stale primary frame');
  const eye=g.view(),camera=cam.position.toArray();check(Math.abs(camera[0]-eye.x)<1e-7&&Math.abs(camera[1]-eye.y-eye.eyeHeight)<1e-7&&Math.abs(camera[2]-eye.z)<1e-7&&Math.abs(cam.rotation.x-eye.pitch)<1e-7&&Math.abs(cam.rotation.y-eye.yaw)<1e-7,'not the actual visitor eye');
  const native=s.cachedFrame,initial=[r.domElement.width,r.domElement.height],png=c=>c.toDataURL('image/png').split(',')[1];
  const range=s.scene.getObjectByName('alpine-divide'),meshes=[];range?.traverse(o=>{if(o.isMesh)meshes.push(o);});check(meshes.length&&meshes.every(o=>o.visible&&!Array.isArray(o.material)),'missing independent range geometry');
  const c=document.createElement('canvas');c.width=width;c.height=height;const ctx=c.getContext('2d',{willReadFrequently:true});
  const copy=()=>{s.drawWorld(cam);ctx.drawImage(r.domElement,0,0);};
  const mats=new Map(meshes.map(o=>[o,o.material])),tags=new Map();
  // Two diagnostic draws AFTER the real photo, identical camera, depth, windscreen, foreground and time.
  // Differential codes retain partial/translucent occlusion. R = visible range above 60 world metres;
  // G = any visible contribution from this range, including its grassy foot; neither includes sky.
  function tag(original,on){
    const m=original.clone();m.onBeforeCompile=(sh,rr)=>{
      original.onBeforeCompile.call(original,sh,rr);const end='#include <dithering_fragment>';
      check(sh.fragmentShader.includes(end)&&sh.vertexShader.includes('#include <project_vertex>'),'unrecognised range shader');
      sh.vertexShader='varying float studyWorldY;\n'+sh.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nstudyWorldY=(modelMatrix*vec4(transformed,1.)).y;');
      sh.fragmentShader='varying float studyWorldY;\n'+sh.fragmentShader.replace(end,end+'\n gl_FragColor='+ (on?'vec4(step(60.,studyWorldY), 1., 0., 1.);':'vec4(0.,0.,0.,1.);'));
    };m.customProgramCacheKey=()=>`study/altitude60/${on}/${original.customProgramCacheKey()}`;return m;
  }
  try{
    r.setSize(width,height,false);copy();const color=png(c),nativeColor=png(native),frame=r.info.render.frame;
    const codes=[];for(const on of [false,true]){
      for(const [o,m] of mats){if(!tags.has(m))tags.set(m,[tag(m,false),tag(m,true)]);o.material=tags.get(m)[+on];}
      copy();codes.push(ctx.getImageData(0,0,width,height));
    }
    const [black,lit]=codes;let summitCount=0,massifCount=0;
    for(let k=0;k<lit.data.length;k+=4){const red=lit.data[k]-black.data[k],green=lit.data[k+1]-black.data[k+1];
      const high=red>=192,any=green>0;check(!high||any,'invalid ID');summitCount+=high;massifCount+=any;
      lit.data[k]=high?255:0;lit.data[k+1]=any?255:0;lit.data[k+2]=0;lit.data[k+3]=255;
    }ctx.putImageData(lit,0,0);const mask=png(c);check(summitCount>0&&massifCount>=summitCount,'no visible summit');
    check(!r.getContext().isContextLost()&&!r.info.programs.some(p=>p.diagnostics&&!p.diagnostics.runnable),'shader/context failure');
    const h=g.state.home;return {name,pose,camera,matrix:cam.matrixWorld.toArray(),eye,fov:cam.fov,aspect:cam.aspect,near:cam.near,far:cam.far,standingStation:[x,support,z],fitsStanding:true,occupancy:g.state.seated??'standing',flight,
      time:g.time,climate:{time:h.timeOfDay,weather:h.weather,darkness:h.darkness,rain:h.rain},fog:[s.scene.fog.near,s.scene.fog.far,s.scene.fog.color.toArray()],exposure:r.toneMappingExposure,liveShadows:r.shadowMap.enabled,range:meshes.map(o=>[o.name,o.geometry.getAttribute('position').count,o.geometry.index?.count]),frame,nativeSize:initial,size:[width,height],summitCount,massifCount,color,mask,nativeColor};
  }finally{for(const [o,m] of mats)o.material=m;for(const a of tags.values())for(const m of a)m.dispose();r.setSize(...initial,false);}
}

async function capture(kind,topologyOnly=false){
  const pin=await release(kind),dir=path.join(root,kind==='before'?'before':`${kind}-${pin.identity.entrySha256}`);await mkdir(dir,{recursive:true});
  const existing=await readFile(path.join(dir,'identity.json'),'utf8').catch(e=>{if(e.code!=='ENOENT')throw e;});if(existing)assert.deepEqual(JSON.parse(existing),pin.identity,'Refusing to overwrite another origin/release');await record(dir,'identity.json',pin.identity);
  const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}),errors=[],shots=[];
  try{
    const page=await browser.newPage({viewport,deviceScaleFactor:1,serviceWorkers:'block'});page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/three\.|shader|webgl/i.test(m.text()))errors.push(m.text());});
    const fixture=pin.origin+'/__silver-study';await page.route('**/*',async route=>{const u=route.request().url();try{
      if(u===fixture)return await route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><main id="gameApp"><canvas id="gameCanvas"></canvas></main>'});
      return await route.fulfill(await pin.asset(u));
    }catch(e){errors.push(String(e));await route.abort();}});
    await page.goto(fixture);const engine=await page.evaluate(mount,{entry:pin.entry,base:pin.base,version:pin.identity.version,...viewport,topologyOnly});
    console.log('Mounted',kind,pin.identity.version,pin.identity.entrySha256,engine.gpu);
    if(topologyOnly){await page.evaluate(()=>window.summitGame.destroy());assert.deepEqual(errors,[]);await record(dir,'topology.json',{identity:pin.identity,frames:engine.framesAtMount,topology:engine.topology});console.log('Checksum only; zero drawn frames:',engine.topology);return;}
    for(const pair of climates){await page.evaluate(climate,pair);for(const pose of stations){
      const {color,mask,nativeColor,...data}=await page.evaluate(photograph,{pose,...viewport});const id=pose[0]+'-'+pair.join('-'),files={};
      for(const [suffix,value] of [['',color],['-mask',mask],['-native',nativeColor]]){const name=id+suffix+'.png',bytes=Buffer.from(value,'base64');await writeFile(path.join(dir,name),bytes);files[name]=sha(bytes);}
      shots.push({id,...data,files});console.log(id,'high/any mountain px',data.summitCount,data.massifCount,'at',data.camera.join(','));
    }}
    await page.evaluate(()=>window.summitGame.destroy());assert.deepEqual(errors,[]);const assets={};for(const [url,promise] of pin.cache)assets[url.slice(pin.base.length)]=sha((await promise).body);
    await record(dir,'study.json',{identity:pin.identity,catalogAtStart:pin.catalogAtStart,catalogAtEnd:await pin.activeCatalog(),capturedAt:new Date().toISOString(),chromium:browser.version(),...engine,viewport,assets,errors,shots});
    await record(root,kind+'.json',{directory:path.basename(dir),identity:pin.identity});
  }finally{await browser.close();}
  console.log('Captured',dir);
}
if(['before','candidate','public'].includes(mode))await capture(mode);
else if(mode==='before-topology')await capture('before',true); // supplement an earlier baseline receipt, zero world frames
else if(mode==='measure'&&['before','candidate','public'].includes(process.argv[3])){const {directory}=JSON.parse(await readFile(path.join(root,process.argv[3]+'.json'),'utf8'));assert(directory===path.basename(directory));await (await import('./silver-summit-measure.mjs')).measure(path.join(root,directory));}
else if(mode==='compare')await (await import('./silver-summit-measure.mjs')).compare(root,process.argv[3]);
else throw Error('Use before | candidate | public | measure before|candidate|public | compare candidate|public');
