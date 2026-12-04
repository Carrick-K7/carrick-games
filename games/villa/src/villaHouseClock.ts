/** The house clock is separate from simulation time. It never times a door, jump,
 * steeping timer or audio cue. Meals and rest read this same civil minute. */
export type VillaClockMode = 'real' | 'custom';
export type VillaTimeOfDay = 'day' | 'evening' | 'night';
export interface VillaLifeMoment {
  mode: VillaClockMode;
  /** Serial number of the LOCAL calendar date, not the UTC date of this instant. */
  dayKey: number;
  minute: number;
  /** Commands/resumes/jumps are not natural passages over scheduled meals. */
  discontinuity: number;
}
export interface VillaHouseClock extends VillaLifeMoment {
  customMinute: number;
  /** Only foreground simulation seconds accrue on the custom clock. */
  remainder: number;
  lastWallMs: number;
  epochMinute: number;
  offset: number;
  resync: boolean;
}
export const VILLA_CLOCK_STORAGE = 'carrick:villa:house-clock:v1';
export const VILLA_CLOCK_PRESETS: Readonly<Record<VillaTimeOfDay, number>> = { day: 720, evening: 1080, night: 1320 };
const DAY = 1440, MINUTE_MS = 60_000;
export function validVillaMinute(v: unknown): v is number { return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < DAY; }
export function villaTimeInput(minute: number): string {
  if (!validVillaMinute(minute)) return '';
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}
export function villaMinuteFromInput(text: string): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(text); return m ? +m[1]! * 60 + +m[2]! : null;
}
const validWall = (ms: number) => Number.isFinite(ms) && Math.abs(ms) <= 8.64e15;
function localCivil(ms: number) {
  // Project an instant with the DEVICE's timezone rules (including DST). UTC
  // only numbers the already-read Y/M/D; it never chooses the house hour or
  // divides local-midnight instants by an assumed 24-hour day. No geolocation.
  const local = new Date(ms), day = new Date(0);
  day.setUTCFullYear(local.getFullYear(), local.getMonth(), local.getDate());
  return { dayKey: Math.floor(day.getTime() / 86_400_000), minute: local.getHours() * 60 + local.getMinutes(), offset: local.getTimezoneOffset() };
}
export function createVillaHouseClock(now = Date.now(), saved?: string | null): VillaHouseClock {
  const ms = validWall(now) ? now : 0, wall = localCivil(ms);
  let mode: VillaClockMode = 'real', customMinute = VILLA_CLOCK_PRESETS.evening;
  if (saved && saved.length <= 128) try {
    const p = JSON.parse(saved);
    if (p?.v === 1 && (p.mode === 'real' || p.mode === 'custom') && validVillaMinute(p.minute)) { mode = p.mode; customMinute = p.minute; }
  } catch { /* A malformed preference cannot prevent entering the house. */ }
  return { ...wall, mode, minute: mode === 'real' ? wall.minute : customMinute, discontinuity: 0,
    customMinute, remainder: 0, lastWallMs: ms, epochMinute: Math.floor(ms / MINUTE_MS), resync: false };
}
export function encodeVillaClockPreference(c: VillaHouseClock) {
  return JSON.stringify({ v: 1, mode: c.mode, minute: c.customMinute });
}
export function customVillaTime(c: VillaHouseClock, minute: number, now = c.lastWallMs): boolean {
  if (!validVillaMinute(minute) || !validWall(now) || (c.mode === 'custom' && c.minute === minute)) return false;
  // Picking an earlier/later hour is not travelling to another calendar day.
  // Repeatedly choosing 23:59 must not derive a fresh day of rations each time.
  c.dayKey = localCivil(now).dayKey; c.lastWallMs = now;
  c.mode = 'custom'; c.minute = c.customMinute = minute; c.remainder = 0; c.discontinuity++;
  return true;
}
export function changeVillaClockMode(c: VillaHouseClock, mode: VillaClockMode, now = Date.now()): boolean {
  if (mode === c.mode || (mode !== 'real' && mode !== 'custom') || !validWall(now)) return false;
  if (mode === 'custom') return customVillaTime(c, c.customMinute, now);
  Object.assign(c, localCivil(now)); c.lastWallMs = now; c.epochMinute = Math.floor(now / MINUTE_MS);
  c.mode = 'real'; c.remainder = 0; c.resync = false; c.discontinuity++;
  return true;
}
/** True only for a changed civil minute/date or a new discontinuity. A cached
 * frame or a second camera never advances this clock. Call once on active update. */
export function advanceVillaHouseClock(c: VillaHouseClock, dt: number, now = Date.now()): boolean {
  if (!(Number.isFinite(dt) && dt > 0) || !validWall(now)) return false;
  const interrupted = c.resync || now < c.lastWallMs - 1000 || now - c.lastWallMs > 10_000;
  c.lastWallMs = now; c.resync = false;
  if (c.mode === 'custom') {
    if (interrupted) c.discontinuity++;
    // Never simulate a suspended tab's missed hours. The game supplies its own
    // bounded step; also protect callers recovering from an unbounded delta.
    c.remainder += Math.min(dt, .25);
    if (c.remainder + 1e-8 < 60) return interrupted;
    c.remainder = Math.max(0, c.remainder - 60);
    if (++c.minute === DAY) { c.minute = 0; c.dayKey++; }
    c.customMinute = c.minute; return true;
  }
  const epochMinute = Math.floor(now / MINUTE_MS);
  if (!interrupted && epochMinute === c.epochMinute) return false;
  const wall = localCivil(now), span = (wall.dayKey - c.dayKey) * DAY + wall.minute - c.minute;
  if (interrupted || span < 0 || span > 1 || c.offset !== wall.offset) c.discontinuity++;
  Object.assign(c, wall); c.epochMinute = epochMinute; return true;
}
export function villaDayPart(minute: number): VillaTimeOfDay | 'dawn' {
  if (minute < 300 || minute >= 1260) return 'night';
  if (minute < 450) return 'dawn';
  return minute < 990 ? 'day' : 'evening';
}
export function villaClockScene(minute: number): VillaTimeOfDay {
  const phase = villaDayPart(minute); return phase === 'dawn' ? 'day' : phase;
}
/** Lighting knots are local civil time, not a latitude or a claim to astronomical
 * sunrise. The same endpoints preserve the original manual day/evening/night. */
export function villaClockDarkness(minute: number): number {
  const mix = (a:number,b:number,x:number,y:number) => { const t=(minute-a)/(b-a);return x+(y-x)*t*t*(3-2*t); };
  if (minute <= 300 || minute >= 1260) return 1;
  if (minute < 370) return mix(300,370,1,.43);
  if (minute < 450) return mix(370,450,.43,0);
  if (minute <= 990) return 0;
  if (minute < 1080) return mix(990,1080,0,.43);
  return mix(1080,1260,.43,1);
}
