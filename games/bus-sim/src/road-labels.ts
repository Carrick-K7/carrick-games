import type { BusRoadNames } from './data';

/**
 * Which OSM roads deserve a floating label at a given bus mileage.
 *
 * `宁缺勿滥` is the contract: only ways with a real OSM name are eligible, and only
 * primary/secondary/tertiary (trunk/motorway share rank 1) get a slot. Unnamed service
 * and residential stubs are never labelled, and a short named link is not worth a
 * label either. The caller projects `anchorM` into screen space; this module owns the
 * selection so it can be tested without WebGL.
 */
export interface RoadLabelPlanItem {
  wayId: string;
  name: string;
  rank: number;
  /** Route mileage of the label anchor (inside the span, 25–140 m ahead of the bus). */
  anchorM: number;
  /** Anchor distance ahead of the bus in metres. */
  alongM: number;
  /** Distance fade in/out, 0..1. */
  opacity: number;
}

const MAIN_ROAD_MAX_RANK = 2;
const MIN_SPAN_LENGTH_M = 60;
const MIN_ANCHOR_AHEAD_M = 25;
const MAX_ANCHOR_AHEAD_M = 240;

function fade(alongM: number, maxAheadM: number) {
  const fadeIn = (alongM - (MIN_ANCHOR_AHEAD_M - 5)) / 35;
  const fadeOut = (maxAheadM - alongM) / 60;
  return Math.max(0, Math.min(1, fadeIn, fadeOut));
}

export function roadLabelPlan(
  roadNames: BusRoadNames | null | undefined,
  distance: number,
  options: { limit?: number; maxAheadM?: number } = {},
): RoadLabelPlanItem[] {
  if (!roadNames) return [];
  const limit = Math.max(0, options.limit ?? 3);
  const maxAheadM = options.maxAheadM ?? MAX_ANCHOR_AHEAD_M;
  const items: RoadLabelPlanItem[] = [];
  for (const span of roadNames.spans) {
    if (!span.name) continue;
    if (span.rank > MAIN_ROAD_MAX_RANK) continue;
    if (span.endM - span.startM < MIN_SPAN_LENGTH_M) continue;
    // The span must contain a plausible anchor ahead of the bus.
    if (span.endM < distance + MIN_ANCHOR_AHEAD_M) continue;
    if (span.startM > distance + maxAheadM) continue;
    const anchorM = Math.max(
      span.startM + 10,
      Math.min(span.endM - 10, distance + 70),
      distance + MIN_ANCHOR_AHEAD_M,
    );
    if (anchorM > distance + maxAheadM) continue;
    const alongM = anchorM - distance;
    const opacity = fade(alongM, maxAheadM);
    if (opacity <= 0) continue;
    items.push({ wayId: span.wayId, name: span.name, rank: span.rank, anchorM, alongM, opacity });
  }
  // Main roads first, then the nearest one. One label per road NAME: OSM splits an
  // avenue into many way ids, and showing 坂雪岗大道 three times at one screen edge
  // is exactly the label soup the shared budget is meant to prevent.
  items.sort((a, b) => a.rank - b.rank || a.alongM - b.alongM || a.wayId.localeCompare(b.wayId));
  const seen = new Set<string>();
  const selected: RoadLabelPlanItem[] = [];
  for (const item of items) {
    if (seen.has(item.name)) continue;
    seen.add(item.name);
    selected.push(item);
    if (selected.length >= limit) break;
  }
  return selected;
}

/** Labels shown by a whole route pass, for the "all labelled names are real" audit. */
export function labelledRoads(roadNames: BusRoadNames, spacingM = 100): RoadLabelPlanItem[] {
  const seen = new Map<string, RoadLabelPlanItem>();
  for (let distance = 0; distance <= roadNames.totalM; distance += spacingM) {
    for (const item of roadLabelPlan(roadNames, distance)) {
      if (!seen.has(item.name)) seen.set(item.name, item);
    }
  }
  return [...seen.values()];
}
