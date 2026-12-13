import type * as THREE from 'three';

/**
 * Shared vocabulary for the two firearm rigs and the action state machine.
 *
 * Every travel, angle and ejection vector is read from the GLB root extras, which the
 * export scripts write from the Blender action scripts. Nothing here hard-codes a
 * dimension of either gun.
 */

export type SelectorMode = 'safe' | 'semi' | 'auto';
export type ActionKind = 'semi-auto' | 'bolt-action';
export type ActionHint = 'fire' | 'cycle' | 'reload' | 'safe' | 'busy';
/** What the chamber holds. The rigs show it, so a section view can read the firing cycle. */
export type ChamberState = 'empty' | 'live' | 'spent';

export interface EjectPort {
  /** Gun-local point where the spent case leaves the port. */
  position: THREE.Vector3;
  /** Gun-local launch velocity (m/s). */
  velocity: THREE.Vector3;
  /** Gun-local spin (rad/s). */
  spin: THREE.Vector3;
  /** Gravity of the case flight (m/s²); the action scripts use a half-speed value. */
  gravity: number;
}

export interface SightEye {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

export interface RecoilSpec {
  /** Gun-local pivot the rifle kicks about (the butt). */
  pivot: THREE.Vector3;
  /** Rearward kick (m, negative = back). */
  dx: number;
  /** Muzzle rise about the pivot (rad, negative = up in the action scripts' convention). */
  ry: number;
}

export interface FirearmMeasure {
  lengthM: number;
  heightM: number;
  widthM: number;
  triangles: number;
  parts: number;
  movingParts: number;
  materials: string[];
  extras: Record<string, unknown>;
}

/** One adapter per gun: node names plus the extras that drive them. */
export interface FirearmRig {
  readonly id: string;
  readonly kind: ActionKind;
  readonly hasSelector: boolean;
  /** Gun root (AK_Root / MN_Root) inside the built instance. */
  readonly root: THREE.Object3D;
  setTrigger(t: number): void;
  /** 0 = closed, 1 = fully drawn back. */
  setBolt(t: number): void;
  /** 0 = handle down, 1 = handle fully lifted (bolt-action only). */
  setBoltLift(t: number): void;
  /** 0 = seated, 1 = rocked out and dropped (AK only). */
  setMagazine(t: number): void;
  setSelector(mode: SelectorMode): void;
  setCocked(cocked: boolean): void;
  /** Rounds visible in the magazine. */
  setRounds(magazine: number): void;
  /** 0..1 the top round rising out of the magazine into the chamber. */
  setFeed(t: number): void;
  /** 0 = clip hidden, 1 = clip seated in the guides (Mosin only). */
  setClip(t: number): void;
  /**
   * Rounds carried by the stripper clip and how far they have been pressed into the
   * magazine: 0 = still standing in the clip, 1 = all of them seated (Mosin only).
   */
  setClipLoad(count: number, t: number): void;
  /** What sits in the chamber right now. */
  setChamber(state: ChamberState): void;
  ejectPort(): EjectPort;
  /** Gun-local muzzle point. */
  muzzle(): THREE.Vector3;
  sightEye(): SightEye | null;
  recoil(): RecoilSpec;
  spentCase(): { geometry: THREE.BufferGeometry; material: THREE.Material } | null;
  measure(): FirearmMeasure;
  /** Release whatever the adapter built on top of the shared instance. */
  dispose?(): void;
}

export interface ActionEvents {
  fire?(): void;
  eject?(): void;
  change?(): void;
}

export interface ActionSnapshot {
  kind: ActionKind;
  magazine: number;
  capacity: number;
  chambered: boolean;
  chamber: ChamberState;
  spentCase: boolean;
  cocked: boolean;
  selector: SelectorMode;
  shots: number;
  trigger: number;
  bolt: number;
  lift: number;
  magazineOut: number;
  clip: number;
  busy: boolean;
  hint: ActionHint;
}

interface Step {
  duration: number;
  started?: boolean;
  enter?: () => void;
  apply: (u: number) => void;
  exit?: () => void;
}

/** Game-scale timings (seconds); the rigs own every distance and angle. */
const TRIGGER_TIME = 0.07;
const CARRIER_BACK = 0.05;
const CARRIER_FORWARD = 0.06;
const BOLT_LIFT_TIME = 0.14;
const BOLT_PULL_TIME = 0.16;
const BOLT_PUSH_TIME = 0.16;
const BOLT_DOWN_TIME = 0.14;
const MAG_OUT_TIME = 0.4;
const MAG_SWAP_TIME = 0.12;
const MAG_IN_TIME = 0.4;
// The clip load is the one action the player watches for the rounds, so it is paced for
// reading rather than for speed: the clip seats, the rounds are pressed into the magazine,
// then the empty clip is withdrawn. These are presentation timings, not measurements.
const CLIP_IN_TIME = 0.5;
const CLIP_PUSH_TIME = 1.0;
const CLIP_OUT_TIME = 0.4;

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const ease = (u: number) => {
  const x = clamp01(u);
  return x * x * (3 - 2 * x);
};

/**
 * Trigger / bolt / reload state machine shared by both guns.
 *
 * The magazine counter is a game setting (the panel never presents it as a real-world
 * specification). A semi-automatic gun cycles itself; a bolt-action gun needs an explicit
 * cycle after every shot, which is also what ejects the spent case.
 *
 * The chamber is tracked explicitly because the rigs show it: a live round, the fired case
 * or nothing at all. That is what a section view needs to make the firing cycle readable.
 */
export class FirearmAction {
  readonly kind: ActionKind;
  readonly capacity: number;
  magazine: number;
  shots = 0;
  selector: SelectorMode = 'semi';
  cocked = true;

  private chamber: ChamberState;
  private triggerHeld = false;
  /** A press shorter than one frame still has to reach full travel exactly once. */
  private triggerLatched = false;
  private armed = true;
  private steps: Step[] = [];
  private stepTime = 0;
  private trigger = 0;
  private bolt = 0;
  private lift = 0;
  private magazineOut = 0;
  private clip = 0;
  private feed = 0;

  constructor(private readonly rig: FirearmRig, capacity: number, private readonly events: ActionEvents = {}) {
    this.kind = rig.kind;
    this.capacity = capacity;
    this.magazine = capacity;
    // A semi-automatic starts with a round chambered; the bolt-action model starts with a
    // full magazine and an empty chamber, so its first action has to be working the bolt.
    this.chamber = rig.kind === 'semi-auto' ? 'live' : 'empty';
    this.apply();
  }

  get chambered(): boolean {
    return this.chamber === 'live';
  }

  get spentCase(): boolean {
    return this.chamber === 'spent';
  }

  get busy(): boolean {
    return this.steps.length > 0;
  }

  get boltTravel(): number {
    return this.bolt;
  }

  get boltLift(): number {
    return this.lift;
  }

  hint(): ActionHint {
    if (this.busy) return 'busy';
    if (this.kind === 'semi-auto') {
      if (this.magazine <= 0) return 'reload';
      return this.selector === 'safe' ? 'safe' : 'fire';
    }
    if (this.spentCase || !this.cocked) return 'cycle';
    if (this.chamber !== 'live') return this.magazine > 0 ? 'cycle' : 'reload';
    return 'fire';
  }

  canFire(): boolean {
    if (this.busy) return false;
    if (this.kind === 'semi-auto') return this.magazine > 0 && this.selector !== 'safe';
    return this.chamber === 'live' && this.cocked && this.bolt === 0 && this.lift === 0;
  }

  triggerDown(): void {
    this.triggerHeld = true;
    this.triggerLatched = true;
    this.events.change?.();
  }

  triggerUp(): void {
    this.triggerHeld = false;
  }

  setSelector(mode: SelectorMode): void {
    if (!this.rig.hasSelector) return;
    this.selector = mode;
    this.rig.setSelector(mode);
    this.events.change?.();
  }

  /** Bolt-action only: lift, draw back (ejecting a spent case), push forward, press down. */
  cycleBolt(): boolean {
    if (this.kind !== 'bolt-action' || this.busy || this.bolt > 0 || this.lift > 0) return false;
    this.queueBoltOpen();
    this.queueBoltClose(true);
    this.events.change?.();
    return true;
  }

  reload(): boolean {
    if (this.busy || this.magazine >= this.capacity) return false;
    if (this.kind === 'semi-auto') {
      this.steps.push({
        duration: MAG_OUT_TIME,
        apply: u => this.setMagazineValue(u),
      });
      this.steps.push({
        duration: MAG_SWAP_TIME,
        enter: () => { this.magazine = this.capacity; this.rig.setRounds(this.magazine); },
        apply: () => undefined,
      });
      this.steps.push({
        duration: MAG_IN_TIME,
        apply: u => this.setMagazineValue(1 - u),
        exit: () => this.setMagazineValue(0),
      });
      this.queueCarrierCycle(false);
    } else {
      // The clip carries exactly the rounds the magazine is missing; they are pressed in
      // during one stroke, exactly as the action script does it.
      const carried = this.capacity - this.magazine;
      this.queueBoltOpen();
      this.steps.push({
        duration: CLIP_IN_TIME,
        enter: () => this.rig.setClipLoad(carried, 0),
        apply: u => this.setClipValue(ease(u)),
      });
      this.steps.push({
        duration: CLIP_PUSH_TIME,
        apply: u => this.rig.setClipLoad(carried, ease(u)),
        exit: () => {
          this.magazine = this.capacity;
          this.rig.setRounds(this.magazine);
        },
      });
      this.steps.push({
        duration: CLIP_OUT_TIME,
        apply: u => this.setClipValue(1 - ease(u)),
        exit: () => this.setClipValue(0),
      });
      this.queueBoltClose(true);
    }
    this.events.change?.();
    return true;
  }

  update(dt: number): void {
    // A latched press keeps the trigger travelling until it has been fully drawn once, so a
    // tap that starts and ends inside one frame is not silently dropped.
    const pulled = this.triggerHeld || this.triggerLatched;
    const target = pulled ? 1 : 0;
    const rate = dt / TRIGGER_TIME;
    const next = target > this.trigger
      ? Math.min(target, this.trigger + rate)
      : Math.max(target, this.trigger - rate);
    if (next !== this.trigger) {
      this.trigger = next;
      this.rig.setTrigger(next);
    }
    if (!pulled && this.trigger < 0.2) this.armed = true;
    this.runSteps(dt);
    if (this.trigger >= 1) {
      this.triggerLatched = false;
      if (this.armed && this.canFire()) this.fire();
    }
  }

  snapshot(): ActionSnapshot {
    return {
      kind: this.kind,
      magazine: this.magazine,
      capacity: this.capacity,
      chambered: this.chambered,
      chamber: this.chamber,
      spentCase: this.spentCase,
      cocked: this.cocked,
      selector: this.selector,
      shots: this.shots,
      trigger: this.trigger,
      bolt: this.bolt,
      lift: this.lift,
      magazineOut: this.magazineOut,
      clip: this.clip,
      busy: this.busy,
      hint: this.hint(),
    };
  }

  private apply(): void {
    this.rig.setTrigger(this.trigger);
    this.rig.setBolt(this.bolt);
    this.rig.setBoltLift(this.lift);
    this.rig.setMagazine(this.magazineOut);
    this.rig.setClip(this.clip);
    this.rig.setClipLoad(0, 0);
    this.rig.setRounds(this.magazine);
    this.rig.setFeed(this.feed);
    this.rig.setCocked(this.cocked);
    this.rig.setChamber(this.chamber);
  }

  private setMagazineValue(value: number): void {
    this.magazineOut = clamp01(value);
    this.rig.setMagazine(this.magazineOut);
  }

  private setClipValue(value: number): void {
    this.clip = clamp01(value);
    this.rig.setClip(this.clip);
  }

  private setChamberState(state: ChamberState): void {
    this.chamber = state;
    this.rig.setChamber(state);
  }

  private fire(): void {
    this.shots++;
    const automatic = this.kind === 'semi-auto' && this.selector === 'auto';
    if (!automatic) this.armed = false;
    if (this.kind === 'semi-auto') {
      this.magazine--;
      this.rig.setRounds(this.magazine);
      this.setChamberState('spent');
      this.queueCarrierCycle(true);
    } else {
      this.cocked = false;
      this.rig.setCocked(false);
      this.setChamberState('spent');
    }
    this.events.fire?.();
    this.events.change?.();
  }

  private queueCarrierCycle(eject: boolean): void {
    let feeds = false;
    this.steps.push({
      duration: CARRIER_BACK,
      enter: () => {
        if (eject) {
          this.setChamberState('empty');
          this.events.eject?.();
        }
        feeds = this.chamber === 'empty' && this.magazine > 0;
      },
      apply: u => this.setBoltValue(ease(u)),
    });
    this.steps.push({
      duration: CARRIER_FORWARD,
      apply: u => {
        this.setBoltValue(1 - u * u);
        if (feeds) this.rig.setFeed(u);
      },
      exit: () => {
        this.setBoltValue(0);
        if (feeds) {
          this.rig.setFeed(0);
          this.setChamberState('live');
        }
      },
    });
  }

  private queueBoltOpen(): void {
    let ejected = false;
    this.steps.push({
      duration: BOLT_LIFT_TIME,
      apply: u => this.setLiftValue(ease(u)),
      exit: () => {
        this.cocked = true;
        this.rig.setCocked(true);
      },
    });
    this.steps.push({
      duration: BOLT_PULL_TIME,
      apply: u => {
        this.setBoltValue(ease(u));
        if (this.spentCase && !ejected && u >= 0.8) {
          ejected = true;
          this.setChamberState('empty');
          this.events.eject?.();
        }
      },
    });
  }

  private queueBoltClose(feed: boolean): void {
    let feeds = false;
    this.steps.push({
      duration: BOLT_PUSH_TIME,
      enter: () => { feeds = feed && this.magazine > 0 && this.chamber === 'empty'; },
      apply: u => {
        this.setBoltValue(1 - ease(u));
        this.feed = feeds ? u : 0;
        this.rig.setFeed(this.feed);
      },
      exit: () => {
        if (feeds) {
          this.magazine--;
          this.rig.setRounds(this.magazine);
        }
        this.feed = 0;
        this.rig.setFeed(0);
        this.setBoltValue(0);
        if (feeds) this.setChamberState('live');
      },
    });
    this.steps.push({
      duration: BOLT_DOWN_TIME,
      apply: u => this.setLiftValue(1 - ease(u)),
      exit: () => this.setLiftValue(0),
    });
  }

  private setBoltValue(value: number): void {
    this.bolt = clamp01(value);
    this.rig.setBolt(this.bolt);
  }

  private setLiftValue(value: number): void {
    this.lift = clamp01(value);
    this.rig.setBoltLift(this.lift);
  }

  private runSteps(dt: number): void {
    let remaining = dt;
    while (remaining > 1e-9 && this.steps.length > 0) {
      const step = this.steps[0];
      if (!step.started) {
        step.started = true;
        step.enter?.();
      }
      const use = Math.min(step.duration - this.stepTime, remaining);
      this.stepTime += use;
      remaining -= use;
      step.apply(clamp01(this.stepTime / step.duration));
      if (this.stepTime >= step.duration - 1e-9) {
        step.exit?.();
        this.steps.shift();
        this.stepTime = 0;
        this.events.change?.();
      }
    }
  }
}
