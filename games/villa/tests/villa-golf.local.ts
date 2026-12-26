import { expect, test } from '@playwright/test';
import { gameModuleUrl } from '../../../tests/support/releases';
import { villaRegression } from './villaBrowserCases';
import { mountWitness, releaseWitness, draw, tick, normalTime, viewport } from './executiveCockpitWitness';
import { VILLA_HOLIDAY_KEY } from '../src/villaHolidayBook';
import { VILLA_GOLF } from '../src/villaSouth';

test.use({hasTouch:true});
villaRegression('A full card · water, carry, cart, putting, nine-hole reload and the second nine',async({page},info)=>{
  info.setTimeout(1200000);
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,360));});
  await page.setViewportSize({width:1280,height:800});
  await mountWitness(page,gameModuleUrl('villa'));
  try{
    const guide=page.locator('.villa-guide');
    const button=(k:string)=>page.locator('[data-vh="'+k+'"]:visible');
    const press=(k:string)=>page.keyboard.press(k),tap=(k:string)=>button(k).tap();
    const shot=async(k:string)=>{
      if(!await guide.isVisible())await draw(page);
      await page.screenshot({path:info.outputPath(k+'.png')});expect(errors).toEqual([]);
    };
    const state=()=>page.evaluate(()=>{
      const {g}=(window as any).sight,{golf:q,book,buggy}=g.state.holiday;
      return {phase:q.phase,hole:q.hole,strokes:q.strokes,club:q.club,heading:q.heading,lie:q.lie,
        penalties:q.penalties,scores:q.scores,event:q.event,rounds:book.rounds,
        cart:buggy.active,left:buggy.left,speed:buggy.speed,position:g.position,ball:q.ball};
    });
    const finishShot=()=>page.evaluate(()=>{
      const {g,tick,draw}=(window as any).sight,ball=g.state.holiday.golf;
      for(let i=0;i<460&&['flight','roll'].includes(ball.phase);i++)tick();
      if(!['holed','rest','complete'].includes(ball.phase))throw Error('No result '+ball.phase);
      draw();
    });
    const start=async(hole:number)=>{
      await press('u');await expect(guide).toBeVisible();await tap('spot-golf');
      await guide.locator('select').selectOption(String(hole));await tap('go');
      if(await guide.isVisible())await tap('go');
      await expect(guide).toHaveCount(0);
      expect(await state()).toMatchObject({phase:'aim',hole});await tick(page,1);
    };
    await normalTime(page,'day');
    await start(8);await shot('water-tee');
    const base=await state();
    await page.keyboard.down('d');await tick(page,4);await page.keyboard.up('d');
    expect((await state()).heading).not.toBe(base.heading);
    expect((await state()).position).toEqual(base.position);
    await press('e');await finishShot();await shot('water-penalty');
    expect(await state()).toMatchObject({event:'water',penalties:1,strokes:2});
    await press('r');await start(1);
    await shot('tee-one');
    const first=await state();
    await press('x');expect((await state()).club).not.toBe(first.club);
    await press('z');expect((await state()).club).toBe(first.club);
    await viewport(page,390,844);await shot('golf-phone');
    await tap('secondary');await tap('primary');await tick(page,33);
    await shot('ball-phone');const moving=await state();
    await tap('guide');await tick(page,200);expect((await state()).ball).toEqual(moving.ball);await tap('close');
    await viewport(page,1280,800);await shot('ball-flight');await finishShot();
    await press('v');await tick(page,63);await shot('cart');
    expect((await state()).speed).toBeGreaterThan(1);
    await button('extra').click();await shot('cart-seat');
    await page.keyboard.down('a');await tick(page,4);await page.keyboard.up('a');
    await press('Space');expect((await state()).speed).toBe(0);
    await press('q');await tick(page,1650);expect((await state()).left).toBeLessThan(.2);
    await press('e');expect((await state()).cart).toBe(false);
    let putts=0,shots=1;
    for(let i=0;i<18;i++){
      let result=await state();
      expect(result.hole).toBe(i+1);
      for(let n=0;n<12&&result.phase==='aim';n++){
        await press('q');
        if(result.lie==='green'){
          if(!putts)await shot('putt');
          putts++;
        }
        await press('e');shots++;await finishShot();
        result=await state();
        if(result.phase==='rest'){await press('e');result=await state();}
      }
      expect(result.phase).toBe(i===17?'complete':'holed');
      expect(result.scores[i]).toBeLessThan(VILLA_GOLF[i].par+5);
      console.log('Hole',result.hole,result.scores[i],result.event);
      if(i===0)await shot('cup');
      if(i===8){
        await press('u');await shot('nine-card');
        const saved=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),VILLA_HOLIDAY_KEY);
        expect(saved.next).toBe(10);expect(saved.current).toEqual(result.scores);
        await releaseWitness(page);await mountWitness(page,gameModuleUrl('villa'));
        await normalTime(page,'day');await press('u');await tap('spot-golf');await tap('continue');
        expect((await state()).scores).toEqual(result.scores);await shot('back-nine');
      }else if(i!==17)await press('e');
    }
    const final=await state();
    expect(putts).toBeGreaterThan(0);expect(final.rounds).toBe(1);
    expect(final.scores.reduce((a:number,b:number)=>a+b,0)).toBe(shots);
    await shot('round');await press('u');await shot('full-card');
    await viewport(page,844,390);await shot('card-wide');await tap('close');await tap('leave');
    const stored=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),VILLA_HOLIDAY_KEY);
    expect(stored.rounds).toBe(1);expect(stored.last).toEqual(final.scores);
    console.log('Round',shots,'shots',putts,'green shots');expect(errors).toEqual([]);
  }finally{await releaseWitness(page);}
});
