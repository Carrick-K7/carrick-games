import { test, expect, type Page } from '@playwright/test';
import { gameModuleUrl } from '../../../tests/support/releases';
import { mountWitness, releaseWitness, tick, draw, viewport } from './executiveCockpitWitness';
import { VILLA_CLOCK_STORAGE } from '../src/villaHouseClock';
import { villaRegression } from './villaBrowserCases';

test.use({hasTouch:true});

// Only position the walking visitor between areas. Use live keys, taps,
// transitions, clock, pet paths, storage and the real WebGL scene throughout.
async function stand(page:Page,x:number,z:number,tx=x,tz=z-2,ty=1.05){
  const ready=await page.evaluate(({x,z,tx,tz,ty})=>{
    const {g,tick}=(window as any).sight;
    if(g.state.seated)throw Error('Stand up before walking to the next room');
    g.position={x,y:0,z};g.eyeY=0;
    g.yaw=Math.atan2(x-tx,z-tz);g.pitch=Math.atan2(ty-1.65,Math.hypot(x-tx,z-tz));
    g.canvas.focus();tick(2);
    return {clear:g.canFit(1.75),target:g.hotspot()?.id};
  },{x,z,tx,tz,ty});
  expect(ready.clear,'Standing clearance at '+x+','+z).toBe(true);
  return ready.target;
}
async function read(page:Page){
  return page.evaluate(()=>{
    const {g}=(window as any).sight,s=g.state;
    return {actions:g.shortActions(g.hotspot()?.id).map((a:any)=>a.id),held:s.carriedTea.source,sips:s.carriedTea.cupsLeft,
      cup:s.tea.phase,seat:s.relaxSeatId,curtain:s.curtains.shade.living,lights:{...s.home.lighting.zones.living},
      at:s.seated,book:g.reading.visible,fire:s.fireplace,weather:s.home.rain,
      pets:s.pets.pets.filter((p:any)=>p.companion).map((p:any)=>({id:p.id,mode:p.companion.phase,x:p.x,z:p.z,stroke:p.companion.stroke}))};
  });
}
async function tap(page:Page,id:string) {
  const centre=await page.evaluate(id=>{
    const {g,draw}=(window as any).sight;
    draw();
    const b=g.buttons().find((button:any)=>button.id===id);
    if(!b)throw Error('Missing gesture '+id);
    if(b.x<0||b.y<0||b.x+b.w>innerWidth||b.y+b.h>innerHeight)throw Error('Offscreen gesture '+id);
    return [b.x+b.w/2,b.y+b.h/2];
  },id);
  await page.touchscreen.tap(centre[0],centre[1]);
}

villaRegression('Homecoming · dismount, cuddle, return, tea, book, light memory and drapes',async({page},info)=>{
  test.setTimeout(480000);
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,270));});
  await page.addInitScript(key=>localStorage.setItem(key,JSON.stringify({v:1,mode:'custom',minute:1079})),VILLA_CLOCK_STORAGE);
  const key=async(k:string,n=2)=>{await page.keyboard.press(k);await tick(page,n);};
  const picture=async(label:string)=>{
    await draw(page);
    await page.screenshot({path:info.outputPath(label+'.png')});
  };
  await page.setViewportSize({width:1248,height:780});
  await mountWitness(page,gameModuleUrl('villa'));
  try {
    expect(await stand(page,-1.25,17.07)).toBe('scooter');
    await key('e',26);
    expect((await read(page)).at).toBe('scooter');
    await key('e',24);
    expect((await read(page)).at).toBeNull();
    await tick(page,330);
    const pets=(await read(page)).pets;
    expect(pets[0].x).toBeLessThan(-.84);
    expect(pets[1].x).toBeGreaterThan(.84);
    expect(pets.map((p:any)=>p.id)).toEqual(['dog','cat','dog-teddy']);
    for(const p of pets.slice(0,2))expect(Math.hypot(p.x,p.z-11.5)).toBeLessThan(2);
    expect(Math.hypot(pets[2].x,pets[2].z-11.5)).toBeLessThan(3.55);
    await stand(page,-.2,13.8,0,11.5,.58);
    await picture('welcome');
    await stand(page,pets[0].x,pets[0].z+1.01,pets[0].x,pets[0].z,.46);
    expect((await read(page)).actions).toContain('stroke');
    await key('f');
    expect((await read(page)).pets[0].stroke).toBeGreaterThan(0);
    const teddy=(await read(page)).pets[2];expect(teddy.stroke).toBe(0);
    expect(await stand(page,teddy.x,teddy.z+.98,teddy.x,teddy.z,.27)).toBe('pet-dog-teddy');
    await key('f');expect((await read(page)).pets[2].stroke).toBeGreaterThan(0);
    await stand(page,0,11.5);await tick(page,18);
    await stand(page,0,6.5);await tick(page,42);
    await stand(page,-4.6,6.5);await tick(page,46);
    expect(await stand(page,-7.05,1.25)).toBe('tea-bar');
    await key('e',214);
    expect((await read(page)).actions).toContain('take-bar');
    await key('f',16);
    expect((await read(page)).held).toBe('bar');
    await page.keyboard.down('s');await tick(page,10);await page.keyboard.up('s');
    expect(await stand(page,-5.25,5.45,-8,5.5)).toBe('sofa-living');
    await key('e',28);
    expect(await read(page)).toMatchObject({seat:'sofa-living',actions:['sip','read']});
    await picture('tea');
    await key('f',44);
    expect((await read(page)).sips).toBe(2);
    await key('b');
    const book=page.locator('dialog.villa-essays');
    await expect(book).toBeVisible();
    await expect(book.locator('.villa-leaf')).toHaveCount(1);
    await expect(book.locator('article')).toHaveAttribute('aria-live','polite');
    await page.keyboard.press('ArrowRight');
    await expect(book.locator('span')).toContainText('02 /');
    await page.screenshot({path:info.outputPath('book.png')});
    await page.keyboard.press('Escape');
    await expect(book).toHaveCount(0);
    expect(await page.evaluate(()=>!!document.pointerLockElement)).toBe(false);
    await key('b');await expect(book.locator('span')).toContainText('02 /');
    await book.locator('header button').click();await expect(book).toHaveCount(0);
    await key('f',44);await key('f',44);
    expect(await read(page)).toMatchObject({held:null,sips:0,cup:'empty'});
    await key('x',90);
    await key('e',24);
    await stand(page,-8,7.61,-8,8.8);
    await key('f',66);
    expect((await read(page)).curtain).toBe(1);
    await key('p');
    await page.locator('[data-villa-terminal-tab=home]').click();
    const slider=page.locator('[data-villa-light-brightness]');
    await page.locator('[data-villa-light-zone]').selectOption('living');
    await slider.fill('48');
    await page.locator('[data-villa-light-kelvin]').fill('2700');
    await page.locator('[data-villa-light-ceiling]').click();
    await page.locator('[data-villa-late-return=save]').click();
    await slider.fill('81');
    await page.locator('[data-villa-late-return=recall]').click();
    await expect(slider).toHaveValue('48');
    await page.screenshot({path:info.outputPath('lights.png')});
    expect((await read(page)).lights).toMatchObject({ceiling:false,brightness:48,kelvin:2700});
    await viewport(page,390,844);
    await page.locator('[data-villa-curtain=living]').scrollIntoViewIfNeeded();
    await page.screenshot({path:info.outputPath('phone-controls.png')});
    await page.locator('[data-villa-curtain=living]').tap();
    await page.locator('[data-villa-terminal-tab=weather]').tap();
    await page.locator('button[data-villa-weather=rain]').tap();
    await page.locator('[data-villa-terminal-close]').tap();
    await tick(page,180);
    expect((await read(page)).weather).toBeGreaterThan(.95);
    expect((await read(page)).curtain).toBe(0);
    await viewport(page,844,390);
    await tap(page,'draw-linen');await tick(page,64);
    expect((await read(page)).curtain).toBe(1);
    await stand(page,-5.25,5.45,-8,5.5);
    await key('e',25);
    await page.evaluate(()=>{(window as any).sight.g.touchMode=true;});
    await tap(page,'read');
    await expect(book).toBeVisible();
    await page.screenshot({path:info.outputPath('phone-book.png')});
    await page.emulateMedia({reducedMotion:'reduce'});
    await book.locator('nav button:last-child').tap();
    await expect(book.locator('span')).toContainText('03 /');
    expect(await book.evaluate(el=>el.getAnimations({subtree:true}).length)).toBe(0);
    await page.emulateMedia({reducedMotion:'no-preference'});
    await book.locator('header button').tap();await expect(book).toHaveCount(0);
    // Reload from storage with a new document, not the stopped session.
    await releaseWitness(page);
    await page.setViewportSize({width:1248,height:780});
    await mountWitness(page,gameModuleUrl('villa'));
    await tick(page,4);
    expect(await read(page)).toMatchObject({curtain:1,lights:{ceiling:false,brightness:48,kelvin:2700},held:null,book:false,at:null,weather:0});
    // A second route uses the cabinet and a different ceramic cup.
    expect(await stand(page,-14.47,-10.83)).toBe('tea-cabinet');
    await key('e');
    const album=page.locator('dialog[data-villa-tea-cabinet]');
    await album.locator('select').selectOption('xihu-longjing');
    await album.getByRole('button',{name:'取茶'}).click();
    await expect(album).toHaveCount(0);
    expect(await stand(page,-17.68,-14.56,-18.6,-15.8,.7)).toBe('tea-service');
    await key('e',248);await key('e',54);
    expect((await read(page)).actions).toContain('take-room');
    await tap(page,'take-room');await tick(page,18);
    expect((await read(page)).held).toBe('room');
    await picture('longjing');
    await key('f',7);
    const pause=await page.evaluate(()=>{
      const {g,tick}=(window as any).sight;
      g.setPresentationPaused(true);
      const start=g.state.carriedTea.sip;
      tick(64);
      const end=g.state.carriedTea.sip;
      g.setPresentationPaused(false);
      return [start,end];
    });
    expect(pause[0]).toBeGreaterThan(0);
    expect(pause[1]).toBe(pause[0]);
    await tick(page,37);
    await key('e');
    expect((await read(page)).held).toBeNull();
    expect(errors).toEqual([]);
  } finally {await releaseWitness(page);}
});
