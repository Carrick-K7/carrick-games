import { HONORS } from './fortuneHonors.js';
/*
 * Case statistics and the shared simulated dollar ledger use a single write.
 * Storage failures must never interrupt play.
 */

import type { GachaTierId } from './gachaData.js';
import {
  DAILY_LIMIT,
  emptyLedger,
  FORTUNE_CURVE_LIMIT,
  FORTUNE_HISTORY_LIMIT,
  isAmount,
  isTimestamp,
  localDay,
  rememberPrize,
  TICKETS,
  type FortuneEntry,
  type FortuneLedger,
} from './fortuneLedger.js';

export interface GachaHistoryEntry {
  itemId: string;
  tierId: GachaTierId;
  at: number; // epoch milliseconds
}

export interface GachaStats {
  totalPulls: number;
  tierCounts: Record<GachaTierId, number>;
  itemCounts: Record<string, number>;
  history: GachaHistoryEntry[];
  wealth: FortuneLedger;
}

export const GACHA_STATS_STORAGE_KEY = 'gacha-stats';
export const GACHA_HISTORY_LIMIT = FORTUNE_HISTORY_LIMIT;
export const GACHA_VALID_TIER_IDS: ReadonlySet<string> = new Set([
  'milspec', 'restricted', 'classified', 'covert', 'rarespecial',
]);

export function defaultGachaStats(): GachaStats {
  return {
    totalPulls: 0,
    tierCounts: { milspec: 0, restricted: 0, classified: 0, covert: 0, rarespecial: 0 },
    itemCounts: {},
    history: [],
    wealth: emptyLedger(),
  };
}

function normalizeCount(value: unknown): number {
  const count = typeof value === 'number' ? Math.floor(value) : 0;
  return isAmount(count) ? count : 0;
}

function normalizeTierCounts(value: unknown): Record<GachaTierId, number> {
  const result = defaultGachaStats().tierCounts;
  if (value && typeof value === 'object') {
    for (const [key, count] of Object.entries(value as Record<string, unknown>)) {
      if (GACHA_VALID_TIER_IDS.has(key)) {
        result[key as GachaTierId] = normalizeCount(count);
      }
    }
  }
  return result;
}

function normalizeItemCounts(value: unknown): Record<string, number> {
  const result: Record<string, number> = {};
  if (value && typeof value === 'object') {
    for (const [key, count] of Object.entries(value as Record<string, unknown>)) {
      const normalized = normalizeCount(count);
      if (key && normalized > 0) result[key] = normalized;
    }
  }
  return result;
}

function normalizeHistory(value: unknown): GachaHistoryEntry[] {
  if (!Array.isArray(value)) return [];
  const entries: GachaHistoryEntry[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const itemId = (entry as { itemId?: unknown }).itemId;
    const tierId = (entry as { tierId?: unknown }).tierId;
    const at = (entry as { at?: unknown }).at;
    if (
      typeof itemId === 'string' && itemId &&
      typeof tierId === 'string' && GACHA_VALID_TIER_IDS.has(tierId) &&
      isTimestamp(at)
    ) {
      entries.push({ itemId, tierId: tierId as GachaTierId, at: Number(at) });
      if (entries.length >= GACHA_HISTORY_LIMIT) break;
    }
  }
  return entries;
}

function validDay(day: unknown): day is string {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const time = Date.parse(day);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === day;
}

function amountOrZero(value: unknown): number {
  return isAmount(value) ? value : 0;
}

function normalizeLedger(value: Partial<FortuneLedger>): FortuneLedger {
  // A saved balance (including zero) is authoritative. Gross payouts may now
  // exceed it since tickets are paid. Only 1.2.0 saves had no ticket expenses.
  const wealth = emptyLedger(0);
  for (const mode of ['case', 'scratch', 'dice'] as const) {
    wealth.earned[mode] = amountOrZero(value.earned?.[mode]);
    wealth.spent[mode] = amountOrZero(value.spent?.[mode]);
    wealth.rounds[mode] = normalizeCount(value.rounds?.[mode]);
    const best = value.prizes?.[mode];
    if (best?.base) rememberPrize(wealth, mode, best.base);
    if (best?.payout) rememberPrize(wealth, mode, best.payout);
  }
  const curve = Array.isArray(value.curve) ? value.curve.slice(-FORTUNE_CURVE_LIMIT).filter(isAmount) : [];
  const legacyTotal = value.spent === undefined
    ? amountOrZero(wealth.earned.case + wealth.earned.scratch + wealth.earned.dice) : 0;
  wealth.total = isAmount(value.total) ? value.total : curve[curve.length - 1] ?? legacyTotal;
  const hasCloses = value.closes && typeof value.closes === 'object' && !Array.isArray(value.closes);
  if (!curve.length || (!hasCloses && curve[curve.length - 1] !== wealth.total)) curve.push(wealth.total);
  wealth.curve = curve.slice(-FORTUNE_CURVE_LIMIT);
  wealth.peak = Math.max(wealth.total, amountOrZero(value.peak), ...wealth.curve);
  wealth.honors = Math.min(amountOrZero(value.honors), HONORS.filter(h => h.target <= wealth.peak).length);
  if (hasCloses) {
    for (const [day, amount] of Object.entries(value.closes!).sort(([a], [b]) => a.localeCompare(b)).slice(-DAILY_LIMIT)) {
      if (validDay(day) && isAmount(amount)) wealth.closes[day] = amount;
    }
  }
  wealth.best = amountOrZero(value.best);
  wealth.bestNet = Math.min(wealth.best, amountOrZero(value.bestNet));
  const played = wealth.rounds.case + wealth.rounds.scratch + wealth.rounds.dice;
  wealth.streak = Math.min(played, amountOrZero(value.streak));
  wealth.streakProfit = wealth.streak ? Math.min(wealth.total, amountOrZero(value.streakProfit)) : 0;
  wealth.bestStreak = Math.max(wealth.streak, Math.min(played, amountOrZero(value.bestStreak)));
  wealth.bestStreakProfit = Math.max(wealth.streakProfit, Math.min(wealth.peak, amountOrZero(value.bestStreakProfit)));
  if (validDay(value.day)) {
    wealth.day = value.day;
    if (typeof value.today === 'number' && Number.isSafeInteger(value.today) && isAmount(wealth.total - value.today)) {
      wealth.today = value.today;
    }
  }
  wealth.lastCheckIn = validDay(value.lastCheckIn) ? value.lastCheckIn : '';
  wealth.checkIns = amountOrZero(value.checkIns);
  if (Array.isArray(value.history)) {
    for (const entry of value.history) {
      if (!entry || !isAmount(entry.amount) || !isTimestamp(entry.at)) continue;
      const { mode, amount, at, itemId, cost = 0 } = entry;
      if (!isAmount(cost)) continue;
      if (mode === 'checkin') {
        if (cost !== 0 || amount === 0) continue;
        if (!wealth.lastCheckIn) wealth.lastCheckIn = localDay(at);
      } else if (mode === 'milestone') {
        if (cost || !HONORS.slice(0, wealth.honors).some(h => h.bonus === amount)) continue;
      } else if (mode !== 'case' && mode !== 'dice' && mode !== 'scratch') continue;
      const normalized: FortuneEntry = { mode, amount, cost, at };
      if (mode === 'case' && typeof itemId === 'string' && itemId) normalized.itemId = itemId;
      wealth.history.push(normalized);
      if (wealth.history.length >= FORTUNE_HISTORY_LIMIT) break;
    }
  }
  if (wealth.lastCheckIn) wealth.checkIns = Math.max(wealth.checkIns, 1);
  // Recover old wins oldest first. Free tickets predate leverage. Never reprice old items.
  for (const { mode, cost, amount, at, itemId } of [...wealth.history].reverse()) {
    if (mode === 'checkin' || mode === 'milestone') continue;
    rememberPrize(wealth, mode, { amount, at, itemId, factor: cost ? cost / TICKETS[mode] : 1 });
  }
  if (!hasCloses) {
    // Legacy curves include daily claims. Match only the dated, consistent tail.
    let closing = wealth.total;
    const claims = new Set<number>();
    for (const [i, row] of wealth.history.entries()) {
      const index = wealth.curve.length - 1 - i;
      if (index < 0 || wealth.curve[index] !== closing) break;
      const opening = closing - (row.amount - row.cost);
      if (index && wealth.curve[index - 1] !== opening) break;
      wealth.closes[localDay(row.at)] ??= closing;
      if (index && row.mode === 'checkin') claims.add(index);
      closing = opening;
    }
    wealth.curve = wealth.curve.filter((_, i) => !claims.has(i));
    if (validDay(wealth.day)) wealth.closes[wealth.day] = wealth.total;
  }
  return wealth;
}

function readStats(raw: string | null, storage?: Storage): GachaStats {
  if (!raw) return defaultGachaStats();
  try {
    const value = JSON.parse(raw) as Partial<GachaStats>;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return defaultGachaStats();
    const stats = {
      totalPulls: normalizeCount(value.totalPulls),
      tierCounts: normalizeTierCounts(value.tierCounts),
      itemCounts: normalizeItemCounts(value.itemCounts),
      history: normalizeHistory(value.history),
    };
    const saved = value.wealth && typeof value.wealth === 'object' && !Array.isArray(value.wealth)
      ? value.wealth : undefined;
    // Pre-dollar saves retain their original records. Never reprice old prizes.
    const wealth = saved ? normalizeLedger(saved) : emptyLedger();
    if (!saved) wealth.rounds.case = stats.totalPulls;
    const oldCases = value.wealth === undefined && stats.totalPulls > 0;
    const freeLedger = saved && saved.spent === undefined && isAmount(saved.total);
    if (storage && (oldCases || freeLedger)) {
      writeGachaStats({ ...stats, ...value, wealth }, storage);
    }
    return { ...stats, wealth };
  } catch {
    return defaultGachaStats();
  }
}

export function parseGachaStats(raw: string | null): GachaStats {
  return readStats(raw);
}

export function loadGachaStats(storage?: Storage): GachaStats {
  try {
    const source = storage ?? localStorage;
    const raw = source.getItem(GACHA_STATS_STORAGE_KEY);
    const current = readStats(raw, source);
    if (raw === null) writeGachaStats(current, source);
    return current;
  } catch {
    return defaultGachaStats();
  }
}

export function writeGachaStats(stats: GachaStats, storage?: Storage): void {
  try {
    (storage ?? localStorage).setItem(GACHA_STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Persistence must never interrupt play.
  }
}
