import * as THREE from 'three';
import type {
  ChamberState, EjectPort, FirearmMeasure, FirearmRig, RecoilSpec, SightEye,
} from '../firearm.js';
import type { GunInstance } from '../models.js';
import { ease, listExtra, numberExtra, radians, seg, setYaw, SIGHT_EYE_BEHIND_BUTT_M, sightEyeFromBoxes, vectorExtra } from './extras.js';
import {
  firingPinGeometry, helixGeometry, MAG_SPRING_LENGTH, MAG_SPRING_SEAT, PIN_COLLAR_X, PIN_SPRING_LENGTH, PIN_SPRING_X,
} from './internals.js';

export const MN_ROOT = 'MN_Root';
export const MN_NODES = {
  bolt: 'MN_Bolt',
  cock: 'MN_Cock',
  trigger: 'MN_Trigger',
  follower: 'MN_Follower',
  clip: 'MN_Clip',
} as const;
/** The five magazine rounds stay visible: they are the loaded magazine. */
export const MN_ROUNDS = ['MN_Round_1', 'MN_Round_2', 'MN_Round_3', 'MN_Round_4', 'MN_Round_5'] as const;
export const MN_HIDDEN = ['MN_Case_Spent'] as const;
export const MN_KEEP = [...Object.values(MN_NODES), ...MN_ROUNDS, ...MN_HIDDEN] as const;
/**
 * Source nodes measured before merging: the barrel axis, the two sight meshes, the
 * follower plate (its own rotation is baked into the merged follower mesh) and the
 * magazine floor plate (the magazine spring stands on it).
 */
export const MN_PROBES = [
  'MN_Barrel', 'MN_RearSight_Notch', 'MN_FrontSight_Post', 'MN_Follower_Plate', 'MN_Magazine_FloorPlate',
] as const;

/** The chambered cartridge sits this far ahead of the bolt face, on the bore axis. */
const CHAMBER_OFFSET = 0.0004;
/** The magazine spring stops this far short of the follower plate. */
const MAG_SPRING_CLEARANCE = 0.0037;

export function createMosinRig(instance: GunInstance): FirearmRig {
  const extras = instance.extras;
  const bolt = instance.node(MN_NODES.bolt);
  const cock = instance.node(MN_NODES.cock);
  const trigger = instance.node(MN_NODES.trigger);
  const follower = instance.node(MN_NODES.follower);
  const clip = instance.node(MN_NODES.clip);
  const rounds = MN_ROUNDS.map(name => instance.node(name));
  const spent = instance.node('MN_Case_Spent') as THREE.Mesh;

  const breechX = numberExtra(extras, 'BREECH_X');
  const travel = numberExtra(extras, 'BOLT_TRAVEL');
  const cockX = numberExtra(extras, 'COCK_X');
  const cockTravel = numberExtra(extras, 'COCK_TRAVEL');
  const baseX = numberExtra(extras, 'ROUND_BASE_X');
  const pitch = numberExtra(extras, 'ROUND_PITCH');
  const roundZ = listExtra(extras, 'ROUND_Z', 5);
  const tilt = listExtra(extras, 'ROUND_TILT', 5);
  const follX = numberExtra(extras, 'FOLL_X');
  const follBaseZ = numberExtra(extras, 'FOLL_BASE_Z');
  const follTop = numberExtra(extras, 'FOLL_TOP');
  const clipX0 = numberExtra(extras, 'CLIP_X0');
  const clipSeatZ = numberExtra(extras, 'CLIP_SEAT_Z');
  const clipLift = numberExtra(extras, 'CLIP_LIFT');
  const clipZ0 = numberExtra(extras, 'CLIP_Z0');
  const clipPitch = numberExtra(extras, 'CLIP_PITCH');
  const inClipX = numberExtra(extras, 'IN_CLIP_X');
  const muzzleX = numberExtra(extras, 'MUZZLE_X');
  const trigMax = numberExtra(extras, 'TRIG_MAX');
  const boltLift = numberExtra(extras, 'BOLT_LIFT');
  const barrelOrigin = instance.origins.MN_Barrel ?? new THREE.Vector3();

  if (Math.abs(bolt.position.x - breechX) > 1e-4) throw new Error('Mosin rig: bolt rest position does not match BREECH_X');
  if (Math.abs(cock.position.x - cockX) > 1e-4) throw new Error('Mosin rig: cocking piece rest position does not match COCK_X');

  /**
   * The .blend models the follower plate already tilted by the full-magazine angle
   * (13.3 deg about the bore axis), and the exported GLB keeps that rotation on the plate
   * node. The action script writes the follower's *absolute* tilt, so applying it here
   * would double it; the follower node therefore carries only the difference from the
   * plate's own rotation. At a full magazine the difference is zero, which is exactly the
   * exported rest pose.
   */
  const plateRest = instance.quaternions.MN_Follower_Plate;
  const plateRestYaw = plateRest ? new THREE.Euler().setFromQuaternion(plateRest, 'XYZ').z : 0;

  const tiltOf = (slot: number) => {
    const n = Math.max(0, Math.min(4, slot));
    const i = Math.min(3, Math.floor(n));
    return tilt[i] + (tilt[i + 1] - tilt[i]) * (n - i);
  };

  // ------------------------------------------------------------------ internals
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(value: T): T => { owned.push(value); return value; };
  const pinMaterial = own(new THREE.MeshStandardMaterial({
    name: 'MN_Steel_Pin', color: new THREE.Color().setRGB(0.55, 0.55, 0.58), metalness: 1, roughness: 0.28,
  }));
  const springMaterial = own(new THREE.MeshStandardMaterial({
    name: 'MN_Spring', color: new THREE.Color().setRGB(0.42, 0.42, 0.46), metalness: 1, roughness: 0.35,
  }));
  const pin = new THREE.Mesh(own(firingPinGeometry()), pinMaterial);
  pin.name = 'MN_FiringPin';
  cock.add(pin);
  const pinSpring = new THREE.Mesh(own(helixGeometry(PIN_SPRING_LENGTH, 0.003, 0.0005, 12)), springMaterial);
  pinSpring.name = 'MN_FiringPinSpring';
  pinSpring.position.x = PIN_SPRING_X;
  bolt.add(pinSpring);
  const magSpring = new THREE.Mesh(own(helixGeometry(MAG_SPRING_LENGTH, 0.006, 0.0005, 9, 'y')), springMaterial);
  magSpring.name = 'MN_MagSpring';
  magSpring.position.copy(MAG_SPRING_SEAT);
  instance.root.add(magSpring);

  /**
   * The chambered cartridge is a clone of the first magazine round: the five round nodes
   * are the magazine stack, so the chamber needs one more cartridge to stay readable in a
   * section view. It shares the stack's geometry and is never disposed on its own.
   */
  const chamberRound = rounds[0].clone(true);
  chamberRound.name = 'MN_ChamberRound';
  chamberRound.visible = false;
  instance.root.add(chamberRound);
  const spentRestX = spent.position.x;

  const plateBox = instance.boxes.MN_Follower_Plate;
  const floorBox = instance.boxes.MN_Magazine_FloorPlate;
  const followerRestY = follBaseZ + follTop - pitch * rounds.length;
  const plateBottomOffset = plateBox ? plateBox.min.y - followerRestY : 0.0152;
  const floorTop = floorBox ? floorBox.max.y : -0.0769;

  // ------------------------------------------------------------------ state
  let boltT = 0;
  let cocked = true;
  let magazine = rounds.length;
  let feeding = false;
  let clipCount = 0;
  let clipPush = 0;
  let clipSeat = 0;
  let chamber: ChamberState = 'empty';
  /**
   * Which round node sits in which stack slot. Slots 0..magazine-1 are in the magazine;
   * the next `clipCount` slots are carried by the clip and end up on top of the stack.
   */
  let order = rounds.map((_, index) => index);

  const placeBolt = () => {
    const x = breechX - travel * boltT;
    bolt.position.x = x;
    cock.position.x = x - (breechX - cockX) - cockTravel * (cocked ? 1 : 0);
    pinSpring.scale.x = (cock.position.x + PIN_COLLAR_X - x - PIN_SPRING_X) / PIN_SPRING_LENGTH;
    // The fired case stays in the chamber until the bolt face has drawn it back to the port.
    if (chamber === 'spent') spent.position.x = spentRestX - travel * boltT;
  };

  const placeFollower = (stack: number) => {
    follower.position.set(follX, follBaseZ + follTop - pitch * stack, 0);
    follower.rotation.set(0, 0, radians(tiltOf(stack - 1)) - plateRestYaw);
    const length = Math.max(0.0006, follower.position.y + plateBottomOffset - floorTop - MAG_SPRING_CLEARANCE);
    magSpring.scale.y = length / MAG_SPRING_LENGTH;
  };

  const placeRounds = () => {
    const inserted = clipCount * clipPush;
    const stack = magazine + inserted;
    for (let slot = 0; slot < rounds.length; slot++) {
      const round = rounds[order[slot]];
      if (slot < clipCount) {
        // Standing in the clip: the bottom round of the clip is the lowest one.
        const clipY = clipZ0 + clipPitch * (clipCount - 1 - slot) + clipLift * (1 - clipSeat);
        const seatedY = roundZ[0] - pitch * slot;
        round.visible = clipSeat > 0.001;
        round.position.set(
          inClipX + (baseX - inClipX) * clipPush,
          clipY + (seatedY - clipY) * clipPush,
          0,
        );
        setYaw(round, -radians(tiltOf(slot)) * clipPush);
      } else if (slot < clipCount + magazine) {
        // Already in the magazine; the rounds pressed in above it push it down.
        const depth = slot - clipCount + inserted;
        round.visible = !(slot === 0 && feeding);
        round.position.set(baseX, roundZ[0] - pitch * depth, 0);
        setYaw(round, -radians(tiltOf(depth)));
      } else {
        round.visible = false;
      }
    }
    placeFollower(stack);
  };

  const sight: SightEye | null = sightEyeFromBoxes(
    instance.boxes.MN_RearSight_Notch,
    instance.boxes.MN_FrontSight_Post,
    instance.buttX - SIGHT_EYE_BEHIND_BUTT_M,
  );

  const eject = {
    position: vectorExtra(extras, 'CASE_P0'),
    velocity: vectorExtra(extras, 'CASE_V'),
    spin: vectorExtra(extras, 'CASE_SPIN'),
    gravity: numberExtra(extras, 'CASE_G'),
  };
  const recoilSpec: RecoilSpec = {
    pivot: vectorExtra(extras, 'SHOULDER'),
    dx: numberExtra(extras, 'RECOIL_DX'),
    ry: numberExtra(extras, 'RECOIL_RY'),
  };

  clip.visible = false;
  placeBolt();
  placeRounds();

  return {
    id: 'mosin-nagant',
    kind: 'bolt-action',
    hasSelector: false,
    root: instance.root,

    setTrigger(t: number) {
      setYaw(trigger, trigMax * t);
    },

    setBolt(t: number) {
      boltT = t;
      placeBolt();
    },

    setBoltLift(t: number) {
      bolt.rotation.x = boltLift * t;
    },

    setMagazine() {
      // The magazine is fixed; the rounds inside it are the moving part.
    },

    setSelector() {
      // No selector on this model.
    },

    setCocked(value: boolean) {
      cocked = value;
      placeBolt();
    },

    setRounds(count: number) {
      magazine = Math.max(0, Math.min(rounds.length, Math.round(count)));
      clipCount = 0;
      clipPush = 0;
      placeRounds();
    },

    setFeed(t: number) {
      // feed() from mosin_action.py: the top round rises over the magazine lip into the chamber.
      feeding = t > 0 && t < 1;
      if (t <= 0) { placeRounds(); return; }
      const top = rounds[order[0]];
      const bx = baseX + (breechX - baseX) * t;
      const t0 = -radians(tilt[0]);
      let x = baseX;
      let z = roundZ[0];
      let rot = t0;
      if (bx > baseX) {
        const u = (bx - baseX) / (breechX - baseX);
        z = roundZ[0] * (1 - seg(u, 0.1, 1));
        x = bx + 0.0004;
        rot = t0 * (1 - seg(u, 0.45, 1));
      }
      top.visible = t < 1;
      top.position.set(x, z, 0);
      setYaw(top, rot);
      // The rest of the stack rises under the spring as the top round leaves the magazine.
      const rise = seg(t, 0.7, 1);
      for (let slot = 1; slot < magazine; slot++) {
        const round = rounds[order[slot]];
        const depth = slot - rise;
        round.position.set(baseX, roundZ[0] - pitch * depth, 0);
        setYaw(round, -radians(tiltOf(depth)));
      }
      placeFollower(magazine - rise);
    },

    setClip(t: number) {
      clipSeat = t;
      clip.visible = t > 0.001;
      clip.position.set(clipX0, clipSeatZ + clipLift * (1 - t), 0);
      placeRounds();
    },

    setClipLoad(count: number, t: number) {
      if (count > 0 && clipCount === 0) {
        // The clip carries the rounds the magazine is missing; they become the top of the stack.
        order = [...order.slice(magazine), ...order.slice(0, magazine)];
      }
      clipCount = Math.max(0, Math.min(rounds.length - magazine, Math.round(count)));
      clipPush = Math.max(0, Math.min(1, t));
      placeRounds();
    },

    setChamber(state: ChamberState) {
      chamber = state;
      chamberRound.visible = state === 'live';
      spent.visible = state === 'spent';
      if (state === 'live') {
        chamberRound.position.set(breechX + CHAMBER_OFFSET, 0, 0);
        setYaw(chamberRound, 0);
      } else {
        spent.position.x = spentRestX;
      }
      placeBolt();
    },

    ejectPort(): EjectPort {
      return {
        position: eject.position.clone(),
        velocity: eject.velocity.clone(),
        spin: eject.spin.clone(),
        gravity: eject.gravity,
      };
    },

    muzzle() {
      return new THREE.Vector3(muzzleX, barrelOrigin.y, barrelOrigin.z);
    },

    sightEye(): SightEye | null {
      return sight ? { position: sight.position.clone(), target: sight.target.clone() } : null;
    },

    recoil() {
      return { pivot: recoilSpec.pivot.clone(), dx: recoilSpec.dx, ry: recoilSpec.ry };
    },

    spentCase() {
      const material = (Array.isArray(spent.material) ? spent.material[0] : spent.material) as THREE.Material;
      return { geometry: spent.geometry as THREE.BufferGeometry, material };
    },

    measure(): FirearmMeasure {
      return {
        ...instance.measure,
        movingParts: Object.keys(MN_NODES).length,
        extras,
      };
    },

    dispose() {
      chamberRound.removeFromParent();
      pin.removeFromParent();
      pinSpring.removeFromParent();
      magSpring.removeFromParent();
      for (const value of owned) value.dispose();
    },
  };
}
