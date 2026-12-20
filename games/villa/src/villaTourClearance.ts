import { SPORT_PROFILES } from './villaSports.js';
import { isVillaVehicleCollider, villaDrivingSteerLimit, type VillaDrivingInput, type VillaDrivingPose, type VillaDrivingState } from './villaDriving.js';
import { VILLA_ROAD_SPECS, type VillaRoadVehicle, type VillaRoadSpec } from './villaFleet.js';
import { isVillaPickupCollider } from './villaPickup.js';
import { isVillaSuvCollider } from './villaSuv.js';
import { isVillaPoweredGateLeaf } from './villaSouthGateLayout.js';
import { villaTourSweepContact, type VillaTourSweepKnot } from './villaTourClearanceSweep.js';
import type { VillaCollider } from './villaWorld.js';

export interface VillaTourClearanceMemory { waiting: boolean }
export interface VillaTourClearanceResult { input: VillaDrivingInput; waiting: boolean; reason: '' | 'gate' | 'obstacle' }
/** Positive metres down the current leg, also in reverse. Yaw is the vehicle's
 * nose, not the direction the rear bumper is travelling. */
export type VillaTourPreview = (metres: number) => VillaDrivingPose;
export const createVillaTourClearance = (): VillaTourClearanceMemory => ({ waiting: false });

type Range = Pick<VillaCollider, 'minX' | 'maxX' | 'minZ' | 'maxZ'>;
interface Scratch { knots: VillaTourSweepKnot[]; ranges: Range[] }
// At most 97 travel knots, 96 lazy midsections and 12 short ranges per live
// trip. No collider or clearance result is cached across ticks: even an old
// ref moved from afar or a newly inserted box is visible next decision.
const buffers = new WeakMap<VillaTourClearanceMemory, Scratch>();
const owns = { car: isVillaVehicleCollider, pickup: isVillaPickupCollider, suv: isVillaSuvCollider,roadster:(b:VillaCollider)=>isVillaVehicleCollider(b,SPORT_PROFILES.roadster),cabriolet:(b:VillaCollider)=>isVillaVehicleCollider(b,SPORT_PROFILES.cabriolet) };
const SERVICE = 9.5, HANDBRAKE = 12.5, STEER_RATE = 1.8;
// The three drive profiles keep these accelerations private. Only the rollout
// needs them; the actual integrator still owns speed and positive/reverse drag.
const acceleration = { car: [3.8, 1.8], pickup: [2.8, 1.5], suv: [3.4, 1.6],roadster:[8.9,1.8],cabriolet:[7.6,1.8] } as const;
const STANDOFF = .80, HOLD_GAP = 1.76, MAX_INTERVALS = 96, GROUP = 8;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
/** The driver's own pursuit distance, also used to roll its controls forward. */
export const villaTourSteeringLookahead = (speed: number) => clamp(2.3 + Math.abs(speed)*.34, 2.3, 6.6);

/** Roll out a short bicycle path from the actual chassis and steered wheels.
 * First honour the command about to be applied, including steering slew. Then
 * (if supplied) pursue the next few metres of the planned lane, not a straight
 * ray or an unchanging wheel lock extrapolated around an entire bend. */
function prepare(knots: VillaTourSweepKnot[], spec: VillaRoadSpec, car: Readonly<VillaDrivingState>, input: VillaDrivingInput,
  sign: number, v: number, tickTravel: number, horizon: number, preview?: VillaTourPreview): number {
  const limits = spec.limits, locked = Number.isFinite(input.steer) ? clamp(input.steer, -1, 1) : 0;
  const turning = Math.abs(car.steering - locked * villaDrivingSteerLimit(v, limits)) > .06;
  const count = Math.min(MAX_INTERVALS, Math.max(1, Math.ceil(horizon / (turning ? .23 : .50)))), ds = horizon / count;
  const gas = Number.isFinite(input.throttle) ? sign * clamp(input.throttle,-1,1) : 0;
  const accel = input.handbrake ? -HANDBRAKE : input.brake ? -SERVICE : gas < 0 ? -4.5 :
    gas === 0 ? -(.32 + v*.06) : gas * acceleration[spec.id][sign > 0 ? 0 : 1];
  const cap = sign > 0 ? limits.maxSpeed : limits.maxReverse;
  const speedAt = (d: number) => Math.min(cap,Math.sqrt(Math.max(0, v*v + 2*accel*d)));
  let x = car.x, z = car.z, yaw = car.yaw, wheel = Number.isFinite(car.steering) ? clamp(car.steering, -limits.maxSteer, limits.maxSteer) : 0;
  for (let i = 0; i <= count; i++) {
    const p = knots[i] ?? (knots[i] = { x, z, yaw, metres: 0 });
    p.x = x; p.z = z; p.yaw = yaw; p.metres = i * ds; p.section = undefined; p.middle = undefined;
    if (i === count) break;
    const mid = (i + .5) * ds;
    // Predict what accepting the driver's command would actually sweep, not
    // just the trajectory IF we braked. In a steering reversal the faster car
    // travels farther before its wheels pass through neutral. The stopping
    // distance of that body is a separate longitudinal decision below.
    const speed = (speedAt(i*ds) + speedAt((i+1)*ds)) / 2;
    const allowed = villaDrivingSteerLimit(speed, limits), h = ds / Math.max(.45, speed);
    let target = locked * allowed;
    if (preview && mid > Math.max(1.5, tickTravel)) {
      const aim = preview(p.metres + villaTourSteeringLookahead(speed));
      const dx = aim.x - x, dz = aim.z - z, side = dx * Math.cos(yaw) - dz * Math.sin(yaw), d2 = dx*dx + dz*dz;
      if (d2 > .04 && sign * (dx*Math.sin(yaw) + dz*Math.cos(yaw)) > 0)
        target = clamp(-Math.atan(2 * side * limits.wheelbase / d2), -allowed, allowed);
    }
    wheel = clamp(wheel, -allowed, allowed);
    const moved = clamp(target - wheel, -STEER_RATE*h, STEER_RATE*h), newWheel = wheel + moved;
    // Mean angle includes time spent already at the stop, especially at low
    // speed where most of a half-metre interval is travelled at full lock.
    const mean = newWheel - moved * Math.min(1, Math.abs(moved) / (STEER_RATE*h)) / 2;
    const angle = -sign * ds * Math.tan(mean) / limits.wheelbase * (input.handbrake && speed > 2 ? 1.18 : 1);
    const chord = Math.abs(angle) > 1e-8 ? ds * Math.sin(angle/2) / (angle/2) : ds;
    x += sign * chord * Math.sin(yaw + angle/2); z += sign * chord * Math.cos(yaw + angle/2);
    yaw += angle; wheel = newWheel;
  }
  return count;
}

const outside = (b: Range, r: Range) => b.minX > r.maxX || b.maxX < r.minX || b.minZ > r.maxZ || b.maxZ < r.minZ;
/** Tighten the initial reach square around the actual arc. At highway speed
 * a house inside braking RANGE but off to one side merits zero pose tests. */
function corridor(scratch: Scratch, count: number, radius: number, total: Range) {
  total.minX = total.minZ = Infinity; total.maxX = total.maxZ = -Infinity;
  for (let start = 0; start < count; start += GROUP) {
    const ranges = scratch.ranges, knots = scratch.knots, i = start / GROUP;
    const r = ranges[i] ?? (ranges[i] = { ...total });
    r.minX = r.minZ = Infinity; r.maxX = r.maxZ = -Infinity;
    for (let j = start; j < Math.min(count, start + GROUP); j++) {
      const a = knots[j]!, b = knots[j+1]!, pad = radius + (b.metres-a.metres)*Math.abs(b.yaw-a.yaw)/8;
      r.minX = Math.min(r.minX, a.x-pad, b.x-pad); r.maxX = Math.max(r.maxX, a.x+pad, b.x+pad);
      r.minZ = Math.min(r.minZ, a.z-pad, b.z-pad); r.maxZ = Math.max(r.maxZ, a.z+pad, b.z+pad);
    }
    total.minX = Math.min(total.minX,r.minX); total.maxX = Math.max(total.maxX,r.maxX);
    total.minZ = Math.min(total.minZ,r.minZ); total.maxZ = Math.max(total.maxZ,r.maxZ);
  }
}

/** Only produces driving INPUT. The caller still passes its complete live
 * vehicle obstacle set to spec.advance(), including the closed powered gate.
 * Its physical contact/ground tests, not this predictive sensor, are final. */
export function applyVillaTourClearance(memory: VillaTourClearanceMemory, vehicle: VillaRoadVehicle, state: Readonly<VillaDrivingState>,
  input: VillaDrivingInput, direction: 1 | -1, dt: number, obstacles: readonly VillaCollider[], preview?: VillaTourPreview): VillaTourClearanceResult {
  const spec = VILLA_ROAD_SPECS[vehicle], l = spec.limits;
  // Changing gear doesn't change which end is actually moving this frame.
  const speed = Number.isFinite(state.speed) ? state.speed : 0;
  const sign = speed === 0 ? direction : Math.sign(speed), cap = sign > 0 ? l.maxSpeed : l.maxReverse;
  const v = Math.min(cap, Math.abs(speed)), h = Number.isFinite(dt) ? clamp(dt, 0, .25) : 0;
  // Reserve a whole full-throttle decision frame AND the stop from that later
  // speed; v²/2a alone is too late when the next frame takes 250 ms.
  // A chauffeur eases away from rest even in the two high-torque cars.
  // Project exactly that pedal limit, including on the next decision frame.
  const power = acceleration[vehicle][sign > 0 ? 0 : 1];
  const limit = Math.min(1, 3.8 / power);
  // Every result, including coast and emergency stops, uses the drivetrain
  // model assumed by the swept-path prediction below.
  input = { ...input, automatic: true, throttle: Math.min(limit, input.throttle) };
  const nextV = Math.min(cap, v + power * limit * h), tickTravel = (v + nextV)*h/2;
  const stopping = v*v/(2*SERVICE), brakeAt = Math.max(tickTravel + nextV*nextV/(2*SERVICE) + STANDOFF,
    memory.waiting ? stopping + HOLD_GAP : 0);
  const horizon = brakeAt + (v > 2 ? v*.55 : 0);
  const radius = Math.hypot(l.halfWidth, l.halfLength) + l.height, range = horizon + radius;
  const bounds = { minX:state.x-range, maxX:state.x+range, minZ:state.z-range, maxZ:state.z+range };
  let nearest = Infinity, hit: VillaCollider | undefined, count = 0, scratch: Scratch | undefined;
  // Exactly one cheap range pass over current refs. Never run N drivetrain
  // probes each against 1,000+ scene boxes, or index a moving prop as static.
  for (const box of obstacles) {
    if (outside(box,bounds) || owns[vehicle](box)) continue;
    if (!scratch) {
      scratch = buffers.get(memory) ?? { knots: [], ranges: [] }; buffers.set(memory, scratch);
      count = prepare(scratch.knots, spec, state, input, sign, v, tickTravel, horizon, sign === direction ? preview : undefined);
      corridor(scratch,count,radius,bounds);
      if (outside(box,bounds)) continue;
    }
    const knots = scratch.knots;
    for (let start = 0; start < count && knots[start]!.metres < nearest; start += GROUP) {
      if (outside(box,scratch.ranges[start/GROUP]!)) continue;
      for (let i = start; i < Math.min(start+GROUP,count) && knots[i]!.metres < nearest; i++) {
        const distance = villaTourSweepContact(knots[i]!, knots[i+1]!, box, l, radius);
        if (distance < nearest) { nearest = distance; hit = box; break; }
      }
    }
  }
  memory.waiting = !!hit && nearest <= brakeAt;
  if (memory.waiting) {
    // Use the normal 9.5 m/s² brake whenever it can preserve the gap. For a
    // late arrival use all 12.5 m/s²; if even that can't stop, don't fake it by
    // writing speed or hiding the collider. Keep the intended steering angle.
    const required = v*v/(2*Math.max(.001, nearest-.15));
    const emergency = Math.min(required, HANDBRAKE) > SERVICE;
    return { input: { ...input, throttle: 0, brake: true, handbrake: !!input.handbrake || emergency }, waiting: true,
      reason: isVillaPoweredGateLeaf(hit!) ? 'gate' : 'obstacle' };
  }
  // Let off the accelerator before the service-brake zone. Never latch a
  // distant gate at zero speed: the stopped gap is <1.8 m from the bumper,
  // well INSIDE its stationary 20 m approach sensor, from either direction.
  return { input: hit && sign * input.throttle > 0 ? { ...input, throttle: 0 } : input, waiting: false, reason: '' };
}
