import type { BusSlope } from './data';

/**
 * Slope lookup and HUD formatting. The displayed value is the bounded display profile
 * (`displayPercent`); the true smoothed-DEM slope (`slopePercent`) and both elevation
 * series stay in the pack/audit for review. This is display-only — no physics reads it.
 */
export interface SlopeSample {
  distanceM: number;
  rawM: number;
  smoothM: number;
  percent: number;
  displayPercent: number;
}

export function slopeAt(slope: BusSlope, distance: number): SlopeSample {
  const spacing = slope.spacingM;
  const index = Math.max(0, Math.min(slope.samples - 1, Math.round(Math.max(0, Math.min(slope.totalM, distance)) / spacing)));
  return {
    distanceM: index * spacing,
    rawM: slope.raw[index],
    smoothM: slope.smooth[index],
    percent: slope.slopePercent[index],
    displayPercent: slope.displayPercent[index],
  };
}

export function formatSlope(percent: number): string {
  const safe = Number.isFinite(percent) ? percent : 0;
  const signed = safe >= 0 ? `+${safe.toFixed(1)}` : safe.toFixed(1);
  return `${signed}%`;
}
