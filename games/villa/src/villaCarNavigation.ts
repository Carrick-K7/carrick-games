import type { VillaRoadVehicle } from './villaFleet.js';

export const VILLA_CAR_NAVIGATION_DESTINATIONS = ['estate', 'airport', 'garage'] as const;
export type VillaCarNavigationDestination = (typeof VILLA_CAR_NAVIGATION_DESTINATIONS)[number];

/** Occupied driver's seat only. No fleet ID can be passed to either command. */
export interface VillaCarNavigationSnapshot {
  vehicle: VillaRoadVehicle;
  phase?: 'idle' | 'driving' | 'yielding' | 'arrived' | 'failed';
  destination?: VillaCarNavigationDestination | null;
  remainingMetres?: number;
  reason?: 'lost' | 'blocked';
}
export interface VillaCarNavigationActions {
  /** Recheck the real seat and route. Only true commits; a localized refusal stays in the terminal. */
  startCarNavigation?(destination: VillaCarNavigationDestination): boolean | string;
  stopCarNavigation?(): boolean | string;
}

const labels = {
  estate: ['Estate drive', '庄园兜风'], airport: ['Airport terminal', '机场航站楼'], garage: ['Return to garage', '返回车库'],
} as const;

export function villaCarNavigationLabel(destination: VillaCarNavigationDestination, zh: boolean): string {
  return labels[destination]?.[zh ? 1 : 0] ?? '';
}

export function villaCarNavigationActive(nav: VillaCarNavigationSnapshot): boolean {
  return nav.phase === 'driving' || nav.phase === 'yielding';
}

/** Describe the actual run, not the last button pressed. Also usable in short game feedback. */
export function villaCarNavigationStatus(nav: VillaCarNavigationSnapshot, zh: boolean): string {
  const route = nav.destination ? villaCarNavigationLabel(nav.destination, zh) : '';
  const withRoute = (status: string) => route ? `${status} · ${route}` : status;
  switch (nav.phase) {
    case 'driving': return withRoute(zh ? '自动驾驶中' : 'Self-driving');
    case 'yielding': return withRoute(zh ? '正在让行' : 'Yielding');
    case 'arrived':
      if (nav.destination === 'estate') return zh ? '庄园兜风已结束' : 'Estate drive complete';
      if (nav.destination === 'garage') return zh ? '已到达车库' : 'Arrived at the garage';
      return withRoute(zh ? '已到站' : 'Arrived');
    case 'failed':
      if (nav.reason === 'blocked') return withRoute(zh ? '路线受阻，已停止自动驾驶' : 'Self-driving stopped: route blocked');
      if (nav.reason === 'lost') return withRoute(zh ? '已偏离路线，自动驾驶已停止' : 'Self-driving stopped: off route');
      return withRoute(zh ? '自动驾驶已停止' : 'Self-driving stopped');
    default: return zh ? '手动驾驶' : 'Manual driving';
  }
}
