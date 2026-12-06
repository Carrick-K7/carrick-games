import type { VillaLifeMoment } from './villaHouseClock.js';
import { residentLegLengths, type ResidentClipName } from './villaResidentModel.js';
import type { ResidentSpec } from './villaResidentData.js';
import type { VillaCollider, VillaPosition } from './villaWorld.js';
import {
  VILLA_RESIDENT_IDS, VILLA_RESIDENT_PLACES, VILLA_RESIDENT_SCHEDULE, VILLA_RESIDENT_SEAT_SHIFT,
  villaResidentSeatPoints, villaResidentSlotIndex,
  type VillaResidentActivity, type VillaResidentId, type VillaResidentPlace, type VillaResidentPlaceId,
} from './villaResidentDailyLife.js';
import { forgetVillaResidentRoutes, villaResidentPath, villaResidentRoute } from './villaResidentRoutes.js';

/** The two optional residents: what the house clock asks of them, the walks between places,
 *  and which of them (if any) the player currently is. Nothing here touches the GPU: the
 *  scene owns geometry and reads this state, and a disabled feature never advances at all. */

export const VILLA_RESIDENTS_STORAGE = 'carrick:villa:residents:v1';
/** Walk-clip playback; metres per second is the generated stride times this rate. */
export const RESIDENT_WALK_RATE = 1.1;
export const RESIDENT_TURN_RATE = 5;
export const RESIDENT_TURN_CLIP_ANGLE = 1.2;
export const RESIDENT_WAVE_RANGE = 2.4;
export const RESIDENT_WAVE_COOLDOWN = 25;
export const RESIDENT_OBSTACLE_RADIUS = 0.3;
export const RESIDENT_OBSTACLE_HEIGHT = 1.7;
/** Standing up is the sit clip played backwards, so both use this same slide window. */
export const RESIDENT_SIT_SLIDE_SECONDS = 0.6;
const ROUTE_RETRY_SECONDS = 3, ROUTE_STUCK_AFTER = 3, DEFAULT_THIGH = 0.4;

export type VillaResidentPhase = 'idle' | 'walk' | 'turn' | 'sit' | 'seated' | 'stand' | 'wave';
export type VillaResidentControl = 'none' | VillaResidentId;

export interface VillaResidentMetrics { stride: number; seatHeight: number; thigh: number; sitSeconds: number; turnSeconds: number; walkSeconds: number; waveSeconds: number }

export interface VillaResident extends VillaPosition {
  id: VillaResidentId;
  /** Model yaw: the body faces (sin yaw, cos yaw). */
  yaw: number;
  phase: VillaResidentPhase;
  /** The slot being served and the place/activity it asks for. */
  slot: number; place: VillaResidentPlaceId; activity: VillaResidentActivity;
  /** The place the body is physically at, or sitting into; null while it is on its way. */
  at: VillaResidentPlaceId | null;
  /** Remaining hops (node chain plus the last short hop to the standing spot) and the validated polyline of the current one. */
  route: VillaPosition[]; path: VillaPosition[]; pathLength: number; travelled: number;
  turnFrom: number; turnTo: number; turnSeconds: number; turnThen: 'walk' | 'sit' | 'idle';
  /** 0 on the spot in front of the seat, 1 fully seated. */
  slide: number;
  clip: ResidentClipName; clipTime: number;
  retry: number; failures: number; stuck: boolean; waveCooldown: number;
}

export interface VillaResidentsState {
  enabled: boolean;
  /** Who the player is: nobody (an ordinary visitor), or one resident whose body is then not drawn. */
  controlled: VillaResidentControl;
  residents: VillaResident[];
  time: number;
  /** Filled from the generated data when it is loaded; a resident without metrics never moves. */
  metrics: Partial<Record<VillaResidentId, VillaResidentMetrics>>;
  /** Vehicle-only boxes, one per resident; the scene pushes these into its live obstacle lists. */
  obstacles: VillaCollider[];
  failures: number;
}

const turnDelta = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const ease = (t: number) => t * t * (3 - 2 * t);
const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));
const shiftOf = (place: VillaResidentPlace, id: VillaResidentId) => VILLA_RESIDENT_SEAT_SHIFT[place.id]?.[id] ?? 0;
const activityClip = (activity: VillaResidentActivity): ResidentClipName => activity === 'tea' ? 'tea' : activity === 'read' ? 'read' : 'idle';

function polylineLength(path: readonly VillaPosition[]): number {
  let length = 0;
  for (let i = 1; i < path.length; i++) length += Math.hypot(path[i]!.x - path[i - 1]!.x, path[i]!.z - path[i - 1]!.z);
  return length;
}

/** A NEW house starts with both residents already where the clock says they should be. Advancing an
 *  existing house never calls this: even an explicit clock jump has to walk the real distance. */
export function createVillaResidents(clock?: VillaLifeMoment): VillaResidentsState {
  const minute = clock?.minute ?? 0;
  return {
    enabled: false, controlled: 'none', time: 0, metrics: {}, failures: 0,
    obstacles: VILLA_RESIDENT_IDS.map(() => ({ minX: 0, maxX: 0, minZ: 0, maxZ: 0, minY: -1000, maxY: -1000 })),
    residents: VILLA_RESIDENT_IDS.map(id => {
      const slot = villaResidentSlotIndex(id, minute), entry = VILLA_RESIDENT_SCHEDULE[id][slot]!, place = VILLA_RESIDENT_PLACES[entry.place];
      const seat = place.kind === 'seat';
      const spot = seat ? villaResidentSeatPoints(place, DEFAULT_THIGH, shiftOf(place, id)).hip : { x: place.x, y: place.y, z: place.z };
      return { id, x: spot.x, y: spot.y, z: spot.z, yaw: place.yaw, phase: seat ? 'seated' : 'idle', slot, place: place.id, activity: entry.activity, at: place.id,
        route: [], path: [], pathLength: 0, travelled: 0, turnFrom: place.yaw, turnTo: place.yaw, turnSeconds: 0, turnThen: 'idle',
        slide: seat ? 1 : 0, clip: seat ? activityClip(entry.activity) : 'idle', clipTime: 0, retry: 0, failures: 0, stuck: false, waveCooldown: 6 };
    }),
  };
}

/** Clip timings and leg lengths come from the decoded data, never from a duplicated table. */
export function attachVillaResidentMetrics(state: VillaResidentsState, specs: readonly ResidentSpec[]): void {
  for (const spec of specs) {
    const seconds = (name: ResidentClipName, loop: boolean) => {
      const clip = spec.clips.find(item => item.name === name);
      if (!clip) throw new Error(`Resident ${spec.id}: no ${name} clip`);
      return Math.max(1e-3, (loop ? clip.frames : clip.frames - 1) / clip.fps);
    };
    state.metrics[spec.id] = { stride: spec.stride, seatHeight: spec.seatHeight, thigh: residentLegLengths(spec).thigh,
      sitSeconds: seconds('sit', false), turnSeconds: seconds('turn', false), walkSeconds: seconds('walk', true), waveSeconds: seconds('wave', false) };
  }
  for (const r of state.residents) {
    // Whoever was already seated moves onto the cushion its own legs fit.
    const thigh = state.metrics[r.id]?.thigh;
    if (!thigh || r.phase !== 'seated' || !r.at) continue;
    const hip = villaResidentSeatPoints(VILLA_RESIDENT_PLACES[r.at], thigh, shiftOf(VILLA_RESIDENT_PLACES[r.at], r.id)).hip;
    r.x = hip.x; r.z = hip.z;
  }
}

function park(r: VillaResident): void {
  r.phase = 'idle'; r.at = null; r.route = []; r.path = []; r.pathLength = 0; r.travelled = 0; r.slide = 0;
  r.clip = 'idle'; r.clipTime = 0; r.retry = 0; r.failures = 0; r.stuck = false;
}

function failRoute(r: VillaResident, state: VillaResidentsState, colliders: readonly VillaCollider[]): void {
  r.failures++; state.failures++;
  r.route = []; r.path = []; r.phase = 'idle'; r.clip = 'idle'; r.clipTime = 0;
  // A door that closed or a chair that moved invalidates every remembered hop; a place that cannot
  // be reached at all stops being retried until the schedule asks for somewhere else.
  forgetVillaResidentRoutes(colliders);
  if (r.failures >= ROUTE_STUCK_AFTER) { r.stuck = true; r.retry = 0; } else r.retry = ROUTE_RETRY_SECONDS * r.failures;
}

function beginTurn(r: VillaResident, to: number, then: 'walk' | 'sit' | 'idle', metrics: VillaResidentMetrics): void {
  const delta = turnDelta(r.yaw, to), stepping = Math.abs(delta) > RESIDENT_TURN_CLIP_ANGLE;
  r.phase = 'turn'; r.turnFrom = r.yaw; r.turnTo = r.yaw + delta; r.turnThen = then;
  r.clip = stepping ? 'turn' : 'idle'; r.clipTime = 0;
  r.turnSeconds = stepping ? metrics.turnSeconds : Math.max(0.1, Math.abs(delta) / RESIDENT_TURN_RATE);
}

function startHop(r: VillaResident, colliders: readonly VillaCollider[], metrics: VillaResidentMetrics): boolean {
  const next = r.route[0];
  if (!next) return false;
  const path = villaResidentPath(r, next.x, next.z, colliders);
  if (!path) return false;
  r.path = path; r.pathLength = polylineLength(path); r.travelled = 0; r.clip = 'walk'; r.clipTime = 0;
  const heading = Math.atan2(next.x - r.x, next.z - r.z);
  if (r.pathLength > 1e-6 && Math.abs(turnDelta(r.yaw, heading)) > RESIDENT_TURN_CLIP_ANGLE) beginTurn(r, heading, 'walk', metrics);
  else r.phase = 'walk';
  return true;
}

function plan(r: VillaResident, state: VillaResidentsState, colliders: readonly VillaCollider[], place: VillaResidentPlace, metrics: VillaResidentMetrics): void {
  const last = place.kind === 'seat' ? villaResidentSeatPoints(place, metrics.thigh, shiftOf(place, r.id)).stand : { x: place.x, y: place.y, z: place.z };
  if (Math.abs(r.y - last.y) < 0.3 && Math.hypot(r.x - last.x, r.z - last.z) < 0.06) { r.route = []; r.at = place.id; beginTurn(r, place.yaw, place.kind === 'seat' ? 'sit' : 'idle', metrics); return; }
  const chain = villaResidentRoute(r, place.node, colliders);
  if (!chain) { failRoute(r, state, colliders); return; }
  r.route = [...chain, last];
  if (!startHop(r, colliders, metrics)) failRoute(r, state, colliders);
}

function walkStep(r: VillaResident, state: VillaResidentsState, h: number, colliders: readonly VillaCollider[], place: VillaResidentPlace, metrics: VillaResidentMetrics): void {
  r.travelled += metrics.stride * RESIDENT_WALK_RATE / metrics.walkSeconds * h; r.clipTime += h * RESIDENT_WALK_RATE;
  let remaining = r.travelled, heading = r.yaw;
  for (let i = 1; i < r.path.length; i++) {
    const a = r.path[i - 1]!, b = r.path[i]!, d = Math.hypot(b.x - a.x, b.z - a.z);
    if (remaining <= d || i === r.path.length - 1) {
      const t = d > 1e-9 ? Math.min(1, remaining / d) : 1;
      r.x = a.x + (b.x - a.x) * t; r.z = a.z + (b.z - a.z) * t; r.y = a.y + (b.y - a.y) * t;
      if (d > 1e-6) heading = Math.atan2(b.x - a.x, b.z - a.z);
      break;
    }
    remaining -= d;
  }
  r.yaw += clamp(turnDelta(r.yaw, heading), RESIDENT_TURN_RATE * h);
  if (r.travelled < r.pathLength) return;
  r.route.shift(); r.path = []; r.travelled = 0;
  if (r.route.length) { if (!startHop(r, colliders, metrics)) failRoute(r, state, colliders); return; }
  r.at = place.id;
  beginTurn(r, place.yaw, place.kind === 'seat' ? 'sit' : 'idle', metrics);
}

function seatStep(r: VillaResident, h: number, metrics: VillaResidentMetrics, standing: boolean): void {
  const place = VILLA_RESIDENT_PLACES[r.at!], points = villaResidentSeatPoints(place, metrics.thigh, shiftOf(place, r.id));
  r.clip = 'sit'; r.clipTime += h;
  // Sitting slides the root back during the first moments; standing up is the same motion in reverse.
  const seconds = standing ? metrics.sitSeconds - r.clipTime : r.clipTime;
  r.slide = ease(Math.max(0, Math.min(1, seconds / RESIDENT_SIT_SLIDE_SECONDS)));
  r.x = points.stand.x + (points.hip.x - points.stand.x) * r.slide; r.z = points.stand.z + (points.hip.z - points.stand.z) * r.slide; r.y = place.y;
  if (r.clipTime < metrics.sitSeconds) return;
  if (standing) { park(r); r.at = null; r.yaw = place.yaw; return; }
  r.phase = 'seated'; r.slide = 1; r.clip = activityClip(r.activity); r.clipTime = 0;
}

function waveStep(r: VillaResident, h: number, visitor: VillaPosition | null, metrics: VillaResidentMetrics): void {
  r.clipTime += h;
  if (visitor) r.yaw += clamp(turnDelta(r.yaw, Math.atan2(visitor.x - r.x, visitor.z - r.z)), RESIDENT_TURN_RATE * 0.5 * h);
  if (r.clipTime < metrics.waveSeconds) return;
  r.phase = 'idle'; r.clip = 'idle'; r.clipTime = 0; r.waveCooldown = RESIDENT_WAVE_COOLDOWN;
}

function greet(r: VillaResident, visitor: VillaPosition | null): boolean {
  if (!visitor || r.waveCooldown > 0 || Math.abs(visitor.y - r.y) > 0.6 || Math.hypot(visitor.x - r.x, visitor.z - r.z) > RESIDENT_WAVE_RANGE) return false;
  r.phase = 'wave'; r.clip = 'wave'; r.clipTime = 0;
  return true;
}

function stepResident(r: VillaResident, state: VillaResidentsState, h: number, colliders: readonly VillaCollider[], clock: VillaLifeMoment, visitor: VillaPosition | null): void {
  const metrics = state.metrics[r.id];
  if (!metrics) return;
  r.waveCooldown = Math.max(0, r.waveCooldown - h); r.retry = Math.max(0, r.retry - h);
  const slot = villaResidentSlotIndex(r.id, clock.minute), entry = VILLA_RESIDENT_SCHEDULE[r.id][slot]!, place = VILLA_RESIDENT_PLACES[entry.place];
  if (slot !== r.slot) {
    // A new slot means a new place. Already sitting on that very seat, only the activity changes.
    const sameSeat = r.at === place.id && r.phase === 'seated';
    r.slot = slot; r.place = place.id; r.activity = entry.activity; r.failures = 0; r.stuck = false;
    if (sameSeat) r.clip = activityClip(entry.activity);
  }
  if (r.at === place.id && r.phase === 'seated') { r.clipTime += h; return; }
  if (r.at === place.id && r.phase === 'idle' && place.kind === 'stand') {
    r.clipTime += h;
    if (!greet(r, visitor)) return;
  }
  switch (r.phase) {
    case 'sit': seatStep(r, h, metrics, false); break;
    case 'seated': r.phase = 'stand'; r.clipTime = 0; break;
    case 'stand': seatStep(r, h, metrics, true); break;
    case 'walk': walkStep(r, state, h, colliders, place, metrics); break;
    case 'turn': {
      r.clipTime += h;
      const t = Math.min(1, r.clipTime / r.turnSeconds);
      r.yaw = r.turnFrom + (r.turnTo - r.turnFrom) * ease(t);
      if (t < 1) break;
      r.yaw = r.turnTo;
      if (r.turnThen === 'walk') { r.phase = 'walk'; r.clip = 'walk'; r.clipTime = 0; }
      else if (r.turnThen === 'sit') { r.phase = 'sit'; r.clip = 'sit'; r.clipTime = 0; r.slide = 0; }
      else { r.phase = 'idle'; r.clip = 'idle'; r.clipTime = 0; }
      break;
    }
    case 'wave': waveStep(r, h, visitor, metrics); break;
    default:
      // Standing somewhere that is not the slot's place: wait out a retry, then plan again.
      r.clipTime += h;
      if (!r.stuck && r.retry === 0) plan(r, state, colliders, place, metrics);
      else greet(r, visitor);
  }
}

/** Seconds, deterministic for identical calls. At most two seconds are simulated per call in
 *  <=1/30 s steps, so a suspended tab never replays a backlog of walking. */
export function advanceVillaResidents(state: VillaResidentsState, dt: number, colliders: readonly VillaCollider[], clock: VillaLifeMoment, visitor?: VillaPosition | null): void {
  if (!state.enabled || !Number.isFinite(dt) || dt <= 0) return;
  const elapsed = Math.min(dt, 2), steps = Math.ceil(elapsed * 30), h = elapsed / steps;
  for (let i = 0; i < steps; i++) {
    state.time += h;
    for (const r of state.residents) if (state.controlled !== r.id) stepResident(r, state, h, colliders, clock, visitor ?? null);
  }
  syncResidentObstacles(state);
}

/** Vehicle-only boxes. The resident the player is never gets one, so a car cannot be blocked by its own driver. */
export function syncResidentObstacles(state: VillaResidentsState): void {
  state.residents.forEach((r, i) => {
    const c = state.obstacles[i]!, radius = RESIDENT_OBSTACLE_RADIUS;
    if (state.controlled === r.id) { c.minX = c.maxX = r.x; c.minZ = c.maxZ = r.z; c.minY = c.maxY = -1000; return; }
    c.minX = r.x - radius; c.maxX = r.x + radius; c.minZ = r.z - radius; c.maxZ = r.z + radius; c.minY = r.y; c.maxY = r.y + RESIDENT_OBSTACLE_HEIGHT;
  });
}

/** The player becomes `id`. Returns where the walker starts: a sitter is taken over on the free
 *  spot in front of its seat, never from inside the cushion. Whoever was played before resumes its day. */
export function takeVillaResident(state: VillaResidentsState, id: VillaResidentId): { position: VillaPosition; yaw: number } | null {
  const target = state.residents.find(r => r.id === id), metrics = state.metrics[id];
  if (!state.enabled || !target) return null;
  let position = { x: target.x, y: target.y, z: target.z }, yaw = target.yaw;
  if (metrics && target.slide > 0.01 && target.at) {
    const place = VILLA_RESIDENT_PLACES[target.at];
    position = { ...villaResidentSeatPoints(place, metrics.thigh, shiftOf(place, id)).stand }; yaw = place.yaw;
  }
  for (const r of state.residents) if (r.id === state.controlled || r.id === id) park(r);
  state.controlled = id;
  return { position, yaw };
}

/** While played, the resident's body is exactly where the walker is. */
export function syncControlledResident(state: VillaResidentsState, position: VillaPosition, yaw: number): void {
  const r = state.residents.find(item => item.id === state.controlled);
  if (!r || ![position.x, position.y, position.z, yaw].every(Number.isFinite)) return;
  r.x = position.x; r.y = position.y; r.z = position.z; r.yaw = yaw;
}

/** The player becomes an ordinary visitor again; the resident carries on from where the walker stands. */
export function releaseVillaResident(state: VillaResidentsState, position: VillaPosition, yaw: number, minute: number): void {
  const r = state.residents.find(item => item.id === state.controlled);
  state.controlled = 'none';
  if (!r) return;
  park(r);
  r.x = position.x; r.y = position.y; r.z = position.z; r.yaw = yaw;
  r.slot = villaResidentSlotIndex(r.id, minute);
  const entry = VILLA_RESIDENT_SCHEDULE[r.id][r.slot]!;
  r.place = entry.place; r.activity = entry.activity;
}

export interface VillaResidentsPreference { enabled: boolean; controlled: VillaResidentControl }

/** Missing, malformed or foreign storage can never turn the feature on: v1 ships switched off. */
export function decodeVillaResidentsPreference(saved: string | null | undefined): VillaResidentsPreference {
  const fallback: VillaResidentsPreference = { enabled: false, controlled: 'none' };
  if (!saved || saved.length > 128) return fallback;
  try {
    const p = JSON.parse(saved);
    if (!p || p.v !== 1 || typeof p.enabled !== 'boolean') return fallback;
    return { enabled: p.enabled, controlled: p.controlled === 'huhu' || p.controlled === 'jiujiu' ? p.controlled : 'none' };
  } catch { return fallback; }
}

export function encodeVillaResidentsPreference(preference: VillaResidentsPreference): string {
  return JSON.stringify({ v: 1, enabled: preference.enabled, controlled: preference.controlled });
}
