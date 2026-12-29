/** Re-run actual software rasterisation of the same immutable pose with
 * and without compaction of the exact same visible indices. No snapshots or
 * colour tolerance. Read back every RGBA byte before releasing the context.
 * node tests/with-browser-lock.mjs node games/villa/assets-sources/audit-range-pages.mjs */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { readAtelierBuild } from './read-atelier-build.mjs';
import { lampViews } from './lamp-views.mjs';
import { liningViews } from './lining-views.mjs';
import { ceilingViews } from './ceiling-views.mjs';
import { softfloorViews } from './softfloor-views.mjs';

const {release,manifest,source}=await readAtelierBuild();
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,timezoneId:'Asia/Shanghai'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{ if(m.type()==='error') errors.push(m.text()); });
  await page.route('**/*',route=>{
    const {origin,pathname}=new URL(route.request().url());
    if(origin==='http://127.0.0.1' && pathname==='/') return route.fulfill({
      body:'<!doctype html><meta name="viewport" content="width=device-width"><canvas width=390 height=844></canvas>',contentType:'text/html'});
    const body=source.get(pathname);
    if(!body||origin!=='http://127.0.0.1'){errors.push(pathname);return route.abort();}
    return route.fulfill({body,contentType:({js:'text/javascript',webp:'image/webp',json:'application/json',woff2:'font/woff2'})[pathname.split('.').at(-1)]??'application/octet-stream'});
  });
  await page.goto('http://127.0.0.1/');
  const audit=await page.evaluate(async({base,poses})=>{
    const {VillaGame}=await import(base+'entry.js');
    const game=new VillaGame({canvas:document.querySelector('canvas'),logicalWidth:390,logicalHeight:844,
      isDarkTheme:()=>false,isZhLang:()=>true,isPixelMode:()=>false,getRecord:()=>null,
      reportScore(){},requestShellRender(){},assetUrl:p=>base+p});
    const rows=[],paint=game.draw;
    let measured=false;
    game.draw=function(ctx){
      if(measured)return paint.call(this,ctx);
      measured=true;
      const {staticView,renderer,lowSpec}=game.scene;
      if(!lowSpec)throw Error('A software WebGL implementation is required');
      const draw=staticView.draw,all=staticView.candidates;
      // Keep frustum, wall, detail, materials, draw order and lights. Only
      // change how each selected index run is backed by vertex storage.
      const previous=all.map(({page,...slot})=>slot);
      if(!all.some(s=>s.page))throw Error('Missing range pages');
      let bytes=0,pages=0;
      const storage=new Set(),submit=renderer.renderBufferDirect;
      renderer.renderBufferDirect=function(...args){
        const g=args[2];
        for(const a of [g.index,...Object.values(g.attributes)]){
          if(!a||storage.has(a))continue;
          storage.add(a);bytes+=a.array.byteLength;
        }
        if(g.name==='villa/resident-ranges')pages++;
        return submit.apply(this,args);
      };
      const gl=renderer.getContext(),snap=()=>{
        const data=new Uint8Array(4*gl.drawingBufferWidth*gl.drawingBufferHeight);
        gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,data);
        if(gl.getError()!==gl.NO_ERROR||gl.isContextLost())throw Error('Missing GL frame');
        const {calls,triangles}=renderer.info.render;
        return {data,calls,triangles,bytes,pages};
      };
      let name='entrance';
      staticView.draw=function(...args){
        const run=set=>{bytes=0;pages=0;storage.clear();this.candidates=set;draw.apply(this,args);return snap();};
        try {
          const b=run(all),a=run(previous);
          let changed=0,peak=0,range=0,lo=255;
          for(let i=0;i<a.data.length;i+=4){
            let delta=0;
            for(let j=0;j<4;j++)delta=Math.max(delta,Math.abs(a.data[i+j]-b.data[i+j]));
            if(delta)changed++;
            peak=Math.max(delta,peak);range=Math.max(range,b.data[i]);lo=Math.min(lo,b.data[i]);
          }
          rows.push({name,storage:[a.bytes,b.bytes],pages:b.pages,before:a.triangles,after:b.triangles,calls:[a.calls,b.calls],pixels:b.data.length/4,changed,peak,span:range-lo});
        }finally{this.candidates=all;}
      };
      try {
        paint.call(this,ctx);
        for(const pose of poses){
          name=pose.name;
          const camera=game.scene.camera.clone();
          camera.position.fromArray(pose.position);
          camera.lookAt(...pose.target);
          camera.fov=pose.fov;camera.updateProjectionMatrix();
          game.scene.prepareVisuals(0,game.state,camera.position);
          game.scene.drawWorld(camera);
        }
      } finally {staticView.draw=draw;renderer.renderBufferDirect=submit;}
    };
    game.prepare();
    game.destroy();
    return rows;
  },{base:release.base,poses:[ceilingViews['opal-hall'],liningViews['jade-bath'],softfloorViews['twill-aisle'],softfloorViews['epdm-gallery'],lampViews['lamplight-chaise'],lampViews['lamplight-pull']]});
  console.log(JSON.stringify({entry:manifest.files['entry.js'],audit,errors}));
  assert.deepEqual(errors,[]);
  assert.equal(audit.length,7);
  for(const row of audit){
    assert(row.span>12,row.name);assert.equal(row.changed,0,row.name);
    assert(row.pixels>90000);assert.equal(row.after,row.before,row.name);
    assert.equal(row.calls[0],row.calls[1],row.name);
  }
  assert(audit[0].pages>0);
  assert(audit[0].storage[0]>audit[0].storage[1]);
} finally {await browser.close();}
