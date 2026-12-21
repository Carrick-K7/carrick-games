import { HONORS } from './fortuneHonors.js';
import { GACHA_POOL } from './gachaData.js';
import { restoreDetail, type RoundDetail } from './fortuneGamesModel.js';
import type { GachaStats } from './gachaStorage.js';

export const TICKETS = { case: 50, scratch: 20, dice: 30 } as const;
export const START_BALANCE = 1_000;
export const DAILY_BONUS = 2_000;
export const FORTUNE_HISTORY_LIMIT = 50;
// One opening balance followed by up to 100 settled rounds. Keep calendar data independently.
export const FORTUNE_CURVE_LIMIT = 101;

export const DAILY_LIMIT = 3660;
export const MAX_LEVERAGE = 10_000;

export type FortuneMode = keyof typeof TICKETS;

export interface PrizeRecord {
  amount: number;
  factor: number;
  at: number;
  itemId?: string;
  detail?: RoundDetail;
}

export interface FortuneEntry {
  mode: FortuneMode | 'checkin' | 'milestone';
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
  prizes: Partial<Record<FortuneMode, { base: PrizeRecord; payout: PrizeRecord }>>;
  streak: number;
  bestStreak: number;
  streakProfit: number;
  bestStreakProfit: number;
  rounds: Record<FortuneMode, number>;
  earned: Record<FortuneMode, number>;
  spent: Record<FortuneMode, number>;
  history: FortuneEntry[];
  curve: number[];
  closes: Record<string, number>;
  honors: number;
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
    total, peak: total, curve: [total], closes: {}, honors: 0, today: 0, day: '', lastCheckIn: '', checkIns: 0,
    best: 0, bestNet: 0, prizes: {}, streak: 0, bestStreak: 0, streakProfit: 0, bestStreakProfit: 0,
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

export function maxLeverage(balance: number, mode: FortuneMode): number {
  return Math.min(MAX_LEVERAGE, Math.floor(balance / TICKETS[mode]));
}

export function canPlay(balance: number, mode: FortuneMode, factor: number): boolean {
  return isAmount(balance) && isAmount(factor) && factor >= 1 && factor <= maxLeverage(balance, mode);
}

function record(wealth: FortuneLedger, entry: FortuneEntry): void {
  const delta = entry.amount - entry.cost;
  const day = localDay(entry.at);
  wealth.today = (wealth.day === day ? wealth.today : 0) + delta;
  wealth.day = day;
  wealth.total += delta;
  wealth.peak = Math.max(wealth.peak, wealth.total);
  if (!(day in wealth.closes) && Object.keys(wealth.closes).length >= DAILY_LIMIT) {
    delete wealth.closes[Object.keys(wealth.closes).sort()[0]];
  }
  wealth.closes[day] = wealth.total;
  wealth.history.unshift(entry);
  if (wealth.history.length > FORTUNE_HISTORY_LIMIT) wealth.history.length = FORTUNE_HISTORY_LIMIT;
}

// Paid tiers form a prefix. The durable count outlives both history buffers.
// Run this on old saves too, using the historical high even after a drawdown.
export function grantHonors(wealth: FortuneLedger, at: number): number {
  if (!isTimestamp(at)) return 0;
  const before = wealth.total;
  while (wealth.honors < HONORS.length) {
    const { target, bonus } = HONORS[wealth.honors];
    if (wealth.peak < target || !isAmount(wealth.total + bonus)) break;
    record(wealth, { mode: 'milestone', amount: bonus, cost: 0, at });
    wealth.honors++;
  }
  return wealth.total - before;
}

export function canCheckIn(wealth: FortuneLedger, at: number): boolean {
  return isTimestamp(at) && localDay(at) > wealth.lastCheckIn
    && isAmount(wealth.total + DAILY_BONUS)
    && isAmount(wealth.checkIns + 1);
}

export function checkInCountdown(lastCheckIn: string, at: number): string {
  if (!lastCheckIn || !isTimestamp(at)) return '';
  // Match canCheckIn even across daylight saving changes or a clock rollback.
  const [year, month, day] = lastCheckIn.split('-').map(Number);
  const midnight = new Date(year, month - 1, day + 1).getTime();
  const seconds = Math.ceil((midnight - at) / 1000);
  if (seconds <= 0) return '';
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(part => String(part).padStart(2, '0')).join(':');
}

export function checkIn(stats: GachaStats, at: number): boolean {
  const { wealth } = stats;
  if (!canCheckIn(wealth, at)) return false;
  record(wealth, { mode: 'checkin', amount: DAILY_BONUS, cost: 0, at });
  wealth.lastCheckIn = wealth.day;
  wealth.checkIns++;
  grantHonors(wealth, at);
  return true;
}

// Keep at most two snapshots per game, independently of the rolling activity log.
// Break ties on the other measure, keeping the first win when both match.
export function rememberPrize(wealth: FortuneLedger, mode: FortuneMode, prize: PrizeRecord) {
  const { amount, factor, at, itemId, detail } = prize;
  if (!isAmount(amount) || !amount || !isTimestamp(at) || !Number.isInteger(factor)
    || factor < 1 || factor > MAX_LEVERAGE || amount % factor !== 0) return;
  const base = amount / factor;
  const win: PrizeRecord = { amount, factor, at };
  if (mode === 'case' && itemId && caseReward(itemId)) win.itemId = itemId;
  if (detail?.mode === mode) {
    const result = restoreDetail(detail, base);
    if (result) win.detail = result;
  }
  const best = wealth.prizes[mode];
  if (!best) {
    wealth.prizes[mode] = { base: win, payout: win };
    return;
  }
  const previous = best.base.amount / best.base.factor;
  if (base > previous || (base === previous && amount > best.base.amount)) best.base = win;
  if (amount > best.payout.amount || (amount === best.payout.amount && factor < best.payout.factor)) best.payout = win;
}

/** Charge the full ticket before allowing any payout, even for a profitable round.
 * The caller updates case-only counters and saves the whole snapshot on success. */
export function settle(
  stats: GachaStats, mode: FortuneMode, basePrize: number, at: number, result?: string | RoundDetail, factor = 1,
): boolean {
  const { wealth } = stats;
  if (!canPlay(wealth.total, mode, factor) || !isAmount(basePrize) || !isTimestamp(at)) return false;
  const amount = basePrize * factor;
  const cost = TICKETS[mode] * factor;
  if (!isAmount(amount)) return false;
  const net = amount - cost;
  if (!isAmount(wealth.total + net) || !isAmount(wealth.earned[mode] + amount)
    || !isAmount(wealth.spent[mode] + cost) || !isAmount(wealth.rounds[mode] + 1)
    || !Number.isSafeInteger(todayEarned(wealth, at) + net)
    || (net > 0 && (!isAmount(wealth.streak + 1) || !isAmount(wealth.streakProfit + net)))) return false;

  const entry: FortuneEntry = { mode, amount, cost, at };
  if (mode === 'case' && typeof result === 'string' && result) entry.itemId = result;
  if (wealth.curve.length === 1) wealth.curve[0] = wealth.total;
  record(wealth, entry);
  rememberPrize(wealth, mode, { amount, factor, at, itemId: entry.itemId, detail: typeof result === 'object' ? result : undefined });
  grantHonors(wealth, at);
  // One completed round, including any awards. Claims never add fictitious rounds.
  wealth.curve.push(wealth.total);
  if (wealth.curve.length > FORTUNE_CURVE_LIMIT) wealth.curve.shift();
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
