import { moveVillaPlayer, villaCollides, villaSupportAt, type VillaCollider, type VillaPosition } from './villaWorld.js';

/** Hand-authored walking graph for the two residents. Every hop is re-validated against the
 *  live scene colliders through the visitor's own walker, so furniture, doors and wardrobes
 *  are never assumed: a blocked edge simply disappears from the search. Residents never
 *  cross a driveway or an apron; the only outdoor waypoints are on the west pool deck.
 *  The coordinates were solved against the real walls, rails, furnishings and estate boxes. */

export interface VillaResidentNode { x: number; y: number; z: number }

/** Transit waypoints plus every place a resident may stand. y is the floor the walker starts from. */
export const VILLA_RESIDENT_NODES = {
  // Ground floor: entrance hall, stair core, kitchen/dining and the west wing.
  hall: { x: -0.4, y: 0, z: 2.3 },
  stairFoot: { x: 0.19, y: 0, z: 0.9 },
  stairLow: { x: 0.19, y: 1.71, z: -5.2 },
  stairLanding: { x: 0.19, y: 1.8, z: -6.2 },
  stairTurn: { x: 2.2, y: 1.8, z: -6.2 },
  stairHigh: { x: 2.2, y: 1.89, z: -5.2 },
  hallWest: { x: -1.45, y: 0, z: 0.6 },
  kitchenHall: { x: -1.45, y: 0, z: -3.2 },
  kitchen: { x: -5.85, y: 0, z: -3.7 },
  kitchenGap: { x: -6.75, y: 0, z: -4.0 },
  kitchenPass: { x: -7.3, y: 0, z: -4.55 },
  kitchenNorth: { x: -8.55, y: 0, z: -5.8 },
  dining: { x: -9.33, y: 0, z: -4.68 },
  teaDoor: { x: -17.75, y: 0, z: -9 },
  tea: { x: -18.5, y: 0, z: -13 },
  teaWest: { x: -21.3, y: 0, z: -14.3 },
  westHall: { x: -24.0, y: 0, z: -3.4 },
  backDoor: { x: -24.2, y: 0, z: -3.1 },
  westPath: { x: -26.3, y: 0, z: -3.1 },
  poolSouth: { x: -26.3, y: 0, z: 8.2 },
  poolEast: { x: -28.65, y: 0, z: 9.5 },
  deckEast: { x: -29.05, y: 0, z: 10.7 },
  deckWest: { x: -33.85, y: 0, z: 10.7 },
  poolWest: { x: -34.25, y: 0, z: 9.5 },
  living: { x: -5.25, y: 0, z: 5.45 },
  livingFront: { x: -5.25, y: 0, z: 4.6 },
  livingNorth: { x: -6.3, y: 0, z: 2.4 },
  fireplaceSouth: { x: -11, y: 0, z: 1.7 },
  fireplaceWest: { x: -12.8, y: 0, z: 0.9 },
  // First floor: stair top, gallery, the primary bedroom and the reading hall.
  stairTop: { x: 2.2, y: 3.6, z: 0.9 },
  gallery: { x: 2.2, y: 3.6, z: 2.6 },
  galleryEast: { x: 6, y: 3.6, z: 5.6 },
  libraryDoor: { x: 17, y: 3.6, z: 5.75 },
  libraryMid: { x: 18.9, y: 3.6, z: 1.4 },
  libraryWest: { x: 18.6, y: 3.6, z: -3.2 },
  libraryFront: { x: 19.9, y: 3.6, z: -3.3 },
  // The gap between the reading table and the east sofa is the only way to its front.
  libraryEast: { x: 22.07, y: 3.6, z: -3.4 },
  galleryWest: { x: -2.5, y: 3.6, z: 2.6 },
  masterDoor: { x: -4, y: 3.6, z: 2.65 },
  master: { x: -6.6, y: 3.6, z: 2.65 },
  masterSofa: { x: -9.4, y: 3.6, z: 4.85 },
  masterFront: { x: -10.45, y: 3.6, z: 4.85 },
  masterChair: { x: -12.9, y: 3.6, z: 4.0 },
} as const satisfies Record<string, VillaResidentNode>;
export type VillaResidentNodeId = keyof typeof VILLA_RESIDENT_NODES;

export const VILLA_RESIDENT_EDGES: readonly (readonly [VillaResidentNodeId, VillaResidentNodeId])[] = [
  ['hall', 'stairFoot'], ['stairFoot', 'stairLow'], ['stairLow', 'stairLanding'], ['stairLanding', 'stairTurn'], ['stairTurn', 'stairHigh'], ['stairHigh', 'stairTop'],
  ['stairTop', 'gallery'], ['gallery', 'galleryEast'], ['galleryEast', 'libraryDoor'], ['libraryDoor', 'libraryMid'], ['libraryMid', 'libraryWest'], ['libraryWest', 'libraryFront'], ['libraryFront', 'libraryEast'],
  ['gallery', 'galleryWest'], ['galleryWest', 'masterDoor'], ['masterDoor', 'master'], ['master', 'masterSofa'], ['masterSofa', 'masterFront'], ['master', 'masterChair'],
  ['hall', 'hallWest'], ['hallWest', 'kitchenHall'], ['kitchenHall', 'kitchen'], ['kitchenHall', 'kitchenGap'], ['kitchen', 'kitchenGap'],
  ['kitchenGap', 'kitchenPass'], ['kitchenPass', 'dining'], ['kitchenGap', 'kitchenNorth'], ['kitchenNorth', 'teaDoor'], ['teaDoor', 'tea'], ['tea', 'teaWest'],
  ['dining', 'westHall'], ['westHall', 'backDoor'], ['backDoor', 'westPath'], ['westPath', 'poolSouth'], ['poolSouth', 'poolEast'],
  ['poolEast', 'deckEast'], ['deckEast', 'deckWest'], ['deckWest', 'poolWest'],
  ['hall', 'living'], ['living', 'livingFront'], ['living', 'livingNorth'], ['livingNorth', 'fireplaceSouth'], ['fireplaceSouth', 'fireplaceWest'], ['fireplaceWest', 'westHall'],
];

/** A hop counts as arrived only inside this distance, so sliding along a wall is a failure. */
export const RESIDENT_ARRIVAL_TOLERANCE = 0.02;

/** Walk one straight hop with the visitor's own collision and support rules and keep every
 *  stepped point, so a resident follows exactly the polyline that was validated (stairs included). */
export function villaResidentPath(from: VillaPosition, x: number, z: number, colliders: readonly VillaCollider[]): VillaPosition[] | null {
  if (![from.x, from.y, from.z, x, z].every(Number.isFinite)) return null;
  const dx = x - from.x, dz = z - from.z, distance = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(distance / 0.07));
  const path = [{ ...from }];
  let p = { ...from };
  for (let i = 0; i < steps; i++) {
    p = moveVillaPlayer(p, dx / steps, dz / steps, colliders);
    if (villaSupportAt(p.x, p.z, p.y) === null || villaCollides(p, colliders)) return null;
    path.push({ ...p });
  }
  return Math.hypot(p.x - x, p.z - z) <= RESIDENT_ARRIVAL_TOLERANCE ? path : null;
}

export function villaResidentWalk(from: VillaPosition, x: number, z: number, colliders: readonly VillaCollider[]): VillaPosition | null {
  const path = villaResidentPath(from, x, z, colliders);
  return path ? path[path.length - 1]! : null;
}

/** Cheap rejection before a full walk: a line that already touches a box or leaves the floor cannot be a hop. */
function lineLooksClear(from: VillaPosition, to: VillaPosition, colliders: readonly VillaCollider[]): boolean {
  const samples = Math.max(2, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.35));
  for (let i = 0; i <= samples; i++) {
    const t = i / samples, x = from.x + (to.x - from.x) * t, z = from.z + (to.z - from.z) * t;
    if (villaSupportAt(x, z, from.y + (to.y - from.y) * t) === null || villaCollides({ x, y: from.y + (to.y - from.y) * t, z }, colliders)) return false;
  }
  return true;
}

/** Validated hops per live collider list. A stalled walk clears it, so a door that opened
 *  or a wardrobe that swung shut is re-checked instead of being trusted forever. */
const validated = new WeakMap<readonly VillaCollider[], Map<string, VillaPosition | null>>();
function hop(a: VillaResidentNodeId, b: VillaResidentNodeId, colliders: readonly VillaCollider[]): VillaPosition | null {
  let cache = validated.get(colliders);
  if (!cache) { cache = new Map(); validated.set(colliders, cache); }
  const key = `${a}>${b}`;
  if (!cache.has(key)) cache.set(key, villaResidentWalk(VILLA_RESIDENT_NODES[a], VILLA_RESIDENT_NODES[b].x, VILLA_RESIDENT_NODES[b].z, colliders));
  return cache.get(key)!;
}
export function forgetVillaResidentRoutes(colliders: readonly VillaCollider[]): void { validated.delete(colliders); }

/** Shortest validated hop chain from anywhere the resident stands to a graph node. */
export function villaResidentRoute(from: VillaPosition, target: VillaResidentNodeId, colliders: readonly VillaCollider[]): VillaPosition[] | null {
  const goal = VILLA_RESIDENT_NODES[target];
  if (!goal) return null;
  const direct = villaResidentWalk(from, goal.x, goal.z, colliders);
  if (direct) return [direct];
  const names = Object.keys(VILLA_RESIDENT_NODES) as VillaResidentNodeId[];
  const distance = new Map<VillaResidentNodeId, number>(), previous = new Map<VillaResidentNodeId, VillaResidentNodeId | null>(), settled = new Set<VillaResidentNodeId>();
  for (const name of names) {
    const node = VILLA_RESIDENT_NODES[name];
    const start = Math.abs(node.y - from.y) < 0.6 && lineLooksClear(from, node, colliders) ? villaResidentWalk(from, node.x, node.z, colliders) : null;
    distance.set(name, start ? Math.hypot(node.x - from.x, node.z - from.z) : Infinity);
    previous.set(name, null);
  }
  for (;;) {
    let best: VillaResidentNodeId | null = null;
    for (const name of names) if (!settled.has(name) && (best === null || distance.get(name)! < distance.get(best)!)) best = name;
    if (best === null || distance.get(best) === Infinity) return null;
    if (best === target) break;
    settled.add(best);
    for (const [a, b] of VILLA_RESIDENT_EDGES) {
      const other = a === best ? b : b === best ? a : null;
      if (!other || settled.has(other)) continue;
      const forward = hop(best, other, colliders), backward = hop(other, best, colliders);
      if (!forward || !backward) continue;
      const next = distance.get(best)! + Math.hypot(VILLA_RESIDENT_NODES[other].x - VILLA_RESIDENT_NODES[best].x, VILLA_RESIDENT_NODES[other].z - VILLA_RESIDENT_NODES[best].z);
      if (next < distance.get(other)!) { distance.set(other, next); previous.set(other, best); }
    }
  }
  const chain: VillaResidentNodeId[] = [];
  for (let at: VillaResidentNodeId | null = target; at !== null; at = previous.get(at) ?? null) chain.unshift(at);
  return chain.map(name => ({ ...VILLA_RESIDENT_NODES[name] }));
}

/** Every authored hop that the live world refuses, for the probe and the browser gate. */
export function villaResidentBlockedHops(colliders: readonly VillaCollider[]): string[] {
  const blocked: string[] = [];
  for (const [a, b] of VILLA_RESIDENT_EDGES) {
    if (!villaResidentWalk(VILLA_RESIDENT_NODES[a], VILLA_RESIDENT_NODES[b].x, VILLA_RESIDENT_NODES[b].z, colliders)
      || !villaResidentWalk(VILLA_RESIDENT_NODES[b], VILLA_RESIDENT_NODES[a].x, VILLA_RESIDENT_NODES[a].z, colliders)) blocked.push(`${a}<->${b}`);
  }
  return blocked;
}
