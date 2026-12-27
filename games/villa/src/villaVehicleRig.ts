import * as THREE from 'three';
import { runningGear } from './villaRunningGear.js';
import { steeringHands, type Occupancy } from './villaDriverHands.js';
import { villaTerrainOrientation } from './villaEstateLayout.js';
import { PLAYER_RADIUS, setVillaColliderNarrowPhase, type VillaCollider } from './villaWorld.js';
import {
  createVillaRoadPanels, roadsterCarrierHatch, villaRoadPanelSeconds, villaRoadPanelValues, villaRoadPanelsFor,
  type VillaRoadPanel, type VillaRoadPanels,
} from './villaRoadPanels.js';
import type { RoadPanelSolid, VillaRoadParts } from './villaRoadPanelsRig.js';

const smooth = (t: number) => t * t * (3 - 2 * t);
const defaults = createVillaRoadPanels();

export interface VillaRoadVehiclePose {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly steering?: number;
  readonly braking?: boolean;
  readonly handbrake?: boolean;
}

export interface VillaRoadVehicleDoorNode {
  root: THREE.Group;
  bounds: THREE.Box3;
  driver: boolean;
}

export interface VillaRoadVehicleRigOptions<TState, TPose extends VillaRoadVehiclePose> {
  root: THREE.Group;
  parts: VillaRoadParts;
  wheelRotor: THREE.Object3D;
  localBody: THREE.Box3;
  initialBody: VillaCollider;
  homeBodyOverride?: { x: number; z: number; body: VillaCollider };
  doors: readonly VillaRoadVehicleDoorNode[];
  openAngle: number;
  maxSteer: number;
  fallbackPose: TPose;
  selectPose: (state: TState) => TPose | undefined;
  isDoorOpen: (state: TState) => boolean;
  registerColliders: (colliders: readonly VillaCollider[]) => void;
  updateContact: () => void;
  brakeLight: THREE.MeshStandardMaterial;
  updateCockpit?: (pose: TPose) => boolean;
  seedState?: TState & Occupancy & { roadPanels?: VillaRoadPanels };
}

export interface VillaRoadModel<TState> {
  colliders: VillaCollider[];
  panelColliders: VillaCollider[];
  update(time: number, state: TState & Occupancy & { roadPanels?: VillaRoadPanels }): boolean;
  readonly doorProgress: number;
  readonly panelProgress: Readonly<Record<VillaRoadPanel, number>>;
  readonly sprungBody: THREE.Group;
}

// Clip the player's vertical axis against a lid strip expanded by the
// horizontal player radius projected onto each of its three local axes.
function intersectsStrip(p: THREE.Vector3, height: number, inverse: THREE.Matrix4, strip: THREE.Box3) {
  const e = inverse.elements;
  let enter = 0, leave = height;
  for (let i = 0; i < 3; i++) {
    const v = p.getComponent(i), rise = e[i + 4], r = PLAYER_RADIUS * Math.hypot(e[i], e[i + 8]);
    const lower = strip.min.getComponent(i) - r - v, upper = strip.max.getComponent(i) + r - v;
    if (Math.abs(rise) < 1e-8) {
      if (lower > 0 || upper < 0) return false;
    } else {
      enter = Math.max(enter, (rise > 0 ? lower : upper) / rise);
      leave = Math.min(leave, (rise > 0 ? upper : lower) / rise);
      if (leave <= enter) return false;
    }
  }
  return true;
}

/** Shared OBB registration, terrain pose, suspended shell and independent
 * panel motors. The three legacy driving colliders keep stable identities. */
export function bindVillaRoadVehicleRig<TState, TPose extends VillaRoadVehiclePose>(
  options: VillaRoadVehicleRigOptions<TState, TPose>,
): VillaRoadModel<TState> {
  const { parts } = options;
  const sprungBody = new THREE.Group();
  sprungBody.name = options.root.name + '-suspension';
  // The headers are also used as a fixed reference for cockpit sight-line
  // probes. Keep that datum directly under the car and follow the shell.
  const headers = options.root.children.find(n => n.name === 'suv-roof-headers');
  for (const node of [...options.root.children]) if (node !== headers) sprungBody.add(node);
  options.root.add(sprungBody);
  const unsprung = sprungBody.getObjectByName('wheel-assembly')!;
  const bearings = runningGear(unsprung);
  const previousSpring = new THREE.Matrix4();
  const {
    root,
    wheelRotor,
    localBody,
    initialBody,
    homeBodyOverride,
    doors,
    openAngle,
    maxSteer,
    fallbackPose,
    selectPose,
    isDoorOpen,
    registerColliders,
    updateContact,
    brakeLight,
    updateCockpit,
    seedState,
  } = options;

  const runningLight = brakeLight.emissiveIntensity;
  const nodes: RoadPanelSolid[] = [{ root, bounds: localBody }, ...doors, ...parts.solids];
  const world = new THREE.Box3();
  const query = new THREE.Vector3();
  const all: VillaCollider[] = nodes.map(() => ({ ...initialBody }));
  const colliders = all.slice(0, 1 + doors.length);
  const panelColliders = all.slice(colliders.length);
  const inverses = nodes.map(() => new THREE.Matrix4());
  registerColliders(all);

  for (let i = 0; i < nodes.length; i++) {
    const solid = nodes[i], collider = all[i];
    setVillaColliderNarrowPhase(collider, (p, height) => {
      if (p.y + height <= collider.minY || p.y >= collider.maxY) return false;
      if (p.x < collider.minX - PLAYER_RADIUS || p.x > collider.maxX + PLAYER_RADIUS ||
        p.z < collider.minZ - PLAYER_RADIUS || p.z > collider.maxZ + PLAYER_RADIUS) return false;
      query.set(p.x, p.y, p.z).applyMatrix4(inverses[i]);
      if (solid.strips) {
        for (const strip of solid.strips) if (intersectsStrip(query, height, inverses[i], strip)) return true;
        return false;
      }
      const b = solid.bounds;
      const dx = query.x - THREE.MathUtils.clamp(query.x, b.min.x, b.max.x);
      const dz = query.z - THREE.MathUtils.clamp(query.z, b.min.z, b.max.z);
      return dx * dx + dz * dz < PLAYER_RADIUS * PLAYER_RADIUS;
    });
  }

  const updateColliders = () => {
    root.updateWorldMatrix(true, true);
    for (let i = 0; i < nodes.length; i++) {
      inverses[i].copy(nodes[i].root.matrixWorld).invert();
      world.copy(nodes[i].bounds).applyMatrix4(nodes[i].root.matrixWorld);
      if (
        i === 0 &&
        homeBodyOverride &&
        root.position.x === homeBodyOverride.x &&
        root.position.z === homeBodyOverride.z &&
        root.rotation.y === 0
      ) {
        Object.assign(colliders[0], homeBodyOverride.body);
      } else {
        Object.assign(all[i], {
          minX: world.min.x,
          maxX: world.max.x,
          minY: world.min.y,
          maxY: world.max.y,
          minZ: world.min.z,
          maxZ: world.max.z,
        });
      }
    }
  };

  const progress = villaRoadPanelValues(0);
  // On the Roadster the hatch is a slave of the roof carrier during
  // transfer. Resolve the carrier first, even on a frame spanning a latch.
  const keys = villaRoadPanelsFor(parts.id);
  const order = parts.id === 'roadster' ? ['roof' as const, ...keys.filter(k => k !== 'roof')] : keys;
  const motors = order.map(key => ({
    key, seconds: villaRoadPanelSeconds(parts.id, key), action: parts.actions[key],
  }));
  let previousTime: number | undefined;
  let previousPose = seedState
    ? ''
    : `${fallbackPose.x}/${fallbackPose.z}/${fallbackPose.yaw}/${THREE.MathUtils.clamp(fallbackPose.steering || 0, -maxSteer, maxSteer) * 4.5}`;

  const hands = steeringHands(wheelRotor,parts.id);
  const update = (time: number, state: TState & Occupancy & { roadPanels?: VillaRoadPanels }): boolean => {
    if (!Number.isFinite(time)) return false;
    const candidate = selectPose(state) ?? fallbackPose;
    const pose = Number.isFinite(candidate.x) && Number.isFinite(candidate.z) && Number.isFinite(candidate.yaw)
      ? candidate
      : fallbackPose;
    const terrain = villaTerrainOrientation(pose.x, pose.z, pose.yaw);
    const wheelAngle = THREE.MathUtils.clamp(pose.steering || 0, -maxSteer, maxSteer) * 4.5;
    const signature = `${pose.x}/${pose.z}/${pose.yaw}/${wheelAngle}`;
    const moved = signature !== previousPose;
    previousPose = signature;

    root.position.set(pose.x, terrain.y, pose.z);
    root.rotation.set(terrain.pitch, pose.yaw, terrain.roll, terrain.order);
    wheelRotor.rotation.z = wheelAngle;
    const handChange = hands(state,wheelAngle);
    brakeLight.emissiveIntensity = pose.braking || pose.handbrake ? 1.65 : runningLight;

    const cockpitChanged = updateCockpit ? updateCockpit(pose) : false;
    const settings = state.roadPanels?.[parts.id] ?? defaults[parts.id];
    const snap = time === 0 || (previousTime !== undefined && time < previousTime);
    const elapsed = previousTime === undefined ? 0 : time - previousTime;
    let changed = false;
    const carrying = parts.id === 'roadster' && progress.roof !== Number(settings.roof);
    for (const { key, seconds, action } of motors) {
      const target = (key === 'driverDoor' && isDoorOpen(state)) || settings[key] ? 1 : 0;
      const before = progress[key];
      const linked = carrying && key === 'rear' && !settings.rear;
      if (!linked && target === before) continue;
      const delta = elapsed / seconds;
      const next = linked ? roadsterCarrierHatch(progress.roof) :
        snap ? target : target ? Math.min(target, before + delta) : Math.max(target, before - delta);
      progress[key] = Math.abs(next - target) < 1e-9 ? target : next;
      if (progress[key] !== before) {
        changed = true;
        action?.(key === 'roof' ? progress[key] : smooth(progress[key]));
      }
    }
    previousTime = time;

    sprungBody.updateMatrix();
    const suspension = !previousSpring.equals(sprungBody.matrix);
    if (!moved && !changed && !suspension) return cockpitChanged || handChange;
    if (suspension) {
      previousSpring.copy(sprungBody.matrix);
      // Keep both the machined wheels and the tyre contact patches in the
      // original chassis frame, without detaching them from the body model.
      unsprung.matrix.copy(sprungBody.matrix).invert();
      unsprung.matrix.decompose(unsprung.position, unsprung.quaternion, unsprung.scale);
      if (headers) {
        headers.position.copy(sprungBody.position);
        headers.quaternion.copy(sprungBody.quaternion);
      }
    }
    if (moved) {
      bearings?.(pose, THREE.MathUtils.clamp(pose.steering || 0, -maxSteer, maxSteer));
      updateContact();
    }
    for (const door of doors) {
      const t = door.driver ? progress.driverDoor : progress.passengerDoor;
      door.root.rotation.y = (door.driver ? openAngle : -openAngle) * smooth(t);
    }
    updateColliders();
    return true;
  };

  if (seedState !== undefined) {
    update(0, seedState);
  } else {
    updateContact();
    updateColliders();
  }

  return {
    colliders,
    panelColliders,
    panelProgress: progress,
    sprungBody,
    update,
    get doorProgress() {
      return progress.driverDoor;
    },
  };
}
