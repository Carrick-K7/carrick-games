import { describe, expect, it } from 'vitest';
import { buildK8Bus } from '../src/bus-model';
import { applyLights, LIGHT_EMISSIVE, LIGHT_INTENSITY, resolveLights, TURN_SIGNAL_HZ, type LightSnapshot } from '../src/lights';

/**
 * 0.4.2 B11: the lamp state machine is pinned here, independently of the render
 * path. The 0.4.1 bus had static emissive lamps that were always lit; these
 * tests fail if the turn signals stop blinking, if the brake lamp stops
 * reacting, or if the position lamp is brighter than the brake lamp.
 */
const idle: LightSnapshot = { manualInput: { left: false, right: false, brake: false }, brake: 0, mode: 'manual' };
const braking: LightSnapshot = { manualInput: { left: false, right: false, brake: true }, brake: 1, mode: 'manual' };

describe('K8 lamps (0.4.2 B11)', () => {
  it('keeps both indicators dark with no input, position lamps on', () => {
    for (const clock of [0, 0.2, 0.7, 1.1, 9.9]) {
      const state = resolveLights(idle, clock);
      expect(state.left).toBe(false);
      expect(state.right).toBe(false);
      expect(state.position).toBe(true);
      expect(state.brake).toBe(false);
    }
  });

  it('blinks only the pressed side at 1.5 Hz with a 50% duty cycle', () => {
    const leftHeld: LightSnapshot = { ...idle, manualInput: { ...idle.manualInput, left: true } };
    const samples = Array.from({ length: 201 }, (_, index) => resolveLights(leftHeld, index * 0.01));
    const rising = samples.filter((state, index) => state.left && !(samples[index - 1]?.left ?? false)).length;
    // 1.5 Hz over [0, 2.0] s inclusive: on-edges at 0, 0.667, 1.333 and 2.000 s.
    expect(rising).toBe(4);
    expect(samples.every(state => !state.right)).toBe(true);
    const duty = samples.filter(state => state.left).length / samples.length;
    expect(duty).toBeGreaterThan(0.45);
    expect(duty).toBeLessThan(0.55);

    // The off half is really off, not a dimmer on-state.
    const offSample = samples.find(state => !state.left)!;
    expect(offSample.phaseOn).toBe(false);
    expect(TURN_SIGNAL_HZ).toBe(1.5);
  });

  it('blinks only the right side when turning right', () => {
    const rightHeld: LightSnapshot = { ...idle, manualInput: { ...idle.manualInput, right: true } };
    const samples = Array.from({ length: 100 }, (_, index) => resolveLights(rightHeld, index * 0.01));
    expect(samples.some(state => state.right)).toBe(true);
    expect(samples.some(state => !state.right)).toBe(true);
    expect(samples.every(state => !state.left)).toBe(true);
  });

  it('lights the brake lamp from the pedal, not from the key alone', () => {
    expect(resolveLights({ ...idle, brake: 0 }, 0).brake).toBe(false);
    expect(resolveLights({ ...idle, brake: 0.04 }, 0).brake).toBe(false);
    expect(resolveLights({ ...idle, brake: 0.06 }, 0).brake).toBe(true);
    // Automatic braking also lights the pedal value in the snapshot.
    expect(resolveLights({ ...idle, brake: 0.8 }, 0).brake).toBe(true);
  });

  it('keeps the brake lamp brighter than the position lamp', () => {
    const state = resolveLights(braking, 0);
    expect(state.intensity.brake).toBeGreaterThan(state.intensity.position);
    expect(state.intensity.brake).toBeGreaterThan(state.intensity.turnOff);
    expect(LIGHT_INTENSITY.brakeOn).toBeGreaterThan(LIGHT_INTENSITY.position);
  });

  it('applies the resolved state to the real lamp meshes', () => {
    const model = buildK8Bus('low');
    const lamps = model.lights;
    const intensity = (mesh: typeof lamps.brake.left) => (mesh.material as { emissiveIntensity: number }).emissiveIntensity;
    const emissive = (mesh: typeof lamps.brake.left) => (mesh.material as { emissive: { getHex: () => number } }).emissive.getHex();

    applyLights(lamps, resolveLights(idle, 0));
    expect(intensity(lamps.brake.left)).toBeCloseTo(LIGHT_INTENSITY.brakeOff, 6);
    expect(emissive(lamps.brake.left)).toBe(LIGHT_EMISSIVE.brakeOff);
    expect(intensity(lamps.frontTurn.left)).toBeCloseTo(LIGHT_INTENSITY.turnOff, 6);
    expect(intensity(lamps.position.left)).toBeCloseTo(LIGHT_INTENSITY.position, 6);

    applyLights(lamps, resolveLights(braking, 0));
    expect(intensity(lamps.brake.left)).toBeCloseTo(LIGHT_INTENSITY.brakeOn, 6);
    expect(emissive(lamps.brake.left)).toBe(LIGHT_EMISSIVE.brakeOn);
    expect(intensity(lamps.brake.right)).toBeCloseTo(LIGHT_INTENSITY.brakeOn, 6);

    const leftHeld: LightSnapshot = { ...idle, manualInput: { ...idle.manualInput, left: true } };
    applyLights(lamps, resolveLights(leftHeld, 0));
    expect(emissive(lamps.frontTurn.left)).toBe(LIGHT_EMISSIVE.turnOn);
    expect(emissive(lamps.rearTurn.left)).toBe(LIGHT_EMISSIVE.turnOn);
    expect(emissive(lamps.frontTurn.right)).toBe(LIGHT_EMISSIVE.turnOff);
    expect(emissive(lamps.rearTurn.right)).toBe(LIGHT_EMISSIVE.turnOff);

    // Off half of the cycle: left goes back to the dark emissive.
    applyLights(lamps, resolveLights(leftHeld, 1 / (2 * TURN_SIGNAL_HZ)));
    expect(emissive(lamps.frontTurn.left)).toBe(LIGHT_EMISSIVE.turnOff);
  });
});
