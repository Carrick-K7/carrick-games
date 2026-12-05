import { describe, it, expect } from 'vitest';
import { villaDrivingTouchLayout, villaUseCircle } from '../src/villaTouchUi.js';
import { villaRendererSize } from '../src/villaScene.js';
import { VillaGame } from '../src/villa.js';
import { computeShellReserve, rectsOverlap, type HudRect } from '@carrick/game-sdk/layout';

// Edge-to-edge viewport geometry: HUD touch targets must stay ≥44px and inside
// the display safe area at every supported viewport class.
const VIEWPORTS = [
  { width: 320, height: 568, safe: { top: 0, right: 0, bottom: 0, left: 0 } },
  { width: 320, height: 568, safe: { top: 20, right: 20, bottom: 20, left: 20 } },
  { width: 390, height: 844, safe: { top: 47, right: 0, bottom: 34, left: 0 } },
  { width: 844, height: 390, safe: { top: 0, right: 47, bottom: 21, left: 47 } },
  { width: 1280, height: 720, safe: { top: 0, right: 0, bottom: 0, left: 0 } },
  { width: 2560, height: 1080, safe: { top: 0, right: 0, bottom: 0, left: 0 } },
];

describe('villaUseCircle safe-area placement', () => {
  for (const { width, height, safe } of VIEWPORTS) {
    for (const snooker of [false, true]) {
      it(`stays a ≥44px target inside ${width}x${height} safe area (snooker=${snooker})`, () => {
        const c = villaUseCircle(width, height, 1, snooker, safe);
        expect(c.radius * 2).toBeGreaterThanOrEqual(44);
        expect(c.x + c.radius).toBeLessThanOrEqual(width - safe.right);
        expect(c.y + c.radius).toBeLessThanOrEqual(height - safe.bottom);
        expect(c.x - c.radius).toBeGreaterThanOrEqual(0);
        expect(c.y - c.radius).toBeGreaterThanOrEqual(0);
      });
    }
  }

  it('defaults to zero insets when no safe area is given', () => {
    expect(villaUseCircle(1120, 700, 3, false)).toEqual({ x: 1006, y: 475, radius: 87 });
  });
});

describe('Villa HUD clears the brand/help/menu cluster', () => {
  // Exercise the actual HUD-only methods without creating a canvas, renderer or game loop.
  function hud(width: number, height: number, safe: typeof VIEWPORTS[number]['safe'], touchMode: boolean, immersive: boolean, snookerActive = false, activity: 'walking'|'badminton'|'plane'|'jet'|'car' = 'walking') {
    return Object.assign(Object.create(VillaGame.prototype), {
      width, height, viewport: { width, height, dpr: 1, safeArea: safe }, touchMode, immersive,
      state: { snookerActive, seated: activity==='plane'||activity==='jet'||activity==='car'?activity:null, badminton:{phase:activity==='badminton'?'ready':'idle'}, flight:{airborne:false,autopilot:false},jet:{airborne:false,autopilot:false} }, position: { x: 0, y: 0, z: 0 }, motion: { offset: 0 },
      isZhLang: () => false, hotspot: () => null, inElevator: () => false, drivingSeat: () => activity==='car'||activity==='plane'||activity==='jet',
    }) as { buttons(): (HudRect & { id: string; label: string })[]; utilityButtons(): (HudRect & { id: string; label: string })[] };
  }

  for (const { width, height, safe } of [...VIEWPORTS, { width: 1024, height: 768, safe: VIEWPORTS[0].safe }, { width: 1120, height: 700, safe: VIEWPORTS[0].safe }]) {
    for (const touch of [false, true]) {
      for (const immersive of [false, true]) {
        it(`${width}x${height} touch=${touch} immersive=${immersive}: controls stay clear and ≥44px`, () => {
          const shell = computeShellReserve(width, safe);
          for (const snooker of [false, true]) {
            const game = hud(width, height, safe, touch, immersive, snooker);
            const buttons = game.buttons();
            for (const button of buttons) {
              expect(rectsOverlap(button, shell), button.id).toBe(false);
              expect(button.w, button.id).toBeGreaterThanOrEqual(44);
              expect(button.h, button.id).toBeGreaterThanOrEqual(44);
              expect(button.x, button.id).toBeGreaterThanOrEqual(safe.left);
              expect(button.x + button.w, button.id).toBeLessThanOrEqual(width - safe.right);
              expect(button.y, button.id).toBeGreaterThanOrEqual(safe.top);
              expect(button.y + button.h, button.id).toBeLessThanOrEqual(height - safe.bottom);
              for (const other of buttons) if (button !== other) expect(rectsOverlap(button, other), `${button.id}/${other.id}`).toBe(false);
            }
            expect(game.utilityButtons().map(b => b.id)).toEqual(['map', 'terminal']);
            expect(buttons.filter(b => ['map', 'terminal'].includes(b.id))).toHaveLength(2);
            expect(buttons.some(b => ['time', 'home', 'immersion'].includes(b.id))).toBe(false);
          }
        });
      }
    }
  }

  it('keeps flight and badminton touch controls apart from Use, the shell and one another across supported viewports',()=>{
    for(const {width,height,safe} of VIEWPORTS)for(const mode of ['plane','jet','badminton'] as const){
      const layout=villaDrivingTouchLayout(width,height,1,{top:safe.top,right:safe.right,bottom:safe.bottom,left:safe.left},mode!=='badminton');
      const controls=hud(width,height,safe,true,false,false,mode).buttons(), use=layout.use;
      const expected=mode==='badminton'?['badminton-end']:['flight-ap','flight-power-down','flight-power-up','brake'];
      expect(controls.map(b=>b.id)).toEqual(['map','terminal',...expected]);
      for(const b of controls){expect(b.w).toBeGreaterThanOrEqual(44);expect(b.h).toBeGreaterThanOrEqual(44);
        expect(b.x).toBeGreaterThanOrEqual(safe.left);expect(b.y).toBeGreaterThanOrEqual(safe.top);
        expect(b.x+b.w).toBeLessThanOrEqual(width-safe.right);expect(b.y+b.h).toBeLessThanOrEqual(height-safe.bottom);
        expect(rectsOverlap(b,computeShellReserve(width,safe))).toBe(false);
        expect(rectsOverlap(b,{x:use.x-use.radius,y:use.y-use.radius,w:2*use.radius,h:2*use.radius})).toBe(false);
        for(const other of controls)if(b!==other)expect(rectsOverlap(b,other)).toBe(false);
      }
    }
  });
  it('reserves the actual flight display band for the jet in portrait and the steering dial band for all three cars',()=>{
    for(const {width,height,safe} of VIEWPORTS.filter(p=>p.width<p.height)){
      const jet=hud(width,height,safe,true,false,false,'jet').buttons();
      for(const b of jet.filter(b=>!['map','terminal'].includes(b.id)))expect(b.y+b.h).toBeLessThan(.50*height);
      const road=hud(width,height,safe,true,false,false,'car').buttons(),nav=road.find(b=>b.id==='road-nav')!;
      // In portrait the steering wheel fills the lower band of a narrow screen,
      // so the navigation control joins the jet's flight controls in the top
      // half: it may not lie across the wheel, and it may not touch the stick.
      expect(nav.y+nav.h).toBeLessThan(.50*height);
      const layout=villaDrivingTouchLayout(width,height,1,{top:safe.top,right:safe.right,bottom:safe.bottom,left:safe.left},true);
      expect(rectsOverlap(nav,{x:layout.stick.x-51,y:layout.stick.y-51,w:102,h:102})).toBe(false);
    }
  });
  it('the native cabin navigation hitbox fits beside driving controls, not over the shell or native Exit',()=>{
    for(const {width,height,safe} of VIEWPORTS)for(const touch of [false,true]){
      const layout=villaDrivingTouchLayout(width,height,1,{top:safe.top,right:safe.right,bottom:safe.bottom,left:safe.left},true);
      const buttons=hud(width,height,safe,touch,false,false,'car').buttons(),nav=buttons.find(b=>b.id==='road-nav')!,circle=layout.use;
      expect(buttons.find(b=>b.id==='map')?.label).not.toMatch(/[123]F/); // road elevation is not a storey
      expect(nav.w).toBeGreaterThanOrEqual(44);expect(nav.h).toBeGreaterThanOrEqual(44);
      expect(nav.x).toBeGreaterThanOrEqual(safe.left);expect(nav.y).toBeGreaterThanOrEqual(safe.top);
      expect(nav.x+nav.w).toBeLessThanOrEqual(width-safe.right);expect(nav.y+nav.h).toBeLessThanOrEqual(height-safe.bottom);
      expect(rectsOverlap(nav,computeShellReserve(width,safe))).toBe(false);
      if(touch)expect(rectsOverlap(nav,{x:circle.x-circle.radius,y:circle.y-circle.radius,w:2*circle.radius,h:2*circle.radius})).toBe(false);
      for(const other of buttons)if(other!==nav)expect(rectsOverlap(nav,other),`${width}x${height} / ${other.id}`).toBe(false);
      expect(hud(width,height,safe,touch,true,false,'car').buttons().some(b=>b.id==='road-nav')).toBe(false);
    }
  });
  it('makes the location card the map and wraps only the terminal on narrow phones', () => {
    const safe = VIEWPORTS[0].safe;
    expect(hud(320, 568, safe, true, false).utilityButtons()).toMatchObject([
      { id: 'map', x: 12, y: 12, w: 56, h: 44 }, { id: 'terminal', label: 'Terminal', x: 232, y: 68, w: 76, h: 44 },
    ]);
    expect(hud(390, 844, safe, true, false).utilityButtons()).toMatchObject([
      { id: 'map', x: 12, y: 12, w: 56, h: 44 }, { id: 'terminal', x: 90, y: 12, w: 76, h: 44 },
    ]);
    expect(hud(844, 390, VIEWPORTS[3].safe, true, false).utilityButtons()).toMatchObject([
      { id: 'map', x: 59, y: 12, w: 56, h: 44 }, { id: 'terminal', x: 497, y: 12, w: 76, h: 44 },
    ]);
    expect(hud(1280, 720, safe, false, false).utilityButtons()).toMatchObject([
      { id: 'map', x: 24, y: 22, w: 294, h: 44 }, { id: 'terminal', x: 938, y: 22, w: 118, h: 44 },
    ]);
    expect(hud(320, 568, safe, true, true).utilityButtons()).toEqual(hud(320, 568, safe, true, false).utilityButtons());
  });

  it('keeps snooker aim/power/Shot geometry and uses the old immersive slot for Terminal', () => {
    expect(hud(320, 568, VIEWPORTS[0].safe, true, false, true).buttons()).toMatchObject([
      { id: 'map', x: 12, y: 12, w: 56, h: 44 }, { id: 'terminal', x: 208, y: 66, w: 44, h: 44 },
      { id: 'aim-left', x: 12, y: 66, w: 44, h: 44 }, { id: 'aim-right', x: 64, y: 66, w: 44, h: 44 },
      { id: 'power-down', x: 12, y: 118, w: 44, h: 44 }, { id: 'power-up', x: 64, y: 118, w: 44, h: 44 },
      { id: 'reset-activity', x: 12, y: 513, w: 44, h: 44 }, { id: 'shoot', x: 256, y: 66, w: 44, h: 44 },
    ]);
  });
});

describe('cold Villa shell projection', () => {
  function mount(width=390,height=664) {
    const stage={id:'canvasWrapper',closest:()=>({}),clientWidth:width,clientHeight:height};
    const canvas={id:'gameCanvas',isConnected:true,parentElement:stage,style:{},dataset:{},width:2240,height:1400};
    const game=Object.assign(Object.create(VillaGame.prototype), {host:{presentation:{setActions:()=>{}}},canvas,ctx:{setTransform(){}},width:1120,height:700,pixelRatio:2,viewport:null,scene:null});
    return {game,stage,canvas};
  }
  it('seeds the genuine cold projection from the measured stage before prepare paints; it does not claim a running frame',()=>{
    const {game,canvas}=mount();game.sizeFirstWorld();expect([game.width,game.height]).toEqual([390,664]);
    expect(canvas.dataset).toMatchObject({logicalWidth:'390',logicalHeight:'664'});expect(canvas.dataset).not.toHaveProperty('villaRenderer');
    expect(game.viewport).toMatchObject({width:390,height:664,safeArea:{top:0,right:0,bottom:0,left:0}});expect(game.scene).toBeNull();
  });
  it('retains only a painted identical same-turn hardware fit; a notch, resize, restart, or later fit must render',async()=>{
    for(const mode of ['identical','insets','size','dpr','lost','empty','software','running','later']) {
      const {game}=mount();game.sizeFirstWorld();let renders=0;
      const v={...game.viewport,safeArea:{...game.viewport.safeArea}};
      game.scene={lowSpec:mode==='software',setPrimaryAspect(){},renderer:{info:{render:{frame:mode==='empty'?0:1}},getContext:()=>({isContextLost:()=>mode==='lost'})}};
      game.resizeLogicalViewport=()=>{renders++;};game.syncUseButton=game.publishState=()=>{};
      if(mode==='insets')v.safeArea.top=45;if(mode==='size')v.height++;if(mode==='dpr')v.dpr++;if(mode==='running')game.running=true;if(mode==='later')await Promise.resolve();
      game.setViewport(v);expect(renders,mode).toBe(mode==='identical'?0:1);
      if(mode==='identical'){expect(game.viewport).toBe(v);game.setViewport(v);expect(renders).toBe(1);}
    }
  });
  it('does not replace a standalone host, a supplied fit, an in-progress scene, or an unmeasurable stage',()=>{
    for(const mode of ['isolated','unmounted','sized','running','zero','nonfinite']){
      const {game,canvas,stage}=mount(mode==='zero'?0:390,mode==='nonfinite'?NaN:664);
      if(mode==='isolated')stage.id='embedding';if(mode==='unmounted')canvas.isConnected=false;
      if(mode==='sized')game.viewport={width:320,height:568};if(mode==='running')game.scene={};
      game.sizeFirstWorld();expect([game.width,game.height],mode).toEqual([1120,700]);expect(canvas.dataset,mode).toEqual({});
    }
  });
});

describe('villaRendererSize', () => {
  it('keeps the actual viewport aspect at dpr 1', () => {
    expect(villaRendererSize(1280, 720, 1, false)).toEqual({ w: 1280, h: 720 });
    expect(villaRendererSize(844, 390, 1, false)).toEqual({ w: 844, h: 390 });
  });

  it('caps the upscale at 1.5x on high-dpr displays', () => {
    expect(villaRendererSize(390, 844, 3, false)).toEqual({ w: 585, h: 1266 });
  });

  it('bounds total render pixels on very wide fullscreen viewports', () => {
    const { w, h } = villaRendererSize(2560, 1080, 2, false);
    expect(w * h).toBeLessThanOrEqual(4_200_000);
    expect(w / h).toBeCloseTo(2560 / 1080, 1);
  });

  it('preserves the software 0.55 scale below budget and caps only the world raster on large displays', () => {
    expect(villaRendererSize(960,600,1,true)).toEqual({w:528,h:330});
    for(const [width,height] of [[1280,720],[1920,1080],[2560,1080],[3840,2160],[2160,3840]]) {
      const {w,h}=villaRendererSize(width,height,2,true);
      expect(w*h).toBeLessThanOrEqual(230_400);expect(w*h).toBeGreaterThan(228_000);
      expect(Math.abs(w-(width/height)*h)).toBeLessThan(Math.max(1,width/height));
    }
  });
});

