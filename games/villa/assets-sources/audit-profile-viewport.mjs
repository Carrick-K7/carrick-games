/** Offline occlusion check on the production game. The two intact draws
 * surround the diagnostic draw, which omits only the far north parapet.
 * It is hidden in the foyer and must remain visible from the roof. */
import { chromium, webkit } from 'playwright';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { readAtelierBuild } from './read-atelier-build.mjs';

const {source,release,manifest}=await readAtelierBuild();
const restore=process.argv.includes('--restore');
const hardware=process.argv.includes('--hardware');
const glassControl=process.argv.includes('--glass-control');
assert.ok(!glassControl||hardware,'Glass controls are specific to hardware');
const apple=process.argv.includes('--webkit');
assert.ok(!(hardware&&apple),'Use one browser at a time');
const options=apple&&process.env.VILLA_WEBKIT_RUNTIME ? JSON.parse(await readFile(process.env.VILLA_WEBKIT_RUNTIME,'utf8')) : {};
const browser=apple ? await webkit.launch(options) : await chromium.launch(hardware ? {
  executablePath:process.env.VILLA_CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args:['--enable-gpu','--use-angle=d3d11','--force-high-performance-gpu']
} : {args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try {
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true,timezoneId:'Asia/Shanghai'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{
    if (m.type()==='error'||/INVALID_(OPERATION|VALUE|ENUM|FRAMEBUFFER_OPERATION)|does not belong to this context/.test(m.text()))
      errors.push(m.text().slice(0,240));
  });
  await page.route('**/*',r=>{
    const {origin,pathname:path}=new URL(r.request().url());
    if(origin!=='http://127.0.0.1'){ errors.push('Unexpected origin'); return r.abort(); }
    if(path==='/') return r.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width"><canvas width="390" height="844"></canvas>'});
    const body=source.get(path);
    if(!body){errors.push(path);return r.abort();}
    const ext=path.split('.').at(-1);
    return r.fulfill({body,contentType:({js:'text/javascript',webp:'image/webp',json:'application/json',woff2:'font/woff2'})[ext]??'application/octet-stream'});
  });
  await page.goto('http://127.0.0.1/');
  const result=await page.evaluate(async ({base,restore,glassControl})=>{
    const {VillaGame}=await import(base+'entry.js');
    const canvas=document.querySelector('canvas');
    localStorage.setItem('carrick:villa:house-clock:v1',JSON.stringify({v:1,mode:'custom',minute:720}));
    // Every sample is read back. Keep the same 2D backing through the whole run.
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    const game=new VillaGame({canvas,logicalWidth:390,logicalHeight:844,isDarkTheme:()=>false,
      isZhLang:()=>true,isPixelMode:()=>false,getRecord:()=>null,reportScore(){},requestShellRender(){},assetUrl:p=>base+p});
    await game.prepare();
    const world=game.scene,renderer=world.renderer,gl=renderer.getContext();
    const eye={x:.032,y:0,z:11.149,yaw:-.09,pitch:0,eyeHeight:1.62,fov:64};
    const original=renderer.renderBufferDirect;
    // Replay ONLY the omitted index runs against the same completed depth
    // buffer before the renderer leaves its camera pass. No colour or depth
    // writes. This query sees even a single sample hidden by MSAA resolve.
    const held=[],scene=world.scene,afterScene=scene.onAfterRender,queries=[];
    function measureOcclusion(r,stage,camera){
      afterScene.apply(this,arguments);
      if(camera!==world.camera||!held.length) return;
      const query=gl.createQuery();
      if(!query||gl.getQuery(gl.ANY_SAMPLES_PASSED,gl.CURRENT_QUERY)) throw Error('No independent occlusion query');
      const depth=gl.getParameter(gl.DEPTH_BITS);
      if(!depth)throw Error('Missing depth attachment');
      const colourMask=gl.getParameter(gl.COLOR_WRITEMASK),depthMask=gl.getParameter(gl.DEPTH_WRITEMASK);
      if(!colourMask.every(v=>v===colourMask[0])) throw Error('Unexpected per-channel write mask');
      let tri=0;
      gl.beginQuery(gl.ANY_SAMPLES_PASSED,query);
      try{
        for(const {args,index,length} of held) {
          const [eye,scene,g,m,mesh,group]=args;
          const {start,count}=g.drawRange,colour=m.colorWrite,write=m.depthWrite;
          if(!m.depthTest||m.transparent||g!==mesh.geometry)throw Error('Unstable receiver');
          try{
            g.setDrawRange(index,length);
            m.colorWrite=m.depthWrite=false;
            mesh.onBeforeRender(r,scene,eye,g,m,group);
            original.apply(r,args);
            tri+=length/3;
          }finally{
            mesh.onAfterRender(r,scene,eye,g,m,group);
            g.setDrawRange(start,count);
            m.colorWrite=colour;m.depthWrite=write;
          }
        }
      }finally{
        gl.endQuery(gl.ANY_SAMPLES_PASSED);
        r.state.buffers.color.setMask(colourMask[0]);
        r.state.buffers.depth.setMask(depthMask);
      }
      if(!tri||tri!==removed||gl.getError())throw Error('Invalid depth comparison');
      queries.push({query,depth,tri});
    }
    let removed=0;
    function omit(camera,scene,geometry,material) {
      if(camera!==world.camera || !geometry.index ||
        !(material.name==='guard/aged-bronze'||material.color?.getHexString()==='52473f'))
        return original.apply(this,arguments);
      const {start,count}=geometry.drawRange, p=geometry.getAttribute('position'),idx=geometry.index;
      const end=Math.min(idx.count,start+count);
      const north=i=>p.getY(idx.getX(i))>6.98&&p.getZ(idx.getX(i))< -17.89;
      let cursor=start;
      const emit=limit=>{
        if(limit<=cursor)return;
        geometry.setDrawRange(cursor,limit-cursor);
        original.apply(this,arguments);
      };
      try {
        const args=[...arguments];
        let run;
        for(let i=start;i<end;i+=3) {
          if(!north(i)||!north(i+1)||!north(i+2)) continue;
          emit(i);
          if(!run||cursor!==i){run={args,index:i,length:0};held.push(run);}
          run.length+=3;cursor=i+3; removed++;
        }
        emit(end);
      } finally { geometry.setDrawRange(start,count); }
    }

    function draw(w,h,isolated=false) {
      canvas.width=w;canvas.height=h;
      world.invalidateCameraFrame();
      world.setPrimaryAspect(w,h);
      held.length=0;removed=0;
      if(isolated) scene.onAfterRender=measureOcclusion;
      renderer.renderBufferDirect=isolated?omit:original;
      try {
        if(!world.render(ctx,w,h,1,eye,12.02,game.state)||world.readback?.pending||gl.isContextLost()||gl.getError()) throw Error('Incomplete frame');
        const [x,y,u,v]=gl.getParameter(gl.VIEWPORT);
        if(x||y||u!==gl.drawingBufferWidth||v!==gl.drawingBufferHeight||world.camera.aspect!==w/h) throw Error('Viewport not restored');
        const image=world.lowSpec?world.cachedFrame:canvas;
        return image.getContext('2d').getImageData(0,0,image.width,image.height).data;
      } finally { renderer.renderBufferDirect=original;scene.onAfterRender=afterScene; }
    }
    function compare(a,b,difference){
      if(a.length!==b.length) throw Error('Inconsistent frame sizes');
      let changes=0;
      for(let i=0;i<a.length;i+=4) if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]){
        if(!changes) difference.push([i/4%gl.drawingBufferWidth,Math.floor(i/4/gl.drawingBufferWidth),
          ...a.slice(i,i+3),...b.slice(i,i+3)]);
        changes++;
      }
      return changes;
    }
    // Opt-in hardware check. Capture independent series on both sides
    // of the measured frames. Some MSAA resolves vary even on identical frames.
    // No mask, per-channel epsilon or substitute for the depth query:
    // require the exact *pair* of RGB values at the exact same position.
    function control(w,h,repeats=64) {
      if(!glassControl)return;
      const first=draw(w,h);
      let pair;
      for(let i=1;i<repeats;i++) {
        const delta=[];
        const count=compare(first,draw(w,h),delta);
        if(!count)continue;
        const d=delta[0];
        if(count!==1||d.slice(2,5).some((v,j)=>Math.abs(v-d[5+j])>1)||
            (pair&&d.some((v,j)=>v!==pair[j])))throw Error('Unstable control series');
        pair=d;
      }
      if(!pair)return;
      const glass=new Set();
      scene.traverse(o=>{if(o.material?.name==='tank / low iron glass'&&o.material.visible)glass.add(o.material);});
      if(glass.size!==1)throw Error('No unique glass control');
      const material=[...glass][0];
      let without;
      try {
        material.visible=false;
        const offset=4*(pair[1]*gl.drawingBufferWidth+pair[0]);
        without=draw(w,h).slice(offset,offset+3);
      } finally {material.visible=true;}
      if([2,5].some(i=>without.every((v,j)=>v===pair[i+j])))throw Error('Variation outside visible glass');
      draw(w,h);
      return {pair,without:[...without]};
    }
    try {
      draw(390,664);
      await world.openingSurfaces();
      await Promise.all([world.celadon?.ready,world.seatShadows?.ready,...(world.floorFinish??[]).map(x=>x.ready)]);
      let recovery;
      if(restore){
        const ext=gl.getExtension('WEBGL_lose_context');
        const pre=control(390,664,256);
        const before=draw(390,664),previous=world.readback;
        if(!ext||!previous)throw Error('No restorable context');
        await new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>reject(Error('Context did not return')),30000);
          renderer.domElement.addEventListener('webglcontextlost',()=>{
            if(!world.recovering||world.readback) reject(Error('Previous readback still active'));
            setTimeout(()=>ext.restoreContext(),100);
          },{once:true});
          renderer.domElement.addEventListener('webglcontextrestored',()=>{
            clearTimeout(timer);resolve();
          },{once:true});
          ext.loseContext();
        });
        if(!world.readback||previous===world.readback||world.recovering)throw Error('Readback was not replaced');
        const after=draw(390,664),info=[];
        recovery={changed:compare(before,after,info),info,pre,post:control(390,664,256)};
      }
      const rows=[];
      for(const [name,w,h,yaw] of [['upright',390,664,-.09],['full',390,844,-.09],['landscape',844,390,-.09],
        ['desktop',1280,800,-.09],['front',390,664,0],['angle',390,664,-.02],['roof',390,664,-.09]]) {
        eye.yaw=yaw;
        if(name==='roof') Object.assign(eye,{y:7.2,z:-15.4,pitch:-.31});
        // The sun follows a changed eye and the target is resized first.
        // Compare three consecutive draws of the resulting fixed view.
        draw(w,h);
        const pre=control(w,h);
        const first=draw(w,h),{calls,triangles}=renderer.info.render;
        const isolated=draw(w,h,true),omitted=removed;
        const last=draw(w,h);
        const difference=[];
        rows.push({name,w,h,pre,post:control(w,h),actual:[gl.drawingBufferWidth,gl.drawingBufferHeight],calls,triangles,omitted,
          raw:first,changed:compare(first,isolated,difference),replay:compare(first,last,difference),difference});
      }
      // Hash after the last draw, with no browser task interleaved between eyes.
      if(queries.length!==rows.length) throw Error('Incomplete set of queries');
      gl.flush();
      const until=performance.now()+15000;
      for(const [i,row] of rows.entries()){
        const {query,tri,depth}=queries[i];
        while(!gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE)){
          if(performance.now()>until)throw Error('No depth result');
          await new Promise(resolve=>setTimeout(resolve,10));
        }
        const answer=gl.getQueryParameter(query,gl.QUERY_RESULT);
        if(![0,1,true,false].includes(answer))throw Error('Invalid occlusion count');
        row.covered=Boolean(answer);
        row.tri=tri;row.depth=depth;
        gl.deleteQuery(query);
        if(gl.getError()||gl.isContextLost())throw Error('Lost depth result');
        const hash=await crypto.subtle.digest('SHA-256',row.raw);
        row.hash=Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
        delete row.raw;
      }
      return {recovery,software:world.lowSpec,gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL??gl.RENDERER),rows};
    } finally { game.destroy(); }
  },{base:release.base,restore,glassControl});
  // Drain any diagnostics raised while disposing the restored scene.
  await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,0)));
  console.log(JSON.stringify({browser:browser.version(),version:release.version,entry:manifest.files['entry.js'],...result,errors}));
  if(!apple)assert.equal(result.software,!hardware);
  function invariant(count,delta,{pre,post},message) {
    if(!count)return;
    assert.equal(count,1,message);
    assert.ok(glassControl&&[pre,post].some(sample=>{
      if(!sample)return false;
      const [x,y,r,g,b,u,v,w]=sample.pair;
      return [sample.pair,[x,y,u,v,w,r,g,b]].some(row=>row.every((c,i)=>c===delta[i]));
    }),message);
  }
  if(restore)invariant(result.recovery.changed,result.recovery.info[0],result.recovery,'First frame after restore');
  assert.deepEqual(errors,[]);
  for(const row of result.rows){
    assert.ok(row.omitted>0,row.name+' did not exercise the far profile');
    assert.equal(row.tri,row.omitted);
    assert.equal(row.covered,row.name==='roof',row.name+' sample coverage');
    invariant(row.replay,row.difference.at(-1),row,row.name+' changed between unmodified views');
    if(row.name==='roof') assert.ok(row.changed>100,row.name+' lost the visible rail');
    else invariant(row.changed,row.difference[0],row,row.name+' sees a hidden rail through the ceiling');
  }
} finally { await browser.close(); }
