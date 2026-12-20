import { shoulderAt } from './table-spec';
import { rimContact } from './pocket-contact';
import { TABLE, W, H, R, DT, POCKETS, EDGES, clamp, dot, unit, type Ball, type Vec } from './geometry';
import { cuePose, followTravel, launchSpeed, type CuePose } from './stroke';

export type PhysicsEvent = {
  type: 'ball' | 'cushion' | 'pot';
  speed: number;
  a: number;
  b?: number;
  time: number;
  point: Vec;
  normal: Vec;
  pocket?: number;
  surface?: 'leather' | 'liner' | 'rubber';
};
const diameter = 2 * R;
const gravity = 9.81;
const eps = 1e-9;
const restitution = 0.95;
// Transcendental functions can differ by a last bit across JS engines.
// Quantize the initial impulse for every player at 1e-11 SI precision.
// Integration and collision normals use bounded squared norms and sqrt.
// Never round positions or re-anchor a trajectory between strokes.
const impulseComponent = (v: number) => Math.round(v * 1e11) / 1e11;
// Standard rolling deceleration is from Mathavan et al., AJP 77 (2009).
// Fast is an estimate from straight run-outs in the 1997 broadcast.
// Both are in m/s². The preset is independent of venue and game mode.
export const CLOTH = { slide: 2.04, roll: 0.125, nap: 0.008, spin: 12 };
export const ROLL_DECELERATION = { standard: CLOTH.roll, fast: 0.083 } as const;
export type ClothPace = keyof typeof ROLL_DECELERATION;
const friction = 0.022;
// Mathavan, Jackson & Parkin (2010), doi:10.1243/09544062JMES1964.
// The rigid cushion estimate applies to the full rail up to 2.5 m/s
// normal speed. Blend into the softer jaw using the actual shoulder.
const cushionFriction = 0.14;
function railFraction(b: Ball) {
  return clamp((shoulderAt(b.x, b.y) - TABLE.jawRadius) / (TABLE.shoulderRadius - TABLE.jawRadius), 0, 1);
}
function railRestitution(b: Ball, speed: number) {
  const jaw = clamp(0.886 - 0.039 * speed, 0.67, 0.88);
  const rail = clamp(0.98 - 0.12 * (speed - 2.5), 0.67, 0.98);
  return jaw + railFraction(b) * (rail - jaw);
}
const tangentImpulse = (slip: number, normalImpulse: number) =>
  clamp(slip / 7, -friction * normalImpulse, friction * normalImpulse);
export function departureDirection(incoming: Vec, normal: Vec) {
  const j = (1 + restitution) * Math.max(0, dot(incoming, normal)) * 0.5;
  const jt = tangentImpulse(incoming.y * normal.x - incoming.x * normal.y, j);
  return unit({ x: normal.x * j - normal.y * jt, y: normal.y * j + normal.x * jt });
}

function cloth(b: Ball, dt: number, roll: number) {
  const sx = b.vx - b.rx,
    sy = b.vy - b.ry,
    slip = Math.sqrt(sx * sx + sy * sy);
  const sliding = Math.min(dt, slip / (3.5 * CLOTH.slide));
  if (slip > 0) {
    const k = (CLOTH.slide * sliding) / slip;
    b.vx -= sx * k;
    b.vy -= sy * k;
    b.rx += sx * k * 2.5;
    b.ry += sy * k * 2.5;
  }
  if (sliding < dt) {
    const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
    const drag = roll * (1 - (CLOTH.nap * b.vx) / (v || 1));
    const k = v > 0 ? Math.max(0, 1 - (drag * (dt - sliding)) / v) : 0;
    b.vx *= k;
    b.vy *= k;
    b.rx = b.vx;
    b.ry = b.vy;
  }
  b.side = Math.sign(b.side) * Math.max(0, Math.abs(b.side) - dt * (CLOTH.spin + 0.35 * Math.abs(b.side)));
}

type Contact = { a: Ball; b?: Ball; nx: number; ny: number; nz: number; speed: number; impulse: number; shear: number };
const rails = EDGES.map((e) => ({
  ...e,
  x0: Math.min(e.a.x, e.b.x) - R,
  x1: Math.max(e.a.x, e.b.x) + R,
  y0: Math.min(e.a.y, e.b.y) - R,
  y1: Math.max(e.a.y, e.b.y) + R,
}));
// First root of |p+vt|²=r². Ignore separating or grazing contacts.
function arrival(x: number, y: number, z: number, vx: number, vy: number, vz: number, r: number) {
  const approach = -(x * vx + y * vy + z * vz);
  if (approach <= 1e-11) return Infinity;
  const gap = x * x + y * y + z * z - r * r;
  if (gap <= 1e-14) return 0;
  const disc = approach * approach - (vx * vx + vy * vy + vz * vz) * gap;
  return disc > 0 ? gap / (approach + Math.sqrt(disc)) : Infinity;
}
export class World {
  balls: Ball[];
  time = 0;
  first: number[] = [];
  firstAt = -1;
  potted: number[] = [];
  off: number[] = [];
  // Object balls falling without a contact are adjudicated separately.
  unassisted: number[] = [];
  private contacted = new Set<number>();
  pushed = false;
  jumped = false;
  doubleHit = false;
  private struckAt = 0;
  private stroke?: CuePose;
  private speed = 0;
  private overflight = new Set<Ball>();
  private contacts: Contact[] = [];
  private earliest = Infinity;
  private active: Ball[] = [];
  onEvent?: (event: PhysicsEvent) => void;
  constructor(balls: Ball[], public pace: ClothPace = 'standard') {
    this.balls = balls;
  }
  get rollDeceleration() {
    return ROLL_DECELERATION[this.pace];
  }
  resetEvents() {
    this.first = [];
    this.firstAt = -1;
    this.potted = [];
    this.off = [];
    this.unassisted = [];
    this.contacted.clear();
    this.pushed = this.jumped = this.doubleHit = false;
    this.stroke = undefined;
    this.overflight.clear();
  }
  strike(angle: number, power: number, spin: Vec, lift = 0) {
    this.resetEvents();
    const cue = this.balls[0],
      pose = cuePose(this.balls, angle, spin, lift);
    this.stroke = pose;
    this.struckAt = this.time;
    const x = pose.lateral / R,
      y = pose.high / R;
    const speed = (this.speed = launchSpeed(pose, power));
    // Tip-end mass produces squirt opposite to the lateral contact offset.
    // Project the tilted angular impulse onto the bed. Its cross-table
    // component then bends the sliding path back toward the applied side.
    const a = angle - 0.062 * x,
      dx = Math.cos(a),
      dy = Math.sin(a);
    const c = Math.cos(pose.elevation),
      s = Math.sin(pose.elevation);
    cue.vx = impulseComponent(dx * speed * c);
    cue.vy = impulseComponent(dy * speed * c);
    cue.rx = impulseComponent(2.5 * speed * (dx * y - dy * x * s));
    cue.ry = impulseComponent(2.5 * speed * (dy * y + dx * x * s));
    cue.side = impulseComponent((-x * speed * 2.5 * c) / R);
    cue.vz = impulseComponent(Math.max(0, speed * s - 0.55) * 0.33);
  }

  tick(dt = DT) {
    let max = 0;
    this.active.length = 0;
    for (const b of this.balls)
      if (b.active) {
        this.active.push(b);
        max = Math.max(max, b.vx * b.vx + b.vy * b.vy + b.vz * b.vz);
      }
    const steps = Math.max(1, Math.ceil((Math.sqrt(max) * dt) / (R * 0.32)));
    for (let k = 0; k < steps; k++) this.advance(dt / steps);
  }

  // Queue all contacts at the earliest time. No substep-sized time window
  // is used for first-ball rulings.
  private consider(t: number, a: Ball, b: Ball | undefined, nx: number, ny: number, nz = 0) {
    if (t > this.earliest + eps) return;
    const speed = (a.vx - (b?.vx ?? 0)) * nx + (a.vy - (b?.vy ?? 0)) * ny + (a.vz - (b?.vz ?? 0)) * nz;
    if (speed < 1e-8) return;
    if (t < this.earliest - eps) this.contacts.length = 0;
    this.earliest = Math.min(this.earliest, t);
    if (!b && this.contacts.some((u) => u.a === a && !u.b && u.nx * nx + u.ny * ny > 0.999999)) return;
    this.contacts.push({ a, b, nx, ny, nz, speed, impulse: 0, shear: 0 });
  }
  private railHit(b: Ball, dt: number) {
    const centre = R + b.z;
    if (b.z > TABLE.railTop || centre + R < TABLE.rubberBottom) return;
    // Beneath the nose the face is vertical. Above it the sphere sweeps
    // the rounded shoulder. The lower edge meets the slate at the throat.
    const shoulder = b.z > 0 ? shoulderAt(b.x, b.y) : 0;
    const z = shoulder ? -b.z : Math.max(TABLE.rubberBottom - centre, 0);
    const sweep = R + shoulder;
    const vz = shoulder || z ? -b.vz : 0;
    const ex = b.x + b.vx * dt,
      ey = b.y + b.vy * dt;
    for (const e of rails) {
      if (Math.min(b.x, ex) > e.x1 || Math.max(b.x, ex) < e.x0 || Math.min(b.y, ey) > e.y1 || Math.max(b.y, ey) < e.y0)
        continue;
      const x = e.a.x - b.x,
        y = e.a.y - b.y;
      const rate = b.vx * e.n.x + b.vy * e.n.y;
      if (Math.abs(rate) > 1e-9) {
        const sign = Math.sign(rate),
          gap = sign * (x * e.n.x + y * e.n.y);
        const t = z
          ? arrival(gap + shoulder, 0, z, -Math.abs(rate), 0, vz, sweep)
          : Math.max(0, (gap - R) / Math.abs(rate));
        if (gap > 0 && t <= this.earliest + eps) {
          const s = (b.vx * t - x) * e.tangent.x + (b.vy * t - y) * e.tangent.y;
          const nz = clamp((z + vz * t) / sweep, -1, 1);
          const normal = sign * Math.sqrt(1 - nz * nz);
          if (s >= 0 && s <= e.len) this.consider(t, b, undefined, e.n.x * normal, e.n.y * normal, nz);
        }
      }
      const t = arrival(x, y, z, -b.vx, -b.vy, vz, R);
      if (t <= this.earliest + eps) {
        const ax = x - b.vx * t,
          ay = y - b.vy * t,
          az = z + vz * t,
          d = Math.sqrt(ax * ax + ay * ay + az * az) || 1;
        this.consider(t, b, undefined, ax / d, ay / d, az / d);
      }
    }
  }
  private findContacts(dt: number) {
    this.contacts.length = 0;
    this.earliest = dt;
    const list = this.active;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a.active || (!a.vx && !a.vy && !a.vz)) continue;
      if (a.x < R * 1.4 || a.x > W - R * 1.4 || a.y < R * 1.4 || a.y > H - R * 1.4) this.railHit(a, dt);
      for (let j = 0; j < list.length; j++) {
        const b = list[j];
        if (i === j || !b.active || (j < i && (b.vx || b.vy || b.vz))) continue;
        const x = b.x - a.x,
          y = b.y - a.y;
        if (Math.abs(x) > diameter + R * 0.65 || Math.abs(y) > diameter + R * 0.65) continue;
        const z = b.z - a.z,
          vx = b.vx - a.vx,
          vy = b.vy - a.vy,
          vz = b.vz - a.vz;
        const t = arrival(x, y, z, vx, vy, vz, diameter);
        if (t > this.earliest + eps) continue;
        const ax = x + vx * t,
          ay = y + vy * t,
          az = z + vz * t,
          d = Math.sqrt(ax * ax + ay * ay + az * az) || 1;
        if (b.id === 0 || (a.id !== 0 && b.id < a.id)) this.consider(t, b, a, -ax / d, -ay / d, -az / d);
        else this.consider(t, a, b, ax / d, ay / d, az / d);
      }
    }
  }

  private resolve() {
    const hits = this.contacts;
    // Projected Gauss-Seidel over the simultaneous contact manifold, with
    // immutable incoming speeds. A canonical order bounds round-off even
    // when the storage order of a tightly packed rack changes.
    if (hits.length > 1) hits.sort((p, q) => p.a.id - q.a.id || (p.b?.id ?? 0) - (q.b?.id ?? 0));
    for (let i = 0; i < (hits.length === 1 ? 1 : 32); i++) {
      let residual = 0;
      for (const h of hits) {
        const { a, b, nx, ny, nz, speed } = h;
        const closing = (a.vx - (b?.vx ?? 0)) * nx + (a.vy - (b?.vy ?? 0)) * ny + (a.vz - (b?.vz ?? 0)) * nz;
        const e = b ? restitution : railRestitution(a, speed);
        const j = Math.max(-h.impulse, (closing + e * speed) / (b ? 2 : 1));
        h.impulse += j;
        a.vx -= j * nx;
        a.vy -= j * ny;
        a.vz -= j * nz;
        if (b) {
          b.vx += j * nx;
          b.vy += j * ny;
          b.vz += j * nz;
        }
        const slip = (a.vy - (b?.vy ?? 0)) * nx - (a.vx - (b?.vx ?? 0)) * ny + R * (a.side + (b?.side ?? 0));
        const jt =
          (b
            ? tangentImpulse(slip + 7 * h.shear, h.impulse)
            : clamp(h.shear + slip / 3.5, -cushionFriction * h.impulse, cushionFriction * h.impulse)) - h.shear;
        h.shear += jt;
        a.vx += jt * ny;
        a.vy -= jt * nx;
        a.side -= (2.5 * jt) / R;
        if (b) {
          b.vx -= jt * ny;
          b.vy += jt * nx;
          b.side -= (2.5 * jt) / R;
        }
        residual = Math.max(residual, Math.abs(j), Math.abs(jt));
      }
      if (residual < 1e-11) break;
    }
    for (const { a, b, nx, ny, speed, impulse } of hits) {
      if (impulse < 1e-10) continue;
      // Vertical contact friction opposes relative surface speeds. The
      // slate takes the downward impulse. A ball coming off the rubber
      // retains its spin about the cushion normal.
      const roll = (a.rx + (b?.rx ?? 0)) * nx + (a.ry + (b?.ry ?? 0)) * ny;
      // rx, ry are surface speeds. Convert friction impulse into angular
      // speed using mR²/I = 5/2 and stop at zero vertical slip.
      const rail = b ? 0 : railFraction(a);
      const limit = impulse * (b ? 0.065 : 0.18 + rail * (2.5 * cushionFriction - 0.18));
      const grip = clamp(roll * (b ? 0.18 : 0.56 + rail * 0.44), -limit, limit);
      a.rx -= grip * nx;
      a.ry -= grip * ny;
      if (b) {
        this.contacted.add(a.id);
        this.contacted.add(b.id);
        b.rx -= grip * nx;
        b.ry -= grip * ny;
        if (a.id === 0) {
          if (this.firstAt < 0) {
            this.firstAt = this.time;
            if (a.z > 0 && this.stroke) this.overflight.add(b);
          }
          if (Math.abs(this.firstAt - this.time) < eps && !this.first.includes(b.id)) this.first.push(b.id);
          const dt = this.time - this.struckAt;
          if (this.stroke && dt < 0.001 && speed > this.speed * 0.3) this.pushed = true;
        }
      }
      this.onEvent?.({
        type: b ? 'ball' : 'cushion',
        surface: b ? undefined : 'rubber',
        speed,
        a: a.id,
        b: b?.id,
        time: this.time,
        point: { x: a.x, y: a.y },
        normal: { x: nx, y: ny },
      });
    }
  }
  // Integrate material orientation in the solver, including slip, draw
  // and vertical-axis spin. Frame rate and camera changes cannot alter it.
  private rotate(b: Ball, dt: number) {
    const x = b.ry / R,
      y = -b.side,
      z = -b.rx / R;
    const magnitude = Math.sqrt(x * x + y * y + z * z);
    if (magnitude < 1e-10) return;
    const s = Math.sin(magnitude * dt * 0.5) / magnitude,
      c = Math.cos(magnitude * dt * 0.5);
    const { qx, qy, qz, qw } = b;
    b.qx = c * qx + s * (x * qw + y * qz - z * qy);
    b.qy = c * qy + s * (y * qw + z * qx - x * qz);
    b.qz = c * qz + s * (z * qw + x * qy - y * qx);
    b.qw = c * qw - s * (x * qx + y * qy + z * qz);
  }
  private advance(dt: number) {
    for (const b of this.active) {
      if (!b.active) continue;
      if (b.z === 0 && !b.vz) {
        if (b.vx || b.vy || b.rx || b.ry || b.side) cloth(b, dt, this.rollDeceleration);
      } else b.vz -= gravity * dt;
    }
    let remaining = dt;
    for (let i = 0; i < 64 && remaining > 1e-12; i++) {
      this.findContacts(remaining);
      const travel = Math.min(this.earliest, remaining);
      this.time += travel;
      for (const b of this.active) {
        if (!b.active) continue;
        if (travel && (b.rx || b.ry || b.side)) this.rotate(b, travel);
        b.x += b.vx * travel;
        b.y += b.vy * travel;
        b.z += b.vz * travel;
      }
      remaining -= travel;
      if (!this.contacts.length) break;
      this.resolve();
    }
    this.time += remaining;
    for (const b of this.active) {
      if (!b.active) continue;
      if (b.id === 0 && this.stroke) {
        // A hop into a ball is not a jump foul when the white lands on
        // its near side. Passing an untouched ball before contact is.
        if (b.z > 0 && !this.first.length && !this.jumped) {
          for (const o of this.active)
            if (o.active && o.id && (b.x - o.x) ** 2 + (b.y - o.y) ** 2 < diameter ** 2 - 1e-10) this.overflight.add(o);
        }
        if (this.overflight.size && b.z <= 0) {
          for (const o of this.overflight)
            if (!this.first.includes(o.id) || (b.x - o.x) * this.stroke.dx + (b.y - o.y) * this.stroke.dy > 0)
              this.jumped = true;
          this.overflight.clear();
        }
        const dt = this.time - this.struckAt;
        if (dt > 0.001 && dt < 0.11 && this.first.length) {
          const s = this.stroke,
            t = followTravel(s, this.speed, dt);
          const dx = b.x - s.tip.x - s.dx * t * Math.cos(s.elevation),
            dy = b.y - s.tip.y - s.dy * t * Math.cos(s.elevation);
          const dz = R + b.z - s.tip.height + t * Math.sin(s.elevation);
          if (dx * dx + dy * dy + dz * dz < (R - 0.001) ** 2 && !this.pushed) this.doubleHit = true;
        }
      }
      if (b.x < R || b.x > W - R || b.y < R || b.y > H - R) {
        if (this.pocket(b, dt)) continue;
        if (b.x < -0.19 || b.x > W + 0.19 || b.y < -0.19 || b.y > H + 0.19) {
          this.remove(b, -1);
          continue;
        }
      }
      if (b.z < 0 || (b.z === 0 && b.vz < 0)) {
        b.z = 0;
        b.vz = b.vz < -0.18 ? -b.vz * 0.28 : 0;
      }
    }
  }
  private pocket(b: Ball, dt: number) {
    for (const [i, p] of POCKETS.entries()) {
      const dx = b.x - p.x,
        dy = b.y - p.y,
        d2 = dx * dx + dy * dy;
      if (d2 >= p.well * p.well) continue;
      const d = Math.sqrt(d2) || 1e-12,
        nx = dx / d,
        ny = dy / d;
      if (b.z === 0 && !b.vz) {
        // Integrate only the part of this step spent beyond the slate edge.
        const speed = Math.max(0, -nx * b.vx - ny * b.vy);
        const falling = speed > 0 ? Math.min(dt, (p.well - d) / speed) : dt;
        b.vz = -gravity * falling;
        b.z = 0.5 * b.vz * falling;
      }
      const hit = rimContact(b, p, nx, ny, d);
      if (hit)
        this.onEvent?.({
          type: 'cushion',
          ...hit,
          a: b.id,
          time: this.time,
          pocket: i,
          point: { x: b.x, y: b.y },
        });
      // Commit only after the entire sphere has descended below the lip.
      if (b.z <= -diameter && b.vz < 0) this.remove(b, i);
      return true;
    }
    return false;
  }
  private remove(b: Ball, pocket: number) {
    b.active = false;
    b.sunkAt = this.time;
    b.pocket = pocket;
    if (pocket >= 0) {
      if (this.stroke && b.id && !this.contacted.has(b.id)) this.unassisted.push(b.id);
      else this.potted.push(b.id);
      this.onEvent?.({
        type: 'pot',
        pocket,
        a: b.id,
        time: this.time,
        speed: Math.hypot(b.vx, b.vy, b.vz),
        point: { x: b.x, y: b.y },
        normal: { x: 0, y: 0 },
      });
    } else this.off.push(b.id);
    b.vx = b.vy = b.vz = b.rx = b.ry = b.side = 0;
  }
  moving() {
    return this.balls.some(
      (b) =>
        b.active &&
        (b.z !== 0 ||
          b.vz !== 0 ||
          Math.abs(b.side) > 0.01 ||
          b.vx * b.vx + b.vy * b.vy > 1e-8 ||
          b.rx * b.rx + b.ry * b.ry > 1e-8),
    );
  }
}
