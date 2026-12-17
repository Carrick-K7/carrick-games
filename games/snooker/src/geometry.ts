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
  // Vertical displacement of the centre relative to a supported ball.
  z: number;
  vz: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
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
export const cloneBalls = (balls: Ball[]) => balls.map((b) => ({ ...b }));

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

export function newBall(id: number, value: number, p: Vec): Ball {
  return {
    id,
    value,
    ...p,
    vx: 0,
    vy: 0,
    rx: 0,
    ry: 0,
    side: 0,
    z: 0,
    vz: 0,
    qx: 0,
    qy: 0,
    qz: 0,
    qw: 1,
    active: true,
    sunkAt: -100,
    pocket: -1,
  };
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
            x: SPOTS[6].x + R * 2 + 0.0005 + row * R * Math.sqrt(3),
            y: H / 2 + (n * 2 - row) * R,
          }),
        );
  if (layout === 'line')
    for (let n = 0; n < 15; n++) balls.push(newBall(id++, 1, { x: W * 0.66, y: 0.18 + (n * (H - 0.36)) / 14 }));
  return balls;
}
export function nearest(p: Vec, a: Vec, b: Vec): Vec {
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
    !POCKETS.some((k) => distance(p, k) <= k.well)
  );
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
