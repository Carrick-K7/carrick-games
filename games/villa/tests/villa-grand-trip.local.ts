import { expect,test } from '@playwright/test';
import { gameModuleUrl } from '../../../tests/support/releases';
import { mountWitness,releaseWitness,draw,tick,viewport } from './executiveCockpitWitness';
import { villaRegression } from './villaBrowserCases';
import { VILLA_GRAND_JOURNAL } from '../src/villaGrandJournal';

test.use({hasTouch:true});
villaRegression('Night flight · apron, assisted aisle, service, windows, suite, return and journal',async({page},info)=>{
  info.setTimeout(560000);
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,230));});
  await page.setViewportSize({width:1360,height:840});
  const entry=gameModuleUrl('villa');
  await mountWitness(page,entry);
  try{
    const key=(code:string)=>page.keyboard.press(code);
    const control=(name:string)=>page.locator('[data-vj="'+name+'"]');
    const press=(name:string)=>control(name).tap({timeout:9000});
    const book=page.locator('.villa-jetbook');
    const open=async()=>{await key('n');await expect(book).toBeVisible();};
    const use=async(name:string)=>{await open();await press(name);await expect(book).toHaveCount(0);};
    const state=()=>page.evaluate(()=>{
      const {g}=(window as any).sight,v=g.state.grandJetVisit,f=g.state.grandJet;
      return {phase:f.phase,leg:f.leg,ap:f.autopilot,visit:v.phase,action:v.action,eye:v.eye,route:f.tour,
        suite:v.suite.status,pane:g.passage.window,walking:g.passage.walking,time:g.time,landings:f.landings,toast:g.toast};
    });
    const snap=async(name:string,n=0)=>{
      if(n)await tick(page,n);
      if(!await book.isVisible())await draw(page);
      await page.screenshot({path:info.outputPath(name+'.png')});
      const s=await state();console.log(name,s.phase,s.leg,s.visit,s.pane,s.suite.service.phase,s.toast);
      expect(errors).toEqual([]);
    };
    const advance=async(phase:string,leg=0)=>{
      await page.evaluate(({phase,leg})=>{
        const {g,tick}=(window as any).sight,f=g.state.grandJet;
        for(let i=0;i<11000;i++){
          if(f.phase===phase&&f.leg>=leg)return;
          tick();
        }
        throw Error('Did not reach '+phase+' '+leg+' '+JSON.stringify(f));
      },{phase,leg});
    };
    const move=async(name:string)=>{
      await use('walk-'+name);
      await page.evaluate(()=>{
        const {g,tick}=(window as any).sight;
        for(let i=0;i<400&&g.passage.walking;i++)tick();tick(2);
      });
      expect((await state()).walking).toBe('');
    };
    await tick(page,5);await draw(page);
    await key('p');await page.locator('[data-villa-terminal-tab=vehicles]').tap();
    await page.locator('[data-villa-aviation]').tap();await expect(book).toBeVisible();
    await press('route-golf');await snap('chart-golf');
    await press('route-circuit');await snap('chart-circuit');
    await press('next');await press('time-1275');await snap('departure');
    await press('apron');await snap('at-steps',160);
    await key('e');await snap('boarding',47);await snap('galley',107);
    expect((await state()).visit).toBe('cabin');
    await move('pilot');expect((await state()).action).toBe('pilot');
    await use('use');await snap('cockpit',149);
    expect((await state()).visit).toBe('pilot');
    await use('sys-engine0');await open();await expect(control('ap')).toBeDisabled();
    await press('sys-engine0');await open();await expect(control('ap')).toBeEnabled();
    await press('ap');await tick(page,20);
    expect((await state()).ap).toBe(true);
    await key('g');await advance('roll');await snap('runway',63);
    await advance('scenic');
    await open();const departure=await state();
    await press('routes');await press('route-valley');
    expect(await book.locator('.vj-foot').getAttribute('data-warn')).not.toBeNull();
    await tick(page,150);expect(await state()).toEqual(departure);
    await press('prepare');await press('stand');await tick(page,110);
    expect((await state()).suite.crew).toBe(true);
    await move('zone1');await open();
    await snap('club-book');await press('use-seat0');await snap('club',38);
    await use('use-service1');await snap('tray-covered',40);
    await open();const pending=await state();expect(pending.suite.service.phase).toBe('preparing');
    await tick(page,220);expect(await state()).toEqual(pending);
    await press('close');await snap('supper',145);
    expect((await state()).suite.service.phase).toBe('served');
    await use('use-serviceTaste');await use('use-serviceSip');await snap('empty',10);
    expect((await state()).suite.service.phase).toBe('finished');
    await use('use-serviceClear');await use('use-rise');await advance('scenic',5);
    await open();await control('window').selectOption('0');await press('port');
    await tick(page,35);expect((await state()).pane).toBe(0);
    await advance('scenic',7);await snap('hairpin',40);
    await key('e');await snap('shade',42);
    expect((await state()).suite.shades).toBe(1);
    await use('use-blind0');await key('q');await advance('scenic',9);
    await snap('straight',4);expect((await state()).pane).toBe(10);
    await use('aisle');expect((await state()).pane).toBe(-1);await move('zone4');
    await use('use-turndown');await snap('bedside',24);
    await use('use-bed');await snap('night-rest',35);
    expect((await state()).suite.turndown).toBe(true);
    await viewport(page,390,844);await open();await snap('phone-suite');await press('routes');await snap('phone-chart');
    await press('cabin');await press('use-rise');
    await viewport(page,1360,840);await move('zone2');
    await use('use-media');await use('use-media');await snap('movie-chart',28);
    await advance('parked');await tick(page,40);await open();await press('log');await snap('logbook');
    const trip=await state();expect(trip.suite.crew).toBe(false);expect(trip.landings).toBe(1);
    const log=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),VILLA_GRAND_JOURNAL);
    expect(log.log).toHaveLength(1);expect(log.log[0]).toMatchObject({crew:true,night:true,route:'circuit'});
    expect(log.log[0].metres).toBeGreaterThan(8000);console.log('Returned',log);
    await press('close');await move('door');expect((await state()).action).toBe('door');
    await key('e');await snap('home',140);expect((await state()).visit).toBe('outside');
    await releaseWitness(page);await mountWitness(page,entry);
    await open();await expect(control('route-circuit')).toHaveAttribute('aria-pressed','true');
    await press('log');await expect(book.locator('.vj-log>div')).toHaveCount(1);
    await key('Escape');await expect(book).toHaveCount(0);expect(errors).toEqual([]);
  }finally{await releaseWitness(page);}
});
