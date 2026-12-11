import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildNetwork, buildRuns } from '../src/road-details';
import { CLASS_RULES, MIN_WALK_REMAINING, planStreetFurniture, spacingViolations, type StreetRun, type StreetSpot } from '../src/street-furniture';

/**
 * 0.4.7 acceptance: the corridor must read as a street, not a forest.
 *
 * The 0.4.6 scene placed a tree every 24 m on both sides of every eligible road at
 * high quality (16 m at ultra) with the crown barely 1 m from the carriageway. This
 * file pins the density-first policy: per-class spacing caps, canopy out of the
 * lane, >=1.2 m of walkable width behind every pit, and no furniture inside the
 * running surface. The six live combinations are audited from their own frozen
 * chunk sets, so a regression cannot hide behind one good-looking line.
 */
const APP = resolve(import.meta.dirname, '..');
const read = (path: string) => JSON.parse(readFileSync(resolve(APP, 'public', path), 'utf8'));
const registry = read('packs/lines.json');

const CAPS: Record<string, { trees: number; lamps: number }> = {
  primary: { trees: 44, lamps: 20 },
  secondary: { trees: 20, lamps: 18 },
  tertiary: { trees: 0, lamps: 16 },
  residential: { trees: 0, lamps: 14 },
  living_street: { trees: 0, lamps: 14 },
  unclassified: { trees: 0, lamps: 14 },
};
/** Whole-line regression guard; 0.4.6 measured 1,150-1,650 trees and 878-1,268 lamps per route km. */
const TOTAL_TREES_PER_KM_MAX = 600;
const TOTAL_LAMPS_PER_KM_MAX = 500;

function straightRun(highway: string, lengthM = 1000, width = 7): StreetRun {
  return {
    points: [new THREE.Vector2(0, 0), new THREE.Vector2(lengthM, 0)],
    widths: [width],
    highway,
    oneway: false,
    laneWidth: 3.5,
    startEnd: { trim: 0 },
    endEnd: { trim: 0 },
  };
}

describe('street furniture policy (0.4.7)', () => {
  it('keeps trees off classes whose rendered sidewalk cannot hold a pit plus 1.2 m of walk', () => {
    expect(CLASS_RULES.tertiary.tree).toBeUndefined();
    expect(CLASS_RULES.residential.tree).toBeUndefined();
    expect(CLASS_RULES.unclassified?.tree).toBeUndefined();
    expect(CLASS_RULES.primary.tree?.spacing).toBeGreaterThanOrEqual(48);
    expect(CLASS_RULES.secondary.tree?.spacing).toBeGreaterThanOrEqual(48);
  });

  it('spaces primary trees about 50 m per side and lamps about 55 m', () => {
    const plan = planStreetFurniture([straightRun('primary')], [], 'high', 'test');
    // 1 km both sides at 50 m: 20 per side, minus the phase jitter at the ends.
    expect(plan.trees.length).toBeGreaterThanOrEqual(34);
    expect(plan.trees.length).toBeLessThanOrEqual(42);
    expect(plan.lamps.length).toBeGreaterThanOrEqual(14);
    expect(plan.lamps.length).toBeLessThanOrEqual(20);
    for (const spot of [...plan.trees, ...plan.lamps]) {
      expect(spot.walkRemaining).toBeGreaterThanOrEqual(MIN_WALK_REMAINING);
    }
  });

  it('allows only one side of small trees on secondary roads', () => {
    const plan = planStreetFurniture([straightRun('secondary')], [], 'high', 'test');
    expect(new Set(plan.trees.map(spot => spot.side)).size).toBe(1);
    expect(plan.trees.every(spot => spot.crownRadius <= 0.8)).toBe(true);
  });

  it('drops trees whose canopy would reach the lane', () => {
    // A fake rule violation must be caught by the planner before it becomes a spot.
    const run = straightRun('primary', 400);
    const plan = planStreetFurniture([run], [], 'high', 'test');
    expect(plan.violations).toEqual([]);
    for (const tree of plan.trees) expect(tree.offsetFromEdge - tree.crownRadius).toBeGreaterThanOrEqual(0.05);
  });

  it('skips narrow roads and stop zones', () => {
    const narrow = planStreetFurniture([straightRun('primary', 1000, 5.0)], [], 'high', 'test');
    expect(narrow.trees).toEqual([]);
    const stops = [{ x: 250, y: 0 }, { x: 500, y: 0 }, { x: 750, y: 0 }];
    const withStops = planStreetFurniture([straightRun('primary')], stops, 'high', 'test');
    for (const spot of withStops.trees) {
      for (const stop of stops) expect(Math.hypot(spot.position.x - stop.x, spot.position.y - stop.y)).toBeGreaterThanOrEqual(8);
    }
  });
});

describe('six live combinations (0.4.7 density audit)', () => {
  // The six frozen chunk sets are audited from disk; under parallel load this is the one
  // test in the file that outruns the 5 s default, so it carries its own budget.
  it('holds every combination under the per-class caps with no clearance/spacing violation', { timeout: 60_000 }, () => {
    const evidence: unknown[] = [];
    for (const line of registry.lines) {
      const manifest = read(line.manifestUrl);
      const route = read(manifest.routeUrl);
      const routeKm = Number(route.snappedDistanceMeters ?? line.sourceDistanceMeters) / 1000;
      const byClass = new Map<string, { roadKm: number; trees: number; lamps: number }>();
      const spots: StreetSpot[] = [];
      const violations: unknown[] = [];
      for (const descriptor of manifest.chunks) {
        const data = read(descriptor.url);
        const runs = buildRuns(buildNetwork(data.roads));
        const plan = planStreetFurniture(runs, data.stops, 'high', data.key);
        for (const tree of plan.trees) spots.push(tree);
        for (const lamp of plan.lamps) spots.push(lamp);
        for (const violation of plan.violations) violations.push(violation);
        for (const density of plan.byClass) {
          const entry = byClass.get(density.highway) ?? { roadKm: 0, trees: 0, lamps: 0 };
          entry.roadKm += density.roadKm;
          entry.trees += density.trees;
          entry.lamps += density.lamps;
          byClass.set(density.highway, entry);
        }
      }
      const trees = spots.filter(spot => spot.kind === 'tree').length;
      const lamps = spots.length - trees;
      const spacing = spacingViolations(spots);
      expect(violations, `${line.id} plan violations`).toEqual([]);
      expect(spacing, `${line.id} spacing violations`).toEqual([]);
      for (const [highway, entry] of byClass) {
        const cap = CAPS[highway];
        expect(cap, `${line.id} unexpected furniture class ${highway}`).toBeDefined();
        const treesPerKm = entry.roadKm ? entry.trees / entry.roadKm : 0;
        const lampsPerKm = entry.roadKm ? entry.lamps / entry.roadKm : 0;
        expect(treesPerKm, `${line.id} ${highway} trees/km`).toBeLessThanOrEqual(cap.trees + 0.01);
        expect(lampsPerKm, `${line.id} ${highway} lamps/km`).toBeLessThanOrEqual(cap.lamps + 0.01);
      }
      expect(trees / routeKm, `${line.id} total trees per route km`).toBeLessThanOrEqual(TOTAL_TREES_PER_KM_MAX);
      expect(lamps / routeKm, `${line.id} total lamps per route km`).toBeLessThanOrEqual(TOTAL_LAMPS_PER_KM_MAX);
      evidence.push({
        line: line.id, direction: line.direction, routeKm: +routeKm.toFixed(3), trees, lamps,
        treesPerRouteKm: +(trees / routeKm).toFixed(1), lampsPerRouteKm: +(lamps / routeKm).toFixed(1),
        byClass: Object.fromEntries([...byClass].map(([highway, entry]) => [highway, {
          roadKm: +entry.roadKm.toFixed(1), trees: entry.trees, lamps: entry.lamps,
          treesPerKm: +(entry.roadKm ? entry.trees / entry.roadKm : 0).toFixed(1),
          lampsPerKm: +(entry.roadKm ? entry.lamps / entry.roadKm : 0).toFixed(1),
        }])),
      });
    }
    const directory = process.env.FURNITURE_EVIDENCE_DIR;
    if (directory) {
      mkdirSync(directory, { recursive: true });
      writeFileSync(resolve(directory, 'furniture-after.json'), JSON.stringify({ level: 'high', caps: CAPS, lines: evidence }, null, 1));
    }
  });
});
