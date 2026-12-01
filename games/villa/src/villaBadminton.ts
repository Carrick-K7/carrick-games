import type { VillaPosition } from './villaWorld.js';
import { VILLA_BADMINTON as B, villaBadmintonContains, villaBadmintonNearRack, villaBadmintonNetTop, villaBadmintonServiceBox } from './villaBadmintonLayout.js';
export * from './villaBadmintonLayout.js';

type Phase = 'idle' | 'ready' | 'outbound' | 'inbound' | 'down';
type Fault = 'net' | 'wide' | 'landed';
type Event = 'none' | 'take' | 'serve' | 'feed' | 'return' | 'swing' | 'miss' | 'retrieve' | 'leave';
export interface VillaBadmintonState {
  phase: Phase; shuttle: VillaPosition; velocity: VillaPosition; receive: VillaPosition; contact: VillaPosition;
  heading: number; trainerZ: number; aimZ: number; trainerSwing: number; swing: number; buffer: number;
  /** Signed serve lane; the first delivery is to that side, later deliveries make the player move. */
  side: number; feeds: number; playedReturn: boolean; fault: Fault | null;
  rally: number; lastRally: number; best: number; misses: number; shot: 'serve' | 'drive' | 'lift'; event: Event; sequence: number;
}
const zero = () => ({ x: 0, y: 0, z: 0 });
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
const assign = (p: VillaPosition, x: number, y: number, z: number) => { p.x = x; p.y = y; p.z = z; };
const signal = (s: VillaBadmintonState, event: Event) => { s.event = event; s.sequence++; };
export const VILLA_BADMINTON_STROKE_TIME = .34;
export function createVillaBadminton(): VillaBadmintonState {
  return { phase: 'idle', shuttle: { ...B.rack }, velocity: zero(), receive: { ...B.serve }, contact: zero(), heading: Math.PI / 2,
    trainerZ: B.centre.z, aimZ: B.centre.z, trainerSwing: 0, swing: 0, buffer: 0, side: 1, feeds: 0, playedReturn: false,
    fault: null, rally: 0, lastRally: 0, best: 0, misses: 0, shot: 'serve', event: 'none', sequence: 0 };
}
export function leaveVillaBadminton(s: VillaBadmintonState): void {
  if (s.phase === 'idle') return;
  s.phase = 'idle'; s.lastRally = s.rally || s.lastRally; s.rally = s.feeds = s.buffer = s.swing = s.trainerSwing = 0;
  s.fault = null; s.playedReturn = false; Object.assign(s.shuttle, B.rack); assign(s.velocity, 0, 0, 0); signal(s, 'leave');
}
const facesNet = (yaw: number) => Math.sin(yaw) > .66;
const atShuttle = (s: VillaBadmintonState, p: VillaPosition) => Math.abs(p.y - s.shuttle.y) < .8 && Math.hypot(p.x - s.shuttle.x, p.z - s.shuttle.z) < 1.30;
function hold(s: VillaBadmintonState, p: VillaPosition, yaw: number) {
  const c = Math.cos(yaw), n = Math.sin(yaw);
  assign(s.shuttle, p.x - .19 * c - .49 * n, p.y + 1.095, p.z + .19 * n - .49 * c);
}
/** Width of a real arm + racquet/lunge, not a whole half court. Never hit through the net, behind your back, or off the floor. */
export function villaBadmintonReachable(s: VillaBadmintonState, p: VillaPosition, yaw = s.heading): boolean {
  if (s.phase !== 'inbound' || s.fault || !facesNet(yaw) || p.x < B.centre.x || s.shuttle.x < B.centre.x + .06) return false;
  const dx = s.shuttle.x - p.x, dz = s.shuttle.z - p.z, up = s.shuttle.y - p.y;
  return up > .32 && up < 2.58 && dx * dx + dz * dz <= 1.22 ** 2 && -dx * Math.sin(yaw) - dz * Math.cos(yaw) > -.22;
}
// Linear drag's exact solution gives a high initial pace, steeply falling cork
// and a reproducible catchable clear. No wall-clock timers or moving between invented key poses.
const KH = .93, KV = 1.43, TERMINAL = 9.81 / KV;
const integral = (k: number, t: number) => -Math.expm1(-k * t) / k;
function launch(s: VillaBadmintonState, x: number, y: number, z: number, flight: number) {
  const a = s.shuttle, h = integral(KH, flight);
  assign(s.velocity, (x - a.x) / h, (y - a.y + TERMINAL * flight) / integral(KV, flight) - TERMINAL, (z - a.z) / h);
}
const lanes = [1.12, -1.66, .32, 1.83, -1.29, -.14] as const;
const depths = [3.93, 3.18, 4.69, 3.64, 4.45, 3.02] as const;
function sendAcross(s: VillaBadmintonState, p: VillaPosition, yaw: number, serve: boolean) {
  // Looking a little left/right places the shot. Over-turning can genuinely miss the travelling face.
  const aim = -Math.cos(yaw) / Math.max(.3, Math.sin(yaw));
  s.aimZ = B.centre.z + clamp((serve ? -.55 : .27) * (s.shuttle.z - B.centre.z) + aim * 6.8, -4.3, 4.3);
  if (serve) { s.side = p.z < B.centre.z ? -1 : 1; s.feeds = 0; }
  const idx = s.feeds % lanes.length;
  assign(s.receive, B.centre.x + depths[idx]!, 1.32, B.centre.z + s.side * lanes[idx]!);
  s.phase = 'outbound'; s.fault = null; s.playedReturn = !serve; s.buffer = 0;
  Object.assign(s.contact, s.shuttle); s.swing = VILLA_BADMINTON_STROKE_TIME;
  // Taking the cork high drives a faster, flatter return; a late underhand
  // contact lifts it and leaves more time to recover the next receiving lane.
  s.shot = serve ? 'serve' : s.shuttle.y - p.y > 1.60 ? 'drive' : 'lift';
  launch(s, B.trainer.x, B.trainer.y, s.aimZ, serve ? 1.70 : s.shot === 'drive' ? 1.40 : 1.96);
  signal(s, serve ? 'serve' : 'return');
}
/** E / native Use is proximity-contextual. Only an explicit re-rack/Q or walking outside ends the practice. */
export function interactVillaBadminton(s: VillaBadmintonState, p: VillaPosition, yaw: number): boolean {
  if (![p.x, p.y, p.z, yaw].every(Number.isFinite) || !villaBadmintonContains(p.x, p.z)) return false;
  s.heading = yaw;
  if (villaBadmintonNearRack(p)) {
    if (s.phase !== 'idle') { leaveVillaBadminton(s); return true; }
    s.phase = 'ready'; hold(s, p, yaw); signal(s, 'take'); return true;
  }
  if (s.phase === 'down' && atShuttle(s, p)) {
    s.phase = 'ready'; s.rally = 0; s.fault = null; hold(s, p, yaw); signal(s, 'retrieve'); return true;
  }
  if (s.phase === 'ready' && villaBadmintonServiceBox(p) && facesNet(yaw)) {
    hold(s, p, yaw); sendAcross(s, p, yaw, true); return true;
  }
  if (s.phase !== 'inbound' || s.fault || s.swing > 0 || !facesNet(yaw)) return false;
  if (villaBadmintonReachable(s, p, yaw)) { sendAcross(s, p, yaw, false); return true; }
  // A human can start a stroke a fraction early, but holding/repeating E is not an auto-return.
  s.swing = VILLA_BADMINTON_STROKE_TIME; s.buffer = .145; Object.assign(s.contact, s.shuttle); signal(s, 'swing'); return true;
}
function integrate(s: VillaBadmintonState, t: number) {
  const h = integral(KH, t), v = integral(KV, t), p = s.shuttle, u = s.velocity;
  p.x += u.x * h; p.z += u.z * h; p.y += (u.y + TERMINAL) * v - TERMINAL * t;
  u.x *= 1 - KH * h; u.z *= 1 - KH * h; u.y = (u.y + TERMINAL) * (1 - KV * v) - TERMINAL;
}
function settle(s: VillaBadmintonState) {
  s.shuttle.y = B.shuttleRestY; assign(s.velocity, 0, 0, 0); s.phase = 'down'; s.fault ??= 'landed';
  s.buffer = s.swing = s.trainerSwing = 0; s.misses++; s.lastRally = s.rally; s.rally = 0; signal(s, 'miss');
}
function step(s: VillaBadmintonState, t: number, player: VillaPosition, yaw: number) {
  const p = s.shuttle, u = s.velocity, previousX = p.x, desired = clamp(s.aimZ, B.centre.z - B.trainerTravel, B.centre.z + B.trainerTravel);
  if (s.phase === 'outbound') s.trainerZ += clamp(desired - s.trainerZ, -3.0 * t, 3.0 * t);
  s.trainerSwing = Math.max(0, s.trainerSwing - t); s.swing = Math.max(0, s.swing - t);
  // Solve the time of a crossing *before* reversing a velocity. A shuttle is not
  // snapped to a scripted opponent position, even if it only grazes the rim.
  const plane = s.phase === 'outbound' && previousX <= B.centre.x ? B.trainer.x : B.centre.x;
  const travel = u.x * integral(KH, t), toPlane = plane - previousX;
  const crossed = !s.fault && toPlane * travel > 0 && Math.abs(toPlane) <= Math.abs(travel);
  const hitTime = crossed ? clamp(-Math.log1p(-KH * toPlane / u.x) / KH, 0, t) : t;
  integrate(s, hitTime);
  if (crossed) {
    p.x = plane; // Exact contact coordinate, not the destination of the shot.
    if (plane === B.trainer.x) {
      const face = ((p.z - s.trainerZ) / .242) ** 2 + ((p.y - B.trainer.y) / .30) ** 2;
      if (face <= 1) {
        if (s.playedReturn) { s.rally++; s.best = Math.max(s.best, s.rally); }
        s.phase = 'inbound'; s.feeds++; s.trainerSwing = .26;
        launch(s, s.receive.x, s.receive.y, s.receive.z, 1.90 + .06 * (s.feeds % 3)); signal(s, 'feed');
      } else s.fault = 'wide';
    } else if (Math.abs(p.z - B.centre.z) > B.courtWidth / 2 + .035) {
      s.fault = 'wide';
    } else if (p.y - .022 <= villaBadmintonNetTop(p.z)) {
      s.fault = 'net';
      if (p.y >= villaBadmintonNetTop(p.z) - B.netDepth - .02) { u.x *= -.055; u.z *= .18; u.y = Math.min(u.y, -.35); }
    }
    integrate(s, t - hitTime);
  }
  const b = B.bounds, rim = B.wall + .035;
  if (p.x < b.minX + rim || p.x > b.maxX - rim) {
    p.x = clamp(p.x, b.minX + rim, b.maxX - rim); u.x *= -.10; s.fault ??= 'wide';
  }
  if (p.z < b.minZ + rim || p.z > b.maxZ - rim) {
    p.z = clamp(p.z, b.minZ + rim, b.maxZ - rim); u.z *= -.10; s.fault ??= 'wide';
  }
  if (p.y <= B.shuttleRestY) { settle(s); return; }
  if (s.buffer > 0 && villaBadmintonReachable(s, player, yaw)) sendAcross(s, player, yaw, false);
  s.buffer = Math.max(0, s.buffer - t);
}
/** The host supplies *unpaused game seconds*. Cap catch-up at 18 small steps,
 * freeze everything at dt=0 and never consume displacement from the walking host. */
export function advanceVillaBadminton(s: VillaBadmintonState, dt: number, p: VillaPosition, yaw: number): void {
  if (s.phase === 'idle' || !(dt > 0) || !Number.isFinite(dt) || !Number.isFinite(yaw) || !Number.isFinite(p.x + p.y + p.z)) return;
  if (!villaBadmintonContains(p.x, p.z)) { leaveVillaBadminton(s); return; }
  s.heading = yaw;
  if (s.phase === 'ready') { hold(s, p, yaw); return; }
  if (s.phase === 'down') return;
  const span = Math.min(dt, .15), n = Math.ceil(span * 120), t = span / n;
  for (let i = 0; i < n && (s.phase === 'outbound' || s.phase === 'inbound'); i++) step(s, t, p, yaw);
}
/** Short action labels (no hard-coded key or touch gesture). Non-actionable guidance is separate. */
export function villaBadmintonPrompt(s: VillaBadmintonState, p: VillaPosition, zh: boolean): string {
  if (villaBadmintonNearRack(p)) return s.phase === 'idle' ? (zh ? '拿起球拍和球' : 'Take racquet & shuttle') : (zh ? '放回球拍' : 'Put racquet away');
  if (s.phase === 'ready' && villaBadmintonServiceBox(p) && facesNet(s.heading)) return zh ? '发球' : 'Serve';
  if (villaBadmintonReachable(s, p) && !s.swing) return zh ? '挥拍回球' : 'Return';
  if (s.phase === 'down' && atShuttle(s, p)) return zh ? '拾起羽毛球' : 'Pick up shuttle';
  return '';
}
export function villaBadmintonGuidance(s: VillaBadmintonState, p: VillaPosition, zh: boolean): string {
  if (s.phase === 'idle') return '';
  if (s.phase === 'ready') {
    if (!villaBadmintonServiceBox(p)) return zh ? '走到东侧发球区的地面圆环' : 'Walk to the mark in the east service box';
    if (!facesNet(s.heading)) return zh ? '转向西边的球网' : 'Face west toward the net';
    return zh ? '对准对面墙上的回球拍发球' : 'Aim at the far wall trainer and serve';
  }
  if (s.phase === 'down') {
    const reason = s.fault === 'net' ? (zh ? '下网' : 'Net') : s.fault === 'wide' ? (zh ? '偏出' : 'Wide') : (zh ? '落地' : 'Grounded');
    return zh ? `${reason} · 走近球，拾起再发` : `${reason} · walk to the shuttle and pick it up`;
  }
  if (s.fault) return zh ? '等球落地' : 'Let the shuttle settle';
  if (villaBadmintonReachable(s, p)) return zh ? '球到了 · 现在挥拍' : 'In reach · swing now';
  if (!facesNet(s.heading)) return zh ? '转身面向球网迎球' : 'Turn toward the net to return';
  // The floor directly under your feet is outside a standing visitor's field of
  // view. Give directions relative to the actual look heading, not a compass.
  const dx=s.receive.x+B.meetingOffset-p.x,dz=s.receive.z-p.z,c=Math.cos(s.heading),n=Math.sin(s.heading);
  const lateral=dx*c-dz*n, forward=-dx*n-dz*c;
  if(Math.abs(lateral)>.40 && Math.abs(lateral)>=Math.abs(forward)) return lateral>0 ? (zh?'向右移到圆环':'Sidestep right to the mark') : (zh?'向左移到圆环':'Sidestep left to the mark');
  if(Math.abs(forward)>.40) return forward>0 ? (zh?'向前迈到圆环':'Step forward to the mark') : (zh?'后退到圆环':'Step back to the mark');
  return zh ? '准备好了 · 看球迎击' : 'Feet set · watch the shuttle';
}
