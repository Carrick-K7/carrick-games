import { test, expect, type Page } from '@playwright/test';
import { gameModuleUrl } from '../../../tests/support/releases';
import { mountWitness, releaseWitness, draw, tick, viewport } from './executiveCockpitWitness';
import { villaRegression } from './villaBrowserCases';
import { DECOR_STORAGE } from '../src/villaDecor';
import { DECOR_SUPPORTS } from '../src/villaDecorLayout';

test.use({hasTouch:true});

async function current(page:Page){
  return page.evaluate((key)=>{
    const {g}=(window as any).sight;
    const d=g.state.decor;
    return {time:g.time,position:g.position,selected:d.items[d.edit?.index],items:d.items,
      editing:!!d.edit,locked:!!document.pointerLockElement,save:localStorage.getItem(key)};
  },DECOR_STORAGE);
}
villaRegression('Collector · inspect, move, undo and save pieces without moving the visitor',async({page},info)=>{
  info.setTimeout(540000);
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,230));});
  await page.setViewportSize({width:1248,height:780});
  await mountWitness(page,gameModuleUrl('villa'));
  try{
    await page.evaluate(async()=>{const {g}=(window as any).sight;await g.scene.roomSwatches.ready;});
    const dialog=page.locator('dialog.villa-decor');
    const el=(id:string)=>dialog.locator('[data-villa-decor-'+id+']');
    const shot=async(id:string)=>{
      await draw(page);
      await page.screenshot({path:info.outputPath(id+'.png')});
    };
    await tick(page,3);const before=await current(page);
    await page.keyboard.press('j');await expect(dialog).toBeVisible();
    await el('site').selectOption('mantel-east');
    await shot('portraits');
    expect((await current(page)).selected.art).toBe('portrait-dog');
    await page.touchscreen.tap(688,394);
    expect((await current(page)).selected.art).toBe('portrait-cat');
    expect((await current(page)).items).toEqual(before.items);
    await el('site').selectOption('mantel-west');
    await el('piece').selectOption('-1');
    await el('art').selectOption('portrait-cat');
    expect((await current(page)).items.length).toBe(before.items.length+1);
    await el('undo').click();
    await el('site').selectOption('primary');
    await el('art').selectOption('heron');
    await el('right').click();
    const turn=await current(page);
    expect(turn.selected.turn).toBe(6);
    await el('stage').focus();await page.keyboard.press('ArrowLeft');
    expect((await current(page)).selected.u).toBeCloseTo(turn.selected.u-.01);
    await page.mouse.move(602,375);await page.mouse.down();await page.mouse.move(665,398,{steps:6});await page.mouse.up();
    expect((await current(page)).selected.u).toBeGreaterThan(turn.selected.u);
    await shot('bedroom');
    await el('site').selectOption('gallery-mid');await el('art').selectOption('print-lake');
    await shot('print');
    await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);
    expect(await current(page)).toMatchObject({editing:false,position:before.position,items:before.items,locked:false,save:null});
    await page.keyboard.press('p');
    await page.locator('[data-villa-terminal-tab=home]').click();
    await page.locator('[data-villa-arrange]').click();
    await expect(dialog).toBeVisible();
    for(const site of DECOR_SUPPORTS){
      await el('site').selectOption(site.id);
      if(!(await current(page)).selected)await el('art').selectOption(site.mount==='wall'?'print-grove':'cosmos');
      await shot(site.id);
      expect((await current(page)).selected.site).toBe(site.id);
    }
    await viewport(page,390,844);
    await el('site').selectOption('leaf');await shot('portrait-mode');
    const checkFit=()=>dialog.evaluate(d=>[...d.querySelectorAll('button,select')].every(b=>{
      const r=b.getBoundingClientRect();
      return !r.width||r.width>=43&&r.height>=43&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5&&r.left>=-.5&&r.top>=-.5;
    }));
    expect(await checkFit()).toBe(true);
    // The leaf is well above its shelf. Grab it on that high point, then
    // lift the finger. Only a single undo should be needed for the gesture.
    const cdp=await page.context().newCDPSession(page);
    const touch=(type:'touchStart'|'touchMove'|'touchEnd',x?:number)=>
      cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x===undefined?[]:[{x,y:444,id:1}]});
    const jade=await current(page);
    try{
      await touch('touchStart',212);
      for(const x of [204,191,180,167])await touch('touchMove',x);
      await touch('touchEnd');
      const moved=await current(page);
      expect(moved.selected.u).toBeLessThan(jade.selected.u-.05);
      await el('undo').tap();expect((await current(page)).items).toEqual(jade.items);
      await touch('touchStart',212);await touch('touchMove',167);await touch('touchEnd');
      expect((await current(page)).items).toEqual(moved.items);
      const undo=(await el('undo').boundingBox())!;
      const at={x:undo.x+undo.width/2,y:undo.y+undo.height/2,id:1};
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[at]});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...at,y:545}]});
      await touch('touchEnd');
      expect((await current(page)).items).toEqual(moved.items);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[at]});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
      expect((await current(page)).items).toEqual(moved.items);
    }finally{await cdp.detach();}
    expect((await current(page)).selected.u).toBeLessThan(jade.selected.u-.05);
    await el('undo').tap();expect((await current(page)).items).toEqual(jade.items);
    await viewport(page,667,375);await el('site').selectOption('patio');
    await shot('landscape-mode');expect(await checkFit()).toBe(true);
    await el('collect').tap();
    const result=await current(page);
    expect(result.items.find((a:any)=>a.site==='patio')).toBeUndefined();
    await el('save').tap();await expect(dialog).toHaveCount(0);
    const saved=await current(page);
    expect(JSON.parse(saved.save!).items).toEqual(saved.items);
    expect(saved.locked).toBe(false);
    expect(saved.position).toEqual(before.position);
    await tick(page,3);await draw(page);
    await releaseWitness(page);
    await mountWitness(page,gameModuleUrl('villa'));
    await tick(page,3);await draw(page);
    expect((await current(page)).items).toEqual(saved.items);
    expect((await current(page)).editing).toBe(false);
    expect(errors).toEqual([]);
  }finally{await releaseWitness(page);}
});
