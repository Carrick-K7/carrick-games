/** Driver controls. Distances are metres, angles radians and times seconds.
 * These are play tuning values, independent of automatic braking distances. */
export const VILLA_HANDLING = {
  // grip limits the cornering acceleration. The road cars roll on the lock a
  // little slower than the two short sports cars. Release is deliberately fast.
  sedan:     { grip: 10.6, rack: .202, centre: .074, brake: 14.8, boost: .27 },
  pickup:    { grip:  9.2, rack: .235, centre: .091, brake: 13.0, boost: .23 },
  suv:       { grip: 10.1, rack: .211, centre: .080, brake: 14.1, boost: .26 },
  roadster:  { grip: 14.6, rack: .173, centre: .057, brake: 16.8, boost: .32 },
  cabriolet: { grip: 14.0, rack: .166, centre: .054, brake: 17.2, boost: .30 },
  motorcycle:{ grip: 12.6, rack: .157, centre: .064, brake: 15.5, boost: .30 },
} as const;

type Handling = typeof VILLA_HANDLING[keyof typeof VILLA_HANDLING];
interface Geometry { wheelbase: number; maxSteer: number }
interface Motion { speed: number; steering: number; stoppingPedal?: number }
export interface VillaDrivingInput {
  throttle: number;
  steer: number;
  brake: boolean;
  handbrake?: boolean;
  automatic?: boolean;
  bothPedals?: boolean;
}

const clamp = (value: number) => Math.max(-1, Math.min(1, value));

/** Keep the two pedals distinct until we can give the brake priority. A thumb
 * can hold a turn without accidentally engaging reverse at the stick centre. */
export function villaDriverAxes(keys: ReadonlySet<string>, stickX: number, stickY: number) {
  const axis = (value: number, dead: number) =>
    Math.sign(value) * Math.max(0, Math.abs(clamp(value)) - dead) / (1 - dead);
  const y = axis(stickY, .11);
  const drive = keys.has('w') || keys.has('arrowup') ? 1 : Math.max(0, y);
  const reverse = keys.has('s') || keys.has('arrowdown') ? 1 : Math.max(0, -y);
  const bothPedals = drive > 0 && reverse > 0;
  const left = keys.has('a') || keys.has('arrowleft');
  const right = keys.has('d') || keys.has('arrowright');
  return {
    forward: bothPedals ? 0 : drive - reverse,
    side: clamp(Number(right) - Number(left) + axis(stickX, .075)),
    bothPedals,
  };
}

/** Brake while the opposite pedal is down. The sign survives a stop, even if
 * the accelerator was still held, until the driver releases the braking key. */
export function villaServiceBrake(state: Motion, pedal: number, input: VillaDrivingInput) {
  if (input.automatic) {
    state.stoppingPedal = 0;
    return input.brake;
  }
  if (input.bothPedals) {
    state.stoppingPedal ||= state.speed < 0 ? 1 : -1;
    return true;
  }
  if (pedal !== state.stoppingPedal) state.stoppingPedal = 0;
  if (pedal * state.speed < 0) state.stoppingPedal = pedal;
  return !!state.stoppingPedal || input.brake;
}

/** Smooth transition from the geometric turning circle to a grip-limited
 * bend. Preserve full lock while manoeuvring, including walking the bike back. */
export function villaManualSteerLimit(speed: number, geometry: Geometry, tune: Handling) {
  const excess = speed * speed - 16;
  if (excess <= 0) return geometry.maxSteer;
  const radius = geometry.wheelbase / Math.tan(geometry.maxSteer);
  return Math.atan(geometry.wheelbase / Math.hypot(radius, excess / tune.grip));
}

/** Work in fractions of the available rack. A brief tap on a fast straight
 * must not reach full lock in a single simulation step. On a reversal spend
 * only the time needed to cross zero, then apply the remaining input. */
export function villaManualSteering(angle: number, axis: number, limit: number, tune: Handling, h: number) {
  let from = clamp(angle / limit);
  if (axis * from < 0) {
    const settle = Math.abs(from) * tune.centre * .65;
    if (h <= settle) return limit * from * (1 - h / settle);
    h -= settle;
    from = 0;
  }
  const step = h / (Math.abs(axis) < Math.abs(from) ? tune.centre : tune.rack);
  return limit * (from + Math.max(-step, Math.min(step, axis - from)));
}

export function villaBrakeRate(speed: number, tune: Handling, emergency: boolean) {
  return (tune.brake + Math.abs(speed) * tune.boost) * (emergency ? 1.18 : 1);
}

/** Six simulated ratios, shared by the dash and three-cylinder engine. */
const shiftAt = [23, 35, 46, 55, 64, 260 / 3.6];
export function villaBikeDrive(speed: number) {
  const v = Math.min(260 / 3.6, Math.max(0, speed));
  let index = 0;
  while (index < 5 && v > shiftAt[index]) index++;
  return { gear: v < .05 ? 0 : index + 1, rpm: 1600 + 10900 * v / shiftAt[index] };
}
