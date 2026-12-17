import {
  BAULK,
  DR,
  H,
  R,
  add,
  sub,
  mul,
  dot,
  unit,
  distance,
  pathClear,
  validPosition,
  inD,
  type Vec,
  type Ball,
} from './geometry';

const diameter = 2 * R;
const circle = { x: BAULK, y: H / 2 };
const perp = (v: Vec) => ({ x: -v.y, y: v.x });

// The cue centre is tangent to a circle of radius two ball radii.
// Offsetting the target perpendicular to the centre line underestimates
// the arc, especially when the balls are close.
export function visible(cue: Vec, target: Ball, blockers: Ball[], extremes: boolean) {
  const d = distance(cue, target);
  if (d <= diameter + 1e-8) return true;
  const dir = unit(sub(target, cue)),
    sin = diameter / d,
    cos = Math.sqrt(1 - sin * sin);
  const limit = d * cos;
  const clear = (ray: Vec) => pathClear(cue, add(cue, mul(ray, limit)), blockers, [], diameter - 1e-9);
  const left = clear(add(mul(dir, cos), mul(perp(dir), sin)));
  const right = clear(sub(mul(dir, cos), mul(perp(dir), sin)));
  if (extremes) return left && right;
  if (left || right) return true;
  // Test the open intervals between silhouettes for a partial hit.
  const arc = Math.asin(sin),
    boundaries = [-arc, arc];
  for (const b of blockers) {
    const v = sub(b, cue),
      a = Math.atan2(dot(v, perp(dir)), dot(v, dir));
    const half = Math.asin(Math.min(1, diameter / distance(b, cue)));
    for (const u of [a - half, a + half]) if (Math.abs(u) < arc) boundaries.push(u);
  }
  boundaries.sort((a, b) => a - b);
  return boundaries.some((v, i) => {
    if (i === 0) return false;
    const t = (v + boundaries[i - 1]) / 2;
    const ray = add(mul(dir, Math.cos(t)), mul(perp(dir), Math.sin(t)));
    const travel = d * Math.cos(t) - Math.sqrt(Math.max(0, diameter ** 2 - (d * Math.sin(t)) ** 2));
    return pathClear(cue, add(cue, mul(ray, travel)), blockers, [], diameter - 1e-9);
  });
}

type Line = { n: Vec; c: number };
type Circle = Vec & { r: number };
function crossings(line: Line, disk: Circle, visit: (p: Vec) => boolean) {
  const offset = line.c - dot(line.n, disk);
  if (Math.abs(offset) > disk.r + 1e-9) return false;
  const mid = add(disk, mul(line.n, offset));
  const side = mul(perp(line.n), Math.sqrt(Math.max(0, disk.r ** 2 - offset ** 2)));
  return visit(add(mid, side)) || visit(sub(mid, side));
}

// With cue ball in hand, visibility changes on the common tangents
// of expanded target/blocker circles. Check their arrangement inside
// the D, including its chord, arc and occupied placement boundaries.
export function visibleFromD(balls: Ball[], targets: Ball[], blockers: Ball[]) {
  const disks: Circle[] = [
    { ...circle, r: DR },
    ...balls
      .filter((b) => b.id && b.active && distance(b, circle) < DR + diameter + 0.001)
      .map((b) => ({ x: b.x, y: b.y, r: diameter + 0.00010001 })),
  ];
  return targets.some((target) => {
    const visit = (p: Vec) => inD(p) && validPosition(p, balls, 0) && visible(p, target, blockers, true);
    if (visit(circle) || visit({ x: BAULK - DR, y: H / 2 })) return true;
    const lines: Line[] = [{ n: { x: 1, y: 0 }, c: BAULK }];
    for (const other of blockers) {
      const axis = unit(sub(other, target)),
        d = distance(other, target);
      for (const side of [-1, 1])
        for (const f of [0, (2 * side * diameter) / d]) {
          if (Math.abs(f) > 1) continue;
          const n = add(mul(axis, f), mul(perp(axis), Math.sqrt(1 - f * f)));
          const c = dot(n, target) + side * diameter;
          if (Math.abs(dot(n, circle) - c) <= DR) lines.push({ n, c });
        }
    }
    for (let i = 0; i < disks.length; i++) {
      const a = disks[i];
      for (let j = 0; j < i; j++) {
        const b = disks[j],
          d = distance(a, b);
        if (!d) continue;
        const n = unit(sub(b, a)),
          c = dot(n, a) + (a.r * a.r - b.r * b.r + d * d) / (2 * d);
        if (crossings({ n, c }, a, visit)) return true;
      }
    }
    for (let i = 0; i < lines.length; i++) {
      const a = lines[i];
      for (const disk of disks) if (crossings(a, disk, visit)) return true;
      for (let j = 0; j < i; j++) {
        const b = lines[j],
          det = dot(perp(a.n), b.n);
        if (
          Math.abs(det) > 1e-10 &&
          visit({ x: (a.c * b.n.y - b.c * a.n.y) / det, y: (a.n.x * b.c - b.n.x * a.c) / det })
        )
          return true;
      }
    }
    return false;
  });
}

// Conservative impossibility test for referee discretion. If no point
// on the target's contact circle is physically accessible, even a bank
// cannot reach it. Do not excuse a stroke with insufficient pace.
export function sealed(target: Ball, balls: Ball[]) {
  const blockers = balls.filter((b) => b.active && b.id !== 0 && b !== target && distance(b, target) < 2 * diameter);
  if (!blockers.length) return false;
  const edges = [0];
  for (const b of blockers) {
    const a = Math.atan2(b.y - target.y, b.x - target.x),
      s = Math.acos(distance(b, target) / (2 * diameter));
    edges.push(a - s, a + s);
  }
  return edges.every((a) => {
    const p = add(target, { x: diameter * Math.cos(a), y: diameter * Math.sin(a) });
    return blockers.some((b) => distance(b, p) < diameter - 1e-8);
  });
}
