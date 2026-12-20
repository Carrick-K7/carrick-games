import { GACHA_POOL } from './gachaData.js';
import type { GachaStats } from './gachaStorage.js';

export const TICKETS = { case: 50, scratch: 20, dice: 30 } as const;
export const START_BALANCE = 1_000;
export const DAILY_BONUS = 60;
export const FORTUNE_HISTORY_LIMIT = 50;
// One opening balance followed by up to 100 settled transactions.
export const FORTUNE_CURVE_LIMIT = 101;

export type FortuneMode = keyof typeof TICKETS;

export interface FortuneEntry {
  mode: FortuneMode | 'checkin';
  amount: number;
  cost: number;
  at: number;
  itemId?: string;
}

export interface FortuneLedger {
  total: number;
  today: number;
  day: string;
  lastCheckIn: string;
  checkIns: number;
  peak: number;
  best: number;
  bestNet: number;
  streak: number;
  bestStreak: number;
  streakProfit: number;
  bestStreakProfit: number;
  rounds: Record<FortuneMode, number>;
  earned: Record<FortuneMode, number>;
  spent: Record<FortuneMode, number>;
  history: FortuneEntry[];
  curve: number[];
}

const rewards = new Map(Object.values(GACHA_POOL).flat().map(item => [item.id, item.reward]));

export function caseReward(itemId: string): number {
  return rewards.get(itemId) ?? 0;
}

const format = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 0,
});

export function usd(dollars: number): string {
  return format.format(dollars === 0 ? 0 : dollars);
}

export function balanceChange(dollars: number, zh: boolean): string {
  if (dollars < 0) return (zh ? '减少 ' : 'Down ') + usd(-dollars);
  return dollars > 0 ? '+' + usd(dollars) : usd(dollars);
}

export function emptyLedger(total = START_BALANCE): FortuneLedger {
  return {
    total, peak: total, curve: [total], today: 0, day: '', lastCheckIn: '', checkIns: 0,
    best: 0, bestNet: 0, streak: 0, bestStreak: 0, streakProfit: 0, bestStreakProfit: 0,
    rounds: { case: 0, scratch: 0, dice: 0 },
    earned: { case: 0, scratch: 0, dice: 0 },
    spent: { case: 0, scratch: 0, dice: 0 },
    history: [],
  };
}

export function localDay(at: number): string {
  const date = new Date(at);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function todayEarned(wealth: FortuneLedger, at: number): number {
  return wealth.day === localDay(at) ? wealth.today : 0;
}

export function isAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function isTimestamp(value: unknown): value is number {
  return isAmount(value) && value <= 253_402_214_399_999; // Keep local years within four digits.
}

/** Append one net balance only. There is no intermediate debit for the chart to render. */
function record(wealth: FortuneLedger, entry: FortuneEntry): void {
  const delta = entry.amount - entry.cost;
  const day = localDay(entry.at);
  wealth.today = (wealth.day === day ? wealth.today : 0) + delta;
  wealth.day = day;
  wealth.total += delta;
  wealth.peak = Math.max(wealth.peak, wealth.total);
  wealth.curve.push(wealth.total);
  if (wealth.curve.length > FORTUNE_CURVE_LIMIT) wealth.curve.shift();
  wealth.history.unshift(entry);
  if (wealth.history.length > FORTUNE_HISTORY_LIMIT) wealth.history.length = FORTUNE_HISTORY_LIMIT;
}

export function canCheckIn(wealth: FortuneLedger, at: number): boolean {
  return isTimestamp(at) && localDay(at) > wealth.lastCheckIn
    && isAmount(wealth.total + DAILY_BONUS)
    && isAmount(wealth.checkIns + 1);
}

export function checkIn(stats: GachaStats, at: number): boolean {
  const { wealth } = stats;
  if (!canCheckIn(wealth, at)) return false;
  record(wealth, { mode: 'checkin', amount: DAILY_BONUS, cost: 0, at });
  wealth.lastCheckIn = wealth.day;
  wealth.checkIns++;
  return true;
}

/** Charge the full ticket before allowing any payout, even for a profitable round.
 * The caller updates case-only counters and saves the whole snapshot on success. */
export function settle(
  stats: GachaStats, mode: FortuneMode, amount: number, at: number, itemId?: string,
): boolean {
  const { wealth } = stats;
  const cost = TICKETS[mode];
  if (!isAmount(cost) || !isAmount(amount) || !isTimestamp(at) || wealth.total < cost) return false;
  const net = amount - cost;
  if (!isAmount(wealth.total + net) || !isAmount(wealth.earned[mode] + amount)
    || !isAmount(wealth.spent[mode] + cost) || !isAmount(wealth.rounds[mode] + 1)
    || !Number.isSafeInteger(todayEarned(wealth, at) + net)
    || (net > 0 && (!isAmount(wealth.streak + 1) || !isAmount(wealth.streakProfit + net)))) return false;

  const entry: FortuneEntry = { mode, amount, cost, at };
  if (mode === 'case' && itemId) entry.itemId = itemId;
  record(wealth, entry);
  wealth.rounds[mode]++;
  wealth.earned[mode] += amount;
  wealth.spent[mode] += cost;
  wealth.best = Math.max(wealth.best, amount);
  wealth.bestNet = Math.max(wealth.bestNet, net);
  wealth.streak = net > 0 ? wealth.streak + 1 : 0;
  wealth.streakProfit = net > 0 ? wealth.streakProfit + net : 0;
  wealth.bestStreak = Math.max(wealth.bestStreak, wealth.streak);
  wealth.bestStreakProfit = Math.max(wealth.bestStreakProfit, wealth.streakProfit);
  return true;
}
