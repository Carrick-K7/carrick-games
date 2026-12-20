import { test, expect, type Page } from '@playwright/test';
import { gameModuleUrl } from '../../../tests/support/releases';
import { VILLA_ROAD_VEHICLES, type VillaRoadVehicle } from '../src/villaFleet';
import { villaRegression } from './villaBrowserCases';
import { mountWitness, releaseWitness, tick, use } from './executiveCockpitWitness';

const vehicles = [...VILLA_ROAD_VEHICLES, 'scooter'] as const;
type Vehicle = VillaRoadVehicle | 'scooter';

/** Only place the pedestrian. Reach speed using the actual game listeners,
 * automatic doors, live obstacles, input interlocks and 50 ms controller steps. */
async function mount(page: Page, id: Vehicle) {
  const prompt = await page.evaluate(id => {
    const {g, tick} = (window as any).sight;
    const bike = g.state.scooter;
    const p = id === 'scooter' ? {x:bike.x+1,y:0,z:bike.z-.23} : g.roadAnchors(id).exit;
    g.position = {...p}; g.eyeY = p.y;
    g.canvas.focus();
    tick(2);
    return {clear:g.canFit(1.75), at:g.hotspot()?.id};
  }, id);
  expect(prompt).toEqual({clear:true, at:id});
  await use(page, false);
  await tick(page, 55);
  expect(await read(page)).toMatchObject({id, speed:0, distance:0, collisions:0});
}

async function read(page: Page) {
  return page.evaluate(() => {
    const {g} = (window as any).sight;
    const id = g.state.seated;
    const v = id === 'scooter' ? g.state.scooter : id && g.roadState(id);
    return {id,...v};
  });
}

/** Check the actual lamp material on each mounted model, even when the
 * wheels are no longer moving and the pose cache can be reused. */
async function redLamp(page: Page) {
  return page.evaluate(() => {
    const {g} = (window as any).sight;
    const id = g.state.seated;
    const name = id === 'car' ? 'vehicle' : id === 'scooter' ? '820rr' : id;
    const root = g.scene.scene.getObjectByName('villa-' + name);
    let brightness = 0;
    root.traverse((mesh: { material?: { emissive?: { r:number;g:number;b:number }; emissiveIntensity:number } }) => {
      const m = mesh.material, c = m?.emissive;
      if (m && c && c.r > 4 * Math.max(c.g, c.b)) brightness = Math.max(brightness, m.emissiveIntensity);
    });
    return brightness;
  });
}

async function resetAndLeave(page: Page) {
  await page.keyboard.press('r'); await tick(page, 2);
  expect(await read(page)).toMatchObject({speed:0, steering:0, distance:0, collisions:0});
  await use(page, false); await tick(page,55);
  expect((await read(page)).id).toBe(null);
}

villaRegression('all five cars and the 820RR accept overlapping pedals, quick taps and fresh reverse', async ({page})=>{
  test.setTimeout(150_000);
  const errors:string[]=[]; page.on('pageerror',e=>errors.push(e.message));
  await mountWitness(page,gameModuleUrl('villa'));
  try {
    for (const id of vehicles) await test.step(id,async()=>{
      await mount(page,id);
      await page.keyboard.down('w');await tick(page,24);
      const rolling=await read(page);
      expect(rolling.speed).toBeGreaterThan(2);
      const runningLamp=await redLamp(page);
      expect(runningLamp).toBeGreaterThan(0);
      await page.keyboard.press('ArrowRight');await tick(page,1);
      expect((await read(page)).steering).toBeGreaterThan(0);
      await page.keyboard.press('s');await tick(page,1);
      const tapped=await read(page);
      expect(tapped.speed).toBeLessThan(rolling.speed-.32);
      expect(tapped.braking).toBe(true);
      expect(await redLamp(page)).toBeGreaterThan(runningLamp*2);
      await tick(page,3);
      const v=await read(page);
      expect(v.steering).toBe(0);expect(v.yaw).toBeLessThan(0);
      expect(v.speed).toBeGreaterThan(tapped.speed);
      await page.keyboard.down('s');await tick(page,25);await page.keyboard.up('w');
      const stopped=await read(page);
      expect(stopped).toMatchObject({speed:0, collisions:0, braking:true});
      await tick(page,6);expect((await read(page)).distance).toBe(stopped.distance);
      expect(await redLamp(page)).toBeGreaterThan(runningLamp*2);
      await page.keyboard.up('s');await page.keyboard.down('s');await tick(page,8);
      expect((await read(page)).speed).toBeLessThan(-.35);
      expect(await redLamp(page)).toBe(runningLamp);
      await page.keyboard.up('s');await page.keyboard.down('Space');await tick(page,4);
      expect(await read(page)).toMatchObject({speed:0, handbrake:true, collisions:0});
      await page.keyboard.up('Space');
      await resetAndLeave(page);
    });
    expect(errors).toEqual([]);
  } finally { await releaseWitness(page); }
});

test.describe('phone controls in the same six seats',()=>{
  test.use({hasTouch:true,viewport:{width:844,height:390}});
  villaRegression('real second finger stops the vehicle without lifting the accelerator thumb', async ({page})=>{
    test.setTimeout(150_000);
    const session=await page.context().newCDPSession(page);
    const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
    await mountWitness(page,gameModuleUrl('villa'));
    try {
      for (const id of vehicles) await test.step(id,async()=>{
        await mount(page,id);
        const touch=(type:'touchStart'|'touchMove'|'touchEnd',...touchPoints:{x:number;y:number;id:number}[])=>
          session.send('Input.dispatchTouchEvent',{type,touchPoints});
        const stick={x:86,y:300,id:1},gas={...stick,y:236};
        await touch('touchStart',stick);await touch('touchMove',gas);await tick(page,20);
        const rolling=await read(page);
        expect(rolling.speed).toBeGreaterThan(1.8);
        const brake=await page.evaluate(()=>{
          const {g,draw}=(window as any).sight;draw();
          const b=g.buttons().find((b:{id:string})=>b.id==='brake');
          const {left,top,width,height}=g.canvas.getBoundingClientRect();
          return {x:left+(b.x+b.w/2)*width/g.width,y:top+(b.y+b.h/2)*height/g.height,id:2};
        });
        await touch('touchStart',gas,brake);await tick(page,1);
        expect((await read(page)).speed).toBeLessThan(rolling.speed-.7);
        await tick(page,16);
        expect(await read(page)).toMatchObject({speed:0,handbrake:true,collisions:0});
        await touch('touchEnd');await tick(page,2);
        expect(await read(page)).toMatchObject({speed:0,handbrake:false});
        await resetAndLeave(page);
      });
      expect(errors).toEqual([]);
    } finally { await session.detach();await releaseWitness(page); }
  });
});
