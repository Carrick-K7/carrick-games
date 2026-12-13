import { villaCore } from './villaBrowserCases';
import { expect, test } from '@playwright/test';
import { gameModuleUrl } from '../../../tests/support/releases';
import { openVillaFixturePage } from './villaBrowserHost';

villaCore('a restored WebGL context repaints the paused guide without advancing the visit', async ({ page }) => {
  test.setTimeout(90_000);
  await openVillaFixturePage(page);
  const result = await page.evaluate(async url => {
    const { VillaGame } = await import(url);
    const canvas = document.createElement('canvas');
    document.querySelector('#gameApp')!.append(canvas);
    const game = new VillaGame({ canvas, logicalWidth: 400, logicalHeight: 250, isDarkTheme: () => false,
      isZhLang: () => false, isPixelMode: () => false, getRecord: () => null, reportScore() {}, requestShellRender() {} });
    try {
      game.prepare(); game.start(); cancelAnimationFrame(game.animationId);
      const surface = game.scene.renderer.domElement;
      const extension = game.scene.renderer.getContext().getExtension('WEBGL_lose_context');
      // Let the browser finish dispatch and process preventDefault() before
      // requesting restoration. A microtask inside the lost event is too early.
      const next = (type: string) => new Promise<void>(resolve => {
        surface.addEventListener(type, () => requestAnimationFrame(() => resolve()), { once: true });
      });
      const ctx = canvas.getContext('2d')!;
      const sample = () => {
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        const colors = new Set<number>();
        for (let i = 0; i < pixels.length; i += 4 * 97) colors.add(pixels[i] << 16 | pixels[i + 1] << 8 | pixels[i + 2]);
        return { renderer: canvas.dataset.villaRenderer, colors: colors.size, time: game.time, position: canvas.dataset.villaPosition };
      };
      const before = sample();
      const lost = next('webglcontextlost');
      extension.loseContext(); await lost;
      game.handleInput(new KeyboardEvent('keydown', { key: 'w' }));
      game.update(.05);
      game.setPresentationPaused(true); game.onShellOverlayChange(true); game.renderFrame();
      const recovering = sample();
      // A cleared display must be repainted by restoration itself. The game
      // loop is stopped and there is no manual draw after restoring.
      ctx.clearRect(0, 0, game.width, game.height);
      const restored = next('webglcontextrestored');
      extension.restoreContext(); await restored;
      return { before, recovering, after: sample(), paused: canvas.dataset.gamePresentation, held: game.keys.has('w') };
    } finally { game.destroy(); canvas.remove(); }
  }, gameModuleUrl('villa'));
  expect(result.before.renderer).toBe('webgl');
  expect(result.recovering.renderer).toBe('recovering');
  expect(result.after.renderer).toBe('webgl');
  expect(result.paused).toBe('paused');
  expect(result.held).toBe(false);
  for (const frame of [result.before, result.recovering, result.after]) {
    expect(frame.colors).toBeGreaterThan(100);
    expect(frame.position).toBe(result.before.position);
    expect(frame.time).toBe(result.before.time);
  }
});

villaCore('software world presents the actual completed RGBA frame and its camera; an intervening action discards the pending frame',async({page})=>{
  test.setTimeout(90_000); await openVillaFixturePage(page);
  const result=await page.evaluate(async url=>{
    const { VillaGame }=await import(url);const canvas=document.createElement('canvas');document.querySelector('#gameApp')!.append(canvas);
    const game=new VillaGame({canvas,logicalWidth:400,logicalHeight:250,isDarkTheme:()=>false,isZhLang:()=>true,isPixelMode:()=>false,getRecord:()=>null,reportScore(){},requestShellRender(){}}) as any;
    try {
      game.prepare();game.start();cancelAnimationFrame(game.animationId);game.audio?.setEnabled(false);
      const s=game.scene; s.lowSpec=true; s.renderer.shadowMap.enabled=false;
      // A photo finishing its decode legitimately invalidates the old picture. Establish
      // the settled scene before comparing a ticket against the exact same synchronous bytes.
      const surfaces=await s.groundSwatches.ready;if(!['turf','gravel','timber'].every(k=>surfaces[k]==='decoded'))throw Error('Ground art did not decode');
      game.position={x:-7.46,y:0,z:1.2};game.eyeY=0;game.yaw=-.36;game.pitch=-.43;game.time=2;
      s.lastDrawAt=-Infinity;s.softwareInputFrames=0;game.renderFrame();const before=s.camera.position.toArray();
      game.position.x+=.41;game.time+=.03;s.softwareInputFrames=0;s.lastDrawAt=performance.now()-100;
      game.renderFrame();const pending=!!s.readback?.pending,shown=s.camera.position.toArray(),submitted=s.renderer.info.render.frame;
      // Read the byte-exact synchronous bridge in the same task (before the default WebGL
      // framebuffer may be cleared), independent of the asynchronous row-flip/readback path.
      const dst=document.createElement('canvas');dst.width=s.cachedFrame.width;dst.height=s.cachedFrame.height;
      const ctx=dst.getContext('2d')!;ctx.drawImage(s.renderer.domElement,0,0);const expected=ctx.getImageData(0,0,dst.width,dst.height).data;
      // Force the foreground transition while the frame is in flight. A
      // feeder ownership change alone must preserve the submitted pixels.
      const revision = game.state.feeders.revision;
      game.setPresentationPaused(true);
      game.setPresentationPaused(false);
      if (game.state.feeders.revision === revision) throw Error('Feeder session did not change');
      for(let i=0;i<80 && s.readback?.pending;i++){await new Promise(resolve=>requestAnimationFrame(resolve));game.time+=.015;game.renderFrame();}
      const actual=s.cachedFrame.getContext('2d').getImageData(0,0,dst.width,dst.height).data;
      let different=0;for(let i=0;i<actual.length;i++)if(actual[i]!==expected[i])different++;
      const presented=s.camera.position.toArray(),sameFrame=submitted===s.renderer.info.render.frame;
      game.position.x+=.09;game.time+=.03;s.softwareInputFrames=0;s.lastDrawAt=performance.now()-100;game.renderFrame();const otherPending=s.readback.pending;
      game.state.fireplace=!game.state.fireplace;game.position.x+=.19;game.time+=.02;game.renderFrame();
      return {pending,sameFrame,different,colors:new Set(expected).size,correctDisplayedEye:before.every((v:number,i:number)=>v===shown[i]),
        matchingCompletedEye:Math.abs(presented[0]-before[0]-.41)<1e-6,otherPending, freshAction:!s.readback.pending && Math.abs(s.camera.position.x-game.position.x)<1e-6};
    } finally {game.destroy();canvas.remove();}
  },gameModuleUrl('villa'));
  expect(result).toMatchObject({pending:true,sameFrame:true,different:0,correctDisplayedEye:true,matchingCompletedEye:true,otherPending:true,freshAction:true});
  expect(result.colors).toBeGreaterThan(100);
});
