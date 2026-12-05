import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { openVillaFixturePage } from './villaBrowserHost.ts';
import { VILLA_AIRPORT_DROPOFF, VILLA_PRIVATE_BOARDING_ROUTES, VILLA_PRIVATE_CONNECTOR_Z, VILLA_PRIVATE_PROMENADE, VILLA_PRIVATE_SKYLARK, VILLA_PRIVATE_TAXI_BACK, VILLA_PRIVATE_TAXI_OUT, VILLA_PRIVATE_WALK, VILLA_TAXIWAY_CENTRE_X } from '../src/villaAirfieldLayout.js';
import { VILLA_FLIGHT_RUNWAY_X } from '../src/villaFlightRoute.js';
import { villaDrivingTouchLayout } from '../src/villaTouchUi.js';

type Aircraft = { x:number; y:number; z:number; heading:number; bank:number; pitch:number; steer:number; speed:number; throttle:number; groundY:number; verticalSpeed:number; airborne:boolean; autopilot:boolean; flights:number; landings:number; phase:string; distance:number; engineSpool:number };
export type FlightKey = 'w'|'s'|'a'|'d'|'ArrowUp'|'ArrowDown'|'Space';
export type RoadCar = 'car' | 'pickup' | 'suv';
export const roadCars: RoadCar[] = ['car', 'pickup', 'suv'];
// Survey of standing positions, never an eye/camera/vehicle transform.
const doorstep = { car: [34.75, -2.45], pickup: [40.45, -2.90], suv: [49.60, -2.90] };
const zeroInset = { top: 0, right: 0, bottom: 0, left: 0 };

/** Game-owned ABI fixture. The only injected module contains the test observer's math
 * (Raycaster etc.), not a replacement renderer or any code used by the running game. */
export async function mountWitness(page: Page, entry: string) {
  await page.route('**/__villa-witness-math.mjs', r => r.fulfill({ path: resolve('node_modules/three/build/three.core.js'), contentType: 'text/javascript' }));
  await openVillaFixturePage(page);
  await page.clock.setFixedTime(await page.evaluate(() => new Date(2026, 5, 18, 11, 20).getTime()));
  await page.evaluate(async ({ entry, zeroInset }) => {
    const url = new URL(entry, location.href).href, { create } = await import(url);
    const math = await import(new URL('/__villa-witness-math.mjs', location.href).href);
    const canvas = document.createElement('canvas'); canvas.id = 'sight-canvas'; canvas.tabIndex = 0;
    document.querySelector('#gameApp')!.append(canvas);
    const g = create({ canvas, logicalWidth: innerWidth, logicalHeight: innerHeight, assetUrl: (p: string) => new URL(p, url).href,
      isDarkTheme: () => false, isZhLang: () => true, isPixelMode: () => false, getRecord: () => null,
      reportScore() { throw Error('A visit is not scored'); }, requestShellRender() {} });
    g.setViewport({ width: innerWidth, height: innerHeight, dpr: 1, safeArea: zeroInset });
    g.prepare(); g.start(); cancelAnimationFrame(g.animationId); canvas.focus();
    const tick = (n = 1) => { for (let i = 0; i < n; i++) g.update(.05); };
    const draw = () => {
      const s = g.scene, before = s?.renderer.info.render.frame;
      s?.invalidateCameraFrame(); g.renderFrame();
      if (!s || canvas.dataset.villaRenderer !== 'webgl' || s.renderer.info.render.frame <= before ||
          s.lowSpec && s.cachedTime !== g.time || Math.abs(s.camera.aspect - innerWidth / innerHeight) > .001)
        throw Error('Not a newly rasterised frame of the current primary view');
      const v = g.view(), c = s.camera;
      if (Math.hypot(c.position.x-v.x, c.position.y-v.y-(v.eyeHeight ?? 1.60), c.position.z-v.z) > .025
        && v.eyeHeight !== undefined) throw Error('Displayed camera does not match the live player');
    };
    (window as any).sight = { g, math, tick, draw };
  }, { entry, zeroInset });
}
export async function releaseWitness(page: Page) {
  await page.evaluate(() => { const f = (window as any).sight; if (f) { f.g.destroy(); f.g.canvas.remove(); delete (window as any).sight; } });
}
export async function viewport(page: Page, width: number, height: number) {
  if (page.viewportSize()?.width === width && page.viewportSize()?.height === height) return;
  await page.setViewportSize({ width, height });
  // On rotating back from landscape, mobile innerWidth may still include the old
  // canvas's 568px overflow. A real shell supplies the NEW visual viewport size.
  await page.evaluate(v => (window as any).sight.g.setViewport(v), { width, height, dpr: 1, safeArea: zeroInset });
  const actual = await page.evaluate(() => [document.documentElement.clientWidth, document.documentElement.clientHeight, (window as any).sight.g.width, (window as any).sight.g.height]);
  assert.deepEqual(actual, [width,height,width,height], 'fixture must not scale the phone UI or crop a landscape raster');
}
export async function tick(page: Page, n: number) { await page.evaluate(n => (window as any).sight.tick(n), n); }
export async function draw(page: Page) { await page.evaluate(() => (window as any).sight.draw()); }
export async function use(page: Page, touch: boolean) {
  if (!touch) { await page.keyboard.press('e'); return; }
  const b = page.locator('button[data-villa-use]'); const rect = await b.boundingBox();
  assert(rect && rect.width >= 44 && rect.height >= 44, 'native Use target must be usable'); await b.tap();
}
export async function boardRoadCar(page: Page, car: RoadCar, touch: boolean) {
  await page.evaluate(({ car, xz }) => {
    const { g, tick, draw } = (window as any).sight;
    if (g.state.seated || g.motion.offset || g.mapOpen || g.immersive) throw Error('Expected walking player with normal HUD');
    const [x,z] = xz, y = g.supportAt(x,z,0,1.75);
    if (!Number.isFinite(y)) throw Error('No floor at driver door');
    g.position = { x, y, z }; // Only fixture placement. Never change a seat, car, look vector or camera.
    if (!g.canFit(1.75)) throw Error('Door-side standing point obstructed');
    tick(2); draw(); if (g.hotspot()?.id !== car) throw Error(`Wrong door: ${g.hotspot()?.id} for ${car}`);
  }, { car, xz: doorstep[car] });
  await use(page, touch);
  await page.evaluate(car => {
    const { g, tick } = (window as any).sight, id = car === 'car' ? 'vehicle' : car;
    const door = g.scene.scene.getObjectByName(`${id}-driver-door`); let opened = false;
    for (let n = 0; n < 140; n++) { tick(); opened ||= Math.abs(door.rotation.y) > .9; }
    if (!opened || door.rotation.y !== 0 || g.state.seated !== car || g.roadState(car).distance !== 0)
      throw Error('Did not board and shut the stationary driver door by native action');
  }, car);
}
export async function normalTime(page:Page,want:'night'|'day') {
  for(let i=0;i<3;i++){if(await page.evaluate(()=> (window as any).sight.g.state.home.timeOfDay)===want)break;await page.keyboard.press('t');await tick(page,1);}
  await tick(page,230);const at=await page.evaluate(()=>{const h=(window as any).sight.g.state.home;return {preset:h.timeOfDay,darkness:h.darkness,minute:h.clock.minute};});
  assert.equal(at.preset,want);assert(want==='night'?at.darkness>.82:at.darkness<.17,'normal house lighting has not settled');return at;
}
export async function chooseRoadRoute(page: Page, route: 'estate'|'airport'|'garage', touch: boolean) {
  if(touch) await page.locator('button[data-villa-road-nav]').tap(); else await page.keyboard.press('g');
  const b=page.locator(`button[data-villa-car-route="${route}"]`); if(touch)await b.tap();else await b.click();
  assert.deepEqual(await page.evaluate(()=>{const r=(window as any).sight.g.state.roadTour;return [r.active,r.destination];}),[true,route]);
}
export async function rideTo(page: Page, car: RoadCar, mark: 'bend'|'west-slope'|'arrived') {
  return page.evaluate(({car,mark})=>{const {g,tick}=(window as any).sight, r=g.state.roadTour,v=g.roadState(car);
    for(let n=0;n<12000;n++){tick();if(g.state.seated!==car||v.collisions)break;
      if(mark==='bend' && Math.abs(v.steering)>.17 && Math.abs(v.yaw)>.13 && v.z>6 && v.speed>1.1)return {...v};
      if(mark==='west-slope' && v.x<8 && v.z>85.5 && v.z<88.5 && v.speed>.8)return {...v};
      if(!r.active){if(mark==='arrived'&&r.phase==='arrived'&&v.speed===0)return {...v};break;}}
    throw Error(`Did not reach ${mark} in ${car}: ${JSON.stringify({car:v,phase:r.phase,failed:r.failed})}`);
  },{car,mark});
}
export async function leaveRoadCar(page: Page, car: RoadCar, touch: boolean) {
  await page.keyboard.down('Space'); try { await tick(page,110); } finally { await page.keyboard.up('Space'); }
  await draw(page); await use(page,touch); await tick(page,140);
  assert.equal(await page.evaluate(() => (window as any).sight.g.state.seated), null, `Could not leave ${car}`);
}

/** Survey actual submitted geometry from the displayed eye. Bounds use active triangle
 * vertices (not axis-aligned bounding boxes of unused digits). Rays stop immediately
 * before each ink triangle: wheels, shrouds and other opaque trim cannot earn credit.
 * Actual composited pixels vs the game's cached world frame catch canvas HUD overlays,
 * including the joystick which has no DOM button. No second scene pass or ID materials. */
export async function surveyRoad(page: Page, car: RoadCar) {
  // The stick's resting place comes from the game's OWN touch layout, so the
  // survey never repeats a position the game has moved.
  const size = page.viewportSize() ?? { width: 320, height: 568 };
  const layout = villaDrivingTouchLayout(size.width, size.height, 1, { top: 0, right: 0, bottom: 0, left: 0 }, true);
  return page.evaluate(({ car, stick }) => {
    const { g, math, draw } = (window as any).sight; draw();
    const cm = g.scene.camera, root = g.scene.scene.getObjectByName('villa-'+(car==='car'?'vehicle':car));
    if (!root || g.state.seated!==car || g.immersive || g.mapOpen || g.terminal?.visible) throw Error('Missing occupied, normal-HUD cockpit');
    const W = g.width, H = g.height, canvas = g.canvas, rect = canvas.getBoundingClientRect();
    const composite = canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    const ref = document.createElement('canvas'); ref.width = canvas.width; ref.height = canvas.height;
    const ctx = ref.getContext('2d')!; ctx.drawImage(g.scene.lowSpec ? g.scene.cachedFrame : g.scene.renderer.domElement,0,0,ref.width,ref.height);
    // Reapply only the unchanged photographic vignette to a detached copy of the same
    // already-rendered pixels. Never hide real controls or redraw the reference world.
    ctx.save(); ctx.scale(ref.width/W,ref.height/H); g.drawVignette(ctx); ctx.restore();
    const raw = ctx.getImageData(0,0,ref.width,ref.height).data, buttons:{id:string;x:number;y:number;w:number;h:number}[] = JSON.parse(canvas.dataset.villaButtons);
    const meshes:any[] = []; root.traverseVisible((m:any) => { if (m.isMesh && m.material.visible!==false && !(m.material.transparent && m.material.opacity < .75)) meshes.push(m); });
    const eye = cm.position, V = math.Vector3, cast = new math.Raycaster(), delta = new V();
    const projected = (v:any) => { const n=v.clone().project(cm); return { x:(n.x+1)*W/2, y:(1-n.y)*H/2, z:n.z }; };
    const hitName = (m:any) => m.name || m.parent?.name || m.material.name || 'unlabelled mesh';
    const sample = (point:any) => {
      const p=projected(point), clipped=p.z< -1 || p.z>1 || p.x<0 || p.x>=W || p.y<0 || p.y>=H;
      delta.subVectors(point,eye); const far=delta.length()-.00025; cast.set(eye,delta.normalize()); cast.near=.005; cast.far=far;
      const hit=cast.intersectObjects(meshes,false)[0];
      const at=4*(Math.min(ref.width-1,Math.max(0,Math.floor(p.x*ref.width/W)))+ref.width*Math.min(ref.height-1,Math.max(0,Math.floor(p.y*ref.height/H))));
      const diff=Math.max(...[0,1,2].map(i=>Math.abs(composite[at+i]-raw[at+i])));
      const btn=buttons.find(b=>p.x>=b.x&&p.x<b.x+b.w&&p.y>=b.y&&p.y<b.y+b.h),dom=document.elementFromPoint(rect.x+p.x*rect.width/W,rect.y+p.y*rect.height/H);
      return { ...p, clipped, blocker:hit?hitName(hit.object):null, hud:!clipped&&(diff>22||!!btn), native:dom?.tagName==='BUTTON', pixelDiff:diff, rgb:[composite[at],composite[at+1],composite[at+2]] };
    };
    const verts=(m:any,fn:(a:any,b:any,c:any,i:number)=>void, slice?:{start:number;count:number}) => {
      const geom=m.geometry,pos=geom.getAttribute('position'),idx=geom.index,range=slice??geom.drawRange;
      const n=Math.min(idx?.count??pos.count,range.start+range.count), v=[new V(),new V(),new V()];
      for(let i=range.start;i+2<n;i+=3){ for(let j=0;j<3;j++)v[j].fromBufferAttribute(pos,idx?idx.getX(i+j):i+j).applyMatrix4(m.matrixWorld); fn(v[0],v[1],v[2],i); }
    };
    function summary(points:any[],corners:any[]) {
      if(!points.length)return null;
      const samples=points.filter((_,i)=>i%Math.max(1,Math.ceil(points.length/96))===0).map(sample);
      const box=corners.map(projected),xs=box.map(p=>p.x),ys=box.map(p=>p.y),visible=samples.filter(p=>!p.clipped&&!p.blocker&&!p.hud&&!p.native).length;
      const reasons:Record<string,number>={}; for(const s of samples)for(const k of [s.blocker,s.clipped?'off-screen':null,s.hud?'HUD pixels/target':null,s.native?'native button':null])if(k)reasons[k]=(reasons[k]||0)+1;
      const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
      const luminances:number[]=[]; for(let y=Math.max(0,Math.floor(minY)-2);y<Math.min(H,Math.ceil(maxY)+2);y++)for(let x=Math.max(0,Math.floor(minX)-2);x<Math.min(W,Math.ceil(maxX)+2);x++){
        const i=4*(Math.floor(y*ref.height/H)*ref.width+Math.floor(x*ref.width/W));luminances.push(.2126*composite[i]+.7152*composite[i+1]+.0722*composite[i+2]); }
      luminances.sort((a,b)=>a-b);const quantile=(q:number)=>luminances[Math.floor((luminances.length-1)*q)]??0;
      return { triangles:points.length,rays:samples.length,visible,clear:visible/samples.length,reasons,box:[minX,minY,maxX,maxY],width:maxX-minX,height:maxY-minY,lumaSpan:quantile(.98)-quantile(.08) };
    }
    const ink=(m:any,id?:string) => { if(!m)return null; const centers:any[]=[],corners:any[]=[];
      let signature=2166136261; const geom=m.geometry, pos=geom.attributes.position, index=geom.index, range=(id && m.userData.roadReadouts?.[id])||geom.drawRange;
      if(range.start<geom.drawRange.start||range.count<=0||range.start+range.count>geom.drawRange.start+geom.drawRange.count)throw Error('Reported instrument outside its actual draw call');
      for(let i=range.start;i<Math.min(index?.count??pos.count,range.start+range.count);i++){
        const j=index?index.getX(i):i;for(const v of [pos.getX(j),pos.getY(j),pos.getZ(j)])signature=Math.imul(signature^Math.round(v*100000),16777619)>>>0;}
      verts(m,(a,b,c)=>{centers.push(a.clone().add(b).add(c).multiplyScalar(1/3));corners.push(a.clone(),b.clone(),c.clone());},range);
      const seen=summary(centers,corners);if(!seen)return null;
      // Decode from filled triangle shapes in the car's panel plane, not selected
      // indices, supplied UI text, materials or the game's segment/range table.
      let literal:string|null=null;
      if(id){const poly=corners.map(p=>{const v=root.worldToLocal(p.clone());return [-v.x,v.y];});
        const xx=poly.map(p=>p[0]!),yy=poly.map(p=>p[1]!),L=Math.min(...xx),R=Math.max(...xx),B=Math.min(...yy),T=Math.max(...yy),h=T-B;
        const inkAt=(x:number,y:number)=>{for(let i=0;i<poly.length;i+=3){const edges=[0,1,2].map(j=>{const a=poly[i+j]!,b=poly[i+(j+1)%3]!;return (b[0]!-a[0]!)*(y-a[1]!)-(b[1]!-a[1]!)*(x-a[0]!);});if(edges.every(k=>k>=-1e-10)||edges.every(k=>k<=1e-10))return true;}return false;};
        const test=(x:number,y:number,l=L,r=R)=>inkAt(l+x*(r-l), B+y*h);
        if(id==='gear')literal=test(.45,.075)?'D':Array.from({length:16},(_,i)=>test(.60+i*.024,.12)).some(Boolean)?'R':'P';
        else if(id==='speed'){
          const spans:number[][]=[];for(let i=0;i<xx.length;i+=3)spans.push([Math.min(...xx.slice(i,i+3)),Math.max(...xx.slice(i,i+3))]);spans.sort((a,b)=>a[0]!-b[0]!);
          const digits:number[][]=[];for(const [l,r] of spans){const last=digits.at(-1);if(!last||l!>last[1]!+h*.035)digits.push([l!,r!]);else last[1]=Math.max(r!,last[1]!);}
          const alphabet=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];
          literal=digits.map(([l,r])=>{if(r!-l!<.24*h)return '1';
            const on=(a:number,b:number,y:number)=>Array.from({length:11},(_,i)=>test(a+(b-a)*i/10,y,l,r)).some(Boolean);
            const bar=(top:number)=>Array.from({length:7},(_,i)=>test(.5,top+i*.012,l,r)).some(Boolean);
            const bars=[bar(.923),on(.65,.99,.75),on(.65,.99,.25),bar(.005),on(.01,.35,.25),on(.01,.35,.75),bar(.463)];
            const ix=alphabet.indexOf('abcdefg'.split('').filter((_,i)=>bars[i]).join(''));return ix<0?'?':String(ix);}).join('');
        }
      }
      return {...seen,signature,literal}; };
    // 1.21 sedan renames all meshes after batching: recognise its changing indexed
    // seven-segment draw inside the real instrument group. Never credit the map or HUD.
    const speed = meshes.find(m=>m.userData.roadReadouts?.speed||m.userData.roadReadout==='speed') ?? meshes.find(m=>m.name==='cluster-kilometres-per-hour'||
      (m.parent?.name==='vehicle-driver-instruments' && m.geometry.index?.usage===math.DynamicDrawUsage));
    const gear=meshes.find(m=>m.userData.roadReadouts?.gear||m.userData.roadReadout==='gear');
    const pointer=meshes.find(m=>m.name==='speed-and-bearing-pointers');
    const dialInk = (part:number) => {
      if(!pointer)return null; const pos=pointer.geometry.attributes.position,offset=part*pos.count/2;
      const a=new V().fromBufferAttribute(pos,offset).applyMatrix4(pointer.matrixWorld),b=new V().fromBufferAttribute(pos,offset+1).applyMatrix4(pointer.matrixWorld),c=new V().fromBufferAttribute(pos,offset+2).applyMatrix4(pointer.matrixWorld);
      const dir=b.clone().sub(a),normal=dir.clone().cross(c.clone().sub(a)).normalize();
      const center=b.clone().lerp(c,.5);const centers:any[]=[],corners:any[]=[];
      // Native dial ticks/labels are thin unlit ink very near the needle plane;
      // choose actual triangles on that dial, not an assumed authored dial radius or pose.
      for(const m of meshes)if(m!==pointer && m.material.isMeshBasicMaterial && m.geometry.attributes.color)verts(m,(x,y,z)=>{
        const mid=x.clone().add(y).add(z).multiplyScalar(1/3);if(mid.distanceTo(center)<.097 && Math.abs(normal.dot(mid.clone().sub(center)))<.0035){centers.push(mid);corners.push(x.clone(),y.clone(),z.clone());} });
      return summary(centers,corners);
    };
    // The steering wheel's own projection. A painted touch control may not lie
    // over it: the ray stops at the first opaque surface, so a control over the
    // wheel's hole reads as clear and a control over the rim does not.
    const wheelGroup=root.getObjectByName((car==='car'?'vehicle':car)+'-steering-wheel');
    const wheelMeshes:any[]=[];wheelGroup?.traverseVisible((m:any)=>{if(m.isMesh&&m.material.visible!==false&&!(m.material.transparent&&m.material.opacity<.75))wheelMeshes.push(m);});
    const wheelRay=new math.Raycaster(),wheelDelta=new V();
    const coversWheel=(px:number,py:number)=>{const n=new V((px/W)*2-1,-((py/H)*2-1),.5).unproject(cm);
      wheelDelta.subVectors(n,eye).normalize();wheelRay.set(eye,wheelDelta);wheelRay.near=.01;wheelRay.far=40;
      return !!wheelRay.intersectObjects(wheelMeshes,false)[0];};
    const coverOf=(x:number,y:number,w:number,h:number)=>{let n=0;for(let px=x+2;px<x+w-1;px+=3)for(let py=y+2;py<y+h-1;py+=3)if(coversWheel(px,py))n++;return n;};
    const domUse=document.querySelector('button[data-villa-use]') as HTMLElement|null;
    const useRect=domUse&&!domUse.hidden?domUse.getBoundingClientRect():null;
    const stickCover=(()=>{let n=0;for(let px=stick.x-51;px<=stick.x+51;px+=3)for(let py=stick.y-51;py<=stick.y+51;py+=3){
      if(Math.hypot(px-stick.x,py-stick.y)>51)continue;if(coversWheel(px,py))n++;}return n;})();
    const wheelCover=[...buttons.map(b=>({id:b.id,cover:coverOf(b.x,b.y,b.w,b.h)})),
      ...(useRect&&useRect.width>1?[{id:'use',cover:coverOf(useRect.left-rect.left,useRect.top-rect.top,useRect.width,useRect.height)}]:[]),
      {id:'stick',cover:stickCover}];
    const carState={...g.roadState(car)},course=[];
    for(const z of [12,20,32])for(const x of [-1.4,0,1.4]) { const p=root.localToWorld(new V(x,.08,z));course.push(sample(p)); }
    // NEW: the road the driver can actually see. The lane centre is the driver's own
    // eye line, not the geometric centre of the car. The band runs from the horizon
    // down to the shallowest piece of the car's own furniture that cuts that line.
    const eyeLocal=root.worldToLocal(eye.clone());
    const horizonRow=projected(root.localToWorld(new V(eyeLocal.x,0,600))).y;
    const camF=new V(); cm.getWorldDirection(camF); const camR=new V(1,0,0).applyQuaternion(cm.quaternion);
    // The band is what the driver SEES: keep the first piece of the car's own furniture that
    // lands INSIDE the viewport. A near-camera 3D control disc (the touch joystick) projects
    // above the screen and is not part of the road view; a hit below the screen means the road
    // runs to the bottom edge.
    let bandEdge=Math.min(H,horizonRow), bandBlocker=null;
    for(let deg=.2;deg<50;deg+=.2){ const dir=camF.clone().applyAxisAngle(camR,-deg*Math.PI/180);
      cast.set(eye,dir); cast.near=.01; cast.far=90; const hit=cast.intersectObjects(meshes,false)[0];
      if(!hit) continue;
      const p=projected(hit.point); if(p.z< -1||p.z>1||p.y<0) continue;
      bandEdge=Math.min(p.y,H); bandBlocker=hitName(hit.object); break; }
    // NEW: a real road surface grid, far enough out to be the lane the driver reads.
    const grid=[];
    for(const d of [10,14,20,28,40,56])for(const lat of [-2.1,0,2.1]) grid.push(sample(root.localToWorld(new V(eyeLocal.x+lat,.02,d))));
    const cockpitClear=grid.filter(s=>!s.blocker&&!s.clipped).length;
    const cockpitBlocked=grid.map(s=>s.blocker??(s.clipped?'off-screen':null));
    return { car, size:[W,H],touch:g.touchMode,sim:g.time,pose:carState,seat:g.state.seated,
      roadBand:{px:Math.max(0,bandEdge-horizonRow),horizonRow,edgeRow:bandEdge,blocker:bandBlocker},
      roadGrid:{total:grid.length,cockpitClear,cockpitBlocked},
      light:{preset:g.state.home.timeOfDay,darkness:g.state.home.darkness,minute:g.state.home.clock.minute},raster:[g.scene.renderer.domElement.width,g.scene.renderer.domElement.height],
      camera:{...g.view(),fov:cm.fov,aspect:cm.aspect,world:cm.position.toArray(),q:cm.quaternion.toArray()},frame:g.scene.renderer.info.render.frame,
      roadClear:course.filter(s=>!s.blocker&&!s.clipped&&!s.hud&&!s.native).length,roadRays:course.length,
      roadBlocked:course.map(p=>p.blocker??(p.clipped?'off-screen':p.hud||p.native?'HUD':null)),
      speed:ink(speed,'speed'),gear:ink(gear,'gear'),pointers:ink(pointer),dialSpeed:dialInk(0),dialBearing:dialInk(1),wheelCover };
  },{car,stick:layout.stick});
}

const wrap = (r:number) => Math.atan2(Math.sin(r),Math.cos(r));
// The surveyed centre line of the field's own runway, read from the layout
// instead of the retired survey's hard-coded centre.
const runwayX = VILLA_FLIGHT_RUNWAY_X;

/** The executive jet's published ground corridor, read from the layout the
 * automatic pilot uses. The retired survey's straight hop from the stand to
 * the runway centre line crosses grass: the aeroplane really leaves its stand
 * on the lead-in lane, turns onto the parallel taxiway, runs north to the one
 * connector and crosses east onto the runway centre line. */
const STAND_Z = VILLA_PRIVATE_SKYLARK.z;
const TAXIWAY_X = VILLA_TAXIWAY_CENTRE_X;
const CONNECTOR_Z = VILLA_PRIVATE_CONNECTOR_Z;
/** The ground turn radius the layout's own route uses, read from that route. */
const TURN_R = TAXIWAY_X - VILLA_PRIVATE_TAXI_OUT.skylark[1]!.x;
const OUT_WAYPOINTS: readonly [number, number][] = [
  [TAXIWAY_X - TURN_R, STAND_Z], [TAXIWAY_X, STAND_Z - TURN_R], [TAXIWAY_X, CONNECTOR_Z + TURN_R],
  [TAXIWAY_X + TURN_R, CONNECTOR_Z], [runwayX - TURN_R, CONNECTOR_Z], [runwayX, CONNECTOR_Z - TURN_R],
];
const BACK_WAYPOINTS: readonly [number, number][] = [
  [runwayX, CONNECTOR_Z - TURN_R], [runwayX - TURN_R, CONNECTOR_Z], [TAXIWAY_X + TURN_R, CONNECTOR_Z],
  [TAXIWAY_X, CONNECTOR_Z + TURN_R], [TAXIWAY_X, STAND_Z - TURN_R], [TAXIWAY_X - TURN_R, STAND_Z],
  [VILLA_PRIVATE_TAXI_BACK.skylark[VILLA_PRIVATE_TAXI_BACK.skylark.length - 1]!.x, STAND_Z],
];

/** Aim the walking player by holding normal rotation keys; no assignment to yaw/pitch.
 * Cabin yaw is measured relative to the parked airframe, apron yaw is in world space. */
async function keysFor(page:Page,k:string,seconds:number) {
  await page.keyboard.down(k);try{await page.evaluate(sec=>{const g=(window as any).sight.g;for(let t=sec;t>1e-7;t-=.05)g.update(Math.min(.05,t));},seconds);}
  finally{await page.keyboard.up(k);}
}
async function turnTo(page:Page,target:number) {
  const yaw=await page.evaluate(()=>(window as any).sight.g.yaw),delta=wrap(target-yaw);
  if(Math.abs(delta)>.001)await keysFor(page,delta>0?'ArrowLeft':'ArrowRight',Math.abs(delta)/1.5);
}
async function walkTo(page:Page,x:number,z:number,cabin=false) {
  const position=()=>page.evaluate(c=>{const g=(window as any).sight.g;return {...(c?g.state.jetVisit.eye:g.position)};},cabin);
  const from=await position(),d=Math.hypot(x-from.x,z-from.z);if(d<.02)return;
  await turnTo(page,Math.atan2(from.x-x,from.z-z));await keysFor(page,'w',d/(cabin?1.18:2.75));
  const end=await position();assert(Math.hypot(end.x-x,end.z-z)<.07,`Walk blocked from ${JSON.stringify(from)} to ${x},${z}: ${JSON.stringify(end)}`);
}

/** Compare the real screen plane (and both actual engine shells outside) to the
 * displayed primary camera. A DOM/HUD label or the section's existence is not visibility. */
export async function surveyJet(page:Page,exterior=false) {
  return page.evaluate(exterior=>{
    const {g,math,draw}=(window as any).sight;draw();const scene=g.scene,cam=scene.camera,root=scene.scene.getObjectByName('villa-executive-jet');
    if(!root)throw Error('No installed executive aircraft');
    const V=math.Vector3,W=g.width,H=g.height,meshes:any[]=[];root.traverseVisible((m:any)=>{if(m.isMesh&&m.material.visible!==false&&!(m.material.transparent&&m.material.opacity<.75))meshes.push(m);});
    const ray=new math.Raycaster(),eye=cam.position,canvas=g.canvas,ctx=canvas.getContext('2d'),rawCanvas=document.createElement('canvas');
    rawCanvas.width=canvas.width;rawCanvas.height=canvas.height;const rc=rawCanvas.getContext('2d')!;
    rc.drawImage(scene.lowSpec?scene.cachedFrame:scene.renderer.domElement,0,0,rawCanvas.width,rawCanvas.height);rc.save();rc.scale(rawCanvas.width/W,rawCanvas.height/H);g.drawVignette(rc);rc.restore();
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data,raw=rc.getImageData(0,0,rawCanvas.width,rawCanvas.height).data;
    const rect=canvas.getBoundingClientRect(),buttons=JSON.parse(canvas.dataset.villaButtons);
    const project=(p:any)=>{const n=p.clone().project(cam);return {x:(1+n.x)*W/2,y:(1-n.y)*H/2,z:n.z};};
    const test=(p:any,tolerance:number)=>{const uv=project(p),clip=uv.x<0||uv.x>=W||uv.y<0||uv.y>=H||uv.z< -1||uv.z>1;
      ray.set(eye,p.clone().sub(eye).normalize());ray.near=.01;ray.far=p.distanceTo(eye)-tolerance;
      const hit=ray.intersectObjects(meshes,false)[0];
      const idx=4*(Math.floor(uv.x*canvas.width/W)+canvas.width*Math.floor(uv.y*canvas.height/H));
      const diff=[0,1,2].some(k=>Math.abs(pixels[idx+k]-raw[idx+k])>22);
      const b=buttons.find((b:any)=>uv.x>=b.x&&uv.x<b.x+b.w&&uv.y>=b.y&&uv.y<b.y+b.h),dom=document.elementFromPoint(rect.x+uv.x*rect.width/W,rect.y+uv.y*rect.height/H);
      return clip?'off-screen':hit?hit.object.name||hit.object.parent?.name||'opaque surface':b?'HUD '+b.id:diff?'HUD pixels':dom?.tagName==='BUTTON'?'native target':null;};
    const summary=(pts:any[],corners:any[],tolerance=.009)=>{const reasons:Record<string,number>={};let visible=0;
      for(const p of pts){const why=test(p,tolerance);if(why)reasons[why]=(reasons[why]??0)+1;else visible++;}
      const uv=corners.map(project),xs=uv.map(t=>t.x),ys=uv.map(t=>t.y),box=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)],luma:number[]=[];
      for(let y=Math.max(0,Math.floor(box[1]!));y<Math.min(H,Math.ceil(box[3]!));y++)for(let x=Math.max(0,Math.floor(box[0]!));x<Math.min(W,Math.ceil(box[2]!));x++){
        const i=4*(Math.floor(x*canvas.width/W)+canvas.width*Math.floor(y*canvas.height/H));luma.push(.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2]);}
      luma.sort((a,b)=>a-b);const q=(t:number)=>luma[Math.floor((luma.length-1)*t)]??0;return {visible,total:pts.length,clear:visible/pts.length,reasons,box,lumaSpan:q(.98)-q(.08)};};
    const meshVerts=(m:any,range:{start:number;count:number},stride:number)=>{const pos=m.geometry.attributes.position,idx=m.geometry.index,points:any[]=[],corners:any[]=[];
      const v=(i:number)=>m.getVertexPosition(idx?idx.getX(i):i,new V()).applyMatrix4(m.matrixWorld);
      const stop=Math.min(idx?.count??pos.count,range.start+range.count);for(let i=range.start;i+2<stop;i+=3*stride){const a=v(i),b=v(i+1),c=v(i+2);points.push(a.clone().add(b).add(c).multiplyScalar(1/3));corners.push(a,b,c);}return {points,corners};};
    const f={...g.state.jet};let pfd=null,numerals=null,engines=null,perimeter:null|(string|null)[]=null,buttonOverlap:string[]=[];
    if(g.state.seated==='jet'){
      const print=root.getObjectByName('exec-avionics-print'),range=print?.geometry.userData.cabinSections?.find((s:any)=>s.name==='pfd-left');
      if(!range)throw Error('No separately identifiable real left PFD');
      const {points,corners}=meshVerts(print,range,Math.max(1,Math.floor(range.count/246)));pfd=summary(points,corners);
      const min=print.geometry.userData.cabinSections.find((s:any)=>s.name==='pfd-left');const all=meshVerts(print,min,1).corners.map(p=>root.worldToLocal(p.clone()));
      const lo=Math.min(...all.map(p=>p.x)),hi=Math.max(...all.map(p=>p.x)),bot=Math.min(...all.map(p=>p.y)),top=Math.max(...all.map(p=>p.y));
      perimeter=[[.025,.025],[.5,.025],[.975,.025],[.025,.5],[.975,.5],[.025,.975],[.5,.975],[.975,.975]].map(([u,v])=>{
        const x=lo+u!*(hi-lo),y=bot+v!*(top-bot);const at=all.reduce((a,b)=>Math.hypot(a.x-x,a.y-y)<Math.hypot(b.x-x,b.y-y)?a:b);return test(root.localToWorld(at.clone()),.009);});
      const [x0,y0,x1,y1]=pfd.box;buttonOverlap=buttons.filter((b:any)=>b.x<x1!&&b.x+b.w>x0!&&b.y<y1!&&b.y+b.h>y0!).map((b:any)=>b.id);
      const digits=root.getObjectByName('exec-avionics-numerals');if(!digits)throw Error('No physical PFD numerals');
      const active=meshVerts(digits,digits.geometry.drawRange,1),left=active.points.filter(p=>{const x=root.worldToLocal(p.clone()).x;return x>lo&&x<hi;});
      if(!left.length)throw Error('No lit number faces on left PFD');numerals=summary(left,left,.001);
    } else if(exterior){
      const shell=root.getObjectByName('skylark-pressure-airframe'),ranges=shell?.geometry.userData.partRanges;if(!ranges)throw Error('No installed nacelles');
      engines=['port-nacelle','starboard-nacelle'].map(id=>{const r=ranges[id];if(!r)throw Error('No real '+id);
        const {points,corners}=meshVerts(shell,{start:r.firstTriangle*3,count:r.triangleCount*3},Math.max(1,Math.floor(r.triangleCount/84)));return {id,...summary(points,corners,.006)};});
    }
    const ahead=g.state.seated==='jet'?[-5,0,5].flatMap(x=>[-1.2,0,1.2].map(y=>test(root.localToWorld(new V(x,root.worldToLocal(eye.clone()).y+y,-48)),.01))):null;
    return {size:[W,H],touch:g.touchMode,seat:g.state.seated,sim:g.time,jet:f,willow:{...g.state.flight},door:g.state.jetVisit.door,cabinPhase:g.state.jetVisit.phase,
      ahead,perimeter,buttonOverlap,deviceTargets:buttons.map(({id,x,y,w,h}:any)=>({id,x,y,w,h})),light:{preset:g.state.home.timeOfDay,darkness:g.state.home.darkness,minute:g.state.home.clock.minute},raster:[scene.renderer.domElement.width,scene.renderer.domElement.height],
      feet:{...g.position},camera:{...g.view(),world:cam.position.toArray(),q:cam.quaternion.toArray(),fov:cam.fov,aspect:cam.aspect},frame:scene.renderer.info.render.frame,pfd,numerals,engines};
  },exterior);
}

export async function visitAircraft(page:Page,touch:boolean,fullFlight:boolean,
  capture:(name:string,data:Awaited<ReturnType<typeof surveyJet>>)=>Promise<void>,film?:(n:number)=>Promise<void>,night=false) {
  const shot=async(name:string,exterior=false)=>{const r=await surveyJet(page,exterior);await capture(name,r);return r;};
  // Start by the GARAGE door. Even the spectator crosses the original 1.1 km road
  // by actually riding in the sedan, then walks from it. No posed airport spawn.
  await boardRoadCar(page,'car',touch);await draw(page);await chooseRoadRoute(page,'airport',touch);
  const trip=await rideTo(page,'car','arrived');assert(trip.distance>1050&&trip.speed===0);
  await leaveRoadCar(page,'car',touch);
  await walkTo(page,VILLA_AIRPORT_DROPOFF.x,VILLA_AIRPORT_DROPOFF.z-5);await walkTo(page,VILLA_AIRPORT_DROPOFF.x,VILLA_AIRPORT_DROPOFF.z);
  // The jet stands on the private apron now. The visitor follows the PUBLISHED
  // boarding route: the drop-off kerb link, the promenade, the jet's own branch
  // and its door. The retired standalone executive apron and its footpath are
  // gone, and no waypoint of theirs is walked any more.
  const jetRoute=VILLA_PRIVATE_BOARDING_ROUTES.skylark;
  await walkTo(page,jetRoute[0]!.x,jetRoute[0]!.z);await walkTo(page,jetRoute[1]!.x,jetRoute[1]!.z);
  if(fullFlight){
    // Inspect both rear-mounted engines from the private apron's own promenade:
    // a legal surface a visitor stands on, not a studio camera. The nacelles
    // hang on the jet's rear flanks, five metres aft of its stand reference.
    const promenadeX=(VILLA_PRIVATE_PROMENADE.minX+VILLA_PRIVATE_PROMENADE.maxX)/2;
    await walkTo(page,promenadeX,VILLA_PRIVATE_SKYLARK.z);
    await turnTo(page,Math.atan2(promenadeX-(VILLA_PRIVATE_SKYLARK.x-5.4),0));
    const aft=await shot('outside-rear-twin-engines',true);
    assert(aft.engines?.length===2&&aft.engines.every(r=>r.visible>=2),'both real nacelles must have visible faces from the promenade');
  }
  await walkTo(page,jetRoute[2]!.x,jetRoute[2]!.z);
  await turnTo(page,Math.atan2(jetRoute[2]!.x-(VILLA_PRIVATE_SKYLARK.x-5.4),jetRoute[2]!.z-VILLA_PRIVATE_SKYLARK.z));await shot('outside-walk');
  await walkTo(page,jetRoute[3]!.x,jetRoute[3]!.z);
  await turnTo(page,Math.atan2(jetRoute[3]!.x-VILLA_PRIVATE_SKYLARK.x,jetRoute[3]!.z-VILLA_PRIVATE_SKYLARK.z));await shot('exterior-three-quarter');
  await walkTo(page,VILLA_PRIVATE_SKYLARK.boarding.x,100);
  await turnTo(page,Math.atan2(VILLA_PRIVATE_SKYLARK.boarding.x-VILLA_PRIVATE_SKYLARK.x,100-VILLA_PRIVATE_SKYLARK.z));await shot('exterior-six-metres');
  await walkTo(page,VILLA_PRIVATE_SKYLARK.boarding.x,VILLA_PRIVATE_SKYLARK.boarding.z);
  assert.equal(await page.evaluate(()=>(window as any).sight.g.hotspot()?.id),'executive-jet');
  await use(page,touch);await tick(page,18);await shot('stairs-opening');
  const climb=async(mid:boolean)=>page.evaluate(mid=>{const {g,tick}=(window as any).sight,v=g.state.jetVisit;let last=g.view(),h0=last.y,peakStep=0,open=false,onStairs=false;
    for(let i=0;i<220;i++){tick();const p=g.view();peakStep=Math.max(peakStep,Math.hypot(p.x-last.x,p.y-last.y,p.z-last.z));last=p;open||=v.door===1;onStairs||=v.phase==='boarding'&&v.eye.y>2.05&&v.eye.y<2.68;
      if(mid?onStairs:v.phase==='cabin')return {rise:p.y-h0,peakStep,open,onStairs,seat:g.state.seated};}throw Error('Did not reach actual stair/cabin milestone');},mid);
  const firstHalf=await climb(true);await shot('stairs-midway');const secondHalf=await climb(false);
  const ascent={rise:firstHalf.rise+secondHalf.rise,peakStep:Math.max(firstHalf.peakStep,secondHalf.peakStep),open:firstHalf.open&&secondHalf.open,onStairs:firstHalf.onStairs,seat:secondHalf.seat};
  assert(ascent.open&&ascent.onStairs&&ascent.rise>.9&&ascent.peakStep<.15&&ascent.seat==='jet-cabin',`No continuous stair ascent: ${JSON.stringify(ascent)}`);
  await tick(page,105);await shot('cabin-from-entry');
  await walkTo(page,0,.78,true);await turnTo(page,-.65);await shot('cabin-club-table');
  await walkTo(page,0,3.08,true);await turnTo(page,0);await shot('cabin-from-aft');
  await walkTo(page,0,-4.53,true);assert.equal(await page.evaluate(()=>(window as any).sight.g.state.jetVisit.action),'pilot');
  await use(page,touch);await tick(page,140);
  assert(await page.evaluate(()=>{const g=(window as any).sight.g;return g.state.seated==='jet'&&g.state.jetVisit.readyToFly;}));
  const cockpit=await shot('cockpit-'+(touch?'portrait':'desktop'));
  const pfd=(r:typeof cockpit)=>{assert(r.pfd&&r.numerals);assert(r.pfd.clear>=.92&&r.numerals.clear>=.95,`Left PFD obscured: ${JSON.stringify({size:r.size,pfd:r.pfd,numerals:r.numerals})}`);
    assert.deepEqual(r.buttonOverlap,[],'Flight control intrudes on the physical left PFD');assert(r.perimeter&&r.perimeter.filter(p=>!p).length>=7,'PFD perimeter obscured');
    assert(r.ahead&&r.ahead.filter(p=>!p).length>=6,`Forward window occluded: ${JSON.stringify(r.ahead)}`);
    const [x,y,X,Y]=r.pfd.box;assert(x>=0&&y>=0&&X<=r.size[0]&&Y<=r.size[1]&&X-x>47&&Y-y>23,'Left PFD clipped or too small to inspect');};pfd(cockpit);
  if(touch){await viewport(page,568,320);pfd(await shot('cockpit-landscape'));await viewport(page,320,568);}
  if(night){await normalTime(page,'night');const n=await shot('night-flightdeck');pfd(n);assert(n.pfd!.lumaSpan>40,'Night PFD lacks contrast in actual raster');await normalTime(page,'day');}
  const willow=JSON.stringify(cockpit.willow);if(!fullFlight)return {roadDistance:trip.distance,ascent,pattern:null};
  const held=new Set<FlightKey>();let frame=0,nextFilm=-1;
  const step=async(keys:FlightKey[],n:number)=>{
    for(const k of [...held])if(!keys.includes(k)){await page.keyboard.up(k);held.delete(k);}
    for(const k of keys)if(!held.has(k)){await page.keyboard.down(k);held.add(k);}
    const state=await page.evaluate(({n,willow})=>{const {g,tick}=(window as any).sight,f=g.state.jet;for(let i=0;i<n;i++){
      const x=f.x,y=f.y,z=f.z;tick();if(f.autopilot||g.state.seated!=='jet'||Math.hypot(f.x-x,f.y-y,f.z-z)>3.1)throw Error('Flight interrupted, teleported or AP engaged');}
      if(JSON.stringify(g.state.flight)!==willow)throw Error('Unattended Willow moved');return {...f};},{n,willow});
    if(film&&state.airborne&&frame<32&&state.airborneSeconds>=nextFilm){await draw(page);await film(frame++);nextFilm=state.airborneSeconds+.5;}return state;
  };
  const pattern=await flyManualPattern(cockpit.jet,step,async name=>{const r=await shot(name);pfd(r);
    if(name==='manual-bank'){await use(page,false);assert.equal(await page.evaluate(()=>(window as any).sight.g.state.seated),'jet','cannot stand in flight');}})
    .finally(async()=>{for(const k of held)await page.keyboard.up(k);held.clear();});
  await shot('own-stand');await use(page,touch);await tick(page,120);
  await walkTo(page,0,-3.75,true);await walkTo(page,-.55,-3.75,true);assert.equal(await page.evaluate(()=>(window as any).sight.g.state.jetVisit.action),'door');
  await use(page,touch);await tick(page,140);assert.equal(await page.evaluate(()=>(window as any).sight.g.state.seated),null);await shot('back-on-apron');
  // The tourer is reached on the private apron promenade: back down the jet's
  // own branch, then south along the promenade to the Willow's own branch.
  // The published Willow route starts at the drop-off kerb on the far side of
  // the apron, so the visitor rejoins that route where it meets the promenade.
  for(const p of [...VILLA_PRIVATE_BOARDING_ROUTES.skylark].reverse().slice(0,3))await walkTo(page,p.x,p.z);
  for(const p of VILLA_PRIVATE_WALK.slice(2))await walkTo(page,p.x,p.z);
  assert.equal(await page.evaluate(()=>(window as any).sight.g.hotspot()?.id),'private-plane');await use(page,touch);await tick(page,24);
  await keysFor(page,'ArrowUp',.94);await tick(page,18);const old=await shot('willow-still-drives');assert(old.seat==='plane'&&old.willow.speed>1&&old.willow.distance>1&&old.jet.speed===0&&old.jet.landings===1);
  return {roadDistance:trip.distance,ascent,pattern};
}
/** A short manual traffic pattern. These are the SAME discrete keys that a player holds.
 * No game planner/aircraft setters/skip-to-waypoint. All tolerances concern observations.
 * The longer ground/air ticks are executed in one page call, not one round trip per frame. */
export async function flyManualPattern(initial: Aircraft,
  step: (keys: FlightKey[], ticks:number) => Promise<Aircraft>, witness: (name:string,air:Aircraft)=>Promise<void>) {
  const home={x:initial.x,z:initial.z,heading:initial.heading}; let s=initial, samples=0, peakBank=0, peakHeight=0, bankFrame=false, finalFrame=false;
  const states=new Set<string>(), trace:{phase:string;x:number;y:number;z:number;speed:number;bank:number;heading:number}[]=[];let sim=0,nextSample=0;
  const aim=(x:number,z:number)=>wrap(Math.atan2(x-s.x,s.z-z)-s.heading), diag=()=>JSON.stringify({sim,s});
  const hand=async(desiredPower:number,turn:number,pitch:number,brake:boolean,ground:boolean,nominal:number)=>{
    const keys:FlightKey[]=[];const diff=desiredPower-s.throttle;
    let n=nominal;
    if(brake)keys.push('Space');else if(Math.abs(diff)>.015){keys.push(diff>0?'ArrowUp':'ArrowDown');n=Math.min(n,Math.max(1,Math.round(Math.abs(diff)/.026)));}
    const error=turn-(ground?s.steer*.085:s.bank*.71);
    if(Math.abs(error)>(ground?.022:.027)){keys.push(error>0?'d':'a');if(Math.abs(error)<.12)n=Math.min(n,2);}
    if(pitch)keys.push(pitch>0?'w':'s');
    const old=s;s=await step(keys,n);sim+=n*.05;samples++;states.add(s.phase);
    assert(!s.autopilot,'Jet AP must remain disengaged for the entire pattern');
    assert(Math.hypot(s.x-old.x,s.z-old.z,s.y-old.y)<n*.05*65+.02,'discontinuous aircraft motion');
    peakBank=Math.max(peakBank,Math.abs(s.bank));peakHeight=Math.max(peakHeight,s.y-s.groundY);
    if(sim>=nextSample){trace.push({phase:s.phase,x:s.x,y:s.y,z:s.z,speed:s.speed,bank:s.bank,heading:s.heading});nextSample=sim+2;}
  };
  const taxi=async(x:number,z:number,cruise:number)=>{
    const start=sim;while(sim-start<110){const d=Math.hypot(x-s.x,z-s.z),turn=aim(x,z);
      if(d<.49&&s.speed<.13)return;
      // The service-brake stopping envelope must NOT hold a stationary aircraft
      // just outside the marker forever. Creep the remaining centimetres on power.
      const brake=d<.49||(s.speed>.18 && d<.36+s.speed*s.speed/13)||Math.abs(turn)>.33;
      await hand(brake?0:Math.min(cruise,Math.max(1.25,d*.72))/56,d<.49?0:turn,0,brake,true, d>15?12:4);}
    throw Error(`Taxi did not reach ${x},${z}: ${diag()}`);
  };
  const align=async(h:number)=>{const start=sim;while(Math.abs(wrap(h-s.heading))>.035||Math.abs(s.steer)>.12){
    if(sim-start>38)throw Error('Failed to align: '+diag()); await hand(0,wrap(h-s.heading),0,true,true,4);}};
  for(const [x,z] of OUT_WAYPOINTS)await taxi(x,z,3.3); await align(0);
  const start=sim; while(s.y-initial.y<43){if(sim-start>70)throw Error('No manual runway liftoff: '+diag());
    await hand(.70,aim(runwayX,s.z-30),1,false,!s.airborne,8);
    if(s.airborne&&s.y-s.groundY>4&&!states.has('witness-climb')){states.add('witness-climb');await witness('takeoff',s);}}
  assert(s.airborne&&s.flights===1);assert(s.z<135 && s.z> -400);
  for(const [x,z] of [[835,-202],[733,-385],[840,-568],[987,-601],[runwayX,-493]]){
    const start=sim;while(Math.hypot(x-s.x,z-s.z)>44){if(sim-start>85)throw Error(`Lost manual turn to ${x},${z}: ${diag()}`);
      const h=62-s.y-s.verticalSpeed*.68,pitch=h>2?1:h< -2?-1:0;
      await hand(.34,aim(x,z),pitch,false,false,7);
      if(!bankFrame&&Math.abs(s.bank)>.3){bankFrame=true;await witness('manual-bank',s);}}
  }
  const finalStart=sim; while(s.airborne){if(sim-finalStart>90)throw Error('Did not touch down: '+diag());
    const glide=Math.max(-3,(-135-s.z)*.14),h=glide-s.y-s.verticalSpeed*.57;
    await hand(.17,aim(runwayX,s.z+32),h>1.1?1:h<-.7?-1:0,false,false,5);
    if(s.z> -306&&s.z<100&&s.y-s.groundY>2&&!finalFrame){finalFrame=true;await witness('over-runway',s);}}
  assert(finalFrame&&s.landings===1&&s.flights===1&&Math.abs(s.x-runwayX)<5&&s.z>=-315&&s.z<=135,`Touchdown not on the common strip: ${diag()}`);
  await witness('touchdown',s);
  // Continue south along the strip and turn back onto the apron, finally approach
  // the stand facing the documented direction. No direct reset or automatic parking.
  await taxi(BACK_WAYPOINTS[0]![0],BACK_WAYPOINTS[0]![1],12);
  for(const [x,z] of BACK_WAYPOINTS.slice(1))await taxi(x,z,3.3);
  await taxi(home.x,home.z,1.8);await align(home.heading);
  for(let n=0;n<20&&s.phase!=='parked';n++)await hand(0,0,0,true,true,4);
  assert(s.phase==='parked'&&!s.autopilot&&s.speed<.13&&s.throttle<.02&&Math.hypot(s.x-home.x,s.z-home.z)<.87,`Not home: ${diag()}`);
  assert(peakHeight>40&&peakBank>.30&&bankFrame);
  return {samples,sim,peakHeight,peakBank,phases:[...states],trace,home,end:s};
}
