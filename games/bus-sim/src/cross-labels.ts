import type { CrossRoadSpan } from './data';

/**
 * 0.4.25 cross-road labels: at most one named cross road while the bus approaches a
 * real junction, and only inside the 80 m approach window. The build pipeline already
 * proved the crossing is a shared-node junction between the main route and a named OSM
 * road and stored the label anchor 6–8 m outside the right-hand junction corner; this
 * module only decides which crossing (if any) is visible at the current mileage.
 */
export const CROSS_LABEL_RANGE_M = 80;
/** Distance over which the plate fades in as the bus approaches the window. */
export const CROSS_LABEL_FADE_M = 12;

export interface CrossLabelPlanItem extends CrossRoadSpan {
  /** Metres ahead of the bus; always 0..rangeM. */
  alongM: number;
  opacity: number;
}

export interface CrossLabelPlanOptions {
  /** Approach window ahead of the bus, metres. */
  rangeM?: number;
  /** Fade-in length at the far edge of the window, metres. */
  fadeM?: number;
  /** Hard cap on visible cross-road labels (0.4.25 contract: one). */
  limit?: number;
}

export function crossLabelPlan(
  crossings: readonly CrossRoadSpan[] | null | undefined,
  distanceM: number,
  options: CrossLabelPlanOptions = {},
): CrossLabelPlanItem[] {
  if (!crossings?.length) return [];
  const rangeM = Math.max(0, options.rangeM ?? CROSS_LABEL_RANGE_M);
  const fadeM = Math.max(1, options.fadeM ?? CROSS_LABEL_FADE_M);
  const limit = Math.max(0, Math.floor(options.limit ?? 1));
  if (!limit || !rangeM) return [];
  const items: CrossLabelPlanItem[] = [];
  for (const crossing of crossings) {
    const alongM = crossing.atM - distanceM;
    if (alongM < 0 || alongM > rangeM) continue;
    const opacity = Math.min(1, Math.max(0, (rangeM - alongM) / fadeM));
    if (opacity <= 0) continue;
    items.push({ ...crossing, alongM, opacity });
  }
  // At one junction prefer the stronger road class; otherwise the nearest junction wins.
  items.sort((a, b) => a.rank - b.rank || a.alongM - b.alongM
    || a.name.localeCompare(b.name) || a.wayId.localeCompare(b.wayId));
  return items.slice(0, limit);
}
