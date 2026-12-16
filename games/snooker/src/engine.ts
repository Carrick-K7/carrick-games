// All distances are metres. Ball centres and cushion geometry are shared by
// the physics, the plan view, the 3D view, aiming and the computer player.
export const W = 3.569,
  H = 1.778,
  R = 0.02625,
  BAULK = 0.737,
  DR = 0.292;
export const DT = 1 / 240;
export const MAX_GUIDE_LENGTH = 500;
export const GUIDE_PRESETS = [
  { label: '无', value: 0 },
  { label: '短', value: 35 },
  { label: '长', value: 100 },
  { label: '超长', value: MAX_GUIDE_LENGTH },
] as const;
export function guidePreset(value: number) {
  const length = Number.isFinite(value) ? value : 100;
  return GUIDE_PRESETS.reduce(
    (best, p) => (Math.abs(p.value - length) < Math.abs(best.value - length) ? p : best),
    GUIDE_PRESETS[0] as (typeof GUIDE_PRESETS)[number],
  );
}
export function nextGuideLength(value: number) {
  return GUIDE_PRESETS[(GUIDE_PRESETS.indexOf(guidePreset(value)) + 1) % GUIDE_PRESETS.length].value;
}
export type Vec = { x: number; y: number };
export type Mode = 'ai' | 'practice';
export type Difficulty = 'easy' | 'club' | 'expert';
export type Phase = 'red' | 'colour' | 'clear';
export type Status = 'ready' | 'moving' | 'thinking' | 'decision' | 'over';
export type Ball = Vec & {
  id: number;
  value: number;
  vx: number;
  vy: number;
  rx: number;
  ry: number;
  side: number;
  active: boolean;
  sunkAt: number;
  pocket: number;
};
export const NAMES: Record<number, string> = {
  0: '白球',
  1: '红球',
  2: '黄球',
  3: '绿球',
  4: '棕球',
  5: '蓝球',
  6: '粉球',
  7: '黑球',
};
export const COLOURS: Record<number, string> = {
  0: '#f5f1df',
  1: '#bd1023',
  2: '#edc227',
  3: '#125c2e',
  4: '#754022',
  5: '#125bb3',
  6: '#e889a6',
  7: '#101214',
};
export const SPOTS: Record<number, Vec> = {
  2: { x: BAULK, y: H / 2 + DR },
  3: { x: BAULK, y: H / 2 - DR },
  4: { x: BAULK, y: H / 2 },
  5: { x: W / 2, y: H / 2 },
  6: { x: W * 0.75, y: H / 2 },
  7: { x: W - 0.324, y: H / 2 },
};
// The fall zone sits behind the rounded jaws. A visible well is larger than
// the fall zone, and is partly covered by the cushions, as on a real table.
// WPBSA pocket conformity is defined by templates; these are model dimensions.
export const POCKETS = [
  { x: -0.031, y: -0.031, r: 0.042, well: 0.055 },
  { x: W / 2, y: -0.077, r: 0.041, well: 0.059 },
  { x: W + 0.031, y: -0.031, r: 0.042, well: 0.055 },
  { x: -0.031, y: H + 0.031, r: 0.042, well: 0.055 },
  { x: W / 2, y: H + 0.077, r: 0.041, well: 0.059 },
  { x: W + 0.031, y: H + 0.031, r: 0.042, well: 0.055 },
];
export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
export const length = (a: Vec) => Math.hypot(a.x, a.y);
export const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y });
export const add = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y });
export const mul = (a: Vec, n: number): Vec => ({ x: a.x * n, y: a.y * n });
export const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y;
export const unit = (a: Vec): Vec => mul(a, 1 / (length(a) || 1));
export const distance = (a: Vec, b: Vec) => length(sub(a, b));
const cloneBalls = (balls: Ball[]) => balls.map((b) => ({ ...b }));

// Rounded mouths with about 89 mm corner and 92 mm middle throats.
// The old corner curve pinched to 69 mm behind an 89 mm entry. These are
// game geometry dimensions, not a substitute for an approved pocket template.
const longRail: Vec[] = [
  { x: 0.07, y: 0 },
  { x: W / 2 - 0.059, y: 0 },
  { x: W / 2 - 0.053, y: -0.002 },
  { x: W / 2 - 0.049, y: -0.009 },
  { x: W / 2 - 0.046, y: -0.018 },
  { x: W / 2 - 0.049, y: -0.03 },
  { x: W / 2 - 0.061, y: -0.056 },
  { x: W / 2 - 0.074, y: -0.107 },
  { x: 0.003, y: -0.107 },
  { x: 0.017, y: -0.064 },
  { x: 0.03, y: -0.043 },
  { x: 0.041, y: -0.026 },
  { x: 0.052, y: -0.012 },
  { x: 0.06, y: -0.003 },
];
// Generate end rails from the very same corner profile to keep all four
// corner pockets symmetric when their jaw curvature changes.
const cornerEnd = longRail.slice(8).map((p) => ({ x: p.y, y: p.x }));
const shortRail: Vec[] = [
  { x: 0, y: 0.07 },
  { x: 0, y: H - 0.07 },
  ...cornerEnd
    .slice()
    .reverse()
    .map((p) => ({ x: p.x, y: H - p.y })),
  ...cornerEnd,
];
export const CUSHIONS: Vec[][] = [
  longRail,
  longRail.map((p) => ({ x: W - p.x, y: p.y })),
  longRail.map((p) => ({ x: p.x, y: H - p.y })),
  longRail.map((p) => ({ x: W - p.x, y: H - p.y })),
  shortRail,
  shortRail.map((p) => ({ x: W - p.x, y: p.y })),
];
export const EDGES = CUSHIONS.flatMap((poly) =>
  poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length],
      along = sub(b, a),
      len = length(along);
    const tangent = mul(along, 1 / len);
    return { a, b, len, tangent, n: { x: -tangent.y, y: tangent.x } };
  }),
);

// Each cushion is a solid polygon. Use its nearest boundary once, instead of
// independently bouncing against adjacent segments at a rounded jaw.
const SOLID_CUSHIONS = CUSHIONS.map((poly) => ({
  poly,
  winding: Math.sign(
    poly.reduce((sum, a, i) => {
      const b = poly[(i + 1) % poly.length];
      return sum + a.x * b.y - b.x * a.y;
    }, 0),
  ),
  minX: Math.min(...poly.map((p) => p.x)) - R,
  maxX: Math.max(...poly.map((p) => p.x)) + R,
  minY: Math.min(...poly.map((p) => p.y)) - R,
  maxY: Math.max(...poly.map((p) => p.y)) + R,
}));

export function newBall(id: number, value: number, p: Vec): Ball {
  return { id, value, ...p, vx: 0, vy: 0, rx: 0, ry: 0, side: 0, active: true, sunkAt: -100, pocket: -1 };
}
export function rack(layout: 'standard' | 'line' | 'colours' = 'standard'): Ball[] {
  const balls = [newBall(0, 0, { x: 0.58, y: H / 2 + 0.14 })];
  for (let v = 2; v <= 7; v++) balls.push(newBall(v, v, SPOTS[v]));
  let id = 8;
  if (layout === 'standard')
    for (let row = 0; row < 5; row++)
      for (let n = 0; n <= row; n++)
        balls.push(
          newBall(id++, 1, {
            x: SPOTS[6].x + R * 2 + 0.002 + row * R * Math.sqrt(3) * 1.002,
            y: H / 2 + (n * 2 - row) * R * 1.002,
          }),
        );
  if (layout === 'line')
    for (let n = 0; n < 15; n++) balls.push(newBall(id++, 1, { x: W * 0.66, y: 0.18 + (n * (H - 0.36)) / 14 }));
  return balls;
}
function nearest(p: Vec, a: Vec, b: Vec): Vec {
  const v = sub(b, a),
    t = clamp(dot(sub(p, a), v) / (dot(v, v) || 1), 0, 1);
  return add(a, mul(v, t));
}
export function pathClear(a: Vec, b: Vec, balls: Ball[], exclude: number[] = [], padding = R * 2.01): boolean {
  return !balls.some((o) => o.active && !exclude.includes(o.id) && distance(o, nearest(o, a, b)) < padding);
}
export function inD(p: Vec): boolean {
  return p.x <= BAULK + 1e-7 && distance(p, { x: BAULK, y: H / 2 }) <= DR + 1e-7;
}
export function validPosition(p: Vec, balls: Ball[], id: number): boolean {
  return (
    p.x >= R &&
    p.x <= W - R &&
    p.y >= R &&
    p.y <= H - R &&
    !balls.some((b) => b.active && b.id !== id && distance(p, b) < 2 * R + 0.0001) &&
    !POCKETS.some((k) => distance(p, k) < k.r + 0.004)
  );
}
export type PhysicsEvent = { type: 'ball' | 'cushion' | 'pot'; speed: number; a: number; b?: number };
export class World {
  balls: Ball[];
  time = 0;
  first: number[] = [];
  firstAt = -1;
  potted: number[] = [];
  off: number[] = [];
  // The solver also runs thousands of times per candidate shot. Keep scratch
  // space on the world so previews and AI never share live simulation state.
  private previous = new Float64Array(44);
  private altered = new Uint8Array(22);
  onEvent?: (event: PhysicsEvent) => void;
  constructor(balls: Ball[]) {
    this.balls = balls;
  }
  resetEvents() {
    this.first = [];
    this.firstAt = -1;
    this.potted = [];
    this.off = [];
  }
  strike(angle: number, power: number, spin: Vec) {
    this.resetEvents();
    const cue = this.balls[0],
      length = Math.max(1, Math.hypot(spin.x, spin.y));
    const tipX = (spin.x / length) * 0.5,
      tipY = (spin.y / length) * 0.5,
      offset2 = tipX * tipX + tipY * tipY;
    // Horizontal cue, solid sphere I=2mR²/5: Rω/v = 5h/(2R).
    // The control's outer ring is a half-radius tip offset, not an extra
    // angular-speed multiplier. A finite cue mass also reduces translation
    // on off-centre hits (ball/cue mass ratio approximated as 0.32).
    const speed = (powerToSpeed(power) * 1.32) / (1.32 + 2.5 * offset2),
      dx = Math.cos(angle),
      dy = Math.sin(angle);
    cue.vx = dx * speed;
    cue.vy = dy * speed;
    cue.rx = dx * speed * 2.5 * tipY;
    cue.ry = dy * speed * 2.5 * tipY;
    cue.side = (-spin.x / length) * speed * 26;
  }
  tick(dt = DT) {
    // Keep fast strokes from crossing a rounded jaw between collision checks.
    let speedSquared = 0;
    for (const b of this.balls) if (b.active) speedSquared = Math.max(speedSquared, b.vx * b.vx + b.vy * b.vy);
    const speed = Math.sqrt(speedSquared);
    const steps = Math.max(1, Math.ceil((speed * dt) / (R * 0.33)));
    for (let n = 0; n < steps; n++) this.advance(dt / steps);
  }
  private advance(dt: number) {
    this.time += dt;
    if (this.balls.length > this.altered.length) {
      this.previous = new Float64Array(this.balls.length * 2);
      this.altered = new Uint8Array(this.balls.length);
    }
    const { previous, altered } = this;
    altered.fill(0);
    const sideDecay = Math.exp(-0.7 * dt);
    for (let i = 0; i < this.balls.length; i++) {
      const b = this.balls[i];
      if (!b.active) continue;
      previous[2 * i] = b.x;
      previous[2 * i + 1] = b.y;
      const resting = !b.vx && !b.vy && !b.rx && !b.ry && !b.side;
      if (resting && b.x > R && b.x < W - R && b.y > R && b.y < H - R) continue;
      const sx = b.vx - b.rx,
        sy = b.vy - b.ry,
        slip = Math.hypot(sx, sy);
      if (slip > 0.006) {
        const f = Math.min(1.75 * dt, slip / 3.5);
        b.vx -= (sx / slip) * f;
        b.vy -= (sy / slip) * f;
        b.rx += (sx / slip) * f * 2.5;
        b.ry += (sy / slip) * f * 2.5;
      } else {
        // Resolve the tiny remaining slip with the same friction impulse;
        // snapping angular speed to translation can otherwise add energy.
        b.vx = (2.5 * b.vx + b.rx) / 3.5;
        b.vy = (2.5 * b.vy + b.ry) / 3.5;
        const speed = Math.hypot(b.vx, b.vy),
          newSpeed = Math.max(0, speed - 0.115 * dt);
        const k = speed > 0.002 ? newSpeed / speed : 0;
        b.vx *= k;
        b.vy *= k;
        b.rx = b.vx;
        b.ry = b.vy;
      }
      b.side *= sideDecay;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x > R && b.x < W - R && b.y > R && b.y < H - R) continue;
      if (this.resolveCushions(b)) altered[i] = 1;
      const pi = POCKETS.findIndex((p) => distance(b, p) < p.r);
      if (pi >= 0) {
        b.active = false;
        b.sunkAt = this.time;
        b.pocket = pi;
        this.potted.push(b.id);
        this.onEvent?.({ type: 'pot', speed: Math.hypot(b.vx, b.vy), a: b.id });
        b.vx = b.vy = b.rx = b.ry = b.side = 0;
        continue;
      }
      if (b.x < -0.19 || b.x > W + 0.19 || b.y < -0.19 || b.y > H + 0.19) {
        b.active = false;
        b.sunkAt = this.time;
        this.off.push(b.id);
        b.vx = b.vy = b.rx = b.ry = 0;
      }
    }
    for (let pass = 0; pass < 4; pass++) {
      let contact = false;
      for (let i = 0; i < this.balls.length; i++) {
        const a = this.balls[i];
        if (!a.active) continue;
        for (let j = i + 1; j < this.balls.length; j++) {
          const b = this.balls[j];
          if (!b.active) continue;
          // A swept pair can only meet if both coordinate intervals intersect
          // the diameter band. Keep fast grazing contacts, including at jaws.
          let dx = b.x - a.x,
            dy = b.y - a.y;
          const canSweep = !pass && !altered[i] && !altered[j];
          const x = canSweep ? previous[2 * j] - previous[2 * i] : dx;
          if ((dx > 2 * R && x > 2 * R) || (dx < -2 * R && x < -2 * R)) continue;
          const y = canSweep ? previous[2 * j + 1] - previous[2 * i + 1] : dy;
          if ((dy > 2 * R && y > 2 * R) || (dy < -2 * R && y < -2 * R)) continue;
          let d2 = dx * dx + dy * dy,
            remaining = 0,
            swept = false;
          if (canSweep) {
            const vx = dx - x,
              vy = dy - y;
            const aa = vx * vx + vy * vy,
              bb = x * vx + y * vy,
              cc = x * x + y * y - 4 * R * R,
              disc = bb * bb - aa * cc;
            if (aa > 1e-16 && bb < 0 && cc >= -1e-12 && disc >= 0) {
              const t = (-bb - Math.sqrt(disc)) / aa;
              if (t >= -1e-8 && t <= 1) {
                const fraction = clamp(t, 0, 1);
                a.x = previous[2 * i] + (a.x - previous[2 * i]) * fraction;
                a.y = previous[2 * i + 1] + (a.y - previous[2 * i + 1]) * fraction;
                b.x = previous[2 * j] + (b.x - previous[2 * j]) * fraction;
                b.y = previous[2 * j + 1] + (b.y - previous[2 * j + 1]) * fraction;
                dx = b.x - a.x;
                dy = b.y - a.y;
                d2 = dx * dx + dy * dy;
                remaining = dt * (1 - fraction);
                swept = true;
              }
            }
          }
          if ((!swept && d2 > 4 * R * R) || d2 < 1e-14) continue;
          const d = Math.sqrt(d2),
            nx = dx / d,
            ny = dy / d;
          const overlap = Math.max(0, (R * 2 - d + 0.000001) * 0.5);
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;
          const relative = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          contact = true;
          altered[i] = altered[j] = 1;
          if (relative <= 0) continue;
          const impulse = relative * 0.985;
          a.vx -= impulse * nx;
          a.vy -= impulse * ny;
          b.vx += impulse * nx;
          b.vy += impulse * ny;
          // Complete this substep using post-contact velocities. The contact
          // normal now exactly matches the raycast ghost, including thin cuts.
          a.x += a.vx * remaining;
          a.y += a.vy * remaining;
          b.x += b.vx * remaining;
          b.y += b.vy * remaining;
          if (a.id === 0 && (this.firstAt < 0 || Math.abs(this.firstAt - this.time) < DT * 0.51)) {
            this.firstAt = this.time;
            if (!this.first.includes(b.id)) this.first.push(b.id);
          }
          this.onEvent?.({ type: 'ball', speed: relative, a: a.id, b: b.id });
        }
      }
      if (!contact) break;
      for (const ball of this.balls)
        if (ball.active && (ball.x <= R || ball.x >= W - R || ball.y <= R || ball.y >= H - R))
          this.resolveCushions(ball);
    }
  }
  private resolveCushions(b: Ball) {
    let touched = false;
    for (const { poly, winding, minX, maxX, minY, maxY } of SOLID_CUSHIONS) {
      if (b.x < minX || b.x > maxX || b.y < minY || b.y > maxY) continue;
      let inside = false,
        best = Infinity,
        point: Vec = poly[0],
        outward: Vec = { x: 0, y: 1 };
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[j],
          c = poly[i];
        if (a.y > b.y !== c.y > b.y && b.x < ((c.x - a.x) * (b.y - a.y)) / (c.y - a.y) + a.x) inside = !inside;
        const p = nearest(b, a, c),
          d = distance(b, p);
        if (d < best) {
          best = d;
          point = p;
          const edge = unit(sub(c, a));
          outward = { x: edge.y * winding, y: -edge.x * winding };
        }
      }
      if (!inside && best >= R) continue;
      const n = best > 1e-9 ? mul(sub(b, point), (inside ? -1 : 1) / best) : outward;
      const depth = inside ? R + best : R - best;
      b.x += n.x * (depth + 0.000002);
      b.y += n.y * (depth + 0.000002);
      touched = true;
      const vn = b.vx * n.x + b.vy * n.y;
      if (vn >= 0) continue;
      b.vx -= n.x * vn * 1.8;
      b.vy -= n.y * vn * 1.8;
      const side = clamp(b.side * 0.0022, -Math.abs(vn) * 0.24, Math.abs(vn) * 0.24);
      b.vx += -n.y * side;
      b.vy += n.x * side;
      b.side *= 0.55;
      b.rx *= 0.55;
      b.ry *= 0.55;
      this.onEvent?.({ type: 'cushion', speed: -vn, a: b.id });
    }
    return touched;
  }
  moving() {
    return this.balls.some(
      (b) => b.active && (b.vx * b.vx + b.vy * b.vy > 0.007 ** 2 || b.rx * b.rx + b.ry * b.ry > 0.01 ** 2),
    );
  }
}
export function powerToSpeed(power: number) {
  return 0.08 + Math.pow(clamp(power, 1, 100) / 100, 1.25) * 5.25;
}
export function speedToPower(speed: number) {
  return clamp(Math.pow(Math.max(0, speed - 0.08) / 5.25, 1 / 1.25) * 100, 1, 100);
}

type RayHit = { distance: number; point: Vec; normal: Vec; ball?: Ball; pocket?: number };
function rayCircle(origin: Vec, dir: Vec, centre: Vec, radius: number): number {
  const diff = sub(centre, origin),
    t = dot(diff, dir),
    discriminant = radius * radius - dot(diff, diff) + t * t;
  if (discriminant < 0) return Infinity;
  const hit = t - Math.sqrt(discriminant);
  return hit > 0.000001 ? hit : Infinity;
}
export function raycast(origin: Vec, dir: Vec, balls: Ball[], maxDistance = 10, ignore: number[] = [0]): RayHit | null {
  let result: RayHit | null = null;
  let best = maxDistance;
  POCKETS.forEach((p, index) => {
    const d = rayCircle(origin, dir, p, p.r);
    if (d < best) {
      best = d;
      const point = add(origin, mul(dir, d));
      result = { distance: d, point, normal: unit(sub(point, p)), pocket: index };
    }
  });
  for (const ball of balls) {
    if (!ball.active || ignore.includes(ball.id)) continue;
    const d = rayCircle(origin, dir, ball, R * 2);
    if (d < best) {
      best = d;
      const point = add(origin, mul(dir, d));
      result = { distance: d, point, normal: unit(sub(point, ball)), ball };
    }
  }
  for (const { a, len, tangent, n } of EDGES) {
    const denom = dot(dir, n);
    if (Math.abs(denom) > 1e-8)
      for (const sign of [-1, 1]) {
        const d = (dot(sub(a, origin), n) + sign * R) / denom;
        if (d <= 0.00001 || d >= best) continue;
        const point = add(origin, mul(dir, d)),
          t = dot(sub(point, a), tangent);
        if (t >= 0 && t <= len) {
          best = d;
          result = { distance: d, point, normal: mul(n, sign) };
        }
      }
    // Each endpoint appears exactly once as the start of the next edge.
    const d = rayCircle(origin, dir, a, R);
    if (d < best) {
      best = d;
      const point = add(origin, mul(dir, d));
      result = { distance: d, point, normal: unit(sub(point, a)) };
    }
  }
  return result;
}
export type Guide = {
  segments: { a: Vec; b: Vec; kind: 'cue' | 'object' | 'tangent' }[];
  ghost: Vec | null;
  ball: Ball | null;
  outcome?: { kind: 'pot' | 'stop' | 'contact'; point: Vec };
};
export function guide(balls: Ball[], angle: number, guideLength: number): Guide {
  guideLength = clamp(Number.isFinite(guideLength) ? guideLength : 0, 0, MAX_GUIDE_LENGTH);
  const result: Guide = { segments: [], ghost: null, ball: null };
  if (guideLength <= 0 || !balls[0].active) return result;
  let start: Vec = { ...balls[0] },
    dir = { x: Math.cos(angle), y: Math.sin(angle) },
    remaining = (W * guideLength) / 100;
  for (let i = 0; i < Math.ceil(guideLength / 100) * 3 && remaining > 0.001; i++) {
    const hit = raycast(start, dir, balls, remaining);
    const end = hit?.point ?? add(start, mul(dir, remaining));
    result.segments.push({ a: start, b: end, kind: 'cue' });
    if (!hit) break;
    remaining -= hit.distance;
    if (hit.pocket !== undefined) break;
    if (hit.ball) {
      result.ghost = end;
      result.ball = hit.ball;
      const objectDir = unit(sub(hit.ball, end));
      const objectLength = Math.min((0.62 * guideLength) / 100, remaining),
        tangent = sub(dir, mul(objectDir, dot(dir, objectDir)));
      const objectHit = raycast(hit.ball, objectDir, balls, objectLength, [0, hit.ball.id]);
      if (objectLength > 0.01)
        result.segments.push({
          a: hit.ball,
          b: objectHit?.point ?? add(hit.ball, mul(objectDir, objectLength)),
          kind: 'object',
        });
      if (length(tangent) > 0.08)
        result.segments.push({
          a: end,
          b: add(end, mul(tangent, Math.min((0.28 * guideLength) / 100, remaining))),
          kind: 'tangent',
        });
      break;
    }
    dir = sub(dir, mul(hit.normal, 2 * dot(dir, hit.normal)));
    start = add(end, mul(dir, 0.0001));
  }
  return result;
}

// Forecast charging distance with the actual solver, without modifying the
// live world. Each displayed track ends at its next ball contact or stop.
export function powerGuide(balls: Ball[], angle: number, power: number, spin: Vec, guideLength: number): Guide {
  const result: Guide = { segments: [], ghost: null, ball: null };
  if (power <= 0 || guideLength <= 0 || !balls[0]?.active) return result;
  const sim = new World(cloneBalls(balls));
  sim.strike(angle, power, spin);
  let target: number | null = null,
    cueDone = false,
    objectDone = false;
  let cueKind: 'cue' | 'tangent' = 'cue';
  let lastCue: Vec = { ...balls[0] },
    lastObject: Vec | null = null;
  const budget = {
    cue: (W * clamp(guideLength, 0, MAX_GUIDE_LENGTH)) / 100,
    object: (0.62 * guideLength) / 100,
    tangent: (0.28 * guideLength) / 100,
  };
  const traces: Record<'cue' | 'object' | 'tangent', Guide['segments']> = { cue: [], object: [], tangent: [] };
  const append = (a: Vec, b: Vec, kind: 'cue' | 'object' | 'tangent') => {
    const d = distance(a, b);
    if (d < 1e-7 || budget[kind] <= 0) return;
    const end = d > budget[kind] ? add(a, mul(sub(b, a), budget[kind] / d)) : { x: b.x, y: b.y };
    budget[kind] -= Math.min(d, budget[kind]);
    const last = traces[kind][traces[kind].length - 1];
    if (last && distance(last.b, a) < 0.0005 && distance(a, nearest(a, last.a, end)) < 0.0001) last.b = end;
    else traces[kind].push({ a: { x: a.x, y: a.y }, b: end, kind });
  };
  sim.onEvent = (e) => {
    if (e.type === 'ball') {
      if (target === null && e.a === 0) {
        const object = sim.balls.find((b) => b.id === e.b)!;
        target = object.id;
        result.ball = balls.find((b) => b.id === object.id)!;
        if (budget.cue > 0) {
          append(lastCue, sim.balls[0], 'cue');
          result.ghost = { x: sim.balls[0].x, y: sim.balls[0].y };
        }
        lastCue = { ...sim.balls[0] };
        lastObject = { ...object };
        cueKind = 'tangent';
      } else {
        if (!cueDone && (e.a === 0 || e.b === 0)) {
          append(lastCue, sim.balls[0], cueKind);
          cueDone = true;
        }
        if (!objectDone && (e.a === target || e.b === target)) {
          const b = sim.balls.find((b) => b.id === target)!;
          if (lastObject) append(lastObject, b, 'object');
          if (budget.object > 0) result.outcome = { kind: 'contact', point: { x: b.x, y: b.y } };
          objectDone = true;
        }
      }
    }
    if (e.type === 'pot') {
      if (!cueDone && e.a === 0) {
        append(lastCue, sim.balls[0], cueKind);
        cueDone = true;
      }
      if (!objectDone && e.a === target) {
        const b = sim.balls.find((b) => b.id === target)!;
        if (lastObject) append(lastObject, b, 'object');
        if (budget.object > 0) result.outcome = { kind: 'pot', point: { x: b.x, y: b.y } };
        objectDone = true;
      }
    }
  };
  for (let step = 0; step < 7200; step++) {
    sim.tick();
    const cue = sim.balls[0],
      object = target === null ? null : sim.balls.find((b) => b.id === target)!;
    if (!cueDone) {
      append(lastCue, cue, cueKind);
      lastCue = { x: cue.x, y: cue.y };
    }
    if (object && !objectDone && lastObject) {
      append(lastObject, object, 'object');
      lastObject = { x: object.x, y: object.y };
    }
    const cueFinished =
      cueDone ||
      budget[cueKind] <= 0 ||
      !cue.active ||
      (Math.hypot(cue.vx, cue.vy) < 0.007 && Math.hypot(cue.rx, cue.ry) < 0.01);
    const objectFinished =
      !object ||
      objectDone ||
      budget.object <= 0 ||
      !object.active ||
      (Math.hypot(object.vx, object.vy) < 0.007 && Math.hypot(object.rx, object.ry) < 0.01);
    if (object && objectFinished && object.active && !objectDone && budget.object > 0)
      result.outcome = { kind: 'stop', point: { x: object.x, y: object.y } };
    if (cueFinished && objectFinished) break;
  }
  result.segments = [...traces.cue, ...traces.object, ...traces.tangent];
  return result;
}

type Snapshot = {
  balls: Ball[];
  phase: Phase;
  clearValue: number;
  turn: number;
  hand: boolean;
  freeAvailable: boolean;
  freeBall: number | null;
  scores: number[];
  break: number;
  highest: number[];
};
export type Foul = { points: number; reason: string; miss: boolean; offender: number; fullContact: boolean };
export class SnookerGame {
  world: World;
  mode: Mode;
  difficulty: Difficulty = 'club';
  status: Status = 'ready';
  phase: Phase = 'red';
  clearValue = 2;
  turn = 0;
  scores = [0, 0];
  break = 0;
  highest = [0, 0];
  hand = true;
  freeAvailable = false;
  freeBall: number | null = null;
  foul: Foul | null = null;
  lastFoul: Foul | null = null;
  message = '在 D 区调整白球，然后瞄准开球';
  winner: number | null = null;
  shotCount = 0;
  frame = 1;
  misses = 0;
  warning = false;
  blackChoice = false;
  before: Snapshot | null = null;
  undoStack: Snapshot[] = [];
  private quiet = 0;
  private elapsed = 0;
  private touched: number[] = [];
  private touchFoul = false;
  private pushed: number[] = [];
  onChange?: () => void;
  constructor(mode: Mode = 'ai') {
    this.mode = mode;
    this.hand = mode === 'ai';
    this.world = new World(rack());
  }
  get balls() {
    return this.world.balls;
  }
  get cue() {
    return this.balls[0];
  }
  get reds() {
    return this.balls.filter((b) => b.active && b.value === 1).length;
  }
  get onValue() {
    return this.phase === 'red' ? 1 : this.phase === 'colour' ? 0 : this.clearValue;
  }
  get remaining() {
    return (
      this.reds * 8 +
      (this.phase === 'colour' ? 7 : 0) +
      this.balls.filter((b) => b.active && b.value > 1).reduce((n, b) => n + b.value, 0)
    );
  }
  get humanTurn() {
    return this.mode === 'practice' || this.turn === 0;
  }
  get canConcede() {
    return (
      this.mode === 'ai' &&
      this.scores[1] - this.scores[0] > this.remaining &&
      this.status !== 'moving' &&
      this.status !== 'over'
    );
  }
  changed() {
    this.onChange?.();
  }
  onBalls() {
    return this.balls.filter((b) => b.active && (this.phase === 'colour' ? b.value > 1 : b.value === this.onValue));
  }
  selectable() {
    return this.balls.filter((b) => b.active && b.value > 1);
  }
  snapshot(): Snapshot {
    return {
      balls: cloneBalls(this.balls),
      phase: this.phase,
      clearValue: this.clearValue,
      turn: this.turn,
      hand: this.hand,
      freeAvailable: this.freeAvailable,
      freeBall: this.freeBall,
      scores: [...this.scores],
      break: this.break,
      highest: [...this.highest],
    };
  }
  restore(s: Snapshot, score = true) {
    this.world.balls = cloneBalls(s.balls);
    this.phase = s.phase;
    this.clearValue = s.clearValue;
    this.turn = s.turn;
    this.hand = s.hand;
    this.freeAvailable = s.freeAvailable;
    this.freeBall = s.freeBall;
    if (score) {
      this.scores = [...s.scores];
      this.break = s.break;
      this.highest = [...s.highest];
    }
    this.world.resetEvents();
    this.status = this.humanTurn ? 'ready' : 'thinking';
  }
  reset(mode: Mode = this.mode, layout: 'standard' | 'line' | 'colours' = 'standard') {
    this.mode = mode;
    this.world.balls = rack(layout);
    this.world.time = 0;
    this.world.resetEvents();
    this.scores = [0, 0];
    this.highest = [0, 0];
    this.break = 0;
    this.turn = 0;
    this.phase = layout === 'colours' ? 'clear' : 'red';
    this.clearValue = 2;
    this.status = 'ready';
    this.hand = mode === 'ai';
    this.freeAvailable = false;
    this.freeBall = null;
    this.foul = this.lastFoul = null;
    this.winner = null;
    this.before = null;
    this.undoStack = [];
    this.misses = 0;
    this.warning = false;
    this.blackChoice = false;
    this.shotCount = 0;
    this.frame++;
    this.message = mode === 'ai' ? '在 D 区调整白球，然后瞄准开球' : '自由击球，也可以移动球来布置练习';
    this.changed();
  }
  nominateFree(id: number | null) {
    if (!this.freeAvailable || !['ready', 'thinking'].includes(this.status)) return;
    if (id !== null && !this.balls.some((b) => b.active && b.id === id && b.value !== this.onValue && b.value > 0))
      return;
    this.freeBall = id;
    this.changed();
  }
  place(id: number, p: Vec) {
    if (!this.humanTurn || this.status !== 'ready') return false;
    if (this.blackChoice || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
    if (this.mode === 'ai' && (id !== 0 || !this.hand || !inD(p))) return false;
    if (!validPosition(p, this.balls, id)) return false;
    const b = this.balls.find((b) => b.id === id);
    if (!b) return false;
    b.x = p.x;
    b.y = p.y;
    b.active = true;
    b.vx = b.vy = b.rx = b.ry = 0;
    this.changed();
    return true;
  }
  fullVisibility(balls = this.balls, cue = balls[0], phase = this.phase, value = this.onValue, extremes = true) {
    const on = balls.filter((b) => b.active && (phase === 'colour' ? b.value > 1 : b.value === value));
    return on.some((b) => {
      const d = sub(b, cue),
        n = unit({ x: -d.y, y: d.x });
      const blockers = balls.filter(
        (o) => o.active && o.id !== 0 && o.id !== b.id && (phase === 'red' ? o.value !== 1 : true),
      );
      if (!extremes)
        return [-1, -0.5, 0, 0.5, 1].some((side) =>
          pathClear(cue, add(b, mul(n, R * 1.98 * side)), blockers, [], R * 1.999),
        );
      return [-1, 1].every((side) => pathClear(cue, add(b, mul(n, R * 1.999 * side)), blockers, [], R * 1.999));
    });
  }
  isSnookered() {
    if (!this.hand) return !this.fullVisibility();
    for (let x = BAULK - DR; x <= BAULK; x += 0.024)
      for (let y = H / 2 - DR; y <= H / 2 + DR; y += 0.024) {
        const p = { x, y };
        if (inD(p) && validPosition(p, this.balls, 0) && this.fullVisibility(this.balls, { ...this.cue, ...p }))
          return false;
      }
    return true;
  }
  shoot(angle: number, power: number, spin: Vec = { x: 0, y: 0 }) {
    if (
      !['ready', 'thinking'].includes(this.status) ||
      this.blackChoice ||
      !Number.isFinite(angle) ||
      !Number.isFinite(power)
    )
      return false;
    if (
      !Number.isFinite(spin.x) ||
      !Number.isFinite(spin.y) ||
      !this.cue.active ||
      (this.mode === 'ai' && this.hand && !inD(this.cue))
    )
      return false;
    this.before = this.snapshot();
    if (this.mode === 'practice') {
      this.undoStack.push(this.before);
      if (this.undoStack.length > 20) this.undoStack.shift();
    }
    const touching = this.balls.filter((b) => b.id !== 0 && b.active && distance(this.cue, b) <= R * 2 + 0.00002);
    this.touched = touching
      .filter((b) => (this.phase === 'colour' ? b.value > 1 : b.value === this.onValue) || b.id === this.freeBall)
      .map((b) => b.id);
    const dir = { x: Math.cos(angle), y: Math.sin(angle) };
    this.pushed = touching.filter((b) => dot(sub(b, this.cue), dir) > 0.00001).map((b) => b.id);
    this.touchFoul = this.pushed.length > 0;
    this.world.strike(angle, clamp(power, 1, 100), { x: clamp(spin.x, -1, 1), y: clamp(spin.y, -1, 1) });
    this.status = 'moving';
    this.hand = false;
    this.quiet = 0;
    this.elapsed = 0;
    this.foul = null;
    this.shotCount++;
    this.message = this.humanTurn ? '球在运动中' : '电脑击球';
    this.changed();
    return true;
  }
  tick(dt = DT) {
    if (this.status !== 'moving') {
      this.world.time += dt;
      return;
    }
    this.world.tick(dt);
    this.elapsed += dt;
    this.quiet = this.world.moving() ? 0 : this.quiet + dt;
    if (this.quiet > 0.18 || this.elapsed > 48) {
      this.balls.forEach((b) => {
        b.vx = b.vy = b.rx = b.ry = b.side = 0;
      });
      this.finishShot();
    }
  }
  spot(ball: Ball) {
    ball.active = false;
    const pos = SPOTS[ball.value];
    if (!pos) return;
    const options = [pos, ...[7, 6, 5, 4, 3, 2].map((v) => SPOTS[v])];
    let p = options.find((v) => validPosition(v, this.balls, ball.id));
    if (!p) {
      for (let d = 0.0002; d < W && !p; d += 0.0002) {
        const q = { x: pos.x + d, y: pos.y };
        if (validPosition(q, this.balls, ball.id)) p = q;
      }
      if (!p && ball.value >= 6)
        for (let d = 0.0002; d < W && !p; d += 0.0002) {
          const q = { x: pos.x - d, y: pos.y };
          if (validPosition(q, this.balls, ball.id)) p = q;
        }
    }
    if (p) {
      Object.assign(ball, p);
      ball.active = true;
      ball.sunkAt = -100;
      ball.vx = ball.vy = ball.rx = ball.ry = 0;
    }
  }
  spotCue() {
    const candidates: Vec[] = [
      { x: 0.58, y: H / 2 + 0.14 },
      { x: 0.6, y: H / 2 },
    ];
    for (let x = BAULK; x > BAULK - DR; x -= 0.02)
      for (let y = H / 2 - DR; y <= H / 2 + DR; y += 0.02) candidates.push({ x, y });
    const p = candidates.find((p) => inD(p) && validPosition(p, this.balls, 0));
    if (p) Object.assign(this.cue, p, { active: true, sunkAt: -100, vx: 0, vy: 0, rx: 0, ry: 0 });
    this.hand = true;
  }
  private setNewTurn() {
    this.break = 0;
    this.phase = this.reds > 0 ? 'red' : 'clear';
    if (this.phase === 'clear')
      this.clearValue = Math.min(...this.balls.filter((b) => b.active && b.value > 1).map((b) => b.value), 7);
    this.freeBall = null;
    this.freeAvailable = false;
  }
  finishShot() {
    if (!this.before) return;
    const potted = this.world.potted.map((id) => this.balls.find((b) => b.id === id)!),
      off = this.world.off.map((id) => this.balls.find((b) => b.id === id)!);
    const first = this.world.first.map((id) => this.balls.find((b) => b.id === id)!);
    if (this.mode === 'practice') {
      const points = potted.reduce((n, b) => n + b.value, 0);
      this.scores[0] += points;
      this.break = points > 0 && this.cue.active ? this.break + points : 0;
      this.highest[0] = Math.max(this.highest[0], this.break);
      [...potted, ...off]
        .filter((b) => b.value > 1)
        .sort((a, b) => b.value - a.value)
        .forEach((b) => this.spot(b));
      if (!this.cue.active) this.spotCue();
      this.message = points ? `进球 +${points} · 继续练习` : !this.before.balls[0].active ? '白球已复位' : '继续练习';
      this.status = 'ready';
      this.changed();
      return;
    }
    // After a red, every colour is available. The actual first contact selects
    // this stroke's colour; no UI nomination or stale default can reject it.
    const touchedColour =
      this.touched.length === 1 ? (this.before.balls.find((b) => b.id === this.touched[0])?.value ?? 0) : 0;
    const value =
      this.phase === 'colour'
        ? first.length === 1 && first[0].value > 1
          ? first[0].value
          : first.length === 0
            ? touchedColour
            : 0
        : this.onValue;
    const free = this.freeBall;
    const firstGood =
      free !== null
        ? first.some((b) => b.id === free) && first.every((b) => b.id === free || b.value === value)
        : first.length > 0 && first.every((b) => b.value === value) && (first.length === 1 || value === 1);
    const touchingGood = this.touched.length > 0 && !this.touchFoul;
    const wrongFirst = !firstGood && !touchingGood;
    const illegalPots = potted.filter((b) => b.value === 0 || (b.id !== free && b.value !== value));
    const errors: string[] = [];
    if (wrongFirst) errors.push(first.length ? `先碰到${first.map((b) => NAMES[b.value]).join('、')}` : '未碰到目标球');
    if (this.touchFoul) errors.push('贴球推杆');
    if (potted.some((b) => b.value === 0)) errors.push('白球落袋');
    if (illegalPots.some((b) => b.value > 0)) errors.push('非目标球落袋');
    if (off.length) errors.push('球离开台面');
    const wasFinalBlack = this.before.balls.filter((b) => b.active && b.value > 0).every((b) => b.value === 7);
    let points = 0;
    if (free !== null && value > 1) points = potted.some((b) => b.id === free || b.value === value) ? value : 0;
    else
      points = potted
        .filter((b) => b.value === value || b.id === free)
        .reduce((n, b) => n + (b.id === free ? value : b.value), 0);
    // A free ball must not be used as the sole snookering ball after a safety.
    if (
      free !== null &&
      !points &&
      this.balls.filter((b) => b.active && b.value > 0).length > 2 &&
      this.isSnookered()
    ) {
      const without = this.balls.map((b) => (b.id === free ? { ...b, active: false } : b));
      if (this.fullVisibility(without)) errors.push('利用自由球形成斯诺克');
    }
    const foul = errors.length > 0;
    [...potted, ...off]
      .filter((b) => b.value > 1 && (foul || this.phase !== 'clear' || b.id === free))
      .sort((a, b) => b.value - a.value)
      .forEach((b) => this.spot(b));
    if (!this.cue.active) this.spotCue();
    if (foul) {
      const involved = [
        ...(wrongFirst ? first : []),
        ...this.pushed.map((id) => this.balls.find((b) => b.id === id)!),
        ...illegalPots,
        ...off,
      ];
      const penalty = Math.max(4, value, ...involved.map((b) => (b.id === free ? value : b.value)));
      const beforeRemaining =
        this.before.balls.filter((b) => b.active && b.value === 1).length * 8 +
        (this.before.phase === 'colour' ? 7 : 0) +
        this.before.balls.filter((b) => b.active && b.value > 1).reduce((sum, b) => sum + b.value, 0);
      const neededBefore = Math.abs(this.before.scores[0] - this.before.scores[1]) > beforeRemaining;
      this.scores[1 - this.turn] += penalty;
      const neededAfter = Math.abs(this.scores[0] - this.scores[1]) > this.remaining;
      // Three misses concern an unobstructed full-ball CENTRAL contact, not
      // visibility of both extreme edges (the different free-ball criterion).
      const fullContact = this.before.balls.some(
        (b) =>
          b.active &&
          b.value > 0 &&
          (this.before!.phase === 'colour' ? b.value > 1 : b.value === value) &&
          pathClear(this.before!.balls[0], b, this.before!.balls, [0, b.id], R * 2),
      );
      const miss = wrongFirst && (!(neededBefore || neededAfter) || (this.warning && fullContact)) && !this.touchFoul;
      this.foul = { points: penalty, reason: errors.join(' · '), miss, offender: this.turn, fullContact };
      this.lastFoul = this.foul;
      this.turn = 1 - this.turn;
      this.setNewTurn();
      this.freeAvailable = this.isSnookered();
      this.message = `犯规，${this.turn === 0 ? '你' : '电脑'} +${penalty} 分 · ${errors.join(' · ')}`;
      if (this.warning && miss && fullContact) {
        this.winner = this.turn;
        this.status = 'over';
        this.message = '连续三次未解到可直击目标球，判负';
      } else this.status = 'decision';
    } else {
      this.misses = 0;
      this.warning = false;
      this.freeAvailable = false;
      this.freeBall = null;
      if (points > 0) {
        this.scores[this.turn] += points;
        this.break += points;
        this.highest[this.turn] = Math.max(this.highest[this.turn], this.break);
        if (this.phase === 'red') this.phase = 'colour';
        else if (this.phase === 'colour') {
          this.phase = this.reds > 0 ? 'red' : 'clear';
          this.clearValue = 2;
        } else if (potted.some((b) => b.value === value && b.id !== free)) this.clearValue++;
        this.message = `进球 +${points} · 单杆 ${this.break} 分`;
      } else {
        this.turn = 1 - this.turn;
        this.setNewTurn();
        this.message = `${this.turn === 0 ? '轮到你' : '轮到电脑'}击球`;
      }
      this.status = this.humanTurn ? 'ready' : 'thinking';
    }
    if (wasFinalBlack && (foul || points > 0)) this.endBlack();
    else if (!foul && this.phase === 'clear' && this.clearValue > 7) this.endBlack();

    this.changed();
  }
  resolveFoul(action: 'accept' | 'again' | 'replace') {
    if (this.status !== 'decision' || !this.foul || !this.before) return;
    const foul = this.foul;
    // Playing again uses the current position; replacement requires a Miss.
    if (action === 'replace' && !foul.miss) return;
    if (action === 'replace') {
      this.restore(this.before, false);
      this.break = 0;
      this.freeAvailable = false;
      this.freeBall = null;
      if (foul.fullContact) this.misses++;
      else this.misses = 0;
      this.warning = this.misses >= 2;
      this.message = this.warning ? '警告：再次未解到可直击目标球将判负' : '恢复原位，由犯规方重打';
    } else if (action === 'again') {
      this.turn = foul.offender;
      this.setNewTurn();
      this.misses = 0;
      this.warning = false;
      this.message = '由犯规方从当前球位继续';
    } else {
      this.misses = 0;
      this.warning = false;
      this.message = this.freeAvailable ? '获得自由球，可指定其他球作为目标球' : '从当前球位继续';
    }
    this.foul = null;
    this.status = this.humanTurn ? 'ready' : 'thinking';
    this.changed();
  }
  private endBlack() {
    this.foul = null;
    if (this.scores[0] === this.scores[1]) {
      const black = this.balls.find((b) => b.value === 7)!;
      this.spot(black);
      this.spotCue();
      this.phase = 'clear';
      this.clearValue = 7;
      this.break = 0;
      this.freeAvailable = false;
      this.freeBall = null;
      this.turn = Math.random() < 0.5 ? 0 : 1;
      this.blackChoice = this.turn === 0;
      this.status = this.humanTurn ? 'ready' : 'thinking';
      this.message = this.blackChoice
        ? '比分相同，重置黑球。你赢得掷币，请选择先后手'
        : '比分相同，重置黑球。电脑赢得掷币并选择先手';
    } else {
      this.winner = this.scores[0] > this.scores[1] ? 0 : 1;
      this.status = 'over';
      this.message = this.winner === 0 ? '你赢下了这一局' : '电脑赢下了这一局';
    }
  }
  chooseBlack(first: boolean) {
    if (!this.blackChoice) return;
    this.turn = first ? 0 : 1;
    this.blackChoice = false;
    this.status = first ? 'ready' : 'thinking';
    this.message = '重置黑球 · 第一次得分或犯规决定胜负';
    this.changed();
  }
  undo() {
    if (this.mode !== 'practice' || this.status === 'moving') return false;
    const s = this.undoStack.pop();
    if (!s) return false;
    this.restore(s);
    this.message = '已恢复上一杆球位';
    this.changed();
    return true;
  }
  concede() {
    if (!this.canConcede) return;
    this.winner = 1;
    this.status = 'over';
    this.message = '你已认输';
    this.changed();
  }
}

export type AIShot = { angle: number; power: number; spin: Vec; value: number; rating: number; freeId?: number };
export type ShotSuggestion = {
  angle: number;
  ballId: number;
  pocket?: number;
  kind: 'pot' | 'contact' | 'escape';
  rating: number;
};
export function recommendShot(game: SnookerGame): ShotSuggestion | null {
  const cue = game.cue,
    balls = game.balls;
  const targets = balls.filter(
    (b) =>
      b.active &&
      b.value > 0 &&
      (game.mode === 'practice' ||
        b.id === game.freeBall ||
        (game.phase === 'colour' ? b.value > 1 : b.value === game.onValue)),
  );
  if (!cue.active || !targets.length) return null;
  let best: ShotSuggestion | null = null;
  for (const ball of targets)
    for (let pocket = 0; pocket < POCKETS.length; pocket++) {
      const out = unit(sub(POCKETS[pocket], ball)),
        ghost = sub(ball, mul(out, 2 * R));
      const incoming = unit(sub(ghost, cue)),
        cut = dot(incoming, out);
      if (cut < 0.3 || !validPosition(ghost, balls, ball.id)) continue;
      if (!pathClear(cue, ghost, balls, [0, ball.id]) || !pathClear(ball, POCKETS[pocket], balls, [0, ball.id]))
        continue;
      // Check the actual rounded jaws as well as intervening balls.
      if (
        raycast(cue, incoming, balls)?.ball?.id !== ball.id ||
        raycast(ball, out, balls, 10, [0, ball.id])?.pocket !== pocket
      )
        continue;
      const d1 = distance(cue, ghost),
        d2 = distance(ball, POCKETS[pocket]);
      const rating = cut * cut * 5 - d1 * 0.85 - d2 * 0.65;
      if (!best || rating > best.rating)
        best = { angle: Math.atan2(incoming.y, incoming.x), ballId: ball.id, pocket, kind: 'pot', rating };
    }
  if (best) return best;
  // No clean pot: show an accessible legal contact, never an obstructed pot.
  for (const ball of targets) {
    const base = Math.atan2(ball.y - cue.y, ball.x - cue.x),
      arc = Math.asin(Math.min(0.999, (2 * R) / distance(cue, ball)));
    for (const fraction of [0, -0.65, 0.65, -0.9, 0.9]) {
      const angle = base + arc * fraction,
        hit = raycast(cue, { x: Math.cos(angle), y: Math.sin(angle) }, balls);
      if (hit?.ball?.id !== ball.id) continue;
      const rating = -hit.distance - Math.abs(fraction) * 0.35;
      if (!best || rating > best.rating) best = { angle, ballId: ball.id, kind: 'contact', rating };
    }
  }
  if (best) return best;
  // In a snooker, frame a possible cushion escape instead of an illegal ball.
  for (let step = 0; step < 360; step++) {
    const angle = (step * Math.PI) / 180;
    let origin: Vec = cue,
      dir = { x: Math.cos(angle), y: Math.sin(angle) },
      travel = 0;
    for (let bounce = 0; bounce < 3; bounce++) {
      const hit = raycast(origin, dir, balls);
      if (!hit || hit.pocket !== undefined) break;
      travel += hit.distance;
      if (hit.ball) {
        const rating = -travel - bounce * 2;
        if (targets.includes(hit.ball) && (!best || rating > best.rating))
          best = { angle, ballId: hit.ball.id, kind: 'escape', rating };
        break;
      }
      dir = sub(dir, mul(hit.normal, 2 * dot(dir, hit.normal)));
      origin = add(hit.point, mul(dir, 0.0001));
    }
  }
  return best;
}
export function planAI(game: SnookerGame, exact = false): AIShot {
  const cue = game.cue,
    balls = game.balls;
  const targets = balls.filter(
    (b) =>
      b.active &&
      b.value > 0 &&
      (game.freeAvailable || (game.phase === 'colour' ? b.value > 1 : b.value === game.onValue)),
  );
  const freeFor = (ball: Ball) =>
    game.freeAvailable && game.phase !== 'colour' && ball.value !== game.onValue ? ball.id : undefined;
  const candidates: (AIShot & { preferredPower: number })[] = [];
  const simulate = (shot: AIShot) => {
    const sim = new World(cloneBalls(balls));
    sim.strike(shot.angle, shot.power, shot.spin);
    for (let t = 0; t < 4800; t++) {
      sim.tick();
      if (t > 50 && !sim.moving()) break;
    }
    return sim;
  };
  const isLegal = (sim: World, c: AIShot) => {
    const potted = sim.potted.map((id) => sim.balls.find((b) => b.id === id)!);
    return (
      !sim.moving() &&
      !sim.off.length &&
      sim.balls[0].active &&
      sim.first.length > 0 &&
      (c.freeId !== undefined
        ? sim.first.includes(c.freeId) &&
          sim.first.every((id) => id === c.freeId || sim.balls.find((b) => b.id === id)!.value === game.onValue) &&
          potted.every((b) => b.id === c.freeId || b.value === game.onValue)
        : sim.first.every((id) => sim.balls.find((b) => b.id === id)!.value === c.value) &&
          potted.every((b) => b.value === c.value))
    );
  };
  // Reward a usable next pot, not merely the minimum speed that reaches a pocket.
  const positionScore = (sim: World) => {
    const cue = sim.balls[0],
      reds = sim.balls.some((b) => b.active && b.value === 1);
    const next = sim.balls.filter(
      (b) =>
        b.active &&
        (game.phase === 'red'
          ? b.value > 1
          : game.phase === 'colour' && reds
            ? b.value === 1
            : b.value === (game.phase === 'clear' ? game.clearValue + 1 : 2)),
    );
    let best = 0;
    for (const ball of next)
      for (const pocket of POCKETS) {
        const out = unit(sub(pocket, ball)),
          ghost = sub(ball, mul(out, 2 * R)),
          dir = unit(sub(ghost, cue)),
          cut = dot(dir, out);
        if (
          cut < 0.35 ||
          !validPosition(ghost, sim.balls, ball.id) ||
          !pathClear(cue, ghost, sim.balls, [0, ball.id]) ||
          !pathClear(ball, pocket, sim.balls, [0, ball.id])
        )
          continue;
        if (raycast(ball, out, sim.balls, 10, [0, ball.id])?.pocket === undefined) continue;
        best = Math.max(best, cut * 2.5 - distance(cue, ghost) * 0.45 - distance(ball, pocket) * 0.3);
      }
    return best - Math.max(0, 0.14 - Math.min(cue.x, W - cue.x, cue.y, H - cue.y)) * 3;
  };
  const clustered = (list: Ball[]) =>
    list
      .filter((b) => b.active && b.value === 1)
      .reduce((count, b, _, reds) => count + reds.filter((o) => o.id > b.id && distance(b, o) < R * 3.2).length, 0);
  const initialCluster = clustered(balls);
  for (const ball of targets)
    for (const pocket of POCKETS) {
      const out = unit(sub(pocket, ball)),
        ghost = sub(ball, mul(out, R * 2)),
        dir = unit(sub(ghost, cue)),
        cut = dot(dir, out);
      if (cut < 0.24 || !validPosition(ghost, balls, ball.id)) continue;
      if (!pathClear(cue, ghost, balls, [0, ball.id]) || !pathClear(ball, pocket, balls, [0, ball.id])) continue;
      const h = raycast(cue, dir, balls, distance(cue, ghost) + 0.015);
      if (h && h.ball?.id !== ball.id) continue;
      const d1 = distance(cue, ghost),
        d2 = distance(ball, pocket);
      const objectSpeed = Math.sqrt(0.24 + 0.23 * d2) / 0.72;
      const speed = Math.sqrt(Math.pow(objectSpeed / cut, 2) + 0.23 * d1) / 0.72;
      const power = speedToPower(speed);
      const rating = cut * 3 - d1 * 0.35 - d2 * 0.45 + (freeFor(ball) !== undefined ? game.onValue : ball.value) * 0.07;
      candidates.push({
        angle: Math.atan2(dir.y, dir.x),
        power,
        preferredPower: clamp(28 + d1 * 10 + d2 * 9, 30, 78),
        value: ball.value,
        spin: { x: 0, y: 0 },
        rating,
        freeId: freeFor(ball),
      });
    }
  candidates.sort((a, b) => b.rating - a.rating);
  let chosen: AIShot | undefined;
  let best = -Infinity;
  // Verify promising pots against precisely the same physics used by the game.
  for (const c of candidates.slice(0, game.difficulty === 'expert' ? 10 : 6)) {
    const options = [
      { power: c.power, spin: { x: 0, y: 0 } },
      { power: clamp(Math.max(c.power * 1.18, c.preferredPower), 1, 100), spin: { x: 0, y: 0 } },
      { power: clamp(Math.max(c.power * 1.4, 72), 1, 100), spin: { x: 0, y: 0.22 } },
      { power: clamp(Math.max(c.power * 1.35, 66), 1, 100), spin: { x: 0, y: -0.25 } },
    ];
    for (const option of options) {
      const shot = { ...c, ...option },
        sim = simulate(shot);
      if (!isLegal(sim, shot) || !sim.potted.length) continue;
      const score =
        10 +
        c.rating +
        sim.potted.length +
        positionScore(sim) +
        Math.min(2, Math.max(0, initialCluster - clustered(sim.balls)) * 0.25) -
        Math.abs(shot.power - c.preferredPower) * 0.025;
      if (score > best) {
        chosen = shot;
        best = score;
      }
    }
    if (chosen && game.difficulty !== 'expert') break;
  }
  if (!chosen) {
    const angles: number[] = [];
    for (const ball of targets) {
      const base = Math.atan2(ball.y - cue.y, ball.x - cue.x),
        arc = Math.asin(Math.min(0.999, (R * 2) / distance(cue, ball)));
      for (const s of [0, -0.9, 0.9, -0.6, 0.6]) angles.push(base + arc * s);
    }
    for (let i = 0; i < 480; i++) angles.push((i / 480) * Math.PI * 2);
    const escapes: AIShot[] = [];
    for (const angle of angles) {
      let start: Vec = cue,
        direction = { x: Math.cos(angle), y: Math.sin(angle) },
        total = 0;
      for (let bounce = 0; bounce < 3; bounce++) {
        const hit = raycast(start, direction, balls);
        if (!hit) break;
        if (hit.pocket !== undefined) break;
        total += hit.distance;
        if (hit.ball) {
          if (targets.includes(hit.ball)) {
            const cut = Math.abs(dot(direction, hit.normal)),
              rating = 4 - bounce * 1.6 - total * 0.3 + (1 - cut) * 0.6;
            escapes.push({
              angle,
              power: speedToPower(Math.sqrt(0.23 * total + 0.22) / (0.72 * Math.pow(0.8, bounce))),
              value: hit.ball.value,
              spin: { x: 0, y: -0.08 },
              rating,
              freeId: freeFor(hit.ball),
            });
          }
          break;
        }
        direction = sub(direction, mul(hit.normal, 2 * dot(direction, hit.normal)));
        start = add(hit.point, mul(direction, 0.0001));
      }
    }
    escapes.sort((a, b) => b.rating - a.rating);
    const distinct = escapes
      .filter((c, i) => escapes.slice(0, i).every((p) => Math.abs(p.angle - c.angle) > 0.012))
      .slice(0, 6);
    let safeBest = -Infinity;
    for (const c of distinct)
      for (const power of [c.power, Math.max(52, c.power), Math.max(76, c.power)]) {
        const shot = { ...c, power: clamp(power, 1, 100) },
          sim = simulate(shot);
        if (!isLegal(sim, shot)) continue;
        const separation = sim.balls
          .filter((b) => b.active && b.value > 0)
          .reduce((near, b) => Math.min(near, distance(sim.balls[0], b)), W);
        const spread = Math.min(4, Math.max(0, initialCluster - clustered(sim.balls)) * 0.45);
        const score = c.rating + spread + separation * 0.5 + sim.potted.length * 3 - power * 0.003;
        if (score > safeBest) {
          chosen = shot;
          safeBest = score;
        }
      }
    // Keep the best geometric escape when every simulation predicts a foul.
    if (!chosen) chosen = escapes[0];
  }
  if (!chosen) {
    const b = targets[0] ?? balls.find((b) => b.active && b.value > 0)!;
    chosen = {
      angle: Math.atan2(b.y - cue.y, b.x - cue.x),
      power: 32,
      spin: { x: 0, y: 0 },
      value: b.value,
      rating: 0,
      freeId: freeFor(b),
    };
  }
  if (!exact) {
    const error = game.difficulty === 'easy' ? 0.009 : game.difficulty === 'club' ? 0.002 : 0.00035;
    chosen.angle += (Math.random() + Math.random() - 1) * error;
    chosen.power *= 1 + (Math.random() - 0.5) * (game.difficulty === 'easy' ? 0.08 : 0.025);
  }
  chosen.power = clamp(chosen.power, 1, 100);
  return chosen;
}
