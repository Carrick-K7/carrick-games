import { test, expect } from '@playwright/test';
import { gameModuleUrl } from '../../../tests/support/releases';
import { mountWitness, releaseWitness, normalTime, tick, draw, viewport } from './executiveCockpitWitness';
import { villaRegression } from './villaBrowserCases';
import { holidayKinds, holidaySpots } from '../src/villaHoliday';
import { villaBodyHeight, createVillaMotion } from '../src/villaMotion';
import { VILLA_HOLIDAY_KEY } from '../src/villaHolidayBook';

test.use({hasTouch:true});
villaRegression('Estate outings · one harvest, two banks, the roof grill, a picnic and the pool',async({page},info)=>{
  info.setTimeout(660000);
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,350));});
  await page.setViewportSize({width:1280,height:800});
  await mountWitness(page,gameModuleUrl('villa'));
  try{
    const guide=page.locator('dialog.villa-guide');
    const button=(name:string)=>page.locator('[data-vh="'+name+'"]:visible');
    const key=(k:string)=>page.keyboard.press(k),tap=(k:string)=>button(k).tap();
    const shot=async(id:string,steps=1)=>{
      await tick(page,steps);
      // The paper guide deliberately pauses the world and reuses its last frame.
      if(await guide.isVisible())await page.evaluate(()=>(window as any).sight.g.renderFrame());
      else await draw(page);
      await page.screenshot({path:info.outputPath(id+'.png')});
      expect(errors,id).toEqual([]);console.log('Outing',id);
    };
    const status=()=>page.evaluate(()=>{
      const {g}=(window as any).sight,h=g.state.holiday;
      return {kind:h.focus?.kind,id:h.focus?.id,basket:h.book.basket,season:h.book.garden.season,
        phase:h.leisure.phase,age:h.leisure.age,raft:h.leisure.raft,position:g.position,
        time:g.time,keys:g.keys.size,tea:g.state.carriedTea.source,lids:g.state.grillLids};
    });
    const choose=async(k:string,p?:number)=>{
      if(!await guide.isVisible())await key('u');
      await expect(guide).toBeVisible();await tap('spot-'+k);
      if(p!=null)await guide.locator('select').selectOption(String(p));
      await tap('go');
      expect(await guide.isVisible(),await guide.locator('.vh-hint').allTextContents().then(t=>t.join(' '))).toBe(false);
      expect((await status()).kind).toBe(k);
    };
    const stations=holidayKinds.flatMap(holidaySpots);
    const blocked=await page.evaluate(({stations,height})=>{
      const {g}=(window as any).sight;
      return stations.filter(p=>!g.canFit(height,p)).map(p=>p.kind+' '+p.id+' '+p.x+' '+p.z);
    },{stations,height:villaBodyHeight(createVillaMotion())});
    console.log('Standing room',stations.length,blocked);
    await normalTime(page,'day');await tick(page,3);
    await key('p');await page.locator('[data-villa-terminal-tab=home]').tap();
    await page.locator('button[data-villa-holiday]').tap();
    await shot('outings-guide');const time=(await status()).time;
    await tap('spot-orchard');await tap('season-2');await shot('autumn-guide',8);
    expect((await status()).time).toBe(time);
    await choose('orchard',2);await shot('autumn-tree');await tap('secondary');await shot('fruit-close');
    await tap('primary');expect((await status()).basket.fruit).toBe(1);
    await key('e');await shot('tree-watered');
    await tap('guide');await tap('season-1');await choose('beds',0);await shot('tomatoes');
    await key('e');await shot('picked');await key('e');await key('e');await shot('seedlings',40);
    expect((await status()).basket.vegetables).toBe(1);
    await key('r');expect((await status()).kind).toBeUndefined();
    await key('e');expect((await status()).kind).toBe('beds');
    await choose('stream');await shot('stream');
    await key('e');await shot('bobber',30);await shot('bite',26);
    const bite=await status();expect(bite.phase).toBe('bite');
    await key('u');await tick(page,140);
    expect((await status()).age).toBe(bite.age);await tap('close');
    await key('e');expect((await status()).phase).toBe('reel');
    for(let n=0;n<3;n++)await tap('primary');await shot('catch',35);
    expect((await status()).basket.fish).toBe(1);
    // Compare rendered needle axes in the open lids, not just the recipe timer.
    const dials=()=>page.evaluate(()=>{
      const scene=(window as any).sight.g.scene.scene;
      return [1,2,3].map(i=>{
        const needle=scene.getObjectByName('roof-grill-lid-'+i).getObjectByName('grill-thermometer');
        const m=needle.matrix.elements;
        return Math.atan2(-m[4],m[0]);
      });
    });
    await choose('grill',0);await shot('grill-ready',30);
    const cold=await dials();
    await tap('primary');await shot('grill-first',52);
    const first=await dials();
    await tap('primary');await shot('grill-second',52);
    const second=await dials();
    expect(first[0]).toBeLessThan(cold[0]-1);
    expect(second[0]).toBeLessThan(first[0]-.25);
    expect(second.slice(1)).toEqual(cold.slice(1));
    await tap('primary');await shot('served');expect((await status()).basket.meals).toBe(1);
    expect((await status()).basket.fish).toBe(0);
    await shot('grill-cooling',24);
    const cooling=await dials();
    expect(cooling[0]).toBeGreaterThan(second[0]+.5);
    expect(cooling[0]).toBeLessThan(cold[0]-.5);
    expect(cooling.slice(1)).toEqual(cold.slice(1));
    // Local matrices are refreshed by Three during a draw, not by the simulation ticks alone.
    await tap('leave');await shot('grill-closed',30);expect((await status()).lids[0]).toBe(false);
    expect(await dials()).toEqual(cold);
    await key('e');expect((await status()).lids[0]).toBe(true);
    await key('f');expect((await status()).kind).toBe('grill');await key('r');expect((await status()).lids[0]).toBe(true);
    await choose('meadow');await shot('picnic',30);
    await key('e');await shot('picnic-taste',12);await tick(page,25);
    expect((await status()).basket.meals).toBe(0);
    await viewport(page,390,844);await tap('guide');await shot('day-phone');
    await choose('pond');await tap('primary');await shot('pond-phone',58);
    expect((await status()).phase).toBe('bite');await tap('primary');for(let i=0;i<3;i++)await tap('primary');
    await tick(page,30);expect((await status()).basket.fish).toBe(1);
    await viewport(page,844,390);await tap('guide');await shot('guide-wide');
    await choose('pool');await shot('pool-water',60);
    const p=await status();await tap('primary');await page.keyboard.down('w');await tick(page,36);await page.keyboard.up('w');
    expect((await status()).raft.z).not.toBe(p.raft.z);
    await tap('extra');await shot('pool-raft',25);await tap('secondary');expect((await status()).raft.anchored).toBe(true);
    await tap('leave');await tick(page,4);expect((await status()).position.z).toBeGreaterThan(6.5);
    const saved=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),VILLA_HOLIDAY_KEY);
    await releaseWitness(page);await mountWitness(page,gameModuleUrl('villa'));
    expect((await status()).kind).toBeUndefined();expect((await status()).basket).toEqual(saved.basket);
    expect((await status()).basket).toEqual({fruit:1,vegetables:1,fish:1,meals:0});
    expect((await status()).season).toBe(1);
    expect(blocked).toEqual([]);expect(errors).toEqual([]);
  }finally{await releaseWitness(page);}
});
