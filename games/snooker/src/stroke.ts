import { TABLE, W, H, R, clamp, powerToSpeed, type Ball, type Vec } from './geometry';

export const CUE_LENGTH = 1.482;
export const TIP = 0.005;
const DEG = Math.PI / 180;
export type CuePose = ReturnType<typeof cuePose>;
export function shaftRadius(d: number) {
  return 0.0048 + clamp((d - 0.016) / 1.465, 0, 1) * 0.00995;
}

// Line through the contact point. Offsets are in the plane normal to the
// shaft. The same pose drives the impulse, obstruction check and both views.
export function cuePose(balls: Ball[], angle: number, spin: Vec, lift = 0) {
  const cue = balls[0],
    dx = Math.cos(angle),
    dy = Math.sin(angle);
  const scale = (R * 0.5) / Math.max(1, Math.hypot(spin.x, spin.y));
  const lateral = spin.x * scale,
    high = spin.y * scale;
  const contact = Math.sqrt(R * R - high * high - lateral * lateral);
  const cx = cue.x - dy * lateral,
    cy = cue.y + dx * lateral;
  const edge = (x: number, d: number, width: number) => (Math.abs(d) < 1e-10 ? Infinity : (d > 0 ? x : x - width) / d);
  const rail = Math.min(edge(cx, dx, W), edge(cy, dy, H));
  const reach = Math.min(rail, edge(cx, -dy, W), edge(cy, dx, H), edge(cx, dy, W), edge(cy, -dx, H));
  const rest = rail > 1.36 && reach > 0.72;
  const extension = rail > 1.72 && reach > 0.8;
  const length = CUE_LENGTH + (extension ? 0.47 : 0);
  const obstacles = balls
    .filter((b) => b.active && b.id !== 0)
    .map((b) => ({
      along: (cx - b.x) * dx + (cy - b.y) * dy,
      across: (b.y - cy) * dx - (b.x - cx) * dy,
    }))
    .filter((b) => b.along > 0 && Math.abs(b.across) < (rest ? 0.37 : 0.08));
  // Closest approach in the vertical plane through the shaft. Clearance
  // covers the taper through the strike, including a short follow-through.
  const clears = (a: number) => {
    const c = Math.cos(a),
      s = Math.sin(a);
    if (
      rail < length + 0.28 &&
      (rail - 0.002) * s + high - (TABLE.railTop + 0.001 - R) * c < shaftRadius(rail + 0.09) + 0.001
    )
      return false;
    for (const b of obstacles) {
      if (b.along * c > length + 0.28) continue;
      const r = R + shaftRadius(b.along * c + 0.09) + 0.00065;
      const up = high + b.along * s;
      if (up * up + b.across * b.across < r * r || (Math.abs(b.across) < r && up < 0)) return false;
    }
    return true;
  };
  let lo = clamp(lift, 0, 60) * DEG,
    hi = 68 * DEG;
  if (!clears(lo)) {
    for (let i = 0; i < 13; i++) {
      const mid = (lo + hi) / 2;
      if (clears(mid)) hi = mid;
      else lo = mid;
    }
    lo = hi;
  }
  const elevation = lo,
    c = Math.cos(lo),
    s = Math.sin(lo);
  const tip = {
    x: cx + dx * (high * s - contact * c),
    y: cy + dy * (high * s - contact * c),
    height: R + high * c + contact * s,
  };
  const draw = Math.min(0.24, Math.max(0.035, (rail + TABLE.railWidth) / c - contact));
  // Accommodation for a rest/spider. Keep its head and handle out of
  // object balls by choosing a free bridge length and a side for the handle.
  let bridge = 0.31,
    skew = 0;
  const freeAt = (d: number, side: number) => obstacles.every((b) => Math.hypot(b.along - d, b.across - side) > 0.057);
  let supported = !rest;
  if (rest) {
    search: for (const d of [0.31, 0.34, 0.38, 0.28, 0.42, 0.46]) {
      if (!freeAt(d, 0)) continue;
      for (const side of [-1, 1]) {
        if (
          obstacles.some(
            (b) => b.along > d && b.along < d + length && Math.abs(b.across - side * (b.along - d) * 0.16) < 0.042,
          )
        )
          continue;
        bridge = d;
        skew = side * 0.16;
        supported = true;
        break search;
      }
    }
  }
  const blocked = !clears(lo) || !supported;
  const follow = Math.max(
    0,
    Math.min(
      0.09,
      (tip.height - 0.006) / Math.max(0.001, s),
      ...balls
        .filter(
          (b) =>
            b.id !== 0 &&
            b.active &&
            (b.x - cue.x) * dx + (b.y - cue.y) * dy > 0 &&
            Math.abs((b.y - cy) * dx - (b.x - cx) * dy) < R + 0.006,
        )
        .map((b) => ((b.x - cue.x) * dx + (b.y - cue.y) * dy - R - 0.006) / c + contact),
    ),
  );
  return { elevation, lateral, high, contact, dx, dy, tip, rest, extension, bridge, skew, blocked, draw, follow, rail };
}

export function shaftPosition(p: CuePose, pull: number) {
  const offset = TIP + pull,
    along = Math.cos(p.elevation) * offset;
  return {
    x: p.tip.x - p.dx * along,
    y: p.tip.y - p.dy * along,
    height: p.tip.height + Math.sin(p.elevation) * offset,
  };
}

// The bridge stays planted during the stroke. Only the shaft slides.
export function bridgeSeat(p: CuePose) {
  const c = Math.cos(p.elevation);
  const along = p.bridge / c - p.contact + p.high * Math.tan(p.elevation);
  const head = shaftPosition(p, along - TIP);
  const seat = head.height - shaftRadius(along) / c;
  const hub = Math.max(0.005, seat - 0.0075);
  return { x: head.x, y: head.y, hub, spread: Math.min(0.025, 0.009 + hub * 0.49), raised: hub > 0.033 };
}

export function launchSpeed(p: CuePose, power: number) {
  return (powerToSpeed(power) * 1.32) / (1.32 + 2.5 * ((p.lateral / R) ** 2 + (p.high / R) ** 2));
}
// After impact the cue decelerates to rest, then withdraws. Use the
// same displacement for the rendered tip and secondary contact tests.
export function followTravel(p: CuePose, speed: number, elapsed: number) {
  const t = clamp(elapsed, 0, 0.11);
  return Math.min(p.follow, 0.62 * speed * t * (1 - t / 0.22)) - 0.16 * clamp((elapsed - 0.11) / 0.11, 0, 1) ** 2;
}
export function strokeDuration(power: number) {
  return 0.155 - 0.078 * Math.sqrt(powerToSpeed(power) / 5.33);
}
export function strokeTravel(p: CuePose, power: number, elapsed: number) {
  const u = clamp(elapsed / strokeDuration(power), 0, 1);
  return (0.007 + (p.draw * power) / 100) * (1 - u * u);
}
