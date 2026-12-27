import { describe, expect, it } from 'vitest';
import { nearestVillaHotspot, villaCollides, villaSupportAt, VILLA_RAILS, VILLA_WALL_COLLIDERS } from '../src/villaWorld.js';
import { POOL } from '../src/villaEstateLayout.js';
import type { HolidayAction, HolidayBasket, HolidayInput, HolidayKind } from '../src/villaHolidayTypes.js';
import {
  advanceLeisure, BITE_WINDOW, CAST_SECONDS, createVillaLeisure, GRILL_SECONDS, leaveLeisure,
  leisureAction, leisureDish, leisureHud, leisureSpots, leisureTarget, leisureView, RAFT_CLEARANCE,
  REEL_SECONDS, selectedFood, startLeisure,
} from '../src/villaLeisure.js';

function fixture(kind: HolidayKind, id = 0, contents: Partial<HolidayBasket> = {}) {
  const s = createVillaLeisure(), lids = [false, true, false];
  const basket = { fruit: 0, vegetables: 0, fish: 0, meals: 0, ...contents };
  const input: HolidayInput = { side: 0, forward: 0, rain: false };
  const go = (k: HolidayKind, n = 0) => startLeisure(s, leisureSpots.find(p => p.kind === k && p.id === n)!, lids);
  go(kind, id);
  const press = (a: HolidayAction = 'primary') => leisureAction(s, a, basket, lids);
  const step = (dt: number) => advanceLeisure(s, dt, input, basket, lids);
  const hud = (zh = true) => leisureHud(s, zh, basket);
  const exit = () => leaveLeisure(s, lids);
  const hook = () => { press(); step(CAST_SECONDS + s.wait + .15); press(); };
  const land = () => { hook(); press(); press(); press(); step(1.13); };
  const grill = () => { press(); step(GRILL_SECONDS + .1); press(); step(GRILL_SECONDS + .1); press(); };
  return { s, step, press, exit, go, basket, input, lids, hud, hook, land, grill };
}

describe('leisure station access', () => {
  it('uses seven supported dry positions and leaves the ordinary E lid hotspots intact', () => {
    expect(leisureSpots).toHaveLength(7);
    for (const p of leisureSpots) {
      expect(leisureTarget(p)).toBe(p);
      expect(leisureTarget({ ...p, y: p.y - 3.6 })).toBeNull();
      expect(villaSupportAt(p.x, p.z, p.y)).toBeCloseTo(p.y, 5);
      expect(villaCollides(p, [...VILLA_RAILS, ...VILLA_WALL_COLLIDERS], 1.74)).toBe(false);
      if (p.kind === 'grill') expect(nearestVillaHotspot(p)?.id).toBe(['grill-west', 'grill-centre', 'grill-east'][p.id]);
    }
    expect(leisureTarget({ x: -16, y: 0, z: 22 })).toBeNull();
  });

  it('rejects unknown stations and hides its view after leaving', () => {
    const { s, exit, step, press, lids } = fixture('pool');
    expect(startLeisure(s, { ...leisureSpots[0], kind: 'golf' }, lids)).toBe(false);
    expect(startLeisure(s, { ...leisureSpots[0], id: 7 }, lids)).toBe(false);
    expect(s.spot?.kind).toBe('pool');
    exit();
    step(1);
    expect(press()).toBe(false);
    expect(leisureView(s)).toBeNull();
  });
});

describe.each(['stream', 'pond'] as const)('%s fishing', kind => {
  it('requires an active bite and three actual pulls, then keeps exactly one landed fish', () => {
    const { s, press, step, basket, hud } = fixture(kind);
    expect(hud().primary).toBe('抛竿');
    press();
    step(CAST_SECONDS + .1);
    expect(s.phase).toBe('wait');
    step(s.wait);
    expect(s.phase).toBe('bite');
    expect(hud(false).primary).toBe('Hook');
    const frozen = JSON.stringify(s);
    for (const dt of [NaN, Infinity, 0, -1]) step(dt);
    expect(JSON.stringify(s)).toBe(frozen);
    press();
    expect(s.phase).toBe('reel');
    for (let i = 1; i <= 3; i++) {
      expect(press()).toBe(true);
      step(.35);
      expect(s.pulls).toBe(i);
      if (i < 3) expect(basket.fish).toBe(0);
    }
    step(.5);
    expect(s.phase).toBe('caught');
    step(30);
    expect(basket.fish).toBe(1);
    press('secondary');
    expect(basket.fish).toBe(0);
    expect(press('secondary')).toBe(false);
  });

  it('does not award fish for early strikes, late strikes, abandoned lines or a full basket', () => {
    const { s, press, step, basket, land, hook, hud } = fixture(kind);
    press(); step(CAST_SECONDS + .21); press();
    expect(s.phase).toBe('missed');
    press(); step(CAST_SECONDS + s.wait + BITE_WINDOW + .2);
    expect(s.phase).toBe('missed');
    hook(); press(); step(REEL_SECONDS + .1);
    expect(s.phase).toBe('missed');
    hook(); press('secondary');
    expect(s.phase).toBe('released');
    expect(basket.fish).toBe(0);
    basket.fish = 99;
    expect(hud().note).toContain('放生');
    land();
    expect(basket.fish).toBe(99);
    expect(s.phase).toBe('released');
  });
});

describe.each([0, 1, 2])('rooftop cart %i', id => {
  it('turns and plates both sides before spending a fish and restores only its own lid', () => {
    const { s, lids, press, step, exit, go, basket, hud } = fixture('grill', id, { fish: 1 });
    expect(lids).toEqual([id === 0, true, id === 2]);
    expect(hud().detail).toContain('烤鱼');
    expect(press()).toBe(true);
    expect(press()).toBe(false);
    expect(s.phase).toBe('first');
    step(GRILL_SECONDS + .03);
    expect(hud(false).primary).toBe('Flip');
    press();
    expect(s.phase).toBe('second');
    expect(press()).toBe(false);
    expect(basket.fish).toBe(1);
    step(GRILL_SECONDS + .03);
    expect(hud(false).primary).toBe('Plate');
    press();
    expect(s.phase).toBe('served');
    expect(basket).toEqual({ fish: 0, meals: 1, fruit: 0, vegetables: 0 });
    exit();
    expect(lids).toEqual([false, true, false]);
    go('meadow');
    expect(selectedFood(s, basket)).toBe('meals');
    expect(leisureDish(s, 'meals')).toBe('fish');
    expect(hud().detail).toContain('烤鱼');
    expect(press()).toBe(true);
    expect(press()).toBe(false);
    expect(basket.meals).toBe(0);
    step(1.36);
    expect(s.phase).toBe('eaten');
  });
});

it('uses the shared garden basket and never loses reserved ingredients on cancel or exit', () => {
  const { s, press, step, exit, go, basket, grill, lids } = fixture('grill', 0, { fruit: 1, vegetables: 1 });
  expect(selectedFood(s, basket)).toBe('vegetables');
  press('next');
  expect(selectedFood(s, basket)).toBe('fruit');
  press();
  step(4);
  press('secondary');
  expect(basket.fruit).toBe(1);
  grill();
  expect(basket).toMatchObject({ meals: 1, vegetables: 1, fruit: 0 });
  press();
  press();
  exit();
  expect(basket.vegetables).toBe(1);
  go('grill', 2);
  grill();
  expect(basket.vegetables).toBe(0);
  expect(basket.meals).toBe(2);
  go('grill');
  expect(lids).toEqual([true, true, false]);
  grill();
  expect(basket.meals).toBe(3);
  basket.meals = 99;
  press();
  expect(press()).toBe(false);
  expect(basket.meals).toBe(99);
});

it('keeps individual dishes on their plates across outings and falls back to a mixed plate for older counts', () => {
  const { s, basket, press, go, grill, step } = fixture('grill', 0, { fruit: 1, vegetables: 1, meals: 1 });
  const saved = s.prepared;
  grill();
  go('grill', 1);
  grill();
  expect(saved).toEqual(['vegetables', 'fruit']);
  go('meadow');
  expect(leisureDish(s, 'meals')).toBe('fruit');
  press(); step(1.7);
  expect(leisureDish(s, 'meals')).toBe('fruit');
  press();
  expect(leisureDish(s, 'meals')).toBe('vegetables');
  press(); step(1.7);
  go('meadow');
  expect(saved).toEqual([]);
  expect(leisureDish(s, 'meals')).toBe('meals');
  expect(basket.meals).toBe(1);
});

it('provides bread without a harvest, never serves raw fish and allows a view of the sky', () => {
  const { s, press, step, basket, hud } = fixture('meadow', 0, { fish: 1 });
  expect(selectedFood(s, basket)).toBe('bread');
  expect(hud().note).toContain('烤熟');
  const pitch = leisureView(s)!.pitch;
  press('secondary'); step(1.1);
  expect(leisureView(s)!.pitch).toBeGreaterThan(pitch + .6);
  press(); step(1.5);
  expect(s.phase).toBe('eaten');
  expect(basket.fish).toBe(1);
  expect(leisureView(s)!.pitch).toBeCloseTo(pitch, 2);
});

it('steers relative to the camera, coasts, anchors and never crosses the ladder or coping', () => {
  const { s, input, press, step } = fixture('pool');
  const r = s.raft, start = { ...r };
  input.forward = 1;
  input.side = 1;
  for (let i = 0; i < 120; i++) step(1 / 60);
  expect(r.x).toBeGreaterThan(start.x + 1);
  expect(r.z).toBeLessThan(start.z - 1);
  const speed = Math.hypot(r.vx, r.vz);
  input.side = input.forward = 0;
  step(.23);
  expect(Math.hypot(r.vx, r.vz)).toBeLessThan(speed);
  press('secondary');
  const dock = { ...r };
  step(2);
  expect(r).toEqual(dock);
  for (let j = 0; j < 3; j++) press('prev');
  step(2);
  press();
  expect(r.vx).toBeLessThan(-1);
  input.rain = true;
  input.forward = 1;
  for (let j = 0; j < 8; j++) {
    press('next');
    for (let i = 0; i < 150; i++) step(1 / 30);
    expect(r.x).toBeGreaterThanOrEqual(POOL.minX + RAFT_CLEARANCE);
    expect(r.x).toBeLessThanOrEqual(POOL.maxX - RAFT_CLEARANCE);
    expect(r.z).toBeGreaterThanOrEqual(POOL.minZ + RAFT_CLEARANCE);
    expect(r.z).toBeLessThan(POOL.maxZ - RAFT_CLEARANCE - .6);
  }
});
