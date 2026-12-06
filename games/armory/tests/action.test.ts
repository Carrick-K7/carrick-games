import { describe, expect, it } from 'vitest';
import { FirearmAction, type ActionEvents, type FirearmRig } from '../src/firearm';

/**
 * The action state machine is pure logic over a rig adapter, so it is exercised with a
 * recording stub. Every distance and angle belongs to the rig; only the timings and the
 * game-scale counters live here.
 */

function stubRig(kind: 'semi-auto' | 'bolt-action', hasSelector: boolean): FirearmRig & { calls: string[] } {
  const calls: string[] = [];
  const record = (name: string) => () => { calls.push(name); };
  return {
    id: kind === 'semi-auto' ? 'ak47' : 'mosin-nagant',
    kind,
    hasSelector,
    root: {} as never,
    setTrigger: record('trigger'),
    setBolt: record('bolt'),
    setBoltLift: record('lift'),
    setMagazine: record('magazine'),
    setSelector: record('selector'),
    setCocked: record('cocked'),
    setRounds: record('rounds'),
    setFeed: record('feed'),
    setClip: record('clip'),
    setClipLoad: record('clipLoad'),
    setChamber: record('chamber'),
    ejectPort: () => ({ position: {} as never, velocity: {} as never, spin: {} as never, gravity: 2.6 }),
    muzzle: () => ({}) as never,
    sightEye: () => null,
    recoil: () => ({ pivot: {} as never, dx: -0.03, ry: -0.045 }),
    spentCase: () => null,
    measure: () => ({
      lengthM: 1, heightM: 1, widthM: 1, triangles: 1, parts: 1, movingParts: 1, materials: [], extras: {},
    }),
    calls,
  };
}

function harness(kind: 'semi-auto' | 'bolt-action', capacity: number, hasSelector = true) {
  const rig = stubRig(kind, hasSelector);
  const events: string[] = [];
  const handlers: ActionEvents = {
    fire: () => events.push('fire'),
    eject: () => events.push('eject'),
  };
  const action = new FirearmAction(rig, capacity, handlers);
  const run = (seconds: number, step = 0.05) => {
    for (let elapsed = 0; elapsed < seconds - 1e-9; elapsed += step) action.update(step);
  };
  return { rig, action, events, run };
}

describe('semi-automatic action', () => {
  it('fires once per squeeze, cycles the carrier and ejects', () => {
    const { action, events, run } = harness('semi-auto', 30);
    expect(action.hint()).toBe('fire');
    action.triggerDown();
    // The squeeze takes 0.07 s and the carrier cycle 0.11 s after the shot.
    run(0.35);
    expect(action.shots).toBe(1);
    expect(action.magazine).toBe(29);
    expect(events).toEqual(['fire', 'eject']);
    expect(action.boltTravel).toBe(0);
    // Still held: a semi-automatic must not fire again until the trigger is released.
    run(0.5);
    expect(action.shots).toBe(1);
    action.triggerUp();
    run(0.2);
    action.triggerDown();
    run(0.35);
    expect(action.shots).toBe(2);
    expect(action.magazine).toBe(28);
  });

  it('fires on a press that starts and ends inside one frame', () => {
    const { action, events, run } = harness('semi-auto', 30);
    action.triggerDown();
    action.triggerUp();
    run(0.35);
    expect(action.shots).toBe(1);
    expect(action.magazine).toBe(29);
    expect(events).toEqual(['fire', 'eject']);
    // The latch is spent after one full pull: no second shot follows the release.
    run(0.5);
    expect(action.shots).toBe(1);
  });

  it('fires continuously on automatic and stops when the magazine is empty', () => {
    const { action, run } = harness('semi-auto', 30);
    action.setSelector('auto');
    action.triggerDown();
    run(1.5);
    expect(action.shots).toBeGreaterThan(5);
    expect(action.magazine).toBe(30 - action.shots);
    run(6);
    expect(action.magazine).toBe(0);
    expect(action.hint()).toBe('reload');
    // Release first: a held trigger on automatic fires again the moment the reload ends.
    action.triggerUp();
    run(0.2);
    expect(action.reload()).toBe(true);
    run(2);
    expect(action.magazine).toBe(30);
    expect(action.hint()).toBe('fire');
  });

  it('refuses to fire on safe', () => {
    const { action, run } = harness('semi-auto', 30);
    action.setSelector('safe');
    expect(action.hint()).toBe('safe');
    expect(action.canFire()).toBe(false);
    action.triggerDown();
    run(0.5);
    expect(action.shots).toBe(0);
    expect(action.magazine).toBe(30);
  });

  it('reloads through the magazine rock and re-chambers', () => {
    const { action, rig, run } = harness('semi-auto', 30);
    action.triggerDown();
    run(0.2);
    action.triggerUp();
    run(0.3);
    expect(action.reload()).toBe(true);
    run(0.5);
    expect(rig.calls).toContain('magazine');
    run(2);
    expect(action.magazine).toBe(30);
    expect(action.snapshot().magazineOut).toBe(0);
    expect(action.reload()).toBe(false);
  });
});

describe('bolt action', () => {
  it('starts with a full magazine and an empty chamber', () => {
    const { action } = harness('bolt-action', 5, false);
    expect(action.chambered).toBe(false);
    expect(action.hint()).toBe('cycle');
    expect(action.canFire()).toBe(false);
  });

  it('chambers, fires, then needs the bolt worked again to eject', () => {
    const { action, events, run } = harness('bolt-action', 5, false);
    expect(action.cycleBolt()).toBe(true);
    run(1);
    expect(action.chambered).toBe(true);
    expect(action.magazine).toBe(4);
    expect(action.hint()).toBe('fire');
    expect(events).toEqual([]);

    action.triggerDown();
    run(0.2);
    action.triggerUp();
    run(0.2);
    expect(action.shots).toBe(1);
    expect(action.spentCase).toBe(true);
    expect(action.cocked).toBe(false);
    expect(action.hint()).toBe('cycle');
    expect(events).toEqual(['fire']);

    expect(action.cycleBolt()).toBe(true);
    run(1);
    expect(events).toEqual(['fire', 'eject']);
    expect(action.spentCase).toBe(false);
    expect(action.chambered).toBe(true);
    expect(action.magazine).toBe(3);
    expect(action.boltTravel).toBe(0);
    expect(action.boltLift).toBe(0);
  });

  it('refuses to work the bolt while an action is already running', () => {
    const { action, run } = harness('bolt-action', 5, false);
    action.cycleBolt();
    expect(action.cycleBolt()).toBe(false);
    run(1);
    expect(action.cycleBolt()).toBe(true);
  });

  it('reloads from the clip and chambers the top round', () => {
    const { action, rig, run } = harness('bolt-action', 5, false);
    for (let round = 0; round < 5; round++) {
      action.cycleBolt();
      run(1);
      action.triggerDown();
      run(0.2);
      action.triggerUp();
      run(0.2);
      action.cycleBolt();
      run(1);
    }
    expect(action.magazine).toBe(0);
    expect(action.hint()).toBe('reload');
    expect(action.reload()).toBe(true);
    run(3);
    expect(rig.calls).toContain('clip');
    expect(action.magazine).toBe(4);
    expect(action.chambered).toBe(true);
    expect(action.snapshot().clip).toBe(0);
  });
});
