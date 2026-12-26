import { VILLA_GARDEN_TREES as trees, VILLA_VEGETABLE_BEDS as beds } from './villaGarden.js';
import { villaTerrainGroundHeight } from './villaEstateLayout.js';
import type { HolidayAction, HolidayBasket, HolidayHud, HolidayInput, HolidaySpot, HolidayView } from './villaHolidayTypes.js';
import type { VillaPosition } from './villaWorld.js';

type Season = 0 | 1 | 2 | 3;
interface Plot {
  /** A bare bed has no seed (-1). A freshly planted bed or picked tree starts at 0. */
  progress: number;
  watered: boolean;
}
export interface VillaHusbandry {
  active: HolidaySpot | null;
  close: boolean;
  season: Season;
  orchard: Plot[];
  beds: Plot[];
  checkpoint: number;
}
const seasons = [['春', 'Spring'], ['夏', 'Summer'], ['秋', 'Autumn'], ['冬', 'Winter']];
const rates = [.92, 1, .78, .54];
const names = {
  cherry: ['樱桃', 'Cherries'], orange: ['甜橙', 'Oranges'], mango: ['芒果', 'Mangoes'],
  apple: ['苹果', 'Apples'], pear: ['香梨', 'Pears'], lemon: ['柠檬', 'Lemons'],
  tomato: ['番茄', 'Tomatoes'], lettuce: ['生菜', 'Lettuce'], carrot: ['胡萝卜', 'Carrots'], eggplant: ['茄子', 'Eggplants'],
};
const ripe = (): Plot => ({ progress: 1, watered: false });
export function createVillaHusbandry(): VillaHusbandry {
  return { active: null, close: false, season: 1, orchard: trees.map(ripe), beds: beds.map(ripe), checkpoint: 0 };
}
export function seasonName(s: VillaHusbandry, zh: boolean): string { return seasons[s.season][zh ? 0 : 1]; }
function isSeason(n: unknown): n is Season { return n === 0 || n === 1 || n === 2 || n === 3; }
export function setSeason(s: VillaHusbandry, season: Season): boolean {
  if (!isSeason(season) || season === s.season) return false;
  s.season = season;
  return true;
}

// Approach on the lawn, away from the pool coping, driveway, garage and footpaths.
// Spot IDs follow the existing planted rows. The nearby cherry is first for the garden shortcut.
// For each tree, record the open side and the sightline to an unobstructed
// cluster (yaw offset, pitch in radians). Aiming at the trunk often hides all
// the small fruit behind a bough. The geometry tests check these sightlines.
const sightlines = [
  [1, .01, .63], [1, .21, .38], [1, -.38, .25], [-1, .09, .20], [0, -.15, .17],
  [0, .01, .56], [-1, -.16, .16], [-1, .15, .45], [0, -.31, .36], [0, -.10, .45],
  [-1, -.17, .18], [-1, .36, .56], [-1, -.12, .22], [1, .39, .35], [0, -.08, .64],
] as const;
const orchard = trees.map(({ x, z }, id): HolidaySpot => {
  const [side, turn, pitch] = sightlines[id];
  const dx = side * 1.55, dz = side ? 0 : 1.55;
  const y = villaTerrainGroundHeight(x + dx, z + dz);
  return { kind: 'orchard', id, x: x + dx, z: z + dz, y, yaw: Math.atan2(dx, dz) + turn, pitch };
});
const patch = beds.map(({ x, z, species }, id): HolidaySpot => {
  // North of the tomatoes the pet shelter narrows the path to a strip
  // centred at z=16.74. Leave room for the player's full footprint.
  const dz = id === 0 ? -1.26 : id < 2 ? -1.4 : 1.4;
  return { kind: 'beds', id, x, y: 0, z: z + dz, yaw: dz < 0 ? Math.PI : 0, pitch: species === 'tomato' ? -.50 : -.70 };
});
export const gardenSpots: HolidaySpot[] = [...orchard, ...patch];

export function gardenTarget(p: VillaPosition): HolidaySpot | null {
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) return null;
  let best: HolidaySpot | null = null, nearest = Infinity;
  for (const spot of gardenSpots) {
    if (Math.abs(p.y - spot.y) > .52) continue;
    const bed = spot.kind === 'beds' ? beds[spot.id] : null, plant = bed ?? trees[spot.id];
    const dx = Math.abs(p.x - plant.x), dz = Math.abs(p.z - plant.z);
    const d2 = bed ? Math.max(0, dx - bed.w / 2) ** 2 + Math.max(0, dz - bed.d / 2) ** 2 : dx * dx + dz * dz;
    if (d2 <= (bed ? .98 ** 2 : 2.08 ** 2) && d2 < nearest) { nearest = d2; best = spot; }
  }
  return best;
}
export function startGarden(s: VillaHusbandry, spot: HolidaySpot): boolean {
  const seat = gardenSpots.find(p => p.kind === spot.kind && p.id === spot.id);
  if (!seat) return false;
  s.active = seat; s.close = false;
  return true;
}
export function leaveGarden(s: VillaHusbandry) { s.active = null; s.close = false; }

export function gardenAction(s: VillaHusbandry, action: HolidayAction, basket: HolidayBasket): boolean {
  const spot = s.active;
  if (!spot) return false;
  if (action === 'prev' || action === 'next') return setSeason(s, (s.season + (action === 'prev' ? 3 : 1)) % 4 as Season);
  if (action === 'secondary') { s.close = !s.close; return false; }
  if (action !== 'primary') return false;
  const bed = spot.kind === 'beds', plot = (bed ? s.beds : s.orchard)[spot.id];
  if (plot.progress === 1) {
    const key = bed ? 'vegetables' : 'fruit';
    if (basket[key] >= 99) return false;
    basket[key]++;
    plot.progress = bed ? -1 : 0;
    plot.watered = false;
  } else if (plot.progress < 0) plot.progress = 0;
  else if (!plot.watered) plot.watered = true;
  else return false;
  return true;
}

/** One soak (or rainfall) carries a planting to maturity. No clock timestamps,
 * offline catch-up, automatic replanting or second harvest during a large step. */
export function advanceGarden(s: VillaHusbandry, dt: number, input: HolidayInput): boolean {
  if (!Number.isFinite(dt) || dt <= 0) return false;
  let save = false, growing = false;
  for (const row of [s.beds, s.orchard]) {
    const delta = dt * rates[s.season] / (row === s.beds ? 35 : 55);
    for (const plot of row) {
      if (plot.progress < 0 || plot.progress === 1) continue;
      if (!plot.watered && input.rain) { plot.watered = true; save = true; }
      if (!plot.watered) continue;
      plot.progress += delta;
      if (plot.progress >= 1 - 1e-9) { plot.progress = 1; plot.watered = false; save = true; }
      else growing = true;
    }
  }
  s.checkpoint = growing ? s.checkpoint + dt : 0;
  if (s.checkpoint >= 5) { save = true; s.checkpoint %= 5; }
  return save;
}

export function gardenView(s: VillaHusbandry): HolidayView | null {
  const p = s.active;
  if (!p) return null;
  const { x, y, z, yaw, pitch = 0 } = p;
  if (p.kind === 'orchard') return { x, y, z, yaw, pitch: pitch + (s.close ? 0 : .06), eyeHeight: 1.58, fov: s.close ? 29 : 63 };
  return { x, y, z, yaw, pitch, eyeHeight: 1.55, fov: s.close ? 40 : 70 };
}

export function gardenHud(s: VillaHusbandry, zh: boolean, basket: HolidayBasket): HolidayHud {
  const p = s.active;
  if (!p) return { title: zh ? '庭园' : 'Garden', detail: seasonName(s, zh) };
  const bed = p.kind === 'beds', plot = (bed ? s.beds : s.orchard)[p.id];
  const count = bed ? basket.vegetables : basket.fruit, label = (bed ? beds : trees)[p.id].species;
  const say = (cn: string, en: string) => zh ? cn : en;
  const ready = plot.progress === 1, bare = plot.progress < 0, growing = plot.watered;
  const seconds = Math.ceil((1 - plot.progress) * (bed ? 35 : 55) / rates[s.season]);
  const detail = ready ? say('成熟了', 'Ripe') : bare ? say('空菜床', 'Empty bed')
    : growing ? say(`已浇水 · ${seconds} 秒后成熟`, `Watered · ripe in ${seconds}s`)
    : say(bed ? '已播种 · 待浇水' : '已采摘 · 待浇水', bed ? 'Sown · needs water' : 'Picked · needs water');
  return {
    title: names[label][zh ? 0 : 1] + ' · ' + seasonName(s, zh),
    detail: detail + ' · ' + (bed ? say('蔬菜', 'Vegetables') : say('水果', 'Fruit')) + ' × ' + count,
    primary: ready ? count < 99 ? say('采收', 'Harvest') : undefined : bare ? say('播种', 'Sow') : !growing ? say('浇水', 'Water') : undefined,
    secondary: s.close ? say('全景', 'Wide view') : say('近看', 'Look closer'),
    prev: say('上一季', 'Prev season'), next: say('下一季', 'Next season'),
    value: Math.max(0, plot.progress),
    note: ready && count >= 99 ? say('篮子满了，先去做饭吧', 'Basket full · cook a meal first')
      : growing ? say('去散步吧，植物会继续生长', 'Plants keep growing as you explore')
      : !bare && !ready ? say('下雨会自动浇灌', 'Rain waters your plants') : undefined,
  };
}

/** Persist just the plots, never the interaction, camera or a wall-clock time. */
export function gardenRecord(s: VillaHusbandry) {
  const pack = (p: Plot) => ({ progress: p.progress, watered: p.watered });
  return { season: s.season, orchard: s.orchard.map(pack), beds: s.beds.map(pack) };
}
export function restoreGarden(s: VillaHusbandry, data: unknown) {
  if (typeof data !== 'object' || !data) return;
  const record = data as Record<string, unknown>;
  if (isSeason(record.season)) s.season = record.season;
  for (const key of ['orchard', 'beds'] as const) {
    const row = record[key];
    if (!Array.isArray(row)) continue;
    s[key].forEach((plot, id) => {
      const value = row[id], n = value?.progress;
      if (typeof n !== 'number' || !Number.isFinite(n) || (n < 0 && !(key === 'beds' && n === -1)) || n > 1) return;
      plot.progress = n;
      plot.watered = n >= 0 && n < 1 && value.watered === true;
    });
  }
  s.checkpoint = 0;
}
