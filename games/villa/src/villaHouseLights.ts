import type { VillaHomeLight, VillaHomeState } from './villaHome.js';
import type { VillaPosition } from './villaWorld.js';

/** The live setup and the explicitly saved scene have independent lifetimes.
 * A dimmer change in another tab must never replace the saved evening. */
export const VILLA_LIGHTS_STORAGE = 'carrick:villa:house-lights:v1';
export const VILLA_LATE_RETURN_STORAGE = 'carrick:villa:late-return:v1';
export const VILLA_LAMP_LIMITS = {
  brightness: { min: 5, max: 100, step: 1, initial: 100 },
  kelvin: { min: 2200, max: 5500, step: 100, initial: 3200 },
} as const;
export const VILLA_ENTRY_CIRCUIT = 'gallery-0';
export const VILLA_ENTRY_HOLD_SECONDS = 8;
type VillaLightFixture = 'ceiling' | 'practical' | 'indirect';
const layered: readonly VillaLightFixture[] = ['ceiling', 'practical', 'indirect'];
const lamps: readonly VillaLightFixture[] = ['ceiling', 'practical'];
/** Only present separate switches for circuits that physically exist. */
export const VILLA_LIGHT_GROUPS: Readonly<Record<string, readonly VillaLightFixture[]>> = {
  living: layered, master: layered, guest: layered,
  kitchen: lamps, 'tea-room': lamps, utility: lamps, cinema: lamps, massage: lamps, 'reading-hall': lamps,
};

export interface VillaLightZone {
  brightness: number;
  kelvin: number;
  ceiling: boolean;
  /** Plug-in lamps and hidden uplights are downstream of each room's switch. */
  practical: boolean;
  indirect: boolean;
}
interface VillaLightDevices {
  fireplace: boolean;
  aquariumOn: boolean;
  displayLights: boolean;
}
interface VillaLightScene extends VillaLightDevices {
  roomLights: Record<string, boolean>;
  zones: Record<string, VillaLightZone>;
  entrySensor: boolean;
}
export interface VillaHouseLights {
  zones: Record<string, VillaLightZone>;
  temperatures: Record<string, number>;
  ceilingLevels: Record<string, number>;
  practicalLevels: Record<string, number>;
  indirectLevels: Record<string, number>;
  entrySensor: boolean;
  entryLevel: number;
  entryHold: number;
  saved: VillaLightScene | null;
  savePending: boolean;
  persistent: boolean;
}
export type VillaHouseLightAction =
  | { type: 'tune'; room: string; setting: 'brightness' | 'kelvin'; value: number }
  | { type: 'fixture'; room: string; fixture: VillaLightFixture; on: boolean }
  | { type: 'sensor' | 'display'; on: boolean }
  | { type: 'save' | 'recall' };

function newZone(): VillaLightZone {
  return { brightness: VILLA_LAMP_LIMITS.brightness.initial, kelvin: VILLA_LAMP_LIMITS.kelvin.initial, ceiling: true, practical: true, indirect: true };
}
export function villaZoneHasLight(id: string, zone: VillaLightZone) {
  return VILLA_LIGHT_GROUPS[id]?.some(fixture => zone[fixture]) ?? true;
}
export function createVillaHouseLights(rooms: readonly VillaHomeLight[]): VillaHouseLights {
  const levels = (value: number) => Object.fromEntries(rooms.map(r => [r.id, value]));
  return {
    zones: Object.fromEntries(rooms.map(r => [r.id, newZone()])),
    temperatures: levels(VILLA_LAMP_LIMITS.kelvin.initial), ceilingLevels: levels(1), practicalLevels: levels(1), indirectLevels: levels(1),
    entrySensor: true, entryLevel: 0, entryHold: 0, saved: null, savePending: false, persistent: true,
  };
}

/** A sensor is a separate, temporary downlight below the south canopy.
 * Only the visitor's feet can trigger it. Reflections, CCTV passes, upstairs
 * balconies and the garden photocell never issue a home command. */
export function advanceVillaHouseLights(home: VillaHomeState, dt: number, visitor?: VillaPosition) {
  const lights = home.lighting;
  const enabled = lights.entrySensor && home.roomLights[VILLA_ENTRY_CIRCUIT];
  const approach = visitor && Math.abs(visitor.x) <= 1.85 && visitor.y >= -.4 && visitor.y < 1.6
    && visitor.z >= 5.5 && visitor.z <= 13.6;
  const dusk = Math.min(1, Math.max(0, (home.darkness + .25 * home.rain - .12) / .25));
  if (!enabled || !dusk) lights.entryHold = 0;
  else if (approach) lights.entryHold = VILLA_ENTRY_HOLD_SECONDS;
  else lights.entryHold = Math.max(0, lights.entryHold - dt);
  const target = lights.entryHold > 0 ? dusk : 0;
  const fade = 1 - Math.exp(-(target > lights.entryLevel ? 5 : enabled ? 1.35 : 6) * dt);
  lights.entryLevel = approachValue(lights.entryLevel, target, fade);
  const amount = 1 - Math.exp(-6 * dt);
  for (const id in lights.zones) {
    const zone = lights.zones[id];
    home.lightLevels[id] = approachValue(home.lightLevels[id], home.roomLights[id] ? zone.brightness / 100 : 0, amount);
    lights.temperatures[id] = approachValue(lights.temperatures[id], zone.kelvin, amount, .5);
    lights.ceilingLevels[id] = approachValue(lights.ceilingLevels[id], Number(zone.ceiling), amount);
    lights.practicalLevels[id] = approachValue(lights.practicalLevels[id], Number(zone.practical), amount);
    lights.indirectLevels[id] = approachValue(lights.indirectLevels[id], Number(zone.indirect), amount);
  }
}
function approachValue(current: number, target: number, amount: number, epsilon = .0005) {
  if (current === target) return target;
  const next = current + (target - current) * amount;
  return Math.abs(next - target) < epsilon ? target : next;
}

function tune(setting: 'brightness' | 'kelvin', value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const { min, max, step } = VILLA_LAMP_LIMITS[setting];
  return Math.min(max, Math.max(min, Math.round(value / step) * step));
}
/** Keep these three switches explicit. The controller also holds vehicle
 * histories, pet records and clock data, none of which belongs in this file. */
function devices({ fireplace, aquariumOn, displayLights }: VillaLightDevices): VillaLightDevices {
  return { fireplace, aquariumOn, displayLights };
}
function capture(home: VillaHomeState, current: VillaLightDevices): VillaLightScene {
  const { zones, entrySensor } = home.lighting;
  return {
    ...devices(current), entrySensor, roomLights: { ...home.roomLights },
    zones: Object.fromEntries(Object.keys(zones).map(id => [id, { ...zones[id] }])),
  };
}
/** Ready on the first visit. The front walk, lounge, kitchen, landing and
 * bedroom guide the way in. A saved scene replaces these choices in full. */
function lateReturn(home: VillaHomeState): VillaLightScene {
  const scene = capture(home, { fireplace: true, aquariumOn: false, displayLights: false });
  scene.entrySensor = true;
  const route: Record<string, number> = {
    garden: 85, garage: 60, 'gallery-0': 65, living: 55, kitchen: 32, 'gallery-1': 38, master: 28, ensuite: 25,
  };
  for (const id of Object.keys(scene.zones)) {
    scene.roomLights[id] = !!route[id];
    if (route[id]) scene.zones[id] = {
      ...newZone(), brightness: route[id], kelvin: id === 'garage' ? 3200 : 2700,
      ceiling: id !== 'living' && id !== 'master',
    };
  }
  return scene;
}
function restore(home: VillaHomeState, scene: VillaLightScene, atStart: boolean): VillaLightDevices {
  const lights = home.lighting;
  lights.entrySensor = scene.entrySensor;
  for (const id of Object.keys(lights.zones)) {
    const zone = scene.zones[id];
    home.roomLights[id] = scene.roomLights[id];
    lights.zones[id] = { ...zone };
    // Only a fresh scene starts settled. A recall always fades from the
    // currently rendered output, including a half-finished earlier fade.
    if (atStart) {
      home.lightLevels[id] = scene.roomLights[id] ? zone.brightness / 100 : 0;
      lights.temperatures[id] = zone.kelvin;
      lights.ceilingLevels[id] = Number(zone.ceiling);
      lights.practicalLevels[id] = Number(zone.practical);
      lights.indirectLevels[id] = Number(zone.indirect);
    }
  }
  if (!lights.entrySensor || !home.roomLights[VILLA_ENTRY_CIRCUIT]) lights.entryHold = 0;
  return devices(scene);
}
export function applyVillaHouseLightAction(home: VillaHomeState, current: VillaLightDevices, action: VillaHouseLightAction): VillaLightDevices {
  const lights = home.lighting, next = devices(current);
  switch (action.type) {
    case 'save':
      lights.saved = capture(home, current);
      lights.savePending = true;
      break;
    case 'recall':
      home.revision++;
      return restore(home, lights.saved ?? lateReturn(home), false);
    case 'sensor':
      if (lights.entrySensor === action.on) return next;
      lights.entrySensor = action.on;
      if (!action.on) lights.entryHold = 0;
      break;
    case 'display':
      if (next.displayLights === action.on) return next;
      next.displayLights = action.on;
      break;
    case 'tune':
    case 'fixture': {
      if (!Object.prototype.hasOwnProperty.call(lights.zones, action.room)) return next;
      const zone = lights.zones[action.room];
      if (action.type === 'tune') {
        const value = tune(action.setting, action.value, zone[action.setting]);
        if (zone[action.setting] === value) return next;
        zone[action.setting] = value;
      } else {
        if (!VILLA_LIGHT_GROUPS[action.room]?.includes(action.fixture) || zone[action.fixture] === action.on) return next;
        zone[action.fixture] = action.on;
        if (!villaZoneHasLight(action.room, zone)) home.roomLights[action.room] = false;
      }
      break;
    }
  }
  home.revision++;
  return next;
}

type LightStore = Pick<Storage, 'getItem' | 'setItem'>;
function localStore(): LightStore | null {
  try { return window.localStorage ?? null; } catch { return null; }
}
const defaultDevices = { fireplace: true, aquariumOn: true, displayLights: true };
function decode(home: VillaHomeState, raw: string | null): VillaLightScene | null {
  if (!raw || raw.length > 16384) return null;
  const bool = (value: unknown, fallback: boolean) => typeof value === 'boolean' ? value : fallback;
  try {
    const p = JSON.parse(raw);
    if (p?.v !== 1 || !p.zones || typeof p.zones !== 'object' || Array.isArray(p.zones)
      || !p.roomLights || typeof p.roomLights !== 'object' || Array.isArray(p.roomLights)) return null;
    const scene = capture(home, defaultDevices);
    for (const id of Object.keys(scene.zones)) {
      const zone = p.zones[id], fallback = newZone();
      scene.zones[id] = {
        brightness: tune('brightness', zone?.brightness, fallback.brightness),
        kelvin: tune('kelvin', zone?.kelvin, fallback.kelvin),
        ceiling: !VILLA_LIGHT_GROUPS[id] || bool(zone?.ceiling, true),
        practical: bool(zone?.practical, true), indirect: bool(zone?.indirect, true),
      };
      scene.roomLights[id] = bool(p.roomLights[id], true) && villaZoneHasLight(id, scene.zones[id]);
    }
    scene.entrySensor = bool(p.entrySensor, true);
    scene.fireplace = bool(p.fireplace, true);
    scene.aquariumOn = bool(p.aquariumOn, true);
    scene.displayLights = bool(p.displayLights, true);
    return scene;
  } catch { return null; }
}
export function loadVillaHouseLights(home: VillaHomeState, store = localStore()): VillaLightDevices {
  home.lighting.persistent = !!store;
  if (store) try {
    const setup = decode(home, store.getItem(VILLA_LIGHTS_STORAGE));
    home.lighting.saved = decode(home, store.getItem(VILLA_LATE_RETURN_STORAGE));
    if (setup) return restore(home, setup, true);
  } catch { home.lighting.persistent = false; }
  return devices(defaultDevices);
}
export function rememberVillaHouseLights(home: VillaHomeState, current: VillaLightDevices, store = localStore()): boolean {
  const lights = home.lighting;
  if (store) try {
    if (lights.savePending && lights.saved) {
      store.setItem(VILLA_LATE_RETURN_STORAGE, JSON.stringify({ v: 1, ...lights.saved }));
      lights.savePending = false;
    }
    store.setItem(VILLA_LIGHTS_STORAGE, JSON.stringify({ v: 1, ...capture(home, current) }));
    lights.persistent = true;
    return true;
  } catch { /* Private mode or quota. Keep the visitor's choices for this session. */ }
  lights.persistent = false;
  return false;
}
