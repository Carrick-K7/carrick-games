import { test, expect } from '@playwright/test';
import { gameModuleUrl } from '../../../tests/support/releases';
import { mountWitness, releaseWitness, draw, tick, viewport, boardRoadCar, normalTime } from './executiveCockpitWitness';
import { villaRegression } from './villaBrowserCases';
import { villaFinishKey } from '../src/villaCollection';
import { villaRoadPanelsFor } from '../src/villaRoadPanels';

test.use({hasTouch:true});

villaRegression('Motor collection · operate the real car, compare specifications and latch before moving',async({page},info)=>{
  info.setTimeout(620000);
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,700));});
  await page.setViewportSize({width:1280,height:800});
  await mountWitness(page,gameModuleUrl('villa'));
  try{
    const current=()=>page.evaluate(()=>{
      const {g}=(window as any).sight,s=g.state;
      const id=s.garageFocus;
      return {time:g.time,focus:id,selection:s.collection.car,position:g.position,
        speed:s.driving.speed,door:s.carDoorOpen,
        panels:id&&id!=='scooter'?g.scene.roadPanelProgress(id):null,active:g.garageDialog.visible};
    });
    const dialog=page.locator('dialog.villa-garage');
    const el=(id:string)=>dialog.locator('[data-vg="'+id+'"]');
    const choose=(id:string)=>dialog.locator('select').selectOption(id);
    const shot=async(id:string,n=0)=>{
      if(n)await tick(page,n);
      await draw(page);await page.screenshot({path:info.outputPath(id+'.png')});
      expect(errors).toEqual([]);
    };
    await tick(page,2);await normalTime(page,'day');
    const before=await current();
    await page.keyboard.press('p');
    await page.locator('[data-villa-terminal-tab=vehicles]').tap();
    await page.locator('[data-villa-garage]').tap();
    await expect(dialog).toBeVisible();
    await choose('car');await shot('pearl');
    await el('option-2').tap();await el('wheels').tap();await el('option-2').tap();
    await shot('wheels');
    await el('trim').tap();await el('option-3').tap();await shot('trim');
    await el('save').tap();await el('option-2').tap();
    await choose('roadster');await el('paint').tap();
    expect((await current()).selection).toEqual({paint:2,wheels:2,trim:3});
    await el('option-1').click();await shot('touring');
    await el('factory').click();await el('undo').click();
    const clickPanel=async(key:string)=>{
      const b=el('panel-'+key),pressed=await b.getAttribute('aria-pressed');
      await b.click();expect(await b.getAttribute('aria-pressed'),key+' '+await dialog.locator('.vg-message').innerText()).not.toBe(pressed);
    };
    for(const id of ['car','pickup','suv','roadster','cabriolet'] as const){
      await choose(id);await el('front').click();await el('panels').click();await draw(page);
      const switches=villaRoadPanelsFor(id);
      if(switches.includes('roof')){
        await clickPanel('roof');await shot(id+'-moving',id==='cabriolet'?34:id==='roadster'?49:16);
        if(id!=='pickup'){
          await el('panel-rear').click();expect(await el('panel-rear').getAttribute('aria-pressed')).toBe('false');
        }
        await shot(id+'-roof',70);
      }
      for(const p of switches)if(p!=='roof')await clickPanel(p);
      await shot(id+'-open',32);
      const opened=await current();
      for(const p of switches)if(!p.endsWith('Window')&&p!=='roof')expect(opened.panels[p]).toBe(1);
      await el('rear').click();await shot(id+'-rear');
      await el('latch').click();await tick(page,34);await draw(page);
      const shut=await current();
      for(const p of switches)if(!p.endsWith('Window')&&p!=='roof')expect(shut.panels[p]).toBe(0);
      if(switches.includes('roof'))await clickPanel('roof');
      for(const p of switches)if(p.endsWith('Window'))await clickPanel(p);
      await el('front').click();await shot(id+'-latched',84);
    }
    await viewport(page,390,844);await choose('pickup');await el('paint').tap();await shot('garage-phone');
    await el('panels').tap();await shot('switches-phone');
    await el('panel-driverWindow').tap();await expect(el('panel-driverWindow')).toHaveAttribute('aria-pressed','true');
    await el('panel-driverWindow').tap();await expect(el('panel-driverWindow')).toHaveAttribute('aria-pressed','false');
    await viewport(page,844,390);await el('tracks').tap();await shot('tracks-phone');
    await choose('scooter');await shot('bike-phone');await el('close').tap();
    await expect(dialog).toHaveCount(0);
    const done=await current();
    expect(done.time).toBe(before.time);expect(done.position).toEqual(before.position);expect(done.door).toBe(false);
    await viewport(page,1280,800);await boardRoadCar(page,'car',false);
    await page.keyboard.press('y');await el('panels').click();await clickPanel('front');await tick(page,25);await draw(page);
    await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);
    await page.keyboard.down('w');await tick(page,26);await page.keyboard.up('w');
    expect((await current()).speed).toBe(0);
    await page.keyboard.press('y');await el('panels').click();await el('latch').click();await tick(page,25);await draw(page);
    await el('close').click();await tick(page,2);await page.keyboard.down('w');await tick(page,30);await page.keyboard.up('w');
    expect((await current()).speed).toBeGreaterThan(1);await shot('driving');
    expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),villaFinishKey('car'))).toMatchObject(done.selection);
    await releaseWitness(page);await mountWitness(page,gameModuleUrl('villa'));
    expect((await current()).selection).toEqual(done.selection);
    expect(errors).toEqual([]);
  }finally{await releaseWitness(page);}
});
