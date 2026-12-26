import { test, expect, type Page } from '@playwright/test';
import { gameModuleUrl } from '../../../tests/support/releases';
import { mountWitness, releaseWitness, draw, tick, boardRoadCar, normalTime } from './executiveCockpitWitness';
import { villaRegression } from './villaBrowserCases';
import { VILLA_ROAD_SPECS } from '../src/villaFleet';
import { circuitGrid, type CircuitId } from '../src/villaCircuit';
import { createCircuitDriver } from './villaCircuitDriver';
import { circuitKey } from '../src/villaCircuitRecords';

test.use({hasTouch:true});

/** Generate only driver requests. The browser never receives a route or
 * coordinates, just the horizontal and vertical stick for each step. */
function requests(track:CircuitId){
  const pilot=createCircuitDriver(track,'car'),spec=VILLA_ROAD_SPECS.car;
  const expected=Object.assign(spec.create(),circuitGrid(track));
  return (count:number)=>Array.from({length:count},()=>{
    const input=pilot(expected);
    spec.advance(expected,input,.05,[]);
    return [Math.sign(input.steer)*(.075+.925*Math.abs(input.steer)),input.throttle] as const;
  });
}
async function status(page:Page){
  return page.evaluate(()=>{
    const {g}=(window as any).sight;
    return {trial:g.state.trial,speed:g.state.driving.speed,hit:g.state.driving.collisions};
  });
}
villaRegression('Real circuits · both full laps, clock pause, reload, ghost, wrong way',async({page},info)=>{
  info.setTimeout(3600000);
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,400));});
  const mount=async()=>{
    await mountWitness(page,gameModuleUrl('villa'));
    await normalTime(page,'day');await boardRoadCar(page,'car',false);
  };
  await page.setViewportSize({width:1280,height:800});await mount();
  try{
    const dialog=page.locator('dialog.villa-garage');
    const el=(id:string)=>dialog.locator('[data-vg="'+id+'"]');
    const shot=async(id:string)=>{
      await draw(page);await page.screenshot({path:info.outputPath(id+'.png')});expect(errors).toEqual([]);
    };
    const stage=async(track:CircuitId)=>{
      await page.keyboard.press('y');await expect(dialog).toBeVisible();
      await el('tracks').click();
      if(track==='shanghai'&&await page.evaluate(key=>!!localStorage.getItem(key),circuitKey('nordschleife','car'))){
        await shot('both-records');
        await el('ghost').tap();await expect(el('ghost')).toHaveAttribute('aria-pressed','false');
        await el('ghost').tap();await expect(el('ghost')).toHaveAttribute('aria-pressed','true');
      }
      await el(track).click();await expect(dialog).toHaveCount(0);
      const {trial}=await status(page);expect(trial.phase).toBe('ready');expect(trial.id).toBe(track);
      await draw(page);
      expect(await page.evaluate(()=>{
        const root=(window as any).sight.g.scene.scene.getObjectByName('villa-vehicle');
        const cursor=root.getObjectByName('estate-position-on-glass');
        return !!cursor&&!cursor.visible;
      })).toBe(true);
    };
    const stop=async()=>{
      await page.evaluate(()=>{(window as any).sight.g.joystick=null;});
      await page.keyboard.down(' ');await tick(page,115);await page.keyboard.up(' ');await tick(page,2);
      expect((await status(page)).speed).toBe(0);
    };
    for(const track of ['shanghai','nordschleife'] as const){
      await stage(track);await shot(track+'-stage');
      const next=requests(track);
      let pause=false,seen=0,finished=false;
      for(let c=0;c<235;c++){
        const record=await page.evaluate(samples=>{
          const {g,tick}=(window as any).sight;
          const r=56*g.uiScale(),s=g.state;
          for(const [x,y] of samples){
            g.joystick={id:3,origin:{x:130,y:625},point:{x:130+x*r,y:625-y*r}};
            tick();
            if(s.trial.phase==='invalid'||s.driving.collisions)throw Error('Failed on track '+JSON.stringify({trial:s.trial,pose:s.driving}));
            if(s.trial.laps===1)break;
          }
          return s.trial;
        },next(160));
        if(record.laps===1){
          expect(record.last.splits).toHaveLength(2);expect(record.best).toEqual(record.last);
          expect(await page.evaluate(key=>localStorage.getItem(key)?.length??0,circuitKey(track,'car'))).toBeGreaterThan(4000);
          console.log(track,record.last);
          await shot(track+'-best');finished=true;break;
        }
        if(!pause&&record.phase==='running'){
          await shot(track+'-road');
          const drivingControls=await page.evaluate(()=>(window as any).sight.g.buttons().map((b:{id:string})=>b.id));
          expect(drivingControls).toContain('brake');expect(drivingControls).not.toContain('secondary');
          await expect(page.locator('[data-villa-use]')).toBeHidden();
          const frozen=await page.evaluate(()=>{
            const {g,tick}=(window as any).sight;
            const before=JSON.stringify([g.state.driving,g.state.trial]);
            g.setPresentationPaused(true);tick(50);
            const during=JSON.stringify([g.state.driving,g.state.trial]);
            g.setPresentationPaused(false);
            return before===during;
          });
          expect(frozen).toBe(true);pause=true;
        }
        if(record.splits.length>seen){
          seen=record.splits.length;console.log(track,'S'+seen,record.progress);
          await shot(track+'-s'+seen);
        }
      }
      expect(finished).toBe(true);expect(seen).toBe(2);
      await stop();
    }
    await releaseWitness(page);await mount();await stage('shanghai');
    const first=await status(page);expect(first.trial.best).toBeTruthy();
    await page.keyboard.down('w');
    await page.evaluate(()=>{
      const {g,tick}=(window as any).sight;
      for(let i=0;i<280&&g.state.trial.phase==='ready';i++)tick();
      tick(4);
    });
    await page.keyboard.up('w');
    expect((await status(page)).trial.phase).toBe('running');
    await page.keyboard.down(' ');
    await page.evaluate(()=>{
      const {g,tick}=(window as any).sight;
      for(let i=0;i<120&&g.state.driving.speed>.01;i++)tick();
      tick(9);
    });
    await page.keyboard.up(' ');await tick(page,2);await shot('ghost');
    expect(await page.evaluate(()=>{
      const {g}=(window as any).sight;
      return g.scene.scene.getObjectByName('circuit/ghost/car')?.visible;
    })).toBe(true);
    const diff=(await status(page)).trial.delta;expect(diff).toBeGreaterThan(.5);
    await page.keyboard.down('s');await tick(page,76);await page.keyboard.up('s');await shot('wrong-way');
    const wrong=await status(page);expect(wrong.trial.reason).toBe('wrong-way');expect(wrong.trial.best).toEqual(first.trial.best);
    expect(errors).toEqual([]);
  }finally{await releaseWitness(page);}
});
