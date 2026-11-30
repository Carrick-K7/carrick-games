import * as THREE from 'three';
import type { QualityLevel } from './quality';

/**
 * 0.4.7 street furniture policy ("宁缺勿滥").
 *
 * The 0.4.6 scene put a tree every 24 m on *both* sides of every eligible road at
 * `high` (and every 16 m at `ultra`), with a 1.4 m crown offset barely 1 m from the
 * carriageway — the trees overhung the lane and the corridor read as a forest.
 *
 * The rules below are density-first, not richness-first:
 *   - trees only where the rendered sidewalk is wide enough to keep the canopy out
 *     of the lane and at least 1.2 m of walkable width behind the pit;
 *   - one lamp per run side, sparse, never inside the carriageway;
 *   - every spot is machine-checkable (offset/walk remaining/spacing) so the CI
 *     audit can fail a build that gets greedy again.
 */
export interface StreetRun {
  points: THREE.Vector2[];
  widths: number[];
  highway: string;
  oneway: boolean;
  laneWidth: number;
  startEnd: { trim: number };
  endEnd: { trim: number };
}

export interface StreetStop { x: number; y: number }

export interface StreetSpot {
  kind: 'tree' | 'lamp';
  position: THREE.Vector2;
  normal: THREE.Vector2;
  yaw: number;
  highway: string;
  side: -1 | 1;
  /** Centre distance from the carriageway edge in metres. */
  offsetFromEdge: number;
  /** Rendered sidewalk width of this run. */
  walkWidth: number;
  /** Tree crown radius (0 for lamps). */
  crownRadius: number;
  /** Walkable width left behind the pit/pole (kerb excluded). */
  walkRemaining: number;
  /** Stable identity of the road run (same road + same side share a runId). */
  runId: string;
  /** Distance along the run. */
  distanceAlongRun: number;
  /** Length of the run this spot belongs to. */
  runLength: number;
  source: 'inferred';
}

export interface ClassDensity {
  highway: string;
  roadKm: number;
  trees: number;
  lamps: number;
  treesPerKm: number;
  lampsPerKm: number;
}

export interface FurnitureViolation {
  rule: 'tree-clearance' | 'tree-canopy' | 'lamp-clearance' | 'walk-remaining' | 'spacing' | 'not-sidewalk';
  highway: string;
  kind: 'tree' | 'lamp';
  x: number;
  y: number;
  value: number;
  limit: number;
  distanceAlongRun: number;
}

export interface StreetFurniturePlan {
  trees: StreetSpot[];
  lamps: StreetSpot[];
  byClass: ClassDensity[];
  violations: FurnitureViolation[];
}

interface ClassRule {
  /** Tree spacing in metres per side; absent means no trees on this class. */
  tree?: { spacing: number; sides: 'both' | 'alternate'; crown: number; offset: number; pitRadius: number };
  /** Lamp spacing in metres; one side per run, alternating with the run index. */
  lamp?: { spacing: number; offset: number };
}

/** Rendered sidewalk width by class (mirrors road-details.sidewalkWidth at high detail). */
export const WALK_WIDTH: Record<string, number> = {
  primary: 2.6, primary_link: 2.6,
  secondary: 2.2, secondary_link: 2.2,
  tertiary: 1.9, tertiary_link: 1.9,
  residential: 1.6, living_street: 1.6, unclassified: 1.5,
};

/** Density-first rules. Spacing numbers are the accepted 45-55 / 55-60 / 70-80 m bands. */
export const CLASS_RULES: Record<string, ClassRule> = {
  primary: {
    tree: { spacing: 50, sides: 'both', crown: 1.1, offset: 1.26, pitRadius: 0.28 },
    lamp: { spacing: 55, offset: 0.4 },
  },
  secondary: {
    tree: { spacing: 55, sides: 'alternate', crown: 0.8, offset: 0.92, pitRadius: 0.22 },
    lamp: { spacing: 58, offset: 0.4 },
  },
  tertiary: { lamp: { spacing: 70, offset: 0.4 } },
  residential: { lamp: { spacing: 80, offset: 0.4 } },
  living_street: { lamp: { spacing: 80, offset: 0.4 } },
};

/** Quality only scales the (already sparse) spacing; detail is handled by the renderer. */
export const SPACING_SCALE: Record<QualityLevel, number> = { low: 0, medium: 1.25, high: 1, ultra: 0.9 };

/** Minimum clear walkable width behind the pit/pole; the 0.4.7 acceptance floor. */
export const MIN_WALK_REMAINING = 1.2;
/** A tree/lamp centre must stay this far from the carriageway edge (canopy/trunk excluded). */
export const MIN_EDGE_CLEARANCE = 0.3;

export function sidewalkWidthFor(highway: string): number {
  const base = WALK_WIDTH[highway] ?? WALK_WIDTH[highway.replace(/_link$/, '')] ?? 1.5;
  return base;
}

function hash(value: string): number {
  let out = 0;
  for (const character of value) out = (out * 31 + character.charCodeAt(0)) | 0;
  return Math.abs(out);
}

function runLength(run: StreetRun): number {
  let total = 0;
  for (let index = 1; index < run.points.length; index += 1) total += run.points[index].distanceTo(run.points[index - 1]);
  return total;
}

function pointAt(run: StreetRun, distance: number): THREE.Vector2 {
  const points = run.points;
  let travelled = 0;
  for (let index = 1; index < points.length; index += 1) {
    const segment = points[index].distanceTo(points[index - 1]);
    if (travelled + segment >= distance) {
      const t = segment ? (distance - travelled) / segment : 0;
      return points[index - 1].clone().lerp(points[index], t);
    }
    travelled += segment;
  }
  return points[points.length - 1].clone();
}

/** Check one candidate spot against the density policy; returns the violation or null. */
function checkSpot(spot: Omit<StreetSpot, 'walkRemaining'>, pitRadius: number): FurnitureViolation | null {
  const base = { highway: spot.highway, kind: spot.kind, x: +spot.position.x.toFixed(2), y: +spot.position.y.toFixed(2), distanceAlongRun: +spot.distanceAlongRun.toFixed(1) };
  if (spot.kind === 'tree') {
    if (spot.offsetFromEdge - spot.crownRadius < 0.05) return { ...base, rule: 'tree-canopy', value: +(spot.offsetFromEdge - spot.crownRadius).toFixed(3), limit: 0.05 };
    if (spot.offsetFromEdge - 0.22 < MIN_EDGE_CLEARANCE) return { ...base, rule: 'tree-clearance', value: +(spot.offsetFromEdge - 0.22).toFixed(3), limit: MIN_EDGE_CLEARANCE };
  } else if (spot.offsetFromEdge - 0.1 < MIN_EDGE_CLEARANCE) {
    return { ...base, rule: 'lamp-clearance', value: +(spot.offsetFromEdge - 0.1).toFixed(3), limit: MIN_EDGE_CLEARANCE };
  }
  const remaining = spot.walkWidth - (spot.offsetFromEdge - 0.17) - pitRadius;
  if (remaining < MIN_WALK_REMAINING) return { ...base, rule: 'walk-remaining', value: +remaining.toFixed(3), limit: MIN_WALK_REMAINING };
  return null;
}

/**
 * Plan the sparse street furniture for one chunk. Pure: no materials, no DOM.
 * `chunkKey` only seeds the phase so neighbouring chunks do not line up into a wall.
 */
export function planStreetFurniture(runs: StreetRun[], stops: StreetStop[], level: QualityLevel, chunkKey = 'chunk'): StreetFurniturePlan {
  const scale = SPACING_SCALE[level];
  const trees: StreetSpot[] = [], lamps: StreetSpot[] = [], violations: FurnitureViolation[] = [];
  const byClass = new Map<string, ClassDensity>();
  const stopPoints = stops.map(stop => new THREE.Vector2(stop.x, stop.y));
  if (!scale) return { trees, lamps, byClass: [], violations };

  const eligible = runs.filter(run => run.highway in CLASS_RULES && Math.min(...run.widths) >= 5.5);
  eligible.forEach((run, index) => {
    const length = runLength(run);
    if (length < 12) return;
    const density = byClass.get(run.highway) ?? { highway: run.highway, roadKm: 0, trees: 0, lamps: 0, treesPerKm: 0, lampsPerKm: 0 };
    density.roadKm += length / 1000;
    const rule = CLASS_RULES[run.highway];
    const halfWidth = Math.max(...run.widths) / 2;
    const walkWidth = sidewalkWidthFor(run.highway);
    const from = run.startEnd.trim + 4, to = length - run.endEnd.trim - 4;
    if (to - from < 12) { byClass.set(run.highway, density); return; }
    const phase = (hash(`${chunkKey}:${run.highway}:${index}`) % 1000) / 1000;
    const runId = `${run.highway}:${Math.round(run.points[0].x)}:${Math.round(run.points[0].y)}:${Math.round(length)}`;

    const placed = new Map<string, StreetSpot[]>();
    const emit = (kind: 'tree' | 'lamp', spacing: number, offset: number, side: -1 | 1, crown: number, pit: number, excludeStops: number) => {
      const step = spacing * scale;
      const placedKey = `${side}`;
      const near = placed.get(placedKey) ?? [];
      if (!placed.has(placedKey)) placed.set(placedKey, near);
      const start = from + step * (0.25 + phase * 0.5);
      for (let distance = start; distance <= to; distance += step) {
        const point = pointAt(run, distance);
        let blocked = false;
        for (const stop of stopPoints) if (stop.distanceToSquared(point) < excludeStops * excludeStops) { blocked = true; break; }
        if (blocked) continue;
        const ahead = pointAt(run, Math.min(length, distance + 0.8));
        const behind = pointAt(run, Math.max(0, distance - 0.8));
        const dx = ahead.x - behind.x, dy = ahead.y - behind.y, segment = Math.hypot(dx, dy) || 1;
        const normal = new THREE.Vector2(-dy / segment, dx / segment);
        const spot: StreetSpot = {
          kind, position: point.clone().addScaledVector(normal, side * (halfWidth + offset)), normal: normal.clone().multiplyScalar(side), yaw: Math.atan2(dy, dx),
          highway: run.highway, side, offsetFromEdge: offset, walkWidth, crownRadius: crown, walkRemaining: 0, runId, distanceAlongRun: distance, runLength: length, source: 'inferred',
        };
        const violation = checkSpot(spot, kind === 'tree' ? pit : 0.1);
        if (violation) { violations.push(violation); continue; }
        let crowded = false;
        for (const other of near) {
          const gap = other.distanceAlongRun - distance;
          const pair = `${other.kind}-${kind}`;
          const minimum = pair === 'tree-tree' ? 8 : pair === 'lamp-lamp' ? 15 : 3;
          if (Math.abs(gap) < minimum) { crowded = true; break; }
        }
        if (crowded) continue;
        spot.walkRemaining = +(walkWidth - (offset - 0.17) - (kind === 'tree' ? pit : 0.1)).toFixed(3);
        near.push(spot);
        (kind === 'tree' ? trees : lamps).push(spot);
      }
    };

    if (rule.tree) {
      const sides: (-1 | 1)[] = rule.tree.sides === 'both' ? [-1, 1] : [index % 2 === 0 ? 1 : -1];
      for (const side of sides) emit('tree', rule.tree.spacing, rule.tree.offset, side, rule.tree.crown, rule.tree.pitRadius, 8);
    }
    if (rule.lamp) emit('lamp', rule.lamp.spacing, rule.lamp.offset, index % 2 === 0 ? 1 : -1, 0, 0.1, 5);
    density.trees = trees.filter(spot => spot.highway === run.highway).length;
    density.lamps = lamps.filter(spot => spot.highway === run.highway).length;
    byClass.set(run.highway, density);
  });
  for (const density of byClass.values()) {
    density.treesPerKm = density.roadKm ? +(density.trees / density.roadKm).toFixed(1) : 0;
    density.lampsPerKm = density.roadKm ? +(density.lamps / density.roadKm).toFixed(1) : 0;
  }
  return { trees: dedupe(trees, []), lamps: dedupe(lamps, trees), byClass: [...byClass.values()], violations };

  /** Drop spots that a second run of the same physical road would stack on top of. */
  function dedupe(list: StreetSpot[], keep: StreetSpot[]): StreetSpot[] {
    const kept: StreetSpot[] = [...keep];
    const out: StreetSpot[] = [];
    for (const spot of list) {
      let crowded = false;
      for (const other of kept) {
        const distance = other.position.distanceTo(spot.position);
        const limit = other.kind === 'tree' && spot.kind === 'tree' ? 8 : other.kind === 'lamp' && spot.kind === 'lamp' ? 15 : 3;
        if (distance < limit) { crowded = true; break; }
      }
      if (crowded) continue;
      kept.push(spot); out.push(spot);
    }
    return out;
  }
}

/**
 * Spacing audit for a whole line.
 *
 * "No interpenetration" is a same-road property: two rows of trees on opposite
 * sides of a divided road (or on two parallel streets) are not a spacing bug. The
 * checker therefore looks at consecutive spots on the same run + same side, plus a
 * global 1 m overlap guard that catches true duplicates at chunk seams.
 */
export function spacingViolations(spots: StreetSpot[]): FurnitureViolation[] {
  const out: FurnitureViolation[] = [];
  const byRun = new Map<string, StreetSpot[]>();
  for (const spot of spots) {
    const key = `${spot.runId}:${spot.side}`;
    const list = byRun.get(key) ?? [];
    list.push(spot);
    byRun.set(key, list);
  }
  const violation = (spot: StreetSpot, value: number, limit: number): FurnitureViolation => ({
    rule: 'spacing', highway: spot.highway, kind: spot.kind,
    x: +spot.position.x.toFixed(2), y: +spot.position.y.toFixed(2),
    value: +value.toFixed(2), limit, distanceAlongRun: +spot.distanceAlongRun.toFixed(1),
  });
  for (const list of byRun.values()) {
    list.sort((a, b) => a.distanceAlongRun - b.distanceAlongRun);
    for (let index = 1; index < list.length; index += 1) {
      const previous = list[index - 1], current = list[index];
      const gap = current.distanceAlongRun - previous.distanceAlongRun;
      const pair = `${previous.kind}-${current.kind}`;
      const limit = pair === 'tree-tree' ? 8 : pair === 'lamp-lamp' ? 15 : 3;
      if (gap < limit) out.push(violation(current, gap, limit));
    }
  }
  const cell = 4;
  const buckets = new Map<string, StreetSpot[]>();
  for (const spot of spots) {
    const baseX = Math.floor(spot.position.x / cell), baseY = Math.floor(spot.position.y / cell);
    for (let dx = -1; dx <= 1; dx += 1) for (let dy = -1; dy <= 1; dy += 1) {
      const list = buckets.get(`${baseX + dx},${baseY + dy}`);
      if (!list) continue;
      for (const other of list) {
        if (other.position.distanceTo(spot.position) < 1) out.push(violation(spot, other.position.distanceTo(spot.position), 1));
      }
    }
    const key = `${baseX},${baseY}`;
    const list = buckets.get(key) ?? [];
    list.push(spot);
    buckets.set(key, list);
  }
  return out;
}
