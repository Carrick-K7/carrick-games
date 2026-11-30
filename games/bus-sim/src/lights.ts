import type * as THREE from 'three';
import type { K8Lights } from './bus-model';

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
  brakeOn: 1.35,
  /** The tail lamp doubles as the position light, so "off" is still visible but dim. */
  brakeOff: 0.42,
  position: 0.55,
} as const;

export const LIGHT_EMISSIVE = {
  turnOn: 0xffb020,
  turnOff: 0x3a2408,
  brakeOn: 0xb01408,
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

type LampMaterial = THREE.MeshLambertMaterial | THREE.MeshStandardMaterial;

function paint(mesh: THREE.Mesh, emissive: number, intensity: number) {
  const material = mesh.material as LampMaterial;
  // While the 0.3.5 loading gate paints the scene with identity MeshBasicMaterials,
  // the lamps are borrowed too; the original material comes back on reveal, so the
  // next frame re-applies the state. Never throw from the per-frame render path.
  if (!material || !('emissive' in material) || !material.emissive) return;
  material.emissive.setHex(emissive);
  material.emissiveIntensity = intensity;
}

/** Push a resolved state onto the lamp meshes; safe to call every frame. */
export function applyLights(lights: K8Lights, state: LightState) {
  const turn = (side: 'left' | 'right', on: boolean) => {
    for (const mesh of [lights.frontTurn[side], lights.rearTurn[side]]) {
      paint(mesh, on ? LIGHT_EMISSIVE.turnOn : LIGHT_EMISSIVE.turnOff, on ? state.intensity.turn : state.intensity.turnOff);
    }
  };
  turn('left', state.left);
  turn('right', state.right);
  for (const mesh of [lights.brake.left, lights.brake.right]) {
    paint(mesh, state.brake ? LIGHT_EMISSIVE.brakeOn : LIGHT_EMISSIVE.brakeOff, state.brake ? state.intensity.brake : state.intensity.brakeOff);
  }
  for (const mesh of [lights.position.left, lights.position.right]) paint(mesh, LIGHT_EMISSIVE.position, state.intensity.position);
}
