import { expect, test } from '@playwright/test';
import { gameModuleUrl } from '../../../tests/support/releases';
import { villaRegression } from './villaBrowserCases';
import { boardRoadCar, chooseRoadRoute, draw, leaveRoadCar, mountWitness, releaseWitness, rideTo, roadCars, surveyRoad, tick, viewport, visitAircraft } from './executiveCockpitWitness';

// Few bodies and one world per body. The public-before comparison is a SEPARATE,
// strongly pinned study, never a flag that makes these checks weaker on a release.
test.describe('actual cockpit with touch and normal utility controls', () => {
  test.use({ hasTouch:true,isMobile:true,viewport:{width:320,height:568},deviceScaleFactor:1 });
  villaRegression('all three road dashboards keep speed, D/R/park and the forward lane readable from the occupied driver eye', async ({page}) => {
    test.setTimeout(180_000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
    await mountWitness(page,gameModuleUrl('villa'));
    try {
      for(const car of roadCars){
        await boardRoadCar(page,car,true);const standing=await surveyRoad(page,car);
        const clear=(r:typeof standing)=>{
          for(const [kind,ink] of [['speed',r.speed],['gear',r.gear]] as const){
            expect(ink,`${car}: no physical ${kind}`).toBeTruthy();expect(ink!.clear,`${car} ${kind}: ${JSON.stringify(ink)}`).toBeGreaterThanOrEqual(.95);
            const [x,y,X,Y]=ink!.box;expect(Math.min(x,y,r.size[0]!-X,r.size[1]!-Y)).toBeGreaterThan(0);
            // A readout has to be READ, not merely present: the same property as the old
            // 9 px floor, re-derived from the screen it is drawn on (5 % of the viewport
            // height; the pre-fix pickup measured 4.6 %).
            expect(ink!.height,`${car} ${kind}: ${ink!.height.toFixed(1)} px`).toBeGreaterThanOrEqual(r.size[1]!*.05);
            expect(ink!.lumaSpan).toBeGreaterThan(45);
            // Neither the steering wheel nor the cabin may hide a readout.
            expect(Object.keys(ink!.reasons).filter(k=>/steering|cabin|instrument|wheel/i.test(k)),`${car} ${kind}: ${JSON.stringify(ink!.reasons)}`).toEqual([]);
          }
          expect(r.gear!.literal).toBe(r.pose.handbrake?'P':r.pose.speed<-.05?'R':'D');
          expect(r.speed!.literal).toBe(String(Math.round(Math.abs(r.pose.speed)*3.6)));
          expect(r.roadClear,`${car}: blocked targets at 12, 20, 32 m: ${JSON.stringify(r.roadBlocked)}`).toBeGreaterThanOrEqual(6);
          // The road ahead is a BAND, not nine points on the horizon: the dashboard and the
          // instrument binnacle may not eat it (the pre-fix sedan measured 10.1 %).
          expect(r.roadBand.px,`${car}: only ${r.roadBand.px.toFixed(1)} px of road ahead`).toBeGreaterThanOrEqual(r.size[1]!*.13);
          // And no part of the car's own furniture may lie across the lane ahead.
          expect(r.roadGrid.cockpitClear,`${car}: the cabin covers the lane: ${JSON.stringify(r.roadGrid.cockpitBlocked)}`).toBeGreaterThanOrEqual(16);
        };
        clear(standing);await chooseRoadRoute(page,'estate',true);await rideTo(page,car,'bend');const bend=await surveyRoad(page,car);clear(bend);
        expect(bend.speed!.signature).not.toBe(standing.speed!.signature);expect(Math.abs(bend.pose.steering)).toBeGreaterThan(.16);
        await rideTo(page,car,'west-slope');const slope=await surveyRoad(page,car);clear(slope);
        // At this same live slope and yaw check a genuinely rotated layout, not a scaled portrait frame.
        await viewport(page,568,320);const rotated=await surveyRoad(page,car);clear(rotated);expect(rotated.pose).toEqual(slope.pose);
        await viewport(page,320,568);await rideTo(page,car,'arrived');await draw(page);await chooseRoadRoute(page,'garage',true);await rideTo(page,car,'arrived');
        // Use the physical brake and reverse; different *lit geometry*, not just a different label in the HUD.
        await page.keyboard.down('Space');try{await tick(page,3);const p=await surveyRoad(page,car);clear(p);expect(p.pose.handbrake).toBe(true);expect(p.gear!.signature).not.toBe(standing.gear!.signature);}
        finally{await page.keyboard.up('Space');}
        await page.keyboard.down('s');try{await tick(page,7);const r=await surveyRoad(page,car);clear(r);expect(r.pose.speed).toBeLessThan(-.1);expect(r.gear!.signature).not.toBe(standing.gear!.signature);}
        finally{await page.keyboard.up('s');}
        await leaveRoadCar(page,car,true);
      }expect(errors).toEqual([]);
    } finally { await releaseWitness(page); }
  });
  villaRegression('the native Use target boards via the real jet stairs; both phone orientations show the actual left PFD', async({page})=>{
    test.setTimeout(135_000);await mountWitness(page,gameModuleUrl('villa'));
    try{const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));const r=await visitAircraft(page,true,false,async(name,data)=>{
      if(name.startsWith('cockpit-'))await test.info().attach(name,{body:JSON.stringify({size:data.size,pfd:data.pfd,numerals:data.numerals}),contentType:'application/json'});
    });expect(r.ascent.open&&r.ascent.onStairs).toBe(true);expect(errors).toEqual([]);}finally{await releaseWitness(page);}
  });
});

villaRegression('ride to the airport, walk through the executive cabin, hand-fly one runway circuit back to its own stand, then drive the separate Willow',async({page})=>{
  test.setTimeout(210_000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width:896,height:560});await mountWitness(page,gameModuleUrl('villa'));
  try{const r=await visitAircraft(page,false,true,async(name)=>{
    if(['outside-rear-twin-engines','cabin-club-table','cockpit-desktop','over-runway'].includes(name))await test.info().attach(name,{body:await page.screenshot(),contentType:'image/png'});
  });expect(r.pattern?.end).toMatchObject({phase:'parked',flights:1,landings:1,autopilot:false});
    await test.info().attach('manual-flight-track',{body:JSON.stringify(r),contentType:'application/json'});expect(errors).toEqual([]);
  }finally{await releaseWitness(page);}
});
