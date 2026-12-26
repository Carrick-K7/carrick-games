import { describe, it, expect, vi } from 'vitest';
import { advanceVillaHome, createVillaHome, setVillaAllLights, setVillaRoomLight, setVillaTimeOfDay, VILLA_HOME_LIGHTS, type VillaHomeState } from '../src/villaHome.js';
import {
  applyVillaHouseLightAction, loadVillaHouseLights, rememberVillaHouseLights,
  VILLA_ENTRY_CIRCUIT, VILLA_ENTRY_HOLD_SECONDS, VILLA_LATE_RETURN_STORAGE, VILLA_LIGHTS_STORAGE,
} from '../src/villaHouseLights.js';
import type { VillaPosition } from '../src/villaWorld.js';

const devices = { fireplace: true, aquariumOn: true, displayLights: true };
const approach = { x: .25, y: 0, z: 12.6 };
const away = { x: -7, y: 0, z: 4 };
function at(hour: 'day' | 'night') {
  const home = createVillaHome();
  setVillaTimeOfDay(home, hour);
  home.darkness = Number(hour === 'night');
  return home;
}
function step(home: VillaHomeState, seconds: number, feet: VillaPosition = away, hz = 60) {
  for (let frame = 0; frame < Math.round(seconds * hz); frame++) advanceVillaHome(home, 1 / hz, feet);
}
function storage() {
  const entries = new Map<string, string>();
  return {
    entries,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: vi.fn((key: string, data: string) => { entries.set(key, data); }),
  };
}
const tune = (home: VillaHomeState, room: string, setting: 'brightness' | 'kelvin', value: number) =>
  applyVillaHouseLightAction(home, devices, { type: 'tune', room, setting, value });

describe('Personal house lights', () => {
  it('senses the visitor on the ground after dusk, holds and releases without changing a command or starting a clock', () => {
    const day = at('day'), night = at('night');
    const switches = { ...night.roomLights }, revision = night.revision;
    step(day, 3, approach);
    expect(day.lighting.entryLevel).toBe(0);
    for (const feet of [{...approach,y:3.6}, {...approach,x:-3}, {...approach,z:17.3}, {...approach,z:-18.2}]) {
      step(night, 1, feet);
      expect(night.lighting.entryLevel).toBe(0);
    }
    step(night, .1, approach);
    expect(night.lighting.entryLevel).toBeGreaterThan(.2);
    expect(night.lighting.entryLevel).toBeLessThan(.6);
    step(night, 2, { x: 0, y: 0, z: 7 });
    expect(night.lighting.entryLevel).toBe(1);
    expect(night.lighting.entryHold).toBe(VILLA_ENTRY_HOLD_SECONDS);
    step(night, VILLA_ENTRY_HOLD_SECONDS - .2);
    expect(night.lighting.entryLevel).toBe(1);
    const paused = structuredClone(night.lighting);
    advanceVillaHome(night, 0, approach);
    expect(night.lighting).toEqual(paused);
    step(night, .5);
    expect(night.lighting.entryLevel).toBeGreaterThan(0);
    expect(night.lighting.entryLevel).toBeLessThan(1);
    step(night, 7);
    expect(night.lighting.entryLevel).toBe(0);
    expect(night.roomLights).toEqual(switches);
    expect(night.revision).toBe(revision);
  });

  it('gives manual switches precedence, including all off, and never turns the hall on just by tuning it', () => {
    const home = at('night');
    step(home, 2, approach);
    setVillaRoomLight(home, VILLA_ENTRY_CIRCUIT, false);
    tune(home, VILLA_ENTRY_CIRCUIT, 'brightness', 48);
    step(home, 2, approach);
    expect(home.lighting.entryLevel).toBe(0);
    expect(home.lightLevels[VILLA_ENTRY_CIRCUIT]).toBe(0);
    setVillaAllLights(home, true);
    step(home, 2, approach);
    expect(home.lightLevels[VILLA_ENTRY_CIRCUIT]).toBe(.48);
    expect(home.lighting.entryLevel).toBe(1);
    applyVillaHouseLightAction(home, devices, { type: 'sensor', on: false });
    step(home, 2, approach);
    expect(home.lighting.entryLevel).toBe(0);
    expect(home.lightLevels[VILLA_ENTRY_CIRCUIT]).toBe(.48);
    setVillaAllLights(home, false);
    applyVillaHouseLightAction(home, devices, { type: 'sensor', on: true });
    step(home, 2, approach);
    expect(Object.values(home.lightLevels).every(v => v === 0)).toBe(true);
    expect(home.lighting.entryLevel).toBe(0);
  });

  it('eases brightness and temperature reversals equally at 30, 60 and 120 Hz and rejects unknown rooms', () => {
    const states = [30, 60, 120].map(hz => {
      const home = at('night'), initial = home.revision;
      for (const key of ['__proto__', 'constructor', 'toString', 'unknown']) tune(home, key, 'brightness', 15);
      for (const value of [Infinity, NaN, -Infinity]) tune(home, 'living', 'kelvin', value);
      expect(home.revision).toBe(initial);
      tune(home, 'living', 'brightness', -40);
      tune(home, 'living', 'kelvin', 12000);
      expect(home.lighting.zones.living).toMatchObject({ brightness: 5, kelvin: 5500 });
      expect(home.lightLevels.living).toBe(1);
      expect(home.lighting.temperatures.living).toBe(3200);
      step(home, .2, away, hz);
      expect(home.lightLevels.living).toBeGreaterThan(.05);
      expect(home.lighting.temperatures.living).toBeLessThan(5500);
      tune(home, 'living', 'brightness', 72);
      tune(home, 'living', 'kelvin', 2531);
      step(home, .1, away, hz);
      expect(home.lighting.zones.living).toMatchObject({ brightness: 72, kelvin: 2500 });
      expect(home.lightLevels.kitchen).toBe(1);
      expect(home.lighting.temperatures.kitchen).toBe(3200);
      return home;
    });
    for (const state of states.slice(1)) {
      expect(state.lightLevels.living).toBeCloseTo(states[0].lightLevels.living, 10);
      expect(state.lighting.temperatures.living).toBeCloseTo(states[0].lighting.temperatures.living, 8);
    }
  });

  it('has a usable first-visit late return while keeping the house clock, weather, curtains and settings independent', () => {
    const home = at('day');
    home.curtainShade = { living: .4, master: 0, guest: 1 };
    const before = structuredClone(home);
    setVillaAllLights(home, false);
    const result = applyVillaHouseLightAction(home, { ...devices, fireplace: false }, { type: 'recall' });
    expect(result).toEqual({ fireplace: true, aquariumOn: false, displayLights: false });
    expect(home.roomLights).toMatchObject({ living: true, 'gallery-0': true, master: true, garden: true, cinema: false });
    expect(home.lighting.zones.living).toMatchObject({ brightness: 55, kelvin: 2700, ceiling: false, practical: true, indirect: true });
    expect(home.lighting.saved).toBeNull();
    expect(home).toMatchObject({ clock: before.clock, weather: before.weather, lookSensitivity: before.lookSensitivity, curtainShade: before.curtainShade });
  });

  it('allows a low light without the overhead and keeps the room switch usable even after disabling every fitting', () => {
    const home = at('night');
    for (const fixture of ['ceiling', 'indirect'] as const) {
      applyVillaHouseLightAction(home, devices, { type: 'fixture', room: 'living', fixture, on: false });
    }
    step(home, 2);
    expect(home.roomLights.living).toBe(true);
    expect(home.lighting.ceilingLevels.living).toBe(0);
    expect(home.lighting.practicalLevels.living).toBe(1);
    applyVillaHouseLightAction(home, devices, { type: 'fixture', room: 'living', fixture: 'practical', on: false });
    step(home, 2);
    expect(home.roomLights.living).toBe(false);
    expect(home.lightLevels.living).toBe(0);
    setVillaRoomLight(home, 'living', true);
    step(home, 2);
    expect(home.lighting.ceilingLevels.living).toBe(1);
    expect(home.lighting.practicalLevels.living).toBe(0);
    expect(home.lighting.indirectLevels.living).toBe(0);
    const before = home.revision;
    applyVillaHouseLightAction(home, devices, { type: 'fixture', room: 'garage', fixture: 'ceiling', on: false });
    expect(home.revision).toBe(before);
  });

  it('reloads the latest manual setup separately from an immutable late-return scene including every circuit and device', () => {
    const home = at('night'), store = storage();
    const late = { ...devices, fireplace: false, displayLights: false };
    store.entries.set('carrick:villa:pet-feeders:1', 'untouched');
    const stale = at('night');
    loadVillaHouseLights(stale, store);
    for (const [i, light] of VILLA_HOME_LIGHTS.entries()) {
      setVillaRoomLight(home, light.id, i % 2 === 0);
      tune(home, light.id, 'brightness', 26 + i);
      tune(home, light.id, 'kelvin', 2400 + i * 100);
    }
    applyVillaHouseLightAction(home, devices, { type: 'sensor', on: false });
    applyVillaHouseLightAction(home, devices, { type: 'fixture', room: 'living', fixture: 'practical', on: false });
    applyVillaHouseLightAction(home, devices, { type: 'fixture', room: 'master', fixture: 'indirect', on: false });
    const zones = structuredClone(home.lighting.zones), switches = { ...home.roomLights };
    applyVillaHouseLightAction(home, late, { type: 'save' });
    expect(rememberVillaHouseLights(home, late, store)).toBe(true);
    const saved = store.getItem(VILLA_LATE_RETURN_STORAGE)!;
    rememberVillaHouseLights(stale, devices, store);
    expect(store.getItem(VILLA_LATE_RETURN_STORAGE)).toBe(saved);
    tune(home, 'living', 'brightness', 97);
    setVillaAllLights(home, true);
    const now = { ...devices, aquariumOn: false, extra: 'private', home };
    rememberVillaHouseLights(home, now, store);
    expect(store.getItem(VILLA_LIGHTS_STORAGE)).not.toMatch(/private|clock|lightLevels|entryHold/);
    expect(store.getItem('carrick:villa:pet-feeders:1')).toBe('untouched');
    expect(store.entries.size).toBe(3);
    const reloaded = at('night');
    expect(loadVillaHouseLights(reloaded, store)).toEqual({ ...devices, aquariumOn: false });
    expect(reloaded.lightLevels.living).toBe(.97);
    expect(reloaded.lighting.practicalLevels.living).toBe(0);
    expect(reloaded.lighting.indirectLevels.master).toBe(0);
    expect(reloaded.lighting.entrySensor).toBe(false);
    expect(applyVillaHouseLightAction(reloaded, now, { type: 'recall' })).toEqual(late);
    expect(reloaded.lightLevels.living).toBe(.97);
    expect(reloaded.lighting.zones).toEqual(zones);
    expect(reloaded.roomLights).toEqual(switches);
    step(reloaded, 2);
    expect(reloaded.lightLevels.living).toBe(.26);
    expect(reloaded.lightLevels.kitchen).toBe(0);
    tune(reloaded, 'living', 'brightness', 10);
    expect(reloaded.lighting.saved?.zones).toEqual(zones);
  });

  it('whitelists stored fields, rejects missing or oversized data and keeps session actions working when storage fails', () => {
    const home = at('night'), store = storage();
    for (const raw of ['not-json', '[]', 'x'.repeat(16385), '{"v":2,"zones":{},"roomLights":{},"fireplace":false}']) {
      store.entries.set(VILLA_LIGHTS_STORAGE, raw);
      expect(loadVillaHouseLights(home, store)).toEqual(devices);
    }
    store.entries.set(VILLA_LIGHTS_STORAGE, '{"v":1,"zones":{"living":{"brightness":-14,"kelvin":9900},"guest":{"brightness":"30"}},"roomLights":{"__proto__":false,"living":false},"fireplace":"false","aquariumOn":false}');
    expect(loadVillaHouseLights(home, store)).toEqual({ ...devices, aquariumOn: false });
    expect(home.lighting.zones.living).toMatchObject({ brightness: 5, kelvin: 5500 });
    expect(home.lighting.zones.guest.brightness).toBe(100);
    expect(home.lightLevels.living).toBe(0);
    expect(Object.keys(home.roomLights)).toHaveLength(VILLA_HOME_LIGHTS.length);
    const denied = { getItem() { throw Error('private'); }, setItem() { throw Error('quota'); } };
    expect(loadVillaHouseLights(home, denied)).toEqual(devices);
    expect(home.lighting.persistent).toBe(false);
    applyVillaHouseLightAction(home, devices, { type: 'save' });
    expect(rememberVillaHouseLights(home, devices, denied)).toBe(false);
    setVillaAllLights(home, true);
    applyVillaHouseLightAction(home, devices, { type: 'recall' });
    expect(home.roomLights.living).toBe(false);
    expect(rememberVillaHouseLights(home, devices, store)).toBe(true);
    expect(home.lighting.savePending).toBe(false);
    expect(store.getItem(VILLA_LATE_RETURN_STORAGE)).toContain('"living":false');
  });
});
