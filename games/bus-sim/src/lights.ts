import * as THREE from 'three';

/**
 * 0.4.2 B11: the K8 light state machine.
 *
 * The 0.4.1 bus only had static emissive lamp boxes: the turn signals and tail
 * lamps were lit all the time and nothing reacted to driving. This module turns
 * the same geometry into three real states, with the numbers pinned so the
 * render path, diagnostics and tests all agree:
 *
 * - position lamps: always on, dim (the tail lamp's resting state);
 * - brake lamp: bright when the brake pedal is applied, back to position level
 *   when released;
 * - turn signals: the front and rear amber lamp on the pressed side blinks at
 *   1.5 Hz with a 50% duty cycle, and stays dark when no direction is held.
 *
 * 1.5 Hz / 50% is the usual bus flasher cadence (推定, same family as the
 * 24 V flasher relays used on city buses); tolerance is ±0.3 Hz in the spec.
 */
export const TURN_SIGNAL_HZ = 1.5;
export const TURN_SIGNAL_DUTY = 0.5;

export const LIGHT_INTENSITY = {
  turnOn: 1.25,
  turnOff: 0.28,
  brakeOn: 1.6,
  /** The tail lamp doubles as the position light, so "off" is still visible but dim. */
  brakeOff: 0.42,
  position: 0.55,
} as const;

export const LIGHT_EMISSIVE = {
  turnOn: 0xffb020,
  turnOff: 0x3a2408,
  brakeOn: 0xd8140a,
  brakeOff: 0x3a0a07,
  position: 0x4a4322,
} as const;

export interface LightState {
  /** Raw manual steering request (A/D), before the blink phase. */
  turnLeftInput: boolean;
  turnRightInput: boolean;
  /** Visible lamp state right now, after the blink phase is applied. */
  left: boolean;
  right: boolean;
  brake: boolean;
  position: boolean;
  /** True during the on half of the 1.5 Hz flasher cycle. */
  phaseOn: boolean;
  intensity: { turn: number; turnOff: number; brake: number; brakeOff: number; position: number };
}

export interface LightSnapshot {
  manualInput: { left: boolean; right: boolean; brake: boolean };
  brake: number;
  mode: 'auto' | 'manual';
}

export function resolveLights(snapshot: LightSnapshot, clockSeconds: number): LightState {
  const cycle = clockSeconds * TURN_SIGNAL_HZ;
  const phaseOn = ((cycle % 1) + 1) % 1 < TURN_SIGNAL_DUTY;
  const turnLeftInput = snapshot.manualInput.left;
  const turnRightInput = snapshot.manualInput.right;
  return {
    turnLeftInput,
    turnRightInput,
    left: turnLeftInput && phaseOn,
    right: turnRightInput && phaseOn,
    brake: snapshot.brake > 0.05,
    position: true,
    phaseOn,
    intensity: {
      turn: LIGHT_INTENSITY.turnOn,
      turnOff: LIGHT_INTENSITY.turnOff,
      brake: LIGHT_INTENSITY.brakeOn,
      brakeOff: LIGHT_INTENSITY.brakeOff,
      position: LIGHT_INTENSITY.position,
    },
  };
}

/** Base paint of each lamp type; matches the K8 body palette. */
export const LAMP_BASE = { turn: 0xe8a33d, brake: 0xb32e24, position: 0xf8f2d6 } as const;

export interface LampPalette {
  turnOn: THREE.Color; turnOff: THREE.Color;
  brakeOn: THREE.Color; brakeOff: THREE.Color;
  position: THREE.Color;
}

/**
 * 0.6.2: the eight lamps are one InstancedMesh, so their state is per-instance colour
 * (base paint plus the emissive value with its intensity baked in) instead of eight
 * per-lamp materials. The composite approximates the old `color + emissive * intensity`
 * result; the lighting itself is carried by the base colour.
 */
export function lampPalette(): LampPalette {
  const mix = (base: number, emissive: number, intensity: number) => new THREE.Color(base)
    .multiplyScalar(0.72)
    .add(new THREE.Color(emissive).multiplyScalar(intensity));
  return {
    turnOn: mix(LAMP_BASE.turn, LIGHT_EMISSIVE.turnOn, LIGHT_INTENSITY.turnOn),
    turnOff: mix(LAMP_BASE.turn, LIGHT_EMISSIVE.turnOff, LIGHT_INTENSITY.turnOff),
    brakeOn: mix(LAMP_BASE.brake, LIGHT_EMISSIVE.brakeOn, LIGHT_INTENSITY.brakeOn),
    brakeOff: mix(LAMP_BASE.brake, LIGHT_EMISSIVE.brakeOff, LIGHT_INTENSITY.brakeOff),
    position: mix(LAMP_BASE.position, LIGHT_EMISSIVE.position, LIGHT_INTENSITY.position),
  };
}

/**
 * 0.8.4 tail-lamp acceptance. The lamp is an unlit instanced colour, so its rendered
 * brightness is decided by `lampPalette()`; this exposes that number in the same sRGB
 * terms a screenshot measures instead of asking a reviewer to judge "looks brighter".
 */
export interface LampBrightness {
  /** Relative luminance (Rec. 709, sRGB 0..255) of the tail lamp in its day/off state. */
  tailDay: number;
  /** Relative luminance when the brake pedal is applied. */
  tailBrake: number;
  /** (tailBrake - tailDay) / tailDay; the 0.8.4 gate requires >= 0.30. */
  brakeGain: number;
  /** Front position/head lamp, kept so the "daytime lamps on" state is visible in JSON. */
  position: number;
}

function colorLuminance(color: THREE.Color): number {
  const hex = color.getHexString();
  const r = parseInt(hex.slice(0, 2), 16), g = parseInt(hex.slice(2, 4), 16), b = parseInt(hex.slice(4, 6), 16);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function lampBrightness(): LampBrightness {
  const palette = lampPalette();
  const tailDay = colorLuminance(palette.brakeOff);
  const tailBrake = colorLuminance(palette.brakeOn);
  return {
    tailDay,
    tailBrake,
    brakeGain: (tailBrake - tailDay) / Math.max(1e-6, tailDay),
    position: colorLuminance(palette.position),
  };
}

/** One instanced lamp mesh plus the instance indices of each light. */
export interface K8Lamps {
  mesh: THREE.InstancedMesh;
  slots: {
    frontTurn: { left: number; right: number };
    rearTurn: { left: number; right: number };
    brake: { left: number; right: number };
    position: { left: number; right: number };
  };
  palette: LampPalette;
}

/** Push a resolved state onto the lamp instances; safe to call every frame. */
export function applyLights(lamps: K8Lamps, state: LightState) {
  const { mesh, slots, palette } = lamps;
  // The 0.3.5 loading gate borrows every material; a not-yet-initialised instance
  // colour would throw from the per-frame path, so bail out instead.
  if (!mesh?.instanceColor) return;
  const turn = (side: 'left' | 'right', on: boolean) => {
    const color = on ? palette.turnOn : palette.turnOff;
    mesh.setColorAt(slots.frontTurn[side], color);
    mesh.setColorAt(slots.rearTurn[side], color);
  };
  turn('left', state.left);
  turn('right', state.right);
  const brake = state.brake ? palette.brakeOn : palette.brakeOff;
  mesh.setColorAt(slots.brake.left, brake);
  mesh.setColorAt(slots.brake.right, brake);
  mesh.setColorAt(slots.position.left, palette.position);
  mesh.setColorAt(slots.position.right, palette.position);
  mesh.instanceColor.needsUpdate = true;
}
