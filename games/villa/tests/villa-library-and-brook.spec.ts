import {test,expect,type Page} from '@playwright/test';
import {villaRegression} from './villaBrowserCases';
import {openVillaFixturePage} from './villaBrowserHost';
import {gameModuleUrl} from '../../../tests/support/releases';

// Only the local hour and frame cadence are fixed. The same physical controller, floor
// support, obstacles, native Use, book bindings and doorways as the installed game run here.
async function mount(page:Page){
  await page.clock.setFixedTime(await page.evaluate(()=>new Date(2026,5,18,17,24).getTime()));
  await openVillaFixturePage(page);
  await page.evaluate(async url=>{
    const abi=await import(url),c=document.createElement('canvas');c.id='books-brook';c.tabIndex=0;document.querySelector('#gameApp')!.append(c);
    const g=abi.create({canvas:c,logicalWidth:innerWidth,logicalHeight:innerHeight,isZhLang:()=>true,isDarkTheme:()=>false,isPixelMode:()=>false,getRecord:()=>null,reportScore(){throw Error('No scores in the villa');},requestShellRender(){},assetUrl:(p:string)=>new URL(p,new URL(url,location.href)).href});
    g.setViewport({width:innerWidth,height:innerHeight,dpr:1,safeArea:{top:0,bottom:0,left:0,right:0}});g.prepare();g.start();cancelAnimationFrame(g.animationId);g.audio.setEnabled(false);c.focus();
    const tick=(n:number)=>{for(let i=0;i<n;i++)g.update(.05);};
    const walk=(x:number,z:number)=>{for(let i=0;i<900;i++){const dx=x-g.position.x,dz=z-g.position.z,l=Math.hypot(dx,dz);if(l<.009)return;g.yaw=Math.atan2(-dx,-dz);g.pitch=0;const p={...g.position};g.keys.add('w');g.update(Math.min(.05,l/2.75));g.keys.delete('w');if(Math.hypot(g.position.x-p.x,g.position.z-p.z)<.0001)throw Error('Walk stopped: '+JSON.stringify({x,z,p}));}throw Error('Walk did not reach its endpoint');};
    const draw=()=>{g.scene.invalidateCameraFrame();g.renderFrame();if(!g.scene.cachedFrame.width||g.scene.cachedTime!==g.time)throw Error('No completed primary view');};
    (window as any).libraryVisit={g,tick,walk,draw};
  },gameModuleUrl('villa'));
}
async function close(page:Page){await page.evaluate(()=>{const a=(window as any).libraryVisit;if(a){a.g.destroy();a.g.canvas.remove();delete (window as any).libraryVisit;}});}

villaRegression('walk the stairs to two readable landing bookcases and browse their distinct native catalogues',async({page})=>{
  test.setTimeout(110000);const issues:string[]=[];page.on('pageerror',e=>issues.push(e.message));await mount(page);
  try{
    await page.keyboard.press('h');const verse=await page.evaluate(()=>{const f=(window as any).libraryVisit;f.tick(14);
      for(const [x,z]of [[.04,1.42],[.04,-6.22],[2.06,-6.22],[2.06,1.42],[5.85,1.42],[5.85,2.9]])f.walk(x,z);
      const g=f.g;g.yaw=Math.PI;g.pitch=-.37;f.draw();return {y:g.position.y,target:g.hotspot()?.id,room:g.canvas.dataset.villaRoom};});
    expect(verse).toMatchObject({y:3.6,target:'landing-shelf-verse',room:'gallery'});
    await page.keyboard.press('e');const dialog=page.locator('dialog[data-villa-landing-shelf]');await expect(dialog).toBeVisible();await expect(dialog).toHaveAccessibleName('诗文与日常');
    await expect(dialog.locator('h2')).toHaveCount(5);await expect(dialog.locator('h2')).toHaveText(['唐诗三百首','诗经','论语','浮生六记','声律启蒙']);await expect(dialog).toContainText('沈复');await expect(dialog.getByRole('button',{name:'合上'})).toBeFocused();
    const pause=await page.evaluate(()=>{const f=(window as any).libraryVisit;return {t:f.g.time,p:{...f.g.position}};});await page.keyboard.down('w');await page.evaluate(()=>(window as any).libraryVisit.tick(20));await page.keyboard.up('w');
    expect(await page.evaluate(()=>{const f=(window as any).libraryVisit;return {t:f.g.time,p:{...f.g.position}};})).toEqual(pause);
    await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(page.locator('#books-brook')).toBeFocused();expect(await page.evaluate(()=>document.pointerLockElement===null)).toBe(true);
    const second=await page.evaluate(()=>{const f=(window as any).libraryVisit,g=f.g;f.walk(7.12,2.9);f.walk(7.12,4.82);f.walk(5.85,4.82);const back=g.hotspot()?.id;f.walk(7.12,4.82);f.walk(7.12,2.12);f.walk(7.83,2.575);g.yaw=-2.61;g.pitch=-.42;f.draw();return [back,g.hotspot()?.id];});
    expect(second[0]).not.toBe('landing-shelf-verse');expect(second[1]).toBe('landing-shelf-field');
    await page.keyboard.press('e');await expect(dialog).toHaveAccessibleName('自然与故事');await expect(dialog.locator('h2')).toHaveText(['瓦尔登湖','昆虫记','绿山墙的安妮','小王子','小妇人']);await expect(dialog).toContainText('法布尔');await dialog.getByRole('button',{name:'合上'}).click();await expect(dialog).toHaveCount(0);
    await page.evaluate(()=>{const f=(window as any).libraryVisit;f.walk(7.1,2.2);f.walk(4.95,2.2);f.walk(4.95,-3.8);});await expect(page.locator('#books-brook')).toHaveAttribute('data-villa-target','elevator');expect(issues).toEqual([]);
  }finally{await close(page);}
});

test.describe('native touch outdoors',()=>{
 test.use({hasTouch:true,isMobile:true,viewport:{width:390,height:740},deviceScaleFactor:1});
 villaRegression('the stone walk joins the original footbridge and Home reports the moving ground-floor cleaner',async({page})=>{
  test.setTimeout(110000);const issues:string[]=[];page.on('pageerror',e=>issues.push(e.message));await mount(page);
  try{
    // Start on the visible north sill. Only the visitor is placed, not the cleaner, river, flowers or clock.
    const journey=await page.evaluate(()=>{const f=(window as any).libraryVisit,g=f.g;g.position={x:0,y:0,z:-17.65};g.eyeY=0;g.clearInput();if(!g.canFit(1.75))throw Error('No room to stand at the sill');const start=g.scene.vacuumProbe();const samples=[];
      for(const [x,z]of [[0,-18.65],[.12,-20.27],[.38,-22.25],[.45,-23.84],[.18,-26.49],[0,-28.3],[0,-32.15],[0,-38],[0,-44.4],[0,-47.0]]){f.walk(x,z);samples.push({z:g.position.z,y:g.position.y,fits:g.canFit(1.75)});}
      let n=0,work=g.scene.vacuumProbe();while(n++<650&&(work.phase!=='cleaning'||work.room==='gallery')){f.tick(1);work=g.scene.vacuumProbe();}f.draw();return {start,work,samples};});
    expect(journey.samples.every(p=>p.fits)).toBe(true);expect(journey.samples[7].y).toBeCloseTo(.08);expect(journey.samples[9].y).toBeCloseTo(0);expect(journey.work.phase).toBe('cleaning');expect(journey.work.room).not.toBe('gallery');expect(journey.work.distance).toBeGreaterThan(2);
    await page.keyboard.press('p');await page.locator('[data-villa-terminal-tab="home"]').tap();await page.evaluate(()=>(window as any).libraryVisit.g.renderFrame());await expect(page.locator('[data-villa-cleaner-status]')).toContainText('清扫');await page.locator('[data-villa-terminal-close]').tap();
    // Return through the ordinary front-door shortcut and use the native touch target upstairs.
    await page.keyboard.press('h');await page.evaluate(()=>{const f=(window as any).libraryVisit;f.tick(14);
      for(const [x,z] of [[.04,1.42],[.04,-6.22],[2.06,-6.22],[2.06,1.42],[7.83,1.42],[7.83,2.575]])f.walk(x,z);f.draw();});
    const use=page.locator('[data-villa-use="true"]');await expect(use).toHaveAccessibleName(/自然与故事/);await use.tap();
    const list=page.getByRole('dialog',{name:'自然与故事'});await expect(list).toContainText('小王子');await list.getByRole('button',{name:'合上'}).tap();
    await expect(list).toHaveCount(0);await expect(use).toBeVisible();expect(await page.evaluate(()=>document.pointerLockElement===null)).toBe(true);expect(issues).toEqual([]);
  }finally{await close(page);}
 });
});
