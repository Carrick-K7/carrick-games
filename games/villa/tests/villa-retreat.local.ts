import {test,expect,devices,type Page} from '@playwright/test';
import {villaRegression} from './villaBrowserCases';
import {openVillaFixturePage} from './villaBrowserHost';
import {gameModuleUrl} from '../../../tests/support/releases';
import {VILLA_TEA_ROOM_HOTSPOTS} from '../src/villaTeaRoom';
import {VILLA_BADMINTON as hall} from '../src/villaBadmintonLayout';
import {VILLA_AIRFIELD,VILLA_PRIVATE_WALK} from '../src/villaAirfieldLayout';
import {VILLA_AIRPORT_DROPOFF} from '../src/villaAirportApproachLayout';

// Each journey begins at a clear surveyed standing point. Only its initial visit
// is posed: every subsequent approach, stroke, phase, wheel and landing uses
// game movement/physics. This frozen-clock fixture is not a performance test.
async function mount(page:Page) {
  await openVillaFixturePage(page);
  await page.evaluate(async url=>{
    const {VillaGame}=await import(url),canvas=document.createElement('canvas');canvas.tabIndex=0;
    document.getElementById('gameApp')!.append(canvas);const g=new VillaGame({canvas,logicalWidth:800,logicalHeight:500,isDarkTheme:()=>false,isZhLang:()=>true,isPixelMode:()=>false,getRecord:()=>null,reportScore(){throw Error('Local practice has no leaderboard');},requestShellRender(){},assetUrl:(p:string)=>new URL(p,new URL(url,location.href)).href});
    g.prepare();g.start();cancelAnimationFrame(g.animationId);g.audio.setEnabled(false);
    const tick=(n=1)=>{for(let i=0;i<n;i++)g.update(.05);};
    const pose=(p:{x:number;y:number;z:number},yaw=0)=>{g.clearInput();g.position={...p};g.eyeY=p.y;g.yaw=yaw;g.pitch=0;g.transition=null;if(!g.canFit(1.75))throw Error('Initial standing point obstructed '+JSON.stringify(p));tick(2);};
    const walk=(x:number,z:number)=>{for(let n=0;n<10000;n++){const dx=x-g.position.x,dz=z-g.position.z,d=Math.hypot(dx,dz);if(d<.018)return;g.yaw=Math.atan2(-dx,-dz);g.keys.add('w');const ox=g.position.x,oz=g.position.z;g.update(Math.min(.05,d/2.75));g.keys.delete('w');if(Math.hypot(g.position.x-ox,g.position.z-oz)<.0001)throw Error('Blocked before '+JSON.stringify({x,z,at:g.position}));}throw Error('Path did not converge');};
    const draw=()=>{g.scene.softwareInputFrames=0;g.scene.lastDrawAt=-Infinity;g.renderFrame();};
    (window as any).retreat={g,tick,pose,walk,draw};canvas.focus();
  },gameModuleUrl('villa'));
}
async function release(page:Page){await page.evaluate(()=>{const f=(window as any).retreat;if(f){f.g.destroy();f.g.canvas.remove();delete (window as any).retreat;}});}

villaRegression('a visitor takes actual tea leaves, brews and pours at the tea-room table, then serves and returns a shuttle inside the hall',async({page})=>{
  test.setTimeout(170_000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await mount(page);
  try{
    await page.evaluate(p=>(window as any).retreat.pose(p),VILLA_TEA_ROOM_HOTSPOTS[0]);await page.keyboard.press('e');const album=page.locator('dialog[data-villa-tea-cabinet]');await expect(album).toBeVisible();
    await expect(album.locator('option')).toHaveCount(18);await expect(album.locator('optgroup')).toHaveCount(6);await album.locator('select').selectOption('xihu-longjing');await page.keyboard.press('Escape');await expect(album).toHaveCount(0);
    expect(await page.evaluate(()=>(window as any).retreat.g.state.teaRoom.leaf)).toBeNull();
    await page.keyboard.press('e');await expect(album).toBeVisible();await album.locator('select').selectOption('wuyi-dahongpao');await album.getByRole('button',{name:'取茶'}).click();await expect(album).toHaveCount(0);
    await page.evaluate(p=>{const f=(window as any).retreat;f.walk(-15.85,-11.55);f.walk(p.x,p.z);if(f.g.hotspot()?.id!=='tea-service')throw Error('Tea table not reachable');},VILLA_TEA_ROOM_HOTSPOTS[1]);
    await page.keyboard.press('e');expect(await page.evaluate(()=>(window as any).retreat.g.state.teaRoom.phase)).toBe('steeping');await page.evaluate(()=>{(window as any).retreat.tick(240);});await page.keyboard.press('e');expect(await page.evaluate(()=>(window as any).retreat.g.state.teaRoom.phase)).toBe('pouring');await page.evaluate(()=>(window as any).retreat.tick(55));await page.keyboard.press('e');expect(await page.evaluate(()=>(window as any).retreat.g.state.teaRoom.phase)).toBe('drinking');await page.evaluate(()=>(window as any).retreat.tick(65));
    expect(await page.evaluate(()=>(window as any).retreat.g.state.teaRoom)).toMatchObject({phase:'idle',leaf:null});
    // The alley between the hall and the house is only 2.015 m deep, so the journey starts on the hall's own landing.
    await page.evaluate(h=>{const f=(window as any).retreat;f.pose({x:h.entrance.x,y:0,z:(h.landing.minZ+h.landing.maxZ)/2});f.walk(h.entrance.x,h.approach.z);f.walk(h.approach.x,h.approach.z);if(f.g.hotspot()?.id!=='badminton')throw Error('Rack not reachable');},hall);
    await page.keyboard.press('e');await page.evaluate(h=>{const f=(window as any).retreat;f.walk(h.serve.x,h.serve.z);f.g.yaw=Math.PI/2;f.tick();},hall);await page.keyboard.press('e');
    expect(await page.evaluate(()=>(window as any).retreat.g.state.badminton.phase)).toBe('outbound');
    await page.evaluate(()=>{const f=(window as any).retreat,b=f.g.state.badminton;for(let i=0;i<125;i++){const p=f.g.position;if(b.phase==='inbound'&&b.shuttle.y<2.28&&Math.hypot(b.shuttle.x-p.x,b.shuttle.z-p.z)<1.08)return;f.tick();}throw Error('Real shuttle did not cross net back into reach');});
    await page.keyboard.press('e');await page.evaluate(()=>(window as any).retreat.tick(43));expect(await page.evaluate(()=>(window as any).retreat.g.state.badminton.best)).toBeGreaterThan(0);await page.keyboard.press('q');expect(await page.evaluate(()=>(window as any).retreat.g.state.badminton.phase)).toBe('idle');expect(errors).toEqual([]);
  }finally{await release(page);}
});

villaRegression('touch-only cabin input: trusted boarding, independent throttle and stick, AP takeover and modal pause',async({browser})=>{
  test.setTimeout(125_000);const context=await browser.newContext({...devices['iPhone 13'],deviceScaleFactor:1});const page=await context.newPage();
  try{
    await mount(page);await page.evaluate(p=>{const f=(window as any).retreat;f.g.setViewport({width:390,height:664,dpr:1,safeArea:{top:0,bottom:0,left:0,right:0}});f.pose(p);f.draw();},{...VILLA_AIRFIELD.boarding,y:VILLA_AIRFIELD.pavementY});
    await page.locator('button[data-villa-use]').tap();await page.evaluate(()=>{const f=(window as any).retreat;f.tick(12);f.draw();});
    const point=async(id:string)=>page.evaluate(id=>{const f=(window as any).retreat,g=f.g,b=JSON.parse(g.canvas.dataset.villaButtons).find((q:any)=>q.id===id);if(!b||b.w<44||b.h<44)throw Error('Missing cabin touch target '+id);const r=g.canvas.getBoundingClientRect();return{x:r.x+(b.x+b.w/2)*r.width/g.width,y:r.y+(b.y+b.h/2)*r.height/g.height};},id);
    const input=await context.newCDPSession(page),power={...await point('flight-power-up'),id:2},stick={x:72,y:547,id:9};
    await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[power]});await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[power,stick]});await input.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[power,{...stick,x:stick.x+9}]});
    await page.evaluate(()=>(window as any).retreat.tick(400));const manual=await page.evaluate(()=>{const g=(window as any).retreat.g;return {seat:g.state.seated,power:g.state.flight.throttle,speed:g.state.flight.speed,stick:!!g.joystick};});expect(manual.seat).toBe('plane');expect(manual.power).toBeGreaterThan(.02);expect(manual.speed).toBeGreaterThan(0);expect(manual.stick).toBe(true);
    await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await input.detach();const ap=await point('flight-ap');await page.touchscreen.tap(ap.x,ap.y);await page.evaluate(()=>(window as any).retreat.tick(6));expect(await page.evaluate(()=>(window as any).retreat.g.state.flight.autopilot)).toBe(true);
    const map=await point('map');await page.touchscreen.tap(map.x,map.y);const at=await page.evaluate(()=>{const f=(window as any).retreat,g=f.g,at=JSON.stringify(g.state.flight);f.tick(40);return {open:g.mapOpen,still:JSON.stringify(g.state.flight)===at,stick:!!g.joystick};});expect(at).toEqual({open:true,still:true,stick:false});
  }finally{await release(page);await context.close();}
});

villaRegression('walk across the private apron, board, hand-fly and hand back to Autopilot for a continuous runway landing and exit',async({page})=>{
  test.setTimeout(200_000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await mount(page);
  try{
    await page.evaluate(({head,field,walk})=>{const f=(window as any).retreat;f.pose({x:head.x,y:field.pavementY,z:head.z});for(const p of walk)f.walk(p.x,p.z);if(f.g.hotspot()?.id!=='private-plane')throw Error('No boardable aircraft at end of path');}, {head:VILLA_AIRPORT_DROPOFF,field:VILLA_AIRFIELD,walk:VILLA_PRIVATE_WALK});
    await page.keyboard.press('e');await page.evaluate(()=>(window as any).retreat.tick(12));expect(await page.evaluate(()=>(window as any).retreat.g.state.seated)).toBe('plane');await page.keyboard.press('v');
    const cruise=await page.evaluate(()=>{const f=(window as any).retreat,s=f.g.state.flight;for(let i=0;i<4000&&(!s.airborne||s.y-s.groundY<46);i++)f.tick();f.draw();return {h:s.y-s.groundY,auto:s.autopilot,running:f.g.canvas.dataset.villaRenderer,eye:f.g.view().y,base:s.y};});expect(cruise.h).toBeGreaterThan(45);expect(cruise.auto).toBe(true);expect(cruise.running).toBe('webgl');expect(cruise.eye).toBeGreaterThan(cruise.base+.85);
    await page.keyboard.press('e');expect(await page.evaluate(()=>(window as any).retreat.g.state.seated)).toBe('plane');await page.keyboard.press('v');const old=await page.evaluate(()=>(window as any).retreat.g.state.flight.heading);await page.keyboard.down('d');await page.keyboard.down('ArrowUp');await page.evaluate(()=>(window as any).retreat.tick(32));await page.keyboard.up('d');await page.keyboard.up('ArrowUp');const manual=await page.evaluate(()=>{const s=(window as any).retreat.g.state.flight;return {auto:s.autopilot,bank:s.bank,heading:s.heading};});expect(manual.auto).toBe(false);expect(Math.abs(manual.bank)).toBeGreaterThan(.13);expect(Math.abs(manual.heading-old)).toBeGreaterThan(.018);
    await page.keyboard.press('v');const end=await page.evaluate(()=>{const f=(window as any).retreat,s=f.g.state.flight;for(let i=0;i<16000&&s.phase!=='parked';i++)f.tick();f.draw();return {phase:s.phase,landings:s.landings,flights:s.flights,x:s.x,z:s.z,auto:s.autopilot};});expect(end).toMatchObject({phase:'parked',landings:1,flights:1,auto:false});expect(Math.hypot(end.x-VILLA_AIRFIELD.privateStand.x,end.z-VILLA_AIRFIELD.privateStand.z)).toBeLessThan(.9);
    await page.keyboard.press('e');await page.evaluate(()=>(window as any).retreat.tick(12));expect(await page.evaluate(()=>{const g=(window as any).retreat.g;return {seat:g.state.seated,clear:g.canFit(1.75)};})).toEqual({seat:null,clear:true});expect(errors).toEqual([]);
  }finally{await release(page);}
});
