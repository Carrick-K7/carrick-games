// Optional second leg of the real player journey. Start on foot in front of
// the distant terminal, using the same live shell and car trip. No scene hooks.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
import {VILLA_PRIVATE_WALK, VILLA_AIRFIELD as field} from '../src/villaAirfieldLayout.ts';

export async function continueVillaNativeFlight(page,out,identity) {
  const events=[];
  const state=()=>page.locator('#gameCanvas').evaluate(c=>({p:JSON.parse(c.dataset.villaPosition),look:JSON.parse(c.dataset.villaLook),f:JSON.parse(c.dataset.villaFlight),seat:c.dataset.villaSeat,target:c.dataset.villaTarget,room:c.dataset.villaRoom,map:c.dataset.villaMap==='true'}));
  const wait=(cb,arg,limit=90_000)=>page.waitForFunction(cb,arg,{timeout:limit,polling:180});
  async function frame(id){const v=await state();events.push({id,...v});const png=await page.locator('#gameCanvas').evaluate(c=>c.toDataURL('image/png'));await writeFile(path.join(out,id+'.png'),Buffer.from(png.split(',')[1],'base64'));console.log(id,v.seat,v.f.phase,Math.round(v.f.height)+'m',Math.round(v.f.speed*3.6)+'km/h');}
  assert((await state()).map);await page.keyboard.press('m');await wait(()=>document.querySelector('#gameCanvas').dataset.villaMap==='false');
  const cdp=await page.context().newCDPSession(page),pad=await page.locator('#gameCanvas').evaluate(c=>{const r=c.getBoundingClientRect();return{x:r.left+89,y:r.bottom-94,id:19};});
  const move=async(side,forward)=>cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...pad,x:pad.x+56*side,y:pad.y-56*forward}]});
  try{
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pad]});
    // A visitor exits west of the car in the drop-off court. Cross the centre
    // of the turn head first, rather than trying to walk through the parked car.
    for(const to of [{x:field.terminal.x,z:field.terminal.z+11},...VILLA_PRIVATE_WALK]){
      let last=performance.now(),best=Infinity;
      for(;;){const {p,look}=await state(),dx=to.x-p.x,dz=to.z-p.z,d=Math.hypot(dx,dz);if(d<.105){await move(0,0);break;}
        if(d<best-.075){last=performance.now();best=d;}assert(performance.now()-last<25_000,'Stuck walking to '+JSON.stringify({to,p,d}));
        const c=Math.cos(look.yaw),s=Math.sin(look.yaw),speed=Math.min(.95,Math.max(.095,d*.53));await move((dx*c-dz*s)/d*speed,(-dx*s-dz*c)/d*speed);
        await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      }
    }
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }finally{await cdp.detach();}
  assert.equal((await state()).target,'private-plane');await frame('private-boarding');await page.keyboard.press('e');await wait(()=>document.querySelector('#gameCanvas').dataset.villaSeat==='plane');await frame('cabin-before-start');
  const until=async (name,max=240_000)=>wait(name=>{const q=JSON.parse(document.querySelector('#gameCanvas').dataset.villaFlight);return name==='climb'?q.airborne&&q.height>40:name==='scenic'?q.airborne&&q.phase==='scenic'&&q.leg>=4:name==='manual'?!q.autopilot&&q.bank>.16:name==='parking'?q.landings>=1&&!q.airborne:q.phase==='parked'&&!q.autopilot&&q.canExit;},name,max);
  await page.keyboard.press('v');await until('climb');await frame('private-takeoff');await until('scenic',420_000);await frame('scenic-autopilot');await page.keyboard.press('v');assert.equal((await state()).f.autopilot,false);
  await page.keyboard.down('d');try{await until('manual',30_000);}finally{await page.keyboard.up('d');}await frame('manual-bank');await page.keyboard.press('e');assert.equal((await state()).seat,'plane');
  await page.keyboard.press('v');assert.equal((await state()).f.autopilot,true);await until('parking',480_000);await frame('runway-return');await until('home',220_000);await frame('tourer-parked');
  const f=(await state()).f;assert.equal(f.flights,1);assert.equal(f.landings,1);assert(Math.hypot(f.x-field.privateStand.x,f.z-field.privateStand.z)<.90);await page.keyboard.press('e');await wait(()=>document.querySelector('#gameCanvas').dataset.villaSeat==='none');await frame('private-on-foot');
  await writeFile(path.join(out,'flight.json'),JSON.stringify({at:new Date().toISOString(),...identity,method:'continuous normal shell journey from the garage; trusted native movement / V / manual bank / V / landing and dismount',events},null,2));
}
