import { expect, test, type Page } from '@playwright/test';
import { gameModuleUrl } from '../../../tests/support/releases';
import { villaRegression } from './villaBrowserCases';
import { boardRoadCar, chooseRoadRoute, draw, leaveRoadCar, mountWitness, releaseWitness, rideTo, tick, use, viewport } from './executiveCockpitWitness';
import { TOW_SECONDS } from '../src/villaHangar.js';
import { VILLA_HANGAR, VILLA_PRIVATE_BOARDING_ROUTES, VILLA_PRIVATE_G700 } from '../src/villaAirfieldLayout.js';

const wrap = (r:number) => Math.atan2(Math.sin(r), Math.cos(r));

/** Aim the walking player by holding normal rotation keys; no assignment to yaw/pitch. */
async function keysFor(page:Page, k:string, seconds:number) {
  await page.keyboard.down(k);
  try { await page.evaluate(sec => { const g=(window as any).sight.g; for (let t=sec;t>1e-7;t-=.05) g.update(Math.min(.05,t)); }, seconds); }
  finally { await page.keyboard.up(k); }
}
async function turnTo(page:Page, target:number) {
  const yaw = await page.evaluate(() => (window as any).sight.g.yaw), delta = wrap(target-yaw);
  if (Math.abs(delta) > .001) await keysFor(page, delta>0 ? 'ArrowLeft' : 'ArrowRight', Math.abs(delta)/1.5);
}
async function walkTo(page:Page, x:number, z:number, cabin=false) {
  const position = () => page.evaluate(c => ({ ...(c ? (window as any).sight.g.state.grandJetVisit.eye : (window as any).sight.g.position) }), cabin);
  const from = await position(), d = Math.hypot(x-from.x, z-from.z);
  if (d < .02) return;
  await turnTo(page, Math.atan2(from.x-x, from.z-z));
  await keysFor(page, 'w', d/(cabin ? 1.18 : 2.75));
  const end = await position();
  expect(Math.hypot(end.x-x, end.z-z), `walk to ${x},${z} from ${JSON.stringify(from)} ended at ${JSON.stringify(end)}`).toBeLessThan(.12);
}

async function panel(page:Page,touch:boolean,area:'sys'|'suite',button:'next'|'prev'|'use') {
  if(!touch) {
    await page.keyboard.press(button==='next'?'q':button==='prev'?'Shift+q':area==='sys'?'f':'e');
    return;
  }
  const pos=await page.evaluate(id=>{
    const {g}=(window as any).sight;
    const b=g.buttons().find((b:any)=>b.id===id),c=g.canvas.getBoundingClientRect();
    if(!b||b.x<0||b.y<0||b.x+b.w>g.width||b.y+b.h>g.height)throw Error('Missing or clipped '+id);
    return [c.left+(b.x+b.w/2)*c.width/g.width,c.top+(b.y+b.h/2)*c.height/g.height];
  },area+'-'+button);
  await page.touchscreen.tap(pos[0],pos[1]);
}

/** The closed loop uses ordinary keys and the on-screen controls. */
async function grandJetLoop(page:Page, touch:boolean, driveToAirport=true) {
  if (driveToAirport) {
    await boardRoadCar(page, 'car', touch);
    await draw(page);
    await chooseRoadRoute(page, 'airport', touch);
    const trip = await rideTo(page, 'car', 'arrived');
    expect(trip.distance).toBeGreaterThan(85);
    await leaveRoadCar(page, 'car', touch);
    const [,entrance,junction,branch]=VILLA_PRIVATE_BOARDING_ROUTES.g700;
    await walkTo(page,entrance.x,entrance.z);
    await walkTo(page,junction.x,junction.z);
    await draw(page);
    const service=async (id:'next'|'prev'|'use')=>panel(page,touch,'sys',id);
    const ground=()=>page.evaluate(()=>{
      const {g}=(window as any).sight,sys=g.state.grandJetVisit.suite.systems;
      return [g.state.grandJet.x,g.state.grandJet.z,sys.towing,sys.opening,sys.dispatch];
    });
    const tow = async () => {
      await service('use');
      await tick(page, TOW_SECONDS * 20 - 10);
      expect((await ground())[2]).toBe(true);
      await tick(page, 20);
    };
    await tow();
    expect(await ground()).toEqual([VILLA_HANGAR.x,VILLA_HANGAR.z,false,1,false]);
    await service('next');await service('use');await tick(page,90);
    expect(await ground()).toEqual([VILLA_HANGAR.x,VILLA_HANGAR.z,false,0,false]);
    await service('prev');await service('use');await tick(page,5);
    expect(await ground()).toEqual([VILLA_HANGAR.x,VILLA_HANGAR.z,false,0,false]);
    await service('next');await service('use');await tick(page,90);
    await service('prev');await tow();
    expect(await ground()).toEqual([VILLA_PRIVATE_G700.x,VILLA_PRIVATE_G700.z,false,1,true]);
    await walkTo(page,branch.x,branch.z);
  }
  await walkTo(page, VILLA_PRIVATE_G700.boarding.x, VILLA_PRIVATE_G700.boarding.z);
  expect(await page.evaluate(() => (window as any).sight.g.hotspot()?.id)).toBe('grand-jet');
  await use(page, touch);
  // The door opens, the stair deploys and the visitor walks up it.
  const ascent = await page.evaluate(() => {
    const { g, tick } = (window as any).sight, v = g.state.grandJetVisit;
    let last = g.view(), h0 = last.y, peakStep = 0, open = false, onStairs = false;
    for (let i=0;i<700;i++) {
      tick(); const p = g.view();
      peakStep = Math.max(peakStep, Math.hypot(p.x-last.x, p.y-last.y, p.z-last.z)); last = p;
      open ||= v.door === 1; onStairs ||= v.phase === 'boarding' && v.eye.y > 2.9;
      if (v.phase === 'cabin') return { rise: p.y-h0, peakStep, open, onStairs, seat: g.state.seated };
    }
    throw Error('Did not reach the Grand Jet cabin');
  });
  expect(ascent.open && ascent.onStairs && ascent.seat === 'grand-jet-cabin', `no continuous stair ascent: ${JSON.stringify(ascent)}`).toBe(true);
  expect(ascent.rise).toBeGreaterThan(1.2);
  expect(ascent.peakStep).toBeLessThan(.15);
  // The club cabin: walk the aisle aft, then forward to the flight deck.
  await walkTo(page, 0, -5.89, true);
  await use(page,touch);
  expect(await page.evaluate(()=>(window as any).sight.g.state.grandJetVisit.suite.seat)).toBe(0);
  await panel(page,touch,'suite','next');await panel(page,touch,'suite','use');
  expect(await page.evaluate(()=>(window as any).sight.g.state.grandJetVisit.suite.belt)).toBe(true);
  await panel(page,touch,'suite','use');await panel(page,touch,'suite','prev');
  await use(page,touch);
  await walkTo(page, 0, -1.35, true);
  await walkTo(page, .169, 3.5, true);
  await use(page,touch);
  expect(await page.evaluate(()=>(window as any).sight.g.state.grandJetVisit.suite.bedTV)).toBe(true);
  await use(page,touch);
  await walkTo(page, .169, 4.55, true);
  await turnTo(page,Math.PI);await keysFor(page,'w',1/1.18);
  expect(await page.evaluate(()=>(window as any).sight.g.state.grandJetVisit.eye.z)).toBeCloseTo(5.55,2);
  await use(page,touch);await tick(page,40);await use(page,touch);
  expect(await page.evaluate(()=>(window as any).sight.g.state.grandJetVisit.suite.water)).toBeLessThan(100);
  await walkTo(page, 0, -9.87, true);
  expect(await page.evaluate(() => (window as any).sight.g.state.grandJetVisit.action)).toBe('pilot');
  await use(page, touch);
  await tick(page, 180);
  expect(await page.evaluate(() => { const g=(window as any).sight.g;
    return g.state.seated === 'grand-jet' && g.state.grandJetVisit.readyToFly; })).toBe(true);
  const deck = await page.evaluate(() => {
    const { g, math, draw } = (window as any).sight; draw();
    const scene = g.scene, cam = scene.camera, root = scene.scene.getObjectByName('villa-grand-jet');
    if (!root) throw Error('The Grand Jet is not installed');
    const V = math.Vector3, ray = new math.Raycaster(), eye = cam.position.clone();
    const forward = new V(0,0,-1).applyQuaternion(cam.quaternion);
    ray.set(eye, forward); ray.near = .01; ray.far = 400;
    const hits = ray.intersectObject(root, true);
    const first = hits[0];
    return { installed: true, glazing: first ? first.object.name : null,
      eye: eye.toArray(), forward: forward.toArray(), fov: cam.fov, size: [g.width, g.height] };
  });
  expect(deck.installed).toBe(true);
  expect(deck.glazing, 'the forward view must look through the windscreen glazing').toBe('grandjet-clear-glazing');
  const deckSize = deck.size as number[];
  const flyUntil=async (phase:string)=>page.evaluate(phase=>{
    const {g,tick}= (window as any).sight,f=g.state.grandJet;
    for(let i=0;i<11000;i++){
      const x=f.x,y=f.y,z=f.z;tick();
      if(Math.hypot(f.x-x,f.y-y,f.z-z)>3.5)throw Error('flight discontinuity');
      if(f.phase===phase)return {...f};
    }
    throw Error('missed '+phase+' in '+JSON.stringify(f));
  },phase);
  if(touch){
    const point=await page.evaluate(()=>{
      const {g}=(window as any).sight,b=g.buttons().find((b:any)=>b.id==='flight-ap');
      const r=g.canvas.getBoundingClientRect();
      return [r.left+(b.x+b.w/2)*r.width/g.width,r.top+(b.y+b.h/2)*r.height/g.height];
    });
    await page.touchscreen.tap(point[0],point[1]);
  }else await page.keyboard.press('v');
  const cruise=await flyUntil('scenic');
  expect(cruise.airborne&&cruise.autopilot).toBe(true);
  await use(page,touch);await tick(page,120);
  expect(await page.evaluate(()=>(window as any).sight.g.state.grandJetVisit.suite.crew)).toBe(true);
  await walkTo(page,0,-5.9,true);await use(page,touch);
  await draw(page);
  const end=await flyUntil('parked');
  expect(end.landings).toBe(cruise.landings+1);
  expect(Math.hypot(end.x-VILLA_PRIVATE_G700.x,end.z-VILLA_PRIVATE_G700.z)).toBeLessThan(.05);
  expect(end.autopilot).toBe(false);
  await use(page,touch);
  await walkTo(page,0,-9.05,true);await walkTo(page,-.6,-9.05,true);
  expect(await page.evaluate(() => (window as any).sight.g.state.grandJetVisit.action)).toBe('door');
  await use(page, touch); await tick(page, 200);
  expect(await page.evaluate(() => (window as any).sight.g.state.seated)).toBe(null);
  return { ascent, cruise, end, size:deckSize };
}

villaRegression('the Grand Jet: walk to the stand, board, take the captain seat, fly a circuit and come home', async ({page}) => {
  test.setTimeout(300_000);
  const errors:string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 896, height: 560 });
  await mountWitness(page, gameModuleUrl('villa'));
  try {
    // Check both sightlines against the full scene, including window
    // mullions, cars, trees, fencing and the hangar, before leaving home.
    const sightlines=await page.evaluate(({x,z})=>{
      const {g,math,draw}= (window as any).sight;
      draw();
      const world=g.scene.scene;
      world.updateMatrixWorld(true);
      const ray=new math.Raycaster(),V=math.Vector3;
      return [[25,1.66,5.6],[23.8,8.85,3.2]].map(([east,up,south])=>{
        const from=new V(east,up,south);
        return [[2.3,-13],[2.4,0],[7.5,15]].map(([height,offset])=>{
          ray.set(from,new V(x,height,z+offset).sub(from).normalize());
          const hit=ray.intersectObject(world,true).find((h:any)=>{
            for(let o=h.object;o;o=o.parent)if(!o.visible)return false;
            const mat=h.object.material;
            return !mat?.transparent||mat.opacity>.96;
          });
          return hit?.object.parent?.name;
        });
      });
    },VILLA_PRIVATE_G700);
    expect(sightlines).toEqual(Array.from({length:2},()=>Array(3).fill('villa-grand-jet')));
    const r = await grandJetLoop(page, false);
    await test.info().attach('grand-jet-desktop', { body: JSON.stringify(r), contentType: 'application/json' });
    expect(errors).toEqual([]);
  } finally { await releaseWitness(page); }
});

test.describe('the Grand Jet on a phone', () => {
  test.use({ hasTouch:true, isMobile:true, viewport:{width:320,height:568}, deviceScaleFactor:1 });
  villaRegression('the same closed loop holds in portrait and in landscape', async ({page}) => {
    test.setTimeout(420_000);
    const errors:string[] = []; page.on('pageerror', e => errors.push(e.message));
    await mountWitness(page, gameModuleUrl('villa'));
    try {
      const portrait = await grandJetLoop(page, true);
      await test.info().attach('grand-jet-portrait', { body: JSON.stringify(portrait), contentType: 'application/json' });
      expect(portrait.size, 'the portrait flight deck must be measured in portrait').toEqual([320, 568]);
      // The same closed loop, in landscape, from the visitor's own stand.
      await viewport(page, 568, 320);
      const landscape = await grandJetLoop(page, true, false);
      await test.info().attach('grand-jet-landscape', { body: JSON.stringify(landscape), contentType: 'application/json' });
      expect(landscape.size, 'the landscape flight deck must be measured in landscape').toEqual([568, 320]);
      expect(errors).toEqual([]);
    } finally { await releaseWitness(page); }
  });
});
