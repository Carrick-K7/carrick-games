import type { VillaLifeMoment } from './villaHouseClock.js';
import { VILLA_PET_FEEDER_SITES } from './villaPetFeederLayout.js';
import { browserVillaFeederHost, VillaFeederOwner, type VillaFeederOwnerHost } from './villaPetFeederOwner.js';
import type { VillaPetFeedingPort, VillaPetId, VillaPetKind, VillaPetMealOffer } from './villaPets.js';

export interface VillaFeederMeal { readonly kind: VillaPetKind; readonly minute: number }
/** Local wall-clock times, not UTC instants. Hay is an all-day gravity rack, NOT a meal in this table. */
export const VILLA_FEEDER_SCHEDULE: readonly VillaFeederMeal[] = [
  { kind: 'parrot', minute: 7 * 60 }, { kind: 'dog', minute: 7 * 60 + 30 }, { kind: 'cat', minute: 7 * 60 + 45 },
  { kind: 'parrot', minute: 16 * 60 }, { kind: 'dog', minute: 18 * 60 }, { kind: 'cat', minute: 18 * 60 + 15 },
  { kind: 'rabbit', minute: 18 * 60 + 30 },
];
export const VILLA_FEEDER_CAPACITY = 8; // Measured portions per individual bin; a rabbit measure is deliberately small.
export const VILLA_FEEDER_STORAGE_KEY = 'carrick:villa:pet-feeders:1';
const MAX_STEP = 2, GRAZE_INTERVAL = 30, DAY = 1440, DAY_LIMIT = 100_000_000;
const sites = VILLA_PET_FEEDER_SITES;
const index = Object.fromEntries(sites.map((s, i) => [s.id, i])) as Record<VillaPetId, number>;
type Store = Pick<Storage, 'getItem' | 'setItem'>;
type Next = VillaFeederMeal & { dayKey: number };
type Delivery = Next & { scheduledMinute: number; portions: number };
interface Save {
  version: 2; enabled: boolean; times: number[];
  /** One strictly monotonic LOCAL DAY watermark per public meal, shared across real/custom. Never prune a
   * date list and accidentally re-open its old days. Empty/occupied/disabled slots are also retired. */
  through: (number | null)[];
  stock: number[]; tray: (number | null)[]; hay: (number | null)[]; last: Delivery | null;
}
interface Reading { stock: number; occupied: boolean; sequence: number; droppedAt: number | null; hayLevel: number }
const defaultTimes = () => VILLA_FEEDER_SCHEDULE.map(s => s.minute);
const blank = (): Save => ({ version: 2, enabled: true, times: defaultTimes(), through: VILLA_FEEDER_SCHEDULE.map(() => null),
  stock: sites.map(() => VILLA_FEEDER_CAPACITY), tray: sites.map(() => null), hay: [null, null], last: null });
const integer = (n: unknown, lo: number, hi: number): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= lo && n <= hi;
const dayValid = (n: unknown): n is number => integer(n, -DAY_LIMIT, DAY_LIMIT);
const minuteValid = (n: unknown): n is number => integer(n, 0, DAY - 1);
const stampValid = (n: unknown): n is number => integer(n, -DAY_LIMIT * DAY, DAY_LIMIT * DAY + DAY - 1);
const list = (v: unknown, n: number, ok: (e: unknown, i: number) => boolean) => Array.isArray(v) && v.length === n && v.every(ok);
const stamp = (dayKey: number, minute: number) => dayKey * DAY + minute;
const clockValid = (c: VillaLifeMoment) => c && (c.mode === 'real' || c.mode === 'custom') && dayValid(c.dayKey) && minuteValid(c.minute) && Number.isSafeInteger(c.discontinuity);
function browserStore(): Store | null { try { return typeof window === 'undefined' ? null : window.localStorage; } catch { return null; } }
function usableTimes(times: unknown): times is number[] {
  return Array.isArray(times) && times.length === VILLA_FEEDER_SCHEDULE.length && times.every((v, i) => minuteValid(v)
    && VILLA_FEEDER_SCHEDULE.every((s, j) => j >= i || s.kind !== VILLA_FEEDER_SCHEDULE[i].kind || times[j] < v));
}
// The first six station offsets are part of the v1/v2 wire format. Keep
// those intact for a previously opened Villa tab. The younger dog's meal,
// if any, is committed in the same atomic write and under the same owner.
const seventh=index['dog-teddy'];
type TeddyRecord={stock:number;tray:number|null;paired:boolean};
function encode(s:Save) {
  const paired=s.last?.kind==='dog' && s.last.portions===2;
  const teddy:TeddyRecord={stock:s.stock[seventh],tray:s.tray[seventh],paired};
  return JSON.stringify({...s,stock:s.stock.slice(0,seventh),tray:s.tray.slice(0,seventh),
    last:paired?{...s.last,portions:1}:s.last,teddy});
}
function restore(raw: string): Save | null {
  if (raw.length > 3072) return null;
  try {
    const v = JSON.parse(raw) as (Omit<Save, 'version'|'times'> & { version:1|2; times?:number[]; teddy?:TeddyRecord }) | null;
    if (!v || (v.version !== 1 && v.version !== 2) || typeof v.enabled !== 'boolean'
      || !list(v.through, VILLA_FEEDER_SCHEDULE.length, n => n === null || dayValid(n))
      || !list(v.stock, seventh, n => integer(n, 0, VILLA_FEEDER_CAPACITY))
      || !list(v.hay, 2, n => n === null || stampValid(n)) || !list(v.tray, seventh, n => n === null || stampValid(n))) return null;
    const teddy=v.version===2?v.teddy:undefined;
    if(teddy!==undefined && (!teddy || !integer(teddy.stock,0,VILLA_FEEDER_CAPACITY)
      || (teddy.tray!==null&&!stampValid(teddy.tray)) || typeof teddy.paired!=='boolean'
      || (teddy.paired&&(v.last?.kind!=='dog'||v.last.portions!==1))))return null;
    v.stock.push(teddy?.stock??VILLA_FEEDER_CAPACITY);
    v.tray.push(teddy?.tray??null);
    const tray: (number|null)[] = [];
    for (const [i, serving] of v.tray.entries()) {
      if (serving === null) { tray.push(null); continue; }
      const day = Math.floor(serving / DAY), code = serving - day * DAY;
      // Fixed-time v1 saves encoded (day, default minute). Preserve their real occupied bowls and
      // watermark while migrating to (day, stable slot), independent of any later custom wall time.
      const j = v.version === 1 ? VILLA_FEEDER_SCHEDULE.findIndex(s => s.kind === sites[i].kind && s.minute === code) : code;
      if (VILLA_FEEDER_SCHEDULE[j]?.kind !== sites[i].kind || v.through[j] === null || v.through[j]! < day) return null;
      tray.push(stamp(day, j));
    }
    const d = v.last;
    if (d !== null && (!d || !dayValid(d.dayKey) || !minuteValid(d.minute) || !minuteValid(d.scheduledMinute)
      || !integer(d.portions, 1, sites.slice(0,seventh).filter(s => s.kind === d.kind).length))) return null;
    // Invalid/missing optional time preferences must not clear otherwise sound food and deduplication data.
    return { version: 2, enabled: v.enabled, times: usableTimes(v.times) ? v.times : defaultTimes(), through: v.through, stock: v.stock, tray, hay: v.hay,
      last: d ? { dayKey: d.dayKey, minute: d.minute, kind: d.kind, scheduledMinute: d.scheduledMinute, portions: teddy?.paired?2:d.portions } : null };
  } catch { return null; }
}

/** A game-instance-owned dispensing station. No RAF, Date, timers, pet teleports or DOM listeners.
 * First frame/restored game, manual discontinuity, mode change, backward time and jumps >2 minutes
 * only establish a baseline. Landing exactly on a slot retires it without dispensing; a normal
 * forward step handles (previous, now]. No catch-up loop over an absence, even one lasting years. */
export class VillaPetFeeders implements VillaPetFeedingPort {
  private store: Store | null;
  private saved: Save = blank();
  private raw: string | null = null;
  private cursor: VillaLifeMoment | null = null;
  private civil: number | null = null;
  private version = 0;
  private epoch = 0;
  /** A page opening/resuming at 07:00 must NOT retire a different foreground page's legitimate
   * 06:59→07:00 crossing in shared storage. No replay locally; actual meals are fenced persistently. */
  private readonly skippedAnchor: (number|null)[] = VILLA_FEEDER_SCHEDULE.map(() => null);
  private readonly meals: (VillaPetMealOffer | null)[] = sites.map(() => null);
  private readonly racks: (VillaPetMealOffer | null)[] = sites.map(() => null);
  private readonly readings: Reading[] = sites.map(() => ({ stock: VILLA_FEEDER_CAPACITY, occupied: false, sequence: 0, droppedAt: null, hayLevel: 1 }));

  private readonly owner: VillaFeederOwner;
  constructor(storage: Store | null = browserStore(), host: VillaFeederOwnerHost | null | undefined = browserVillaFeederHost(storage, VILLA_FEEDER_STORAGE_KEY)) {
    this.store = storage;
    this.owner = new VillaFeederOwner(storage && host || undefined, () => this.resync(), () => this.sync(), () => {
      if (this.store) { this.store = null; this.version++; }
    });
    this.sync(); // Read an existing serving, including for a private session; never spend anything on entry.
    if (host === null) this.owner.privateOnly();
    this.derive();
  }
  get writable() { return this.owner.writable; }
  setForeground(on: boolean): void { this.owner.setForeground(on); }
  dispose(): void { this.owner.dispose(); }
  // A change of foreground owner resets sampling and animation, even when
  // the inventory is unchanged. Only ledger changes invalidate the 3D frame.
  get revision() { return this.version + this.epoch; }
  get ledgerRevision() { return this.version; }
  get enabled() { return this.saved.enabled; }
  get presentationEpoch() { return this.epoch; }
  /** Civil sample used to invalidate the slow hay-settling visual; never an animation delta. */
  get sampledMinute() { return this.civil; }
  /** Soft restart/hidden/overlay boundary, including a return one minute later with the same clock token.
   * Forget the sampling and animation epochs, never the settings, food, last serving or handled days. */
  resync(): void {
    this.sync(); this.cursor = null; this.civil = null; this.epoch++;
    for (const r of this.readings) { r.sequence = 0; r.droppedAt = null; }
  }
  private derive() {
    sites.forEach((site, i) => {
      const tray = this.saved.tray[i], reading = this.readings[i];
      reading.stock = this.saved.stock[i]; reading.occupied = tray !== null;
      if (tray === null) this.meals[i] = null;
      else if (this.meals[i]?.token !== tray) this.meals[i] = { ...site.bowl, token: tray };
      if (site.hay) {
        // A re-issued grazing offer has a different token even if an old animal route survives a save.
        const token = this.saved.hay[this.hayIndex(site.id)] ?? Number.MIN_SAFE_INTEGER;
        if (this.racks[i]?.token !== token) this.racks[i] = { ...site.hay, token };
      }
    });
  }
  private sync() {
    if (!this.store) return;
    try {
      const raw = this.store.getItem(VILLA_FEEDER_STORAGE_KEY);
      if (raw === this.raw) return;
      this.raw = raw;
      const saved = raw && restore(raw);
      if (saved) {
        // A different tab's schedule edit/toggle is not a natural sweep through our stale minute.
        if (saved.enabled !== this.enabled || saved.times.some((m,j) => m !== this.saved.times[j])) this.cursor = null;
        this.saved = saved; this.derive(); this.version++;
      }
    } catch { this.owner.privateOnly(); }
  }
  private save() {
    this.version++; this.derive();
    if (!this.store) return;
    // One key: reserve the meal, debit the bin, fill the actual assigned tray and log the delivery
    // together. A subsequent same-origin instance reads the latest record before each mutation.
    try { this.raw = encode(this.saved); this.store.setItem(VILLA_FEEDER_STORAGE_KEY, this.raw); }
    catch { this.owner.privateOnly(); } // Release promptly; keep this page's food and settings in private memory.
  }
  private hayIndex(id: VillaPetId) { return id === 'rabbit-female' ? 1 : 0; }
  private minutesSinceHay(id: VillaPetId) {
    const last = this.saved.hay[this.hayIndex(id)];
    return last === null ? Infinity : this.civil === null ? 0 : Math.max(0, this.civil - last);
  }

  advance(clock: VillaLifeMoment, timeSeconds?: number): void {
    if (!clockValid(clock)) { this.cursor = null; this.civil = null; return; }
    const now = stamp(clock.dayKey, clock.minute);
    if (this.cursor && now === this.civil && this.cursor.mode === clock.mode && this.cursor.discontinuity === clock.discontinuity) return;
    this.sync(); // At most once per changed local minute/explicit re-anchor during idle gameplay.
    const prev = this.cursor;
    const step = prev && prev.mode === clock.mode && prev.discontinuity === clock.discontinuity ? now - stamp(prev.dayKey, prev.minute) : 0;
    this.cursor = { mode: clock.mode, minute: clock.minute, dayKey: clock.dayKey, discontinuity: clock.discontinuity }; this.civil = now;
    if (!this.writable) return; // Spectators can inspect the civil clock, but never retire or deliver a slot.
    const continuous = step > 0 && step <= MAX_STEP;
    let changed = false;
    // At most MAX_STEP minute labels; respect chronological order even for customized 23:59 + 00:00.
    // Distinct species may share a time. Slot identity is its immutable default-table INDEX, not HH:MM.
    for (let due = continuous ? now - step + 1 : now; due <= now; due++) {
      const day = Math.floor(due / DAY), minute = due - day * DAY;
      for (const [j, meal] of VILLA_FEEDER_SCHEDULE.entries()) {
        if (this.saved.times[j] !== minute || (this.saved.through[j] !== null && day <= this.saved.through[j]!)
          || (this.skippedAnchor[j] !== null && day <= this.skippedAnchor[j]!)) continue;
        if (!continuous) { this.skippedAnchor[j] = day; this.version++; continue; }
        this.saved.through[j] = day; changed = true;
        if (!this.saved.enabled) continue;
        let portions = 0;
        sites.forEach((s, i) => {
          if (s.kind !== meal.kind || this.saved.stock[i] === 0 || this.saved.tray[i] !== null) return;
          this.saved.stock[i]--; this.saved.tray[i] = stamp(day, j); portions++;
          this.readings[i].sequence++; this.readings[i].droppedAt = typeof timeSeconds === 'number' && Number.isFinite(timeSeconds) ? timeSeconds : null;
        });
        if (portions) this.saved.last = { dayKey: clock.dayKey, minute: clock.minute, scheduledMinute: minute, kind: meal.kind, portions };
      }
    }
    if (changed) this.save();
  }
  setEnabled(enabled: boolean): void {
    if (!this.writable) return;
    this.sync();
    if (this.saved.enabled === enabled) return;
    this.saved.enabled = enabled; this.cursor = null; this.save(); // Never fill on re-enable. Existing servings remain edible.
  }
  /** Stable slots: a species' first meal remains earlier than its second. A move to now/the past
   * is skipped today, and moving today's spent slot to a later time cannot unlock it. */
  setMealTime(j: number, minute: number): boolean {
    if (!this.writable) return false;
    this.sync();
    if (!integer(j, 0, VILLA_FEEDER_SCHEDULE.length - 1) || !minuteValid(minute) || minute === this.saved.times[j]) return false;
    const times = [...this.saved.times]; times[j] = minute;
    if (!usableTimes(times)) return false;
    this.saved.times = times;
    if (this.civil !== null) {
      const day = Math.floor(this.civil / DAY);
      if (minute <= this.civil - day * DAY) this.saved.through[j] = Math.max(this.saved.through[j] ?? day, day);
    }
    this.save(); return true;
  }
  refill(): boolean {
    if (!this.writable) return false;
    this.sync();
    if (this.saved.stock.every(q => q === VILLA_FEEDER_CAPACITY)) return false;
    this.saved.stock.fill(VILLA_FEEDER_CAPACITY); this.save(); return true; // Not a missed-meal or manual feeding action.
  }
  offer(id: VillaPetId, allowHay = false): VillaPetMealOffer | null {
    if (!this.writable) return null; // Observe filled dishes, not a second group of pets consuming them.
    const i = index[id];
    return this.meals[i] ?? (allowHay && this.civil !== null && this.racks[i] && this.minutesSinceHay(id) >= GRAZE_INTERVAL ? this.racks[i] : null);
  }
  /** Called by pet navigation AFTER reaching/turning/chewing at the indicated receiver, never by dispatch. */
  take(id: VillaPetId, offered: VillaPetMealOffer): boolean {
    if (!this.writable) return false; // Even a valid offer captured BEFORE revocation cannot spend here.
    this.sync();
    const actual = this.offer(id, offered.food === 'hay');
    if (!actual || actual.token !== offered.token || actual.food !== offered.food || actual.x !== offered.x || actual.z !== offered.z) return false;
    if (actual.food === 'hay') this.saved.hay[this.hayIndex(id)] = this.civil;
    else this.saved.tray[index[id]] = null;
    this.save(); return true;
  }
  /** Borrowed, not a snapshot. No allocations or storage reads on a 3D redraw. A bitten front bundle
   * stays visibly stocked while the reserve settles down the sloped rack; the rack is never empty. */
  station(id: VillaPetId): Readonly<Reading> {
    const reading = this.readings[index[id]];
    if (sites[index[id]].hay) reading.hayLevel = .72 + .28 * Math.min(1, this.minutesSinceHay(id) / GRAZE_INTERVAL);
    return reading;
  }
  snapshot(clock: VillaLifeMoment | null = this.cursor) {
    const schedule: readonly VillaFeederMeal[] = VILLA_FEEDER_SCHEDULE.map((s,j) => ({ kind:s.kind, minute:this.saved.times[j] }));
    let next: Next | null = null;
    if (this.enabled && clock && clockValid(clock)) {
      for (const [j, meal] of schedule.entries()) {
        const through = Math.max(this.saved.through[j] ?? -Infinity, this.skippedAnchor[j] ?? -Infinity);
        const day = Math.max(clock.dayKey + Number(meal.minute <= clock.minute), through + 1);
        if (dayValid(day) && (!next || stamp(day, meal.minute) < stamp(next.dayKey, next.minute))) next = { ...meal, dayKey: day };
      }
    }
    const stocks = {} as Record<VillaPetId, number>, bowls = {} as Record<VillaPetId, boolean>;
    sites.forEach((s, i) => { stocks[s.id] = this.saved.stock[i]; bowls[s.id] = this.saved.tray[i] !== null; });
    return { enabled: this.enabled, revision: this.revision, persistent: !!this.store, careRole: this.owner.role, writable: this.writable, capacity: VILLA_FEEDER_CAPACITY,
      schedule, next, last: this.saved.last && { ...this.saved.last }, stocks, bowls };
  }
}
