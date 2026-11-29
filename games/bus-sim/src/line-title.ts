import type { BusLineInfo } from './data';

export interface LineHeader {
  /** Browser tab / document title for the active line. */
  title: string;
  /** Topbar subtitle: line, direction, termini, stop count and vehicle. */
  subtitle: string;
  /** aria-label of the playable stage. */
  stageLabel: string;
  /** aria-label of the hidden, ordered station list. */
  stationListLabel: string;
}

/**
 * Single source for every visible line label in the standalone preview.
 *
 * 0.4.0 replaced the hard-coded "深圳 M288 · 坂田…" subtitle with these fields;
 * keeping the derivation in one pure function means a line switch can never
 * leave a stale M288 string in the title, subtitle, stage or station list.
 */
export function lineHeader(line: BusLineInfo, manifestTitle: string): LineHeader {
  return {
    title: manifestTitle,
    subtitle: `${line.name} ${line.direction} · ${line.subtitle} · ${line.stops} 站 · K8 纯电动公交`,
    stageLabel: `${line.name} ${line.direction} 可试玩三维场景`,
    stationListLabel: `${line.name} ${line.direction} ${line.stops} 站`,
  };
}
