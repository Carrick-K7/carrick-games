/** Offline eyes on a real, locally built Villa. No server, image overrides,
 * fixture updates, in-game hooks or changes to the runtime renderer. */
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { createWriteStream } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { atelierRoot as root, readAtelierBuild, sha } from './read-atelier-build.mjs';
import { cameras, light, salon, travels, travelling, originalViews, downpour, portico, terrace, glazing, ascent, ceiling, lining, softfloor, drape, rugs, runner, airfoil, welt, firework, store, stilllife, trays, chairs, fixtures, blankets, bedframes, bedcovers, hemlines, bedlinen, beside, toilette, robes, bays, balconies, basinware, valves } from './atelier-cameras.mjs';

// Multiple studies may share the browser executable. Each gets an
// independent context, instance, clock, material inventory and output folder.
const studies=[[]];
for(const arg of process.argv.slice(2)) {
  if(arg==='--next')studies.push([]);
  else studies.at(-1).push(arg);
}
assert.equal(new Set(studies.map(a=>a[0])).size,studies.length,'Use unique survey labels');
const {release,manifest,source}=await readAtelierBuild();
const windows=process.platform==='win32';
const browser=await chromium.launch(windows?{
  executablePath:process.env.VILLA_CHROME??'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args:['--enable-gpu','--use-angle=d3d11','--force-high-performance-gpu']
}:{args:['--enable-unsafe-swiftshader']});
async function inspect(args) {
  const [label,ids='salon',lights='day',pixels='1920x1080',n='0']=args;
  assert.match(label??'',/^[a-z0-9-]+$/);
  const [w,h]=pixels.split('x').map(Number), frames=Number(n);
  assert(w>=320 && h>=320 && w<=7680 && h<=4320 && Number.isInteger(frames) && (frames===0||frames>=2));
  const out=join(root,'.ci','atelier',label);
  const selection=({salon,travels,portico,terrace,glazing,ascent,ceiling,lining,softfloor,drape,rugs,runner,airfoil,welt,firework,store,stilllife,trays,chairs,fixtures,blankets,bedframes,bedcovers,hemlines,bedlinen,beside,toilette,robes,bays,balconies,basinware,valves,downpour,all:originalViews})[ids]??ids.split(',');
  for (const id of selection) assert(Object.hasOwn(cameras,id),id);
  const periods=lights.split(',');
  for(const period of periods)assert(Object.hasOwn(light,period),period);
  await mkdir(out,{recursive:true});
  const steady=args.includes('--steady');
  const film=args.includes('--film');
  if(film)assert(!args.includes('--radiance')&&frames>=2&&periods.length===1&&selection.length===1,'Choose one view and one period');
  const results=[], errors=[];
  const page=await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:1,timezoneId:'Asia/Shanghai'});
  // Sequence capture is a separate run. Never use JPEG readback intervals
  // for timings. A continuous stream avoids thousands of temporary files.
  const stream=film?createWriteStream(join(out,'frames.mjpg'),{flags:'wx'}):null;
  if(stream)await page.exposeFunction('writeVillaFrame',async payload=>{
    await new Promise((resolve,reject)=>stream.write(Buffer.from(payload,'base64'),err=>err?reject(err):resolve()));
  });
  const close=async()=>{
    if(errors.length)console.error(label,errors);
    await page.context().close();
  };
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(label,m.text())}});
  await page.route('**/*',route=>{
    const url=new URL(route.request().url()), path=url.pathname;
    if(url.origin==='http://127.0.0.1'){
      if(path==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><canvas></canvas>'});
      const body=source.get(path);
      if(body)return route.fulfill({body,contentType:({js:'text/javascript',webp:'image/webp',woff2:'font/woff2',json:'application/json'})[path.split('.').pop()]??'application/octet-stream'});
    }
    errors.push('Unlisted request: '+path);
    return route.abort();
  });
  await page.clock.setFixedTime(new Date('2026-12-26T16:00:00+08:00'));
  await page.goto('http://127.0.0.1/');
  const meta=await page.evaluate(async ({release,w,h})=>{
    let seed=71579;
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const abi=await import(release.base+'entry.js');
    if(abi.version!==release.version||abi.id!=='villa'||abi.apiVersion!==1)throw Error('ABI changed');
    const canvas=document.querySelector('canvas');
    canvas.width=w;canvas.height=h;
    const game=window.owner=new abi.VillaGame({canvas,logicalWidth:w,logicalHeight:h,
      isDarkTheme:()=>false,isZhLang:()=>true,isPixelMode:()=>false,getRecord:()=>null,
      reportScore(){},requestShellRender(){},assetUrl:p=>release.base+p});
    await game.prepare();
    const scene=game.scene, renderer=scene.renderer, gl=renderer.getContext();
    if(game.running||!(gl instanceof WebGL2RenderingContext))throw Error('Need a stopped, prepared Villa instance');
    const decoded={};
    for(const field of ['groundSwatches','roomSwatches','surveyedSun','roomMirrors']){
      const handle=scene[field], states=await handle.ready;
      decoded[field]=field==='roomMirrors'?handle.states:states;
      if(!Object.values(decoded[field]).length||Object.values(decoded[field]).some(s=>s!=='decoded'))
        throw Error(field+': '+JSON.stringify(decoded[field]));
    }
    if(scene.floorFinish){
      decoded.floorFinish=await Promise.all(scene.floorFinish.map(p=>p.ready));
      if(decoded.floorFinish.length!==2||decoded.floorFinish.some(d=>Object.values(d).some(s=>s!=='decoded')))throw Error('Missing floor finish');
    }
    if(scene.flax){
      decoded.flax=await scene.flax.ready;
      if(Object.values(decoded.flax).some(s=>s!=='decoded'))throw Error('Missing linen finish');
    }
    if(scene.celadon){
      decoded.celadon=await scene.celadon.ready;
      if(Object.values(decoded.celadon).some(s=>s!=='decoded'))throw Error('Missing celadon finish');
    }
    if(scene.bronze){
      decoded.bronze=await scene.bronze.ready;
      if(Object.values(decoded.bronze).some(s=>s!=='decoded'))throw Error('Missing bronze finish');
    }
    if(scene.quarry){
      decoded.quarry=await scene.quarry.ready;
      if(Object.values(decoded.quarry).some(s=>s!=='decoded'))throw Error('Missing exterior stone');
    }
    if(scene.warpShadow){
      decoded.warpShadow=await scene.warpShadow.ready;
      if(decoded.warpShadow.shade!=='decoded')throw Error('Missing yarn projection');
    }
    if(scene.slip){
      decoded.slip=await scene.slip.ready;
      if(decoded.slip.slip!=='decoded')throw Error('Missing moon jar plate');
    }
    if(scene.embers){
      decoded.embers=await scene.embers.ready;
      if(decoded.embers.relief!=='decoded'||decoded.embers.shade!=='decoded')throw Error('Missing char, ash and firebrick relief');
    }
    if(scene.seatShadows){
      decoded.seatShadows=await scene.seatShadows.ready;
      if(decoded.seatShadows.shade!=='decoded')throw Error('Missing seat visibility field');
    }
    if(scene.salonTextiles){
      decoded.salonTextiles=await scene.salonTextiles.ready;
      if(decoded.salonTextiles.relief!=='decoded')throw Error('Missing upholstery relief');
    }
    if(scene.loom){
      decoded.loom=await scene.loom.ready;
      if(Object.values(decoded.loom).some(s=>s!=='decoded'))throw Error('Invalid dye or pile sheet');
    }
    if(scene.radiance){
      decoded.radiance=await scene.radiance.ready;
      if(Object.values(decoded.radiance).some(s=>s!=='decoded'))throw Error(JSON.stringify(scene.radiance.failures));
    }
    const materials=new Map(), geometry=new Set(), roots=new Map();
    let meshes=0;
    for(const top of scene.scene.children){
      const region={meshes:0,triangles:0,casters:0,receivers:0};
      top.traverse(o=>{
        if(!o.isMesh)return;
        meshes++;geometry.add(o.geometry);
        region.meshes++;region.casters+=+o.castShadow;region.receivers+=+o.receiveShadow;
        region.triangles+=Math.trunc((o.geometry.index??o.geometry.attributes.position).count/3)*(o.isInstancedMesh?o.count:1);
        for(const m of [o.material].flat()){
          if(!materials.has(m))materials.set(m,{name:m.name||o.name,role:m.userData.villaInteriorFinish??m.userData.villaMillStock,
            type:m.type,roughness:m.roughness,metalness:m.metalness,colour:m.color?.getHexString(),count:0,
            maps:Object.fromEntries(['map','normalMap','roughnessMap','metalnessMap','aoMap','envMap'].filter(k=>m[k]).map(k=>{
              const t=m[k];return [k,[t.name,t.image?.width,t.image?.height,t.colorSpace]];
            }))});
          materials.get(m).count++;
        }
      });
      if(region.meshes)roots.set(roots.size+'/'+top.name,region);
    }
    return {gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
      software:scene.lowSpec,browser:navigator.userAgent,decoded,meshes,geometries:geometry.size,materials:[...materials.values()],roots:Object.fromEntries(roots)};
  },{release,w,h});
  if(windows)assert.equal(meta.software,false,'Expected a hardware driver');
  console.log(meta.gpu,meta.meshes,'meshes',meta.materials.length,'materials');
  if (args.includes('--radiance')) {
    const {surveyRadiance}=await import('./survey-radiance.mjs');
    await surveyRadiance(page,out,manifest.files['entry.js'],errors);
    await page.evaluate(()=>window.owner.destroy());
    await close();
    return;
  }
  const wetRecovery=args.includes('--wet-recovery');
  if (args.includes('--recovery')||wetRecovery) {
    assert.equal(meta.software,false);
    meta.recovery = await page.evaluate(async ({pose,w,h,wetRecovery})=>{
      const owner=window.owner, scene=owner.scene, renderer=scene.renderer, gl=renderer.getContext();
      const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d');
      const ext=gl.getExtension('WEBGL_lose_context');
      if(!ext||!scene.contactLight)throw Error('The hardware test requires HDR and WEBGL_lose_context');
      const [x,y,z]=pose.position, [a,b,c]=pose.target;
      const eye={x,y,z,eyeHeight:0,yaw:Math.atan2(x-a,z-c),pitch:Math.atan2(b-y,Math.hypot(x-a,z-c)),fov:pose.fov};
      function inspect(width,height) {
        canvas.width=width; canvas.height=height;
        for(let i=0;i<3;i++)if(!scene.render(ctx,width,height,1,eye,12,owner.state))throw Error('Missing recovery frame');
        const {linear,occlusion}=scene.contactLight;
        if([linear,occlusion].some(t=>t.width!==width||t.height!==height)||renderer.getRenderTarget()||gl.getError()!==gl.NO_ERROR)
          throw Error('Stale GL resources');
        const px = ctx.getImageData(0,0,width,height).data;
        let n=0,sum=0,sq=0;
        for(let i=0;i<px.length;i+=16){const value=.2126*px[i]+.7152*px[i+1]+.0722*px[i+2];sum+=value;sq+=value*value;n++;}
        const sigma=Math.sqrt(sq/n-(sum/n)**2);
        if(!(sigma>10))throw Error('Empty recovery frame');
        return {width,height,mean:sum/n,sigma,textures:renderer.info.memory.textures};
      }
      if(wetRecovery){
        Object.assign(owner.state.home,{rain:1,weather:'rain'});
        owner.state.home.revision++;
      }
      const previous=scene.contactLight;
      const start=inspect(w,h), rotated=inspect(h,w), before=inspect(w,h);
      await new Promise((ok,fail)=>{
        const timer=setTimeout(()=>fail(Error('Lost context did not restore')),30000);
        renderer.domElement.addEventListener('webglcontextlost',()=>{
          if(scene.contactLight||!scene.contextLost)fail(Error('Old targets survived'));
          setTimeout(()=>ext.restoreContext(),100);
        },{once:true});
        renderer.domElement.addEventListener('webglcontextrestored',()=>{clearTimeout(timer);ok()},{once:true});
        ext.loseContext();
      });
      if(previous===scene.contactLight||!scene.contactLight||scene.contextLost)throw Error('Did not replace both buffers');
      const after=inspect(w,h);
      if(Math.abs(before.mean-after.mean)>.6 || Math.abs(before.sigma-after.sigma)>.8 ||
         Math.abs(start.mean-before.mean)>.5 || before.textures!==start.textures)
        throw Error('Recovery difference '+JSON.stringify({start,rotated,before,after}));
      return {start,rotated,before,after};
    },{pose:wetRecovery?cameras['shanghai-close']:cameras.sofa,w,h,wetRecovery});
    console.log('HDR restored',meta.recovery);
  }
  const report={release,entry:manifest.files['entry.js'],width:w,height:h,frames,steady,film,meta,results,errors};
  const save=()=>writeFile(join(out,'survey.json'),JSON.stringify(report,null,1));
  for (const period of periods)for(const id of selection){
    const key=id+'-'+period;
    if(light[period].cycle){
      assert.equal(frames,115,'Two 57-frame wardrobe strokes');
      assert(steady,'The observer must stay outside the sweep');
    }
    if(light[period].travel)assert.equal(frames,160,'Curtain travel takes 159 steps at 60 Hz');
    const shots=frames?Array.from({length:frames},(_,i)=>
      light[period].travel || steady ? cameras[id] : travelling(id,i/(frames-1))) : [cameras[id]];
    const data=await page.evaluate(async ({shots,settings,w,h,moving,film})=>{
      const g=window.owner, s=g.state, home=s.home, a=g.scene, r=a.renderer, gl=r.getContext();
      const ctx=document.querySelector('canvas').getContext('2d');
      const {minute,lamps,darkness,timeOfDay,rain,fireplace}=settings;
      Object.assign(home.clock,{mode:'custom',minute,customMinute:minute,remainder:0,resync:false});
      Object.assign(home,{timeOfDay,darkness,rain,weather:rain?'rain':'clear'});
      for(const k of Object.keys(home.roomLights)){home.roomLights[k]=lamps;home.lightLevels[k]=+lamps;}
      for(const room of ['living','master','guest']){
        const shade=settings.drapes??(room==='living'?+settings.closed:0);
        s.curtains.closed[room]=shade>0;
        s.curtains.phase[room]=shade===.43?0.45319663285579515:shade;
        s.curtains.shade[room]=shade;
      }
      home.lighting.entryLevel=settings.entry??0;
      s.evening=darkness>.2;s.fireplace=fireplace;home.revision++;
      function draw({position:[x,y,z],target:[tx,ty,tz],fov},t){
        const view={x,y,z,eyeHeight:0,yaw:Math.atan2(x-tx,z-tz),pitch:Math.atan2(ty-y,Math.hypot(x-tx,z-tz)),fov};
        if(a.lowSpec)a.invalidateCameraFrame();
        const prior=r.info.render.frame;
        if(!a.render(ctx,w,h,1,view,t,s)||r.info.render.frame<=prior||gl.isContextLost()||gl.getError()!==gl.NO_ERROR)
          throw Error('Expected a successful fresh WebGL draw');
        if(Math.hypot(a.camera.position.x-x,a.camera.position.y-y,a.camera.position.z-z)>.0011 || a.camera.fov!==fov)
          throw Error('Wrong eye');
      }
      // Exactly one 2.65 s traverse. The prescribed phase and eased
      // fraction follow advanceVillaCurtains at 60 Hz. Hold the eye still.
      function move(i){
        if(settings.armoire!==undefined){
          const w=s.wardrobes.wardrobes['wardrobe-master'];
          w.progress=settings.cycle?1-Math.abs(1-i/57):settings.armoire;
          w.open=settings.cycle?i>0&&i<=57:w.progress>0;
        }
        if(!settings.travel)return;
        const phase=settings.travel==='out'?1-i/159:i/159;
        for(const id of ['living','master','guest']){
          s.curtains.closed[id]=settings.travel==='in';
          s.curtains.phase[id]=phase;
          s.curtains.shade[id]=phase*phase*(3-2*phase);
        }
      }
      move(0);
      // Fixed warm-up includes the shadow invalidation caused by the camera cut.
      draw(shots[0],12);draw(shots[0],12);
      const marks=[], samples=[];
      for (let i=0;i<shots.length;i++) {
        if(moving)await new Promise(resolve=>requestAnimationFrame(resolve));
        marks.push(performance.now());
        move(i);draw(shots[i],12+i/60);
        if(film&&i%2===0)await window.writeVillaFrame(ctx.canvas.toDataURL('image/jpeg',.97).split(',')[1]);
        if(i===shots.length-1){
          const rgb=ctx.getImageData(0,0,w,h).data;
          let dark=0,white=0,Y=0,Y2=0;
          for(let j=0;j<rgb.length;j+=4){
            const l=.2126*rgb[j]+.7152*rgb[j+1]+.0722*rgb[j+2];
            dark+=+(l<3);white+=+(l>252);Y+=l;Y2+=l*l;
          }
          const n=w*h;
          if(Y2/n-(Y/n)**2<3)throw Error('Flat frame: '+shots[i].name);
          samples.push({index:i,mean:Y/n,sigma:Math.sqrt(Y2/n-(Y/n)**2),black:dark/n,white:white/n});
        }
      }
      return {width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,render:{...r.info.render},textures:r.info.memory.textures,
        samples,intervals:film?[]:marks.slice(1).map((t,i)=>t-marks[i]),png:ctx.canvas.toDataURL().split(',')[1]};
    },{shots,settings:light[period],w,h,moving:!!frames,film});
    assert.deepEqual(errors,[]);
    const png=Buffer.from(data.png,'base64');
    delete data.png;
    results.push({key,eye:cameras[id],light:light[period],...data,sha256:sha(png)});
    await writeFile(join(out,key+'.png'),png);
    if(results.length%20===0)await save();
    console.log(key,data.width,data.height,Math.round(data.samples[0].mean),data.render.calls);
  }
  if(stream)await new Promise((resolve,reject)=>stream.end(err=>err?reject(err):resolve()));
  await page.evaluate(()=>window.owner.destroy());
  await save();
  await close();
  assert.deepEqual(errors,[]);
}
try {
  for (const args of studies)await inspect(args);
} finally {
  await browser.close();
}
