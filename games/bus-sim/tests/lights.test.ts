import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildK8Bus } from '../src/bus-model';
import { applyLights, lampHaloPalette, LIGHT_EMISSIVE, LIGHT_INTENSITY, resolveLights, TURN_SIGNAL_HZ, type LightSnapshot } from '../src/lights';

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

  it('applies the resolved state to the real lamp instances', () => {
    const model = buildK8Bus('low');
    const lamps = model.lights;
    expect(lamps.mesh.isInstancedMesh).toBe(true);
    expect(lamps.mesh.count).toBe(8);
    const read = (index: number) => { const color = new THREE.Color(); lamps.mesh.getColorAt(index, color); return color.clone(); };

    applyLights(lamps, resolveLights(idle, 0));
    expect(read(lamps.slots.brake.left).getHex()).toBe(lamps.palette.brakeOff.getHex());
    expect(read(lamps.slots.frontTurn.left).getHex()).toBe(lamps.palette.turnOff.getHex());
    expect(read(lamps.slots.position.left).getHex()).toBe(lamps.palette.position.getHex());

    applyLights(lamps, resolveLights(braking, 0));
    expect(read(lamps.slots.brake.left).getHex()).toBe(lamps.palette.brakeOn.getHex());
    expect(read(lamps.slots.brake.right).getHex()).toBe(lamps.palette.brakeOn.getHex());

    const leftHeld: LightSnapshot = { ...idle, manualInput: { ...idle.manualInput, left: true } };
    applyLights(lamps, resolveLights(leftHeld, 0));
    expect(read(lamps.slots.frontTurn.left).getHex()).toBe(lamps.palette.turnOn.getHex());
    expect(read(lamps.slots.rearTurn.left).getHex()).toBe(lamps.palette.turnOn.getHex());
    expect(read(lamps.slots.frontTurn.right).getHex()).toBe(lamps.palette.turnOff.getHex());
    expect(read(lamps.slots.rearTurn.right).getHex()).toBe(lamps.palette.turnOff.getHex());

    // Off half of the cycle: the left side goes back to the dark colour.
    applyLights(lamps, resolveLights(leftHeld, 1 / (2 * TURN_SIGNAL_HZ)));
    expect(read(lamps.slots.frontTurn.left).getHex()).toBe(lamps.palette.turnOff.getHex());
  });
  it('lights the Phase 2-5 halo with the lamp and keeps it dark otherwise', () => {
    const lamps = buildK8Bus('low').lights;
    const halo = lamps.halo;
    expect(halo?.isInstancedMesh).toBe(true);
    expect(halo?.count).toBe(8);
    const colours = lampHaloPalette();
    const read = (index: number) => { const color = new THREE.Color(); halo!.getColorAt(index, color); return color.getHex(); };

    applyLights(lamps, resolveLights(idle, 0));
    expect(read(lamps.slots.brake.left)).toBe(0x000000);
    expect(read(lamps.slots.frontTurn.left)).toBe(0x000000);
    expect(read(lamps.slots.position.left)).toBe(colours.position.getHex());

    applyLights(lamps, resolveLights(braking, 0));
    expect(read(lamps.slots.brake.left)).toBe(colours.brakeOn.getHex());
    expect(read(lamps.slots.brake.right)).toBe(colours.brakeOn.getHex());

    const leftHeld: LightSnapshot = { ...idle, manualInput: { ...idle.manualInput, left: true } };
    applyLights(lamps, resolveLights(leftHeld, 0));
    expect(read(lamps.slots.frontTurn.left)).toBe(colours.turnOn.getHex());
    expect(read(lamps.slots.rearTurn.left)).toBe(colours.turnOn.getHex());
    expect(read(lamps.slots.frontTurn.right)).toBe(0x000000);
    // 闪烁的暗半周：光晕跟着灭。
    applyLights(lamps, resolveLights(leftHeld, 1 / (2 * TURN_SIGNAL_HZ)));
    expect(read(lamps.slots.frontTurn.left)).toBe(0x000000);
  });
});
