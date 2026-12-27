import { villaTimeInput, type VillaLifeMoment } from './villaHouseClock.js';
import type { VillaPetId } from './villaPets.js';
import type { VillaCollider } from './villaWorld.js';

/** These are the routines of seven fictional individuals, NOT feeding or sleep prescriptions.
 * Species references: RSPCA NSW, Meeting the Needs of Dogs; Cats Protection, Cats at Night / Hide & Sleep;
 * RSPCA Australia (Bob Doneley, avian veterinarian), What kind of enclosure does my bird need?;
 * San Diego Zoo Wildlife Alliance, Macaw (dusk roost); RSPCA Australia, Rabbit enrichment (crepuscular,
 * several entrances). Times below are authored local civil minutes, not astronomical sunrise or veterinary targets. */
type Window = readonly [start: number, end: number];
const naps: Readonly<Record<VillaPetId, readonly Window[]>> = {
  'dog-teddy': [[21*60+15,6*60+53],[12*60+30,13*60+20],[16*60+10,16*60+56]],
  dog: [[21*60+40, 6*60+35], [11*60+40, 12*60+55], [15*60+5, 15*60+55]],
  cat: [[22*60+35, 60+15], [2*60, 4*60+55], [8*60+40, 10*60+25], [11*60+30, 13*60+10], [14*60, 16*60+10], [20*60+35, 21*60+30]],
  parrot: [[19*60+25, 6*60+5]], 'parrot-blue': [[19*60+55, 6*60+30]],
  rabbit: [[10*60+15, 14*60+20], [15, 3*60+40]], 'rabbit-female': [[11*60+5, 15*60+10], [60+5, 4*60+10]],
};
const individual: Readonly<Record<VillaPetId, number>> = { dog: 13, 'dog-teddy': 9, cat: 7, parrot: 3, 'parrot-blue': 17, rabbit: 5, 'rabbit-female': 11 };
// Only a few minutes' variation. Identical local dates sample identically, without touching the gait RNG.
const drift = (id:VillaPetId,day:number) => ((Math.imul(day,7)+individual[id])%13+13)%13-6;
export function villaPetWantsRest(id: VillaPetId, clock: VillaLifeMoment): boolean {
  const m = (clock.minute - drift(id,clock.dayKey) + 1440) % 1440;
  return naps[id].some(([a,b]) => a < b ? m >= a && m < b : m >= a || m < b);
}
export function villaPetGrazes(id: VillaPetId, clock: VillaLifeMoment): boolean {
  if (id !== 'rabbit' && id !== 'rabbit-female') return false;
  const m = clock.minute, offset = id === 'rabbit' ? 7 : 21;
  return ((m + offset) % 91 < 24) && (m < 540 || m >= 960);
}

export interface VillaPetRestSpot {
  type: 'mat' | 'cushion' | 'perch' | 'hide'; area: 'living' | 'garden' | 'garage';
  x: number; y: number; z: number; yaw: number; run: number; name: string; zh: string;
}
function spot(type: VillaPetRestSpot['type'], area: VillaPetRestSpot['area'], x: number, y: number, z: number, yaw: number, run: number, name: string, zh: string): VillaPetRestSpot {
  return { type, area, x, y, z, yaw, run, name, zh };
}
export const VILLA_PET_REST_SPOTS = {
  // Pair the headrests and keep both approach paths clear of the hall.
  'teddy-mat': spot('mat','living',-4.60,.024,3.02,0,1.05,'Teddy’s cushion','泰迪的卧垫'),
  'living-mat': spot('mat','living', -4.6,.024,4.5, Math.PI,1.15,'Quilt in the living room','客厅绗缝卧垫'),
  'window-cushion': spot('cushion','living', -5.55,.33,7.85, 0,.90,'Padded window stool','客厅窗边软凳'),
  // Keep the established west vegetable-bed aisle at x=-12.6 open to a full standing walker.
  // The eastern rail ends at -13.06: 23 cm EXTRA clearance beyond the 23 cm player radius.
  // The higher blue fork takes a longer run-in; do not put both landing toes on the same Z line.
  'green-bough': spot('perch','garden', -14.95,.97,15.95,0,.98,'Low fork of the garden perch','庭院矮枝栖木'),
  'blue-bough': spot('perch','garden', -13.50,1.08,15.95,0,1.32,'High fork of the garden perch','庭院高枝栖木'),
  'willow-hide': spot('hide','garden', -19.25,0,17.55,0,1.08,'Willow run-through hide','庭院柳条通道窝'),
  'reed-hide': spot('hide','garden', -17.65,0,17.55,0,1.08,'Reed run-through hide','庭院芦苇通道窝'),
  'sheltered-green-bough': spot('perch','garage',40.45,.97,-6.97,Math.PI,1.07,'Dry court • low perch','避雨间矮栖木'),
  'sheltered-blue-bough': spot('perch','garage',41.9,1.08,-6.97,Math.PI,1.07,'Dry court • high perch','避雨间高栖木'),
  'sheltered-willow-hide': spot('hide','garage',43.45,0,-6.97,Math.PI,1.08,'Dry court • willow hide','避雨间柳条通道窝'),
  'sheltered-reed-hide': spot('hide','garage',45,0,-6.97,Math.PI,1.08,'Dry court • reed hide','避雨间芦苇通道窝'),
} as const;
export type VillaPetRestId = keyof typeof VILLA_PET_REST_SPOTS;
const spots: Readonly<Record<VillaPetId, readonly [VillaPetRestId, VillaPetRestId]>> = {
  'dog-teddy':['teddy-mat','teddy-mat'],
  dog: ['living-mat','living-mat'], cat: ['window-cushion','window-cushion'],
  parrot: ['green-bough','sheltered-green-bough'], 'parrot-blue': ['blue-bough','sheltered-blue-bough'],
  rabbit: ['willow-hide','sheltered-willow-hide'], 'rabbit-female': ['reed-hide','sheltered-reed-hide'],
};
export const villaPetRestDestination = (id: VillaPetId, raining: boolean) => spots[id][raining ? 1 : 0];
export function villaPetRestLabel(pet: {restSpot: VillaPetRestId | null}, zh: boolean): string {
  return pet.restSpot ? VILLA_PET_REST_SPOTS[pet.restSpot][zh ? 'zh' : 'name'] : '';
}
/** Current or next individual rest window for the terminal. The overnight wake edge belongs to the
 * NEXT local day, with that day's drift. No UTC conversion, tomorrow's Date, or 1,440-minute scan. */
export function villaPetRestHint(id:VillaPetId,clock:VillaLifeMoment,raining:boolean,zh:boolean):string {
  let from=Infinity,to=0;
  for (const day of [-1,0,1]) for (const [start,end] of naps[id]) {
    const endDay=day+Number(end<=start);
    const a=day*1440+start+drift(id,clock.dayKey+day), b=endDay*1440+end+drift(id,clock.dayKey+endDay);
    if(b>clock.minute && a<from) { from=a; to=b; }
  }
  const ongoing=from<=clock.minute, nextDay=from>=1440, time=(v:number)=>villaTimeInput(((v%1440)+1440)%1440);
  const label=VILLA_PET_REST_SPOTS[villaPetRestDestination(id,raining)][zh?'zh':'name'];
  const when=zh?(ongoing?'这段时间爱歇息':nextDay?'明天常歇':'下次常歇'):(ongoing?'Usual rest now':nextDay?'Usually rests tomorrow':'Next usual rest');
  return `${when} ${time(from)}–${time(to)} · ${label}`;
}
export const villaPetRestEntry = (s: VillaPetRestSpot): [number, number] => [s.x - Math.sin(s.yaw) * s.run, s.z - Math.cos(s.yaw) * s.run];
/** Physical fixtures, separate from the seven live vehicle-only animal boxes. Route to the free side, NOT the
 * centre of a solid footprint. Only the assigned mount/dismount sweep may enter this one fixture. */
function footprint(s: VillaPetRestSpot): VillaCollider {
  // The low face of the dog's quilt is walkable; its rolled headrest is solid.
  const [w, a, b, top] = s.type === 'mat' ? [.47,.43,.55,.11] : s.type === 'cushion' ? [.40,-.37,.37,s.y] :
    s.type === 'hide' ? [.49,-.50,.50,.67] : [.44,-.10,.49,s.y+.05];
  const cx = s.x + Math.sin(s.yaw)*(a+b)/2, cz = s.z + Math.cos(s.yaw)*(a+b)/2, r = (b-a)/2;
  const dx = Math.abs(Math.cos(s.yaw))*w + Math.abs(Math.sin(s.yaw))*r, dz = Math.abs(Math.sin(s.yaw))*w + Math.abs(Math.cos(s.yaw))*r;
  return { minX:cx-dx, maxX:cx+dx, minZ:cz-dz, maxZ:cz+dz, minY:0, maxY:top };
}
export const VILLA_PET_REST_BOXES = Object.fromEntries(Object.entries(VILLA_PET_REST_SPOTS).map(([id,s])=>[id,footprint(s)])) as Record<VillaPetRestId,VillaCollider>;
const smooth = (v: number) => { v = Math.max(0,Math.min(1,v)); return v*v*(3-2*v); };
/** A short authored contact trajectory, run forwards OR backwards from the actual progress (even if a
 * clock jump/rain interrupts a landing). Birds gain clearance in front of the rail, then brake from ABOVE. */
export function villaRestContact(s: VillaPetRestSpot, t: number, fromX: number, fromZ: number) {
  if (t>=1)return {x:s.x,y:s.y,z:s.z};
  const flying = s.type === 'perch', hopping = s.type === 'cushion';
  const travel = smooth(flying ? (t-.14)/.79 : t);
  const apex = flying ? .15 : .085;
  const y = flying || hopping ? (s.y+apex)*smooth(t/(flying ? .53 : .48)) - apex*smooth((t-.60)/.40) : s.y*smooth((t-.49)/.25);
  return { x: fromX+(s.x-fromX)*travel, y, z: fromZ+(s.z-fromZ)*travel };
}
